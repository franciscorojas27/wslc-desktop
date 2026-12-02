package services

import (
	"fmt"
	"regexp"
	"strings"
	"sync"
	"time"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
)

var exitedNonZeroRe = regexp.MustCompile(`(?i)exited\s*\((\d+)\)`)

// AutoRestartService monitors running containers and restarts them when they
// crash (dead or exited with a non-zero code), up to a configurable limit.
type AutoRestartService struct {
	getSettings func() config.AppSettings
	notify      func(title, body string)

	mu          sync.Mutex
	wasRunning  map[string]bool
	attempts    map[string]int
	lastRestart map[string]time.Time
	inFlight    map[string]bool
}

func NewAutoRestartService(get func() config.AppSettings, notify func(title, body string)) *AutoRestartService {
	return &AutoRestartService{
		getSettings: get,
		notify:      notify,
		wasRunning:  map[string]bool{},
		attempts:    map[string]int{},
		lastRestart: map[string]time.Time{},
		inFlight:    map[string]bool{},
	}
}

func isCrashedContainer(c domain.Container) bool {
	state := strings.ToLower(strings.TrimSpace(c.State))
	if state == "dead" {
		return true
	}
	if state == "exited" {
		m := exitedNonZeroRe.FindStringSubmatch(c.Status)
		if len(m) == 2 && m[1] != "0" {
			return true
		}
	}
	return false
}

func (a *AutoRestartService) Evaluate(containers []domain.Container, startFn func(id string) error) {
	if a.getSettings == nil {
		return
	}
	cfg := a.getSettings()
	now := time.Now()

	a.mu.Lock()
	defer a.mu.Unlock()

	seen := make(map[string]bool, len(containers))
	for _, c := range containers {
		seen[c.ID] = true
		state := strings.ToLower(strings.TrimSpace(c.State))

		if state == "running" {
			a.wasRunning[c.ID] = true
			if lr, ok := a.lastRestart[c.ID]; ok && now.Sub(lr) > 2*time.Minute {
				delete(a.attempts, c.ID)
				delete(a.lastRestart, c.ID)
			}
			continue
		}

		if !cfg.AutoRestartEnabled || !a.wasRunning[c.ID] {
			if !isCrashedContainer(c) {
				delete(a.wasRunning, c.ID)
				delete(a.attempts, c.ID)
			}
			continue
		}

		if !isCrashedContainer(c) {
			// Stopped cleanly (exit code 0 or manual stop)
			delete(a.wasRunning, c.ID)
			delete(a.attempts, c.ID)
			continue
		}

		if a.inFlight[c.ID] {
			continue
		}
		if lr, ok := a.lastRestart[c.ID]; ok && now.Sub(lr) < 10*time.Second {
			continue
		}

		name := c.Name
		if name == "" {
			name = c.ShortID
		}
		es := cfg.Language == "es"

		if a.attempts[c.ID] >= cfg.AutoRestartMaxAttempts {
			delete(a.wasRunning, c.ID)
			if a.notify != nil {
				if es {
					go a.notify("Auto-reinicio agotado", fmt.Sprintf("%s superó el límite de %d intentos.", name, cfg.AutoRestartMaxAttempts))
				} else {
					go a.notify("Auto-restart limit reached", fmt.Sprintf("%s reached the max of %d restart attempts.", name, cfg.AutoRestartMaxAttempts))
				}
			}
			continue
		}

		a.attempts[c.ID]++
		attempt := a.attempts[c.ID]
		maxAttempts := cfg.AutoRestartMaxAttempts
		a.lastRestart[c.ID] = now
		a.inFlight[c.ID] = true
		cid := c.ID

		go func() {
			err := startFn(cid)
			a.mu.Lock()
			delete(a.inFlight, cid)
			a.mu.Unlock()
			if a.notify != nil {
				if err != nil {
					if es {
						a.notify("Error al auto-reiniciar", fmt.Sprintf("No se pudo reiniciar %s (%d/%d): %v", name, attempt, maxAttempts, err))
					} else {
						a.notify("Auto-restart failed", fmt.Sprintf("Failed to restart %s (%d/%d): %v", name, attempt, maxAttempts, err))
					}
				} else {
					if es {
						a.notify("Contenedor reiniciado", fmt.Sprintf("%s se cayó y fue reiniciado automáticamente (%d/%d).", name, attempt, maxAttempts))
					} else {
						a.notify("Container auto-restarted", fmt.Sprintf("%s crashed and was restarted automatically (%d/%d).", name, attempt, maxAttempts))
					}
				}
			}
		}()
	}

	for id := range a.wasRunning {
		if !seen[id] {
			delete(a.wasRunning, id)
			delete(a.attempts, id)
			delete(a.lastRestart, id)
		}
	}
}
