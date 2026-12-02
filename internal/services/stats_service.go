package services

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type StatsService struct {
	wslc    *platform.WSLCClient
	emitter EventEmitter

	visible  atomic.Bool
	sleeping atomic.Bool
	streamID string
	mu       sync.Mutex
	cancel   context.CancelFunc

	getSettings func() config.AppSettings
	notify      func(title, body string)
	alertMu     sync.Mutex
	breachSince map[string]time.Time
	lastAlert   map[string]time.Time
}

func NewStatsService(wslc *platform.WSLCClient, emitter EventEmitter) *StatsService {
	s := &StatsService{
		wslc:     wslc,
		emitter:  emitter,
		streamID: uuid.NewString(),
		breachSince: map[string]time.Time{},
		lastAlert:   map[string]time.Time{},
	}
	s.visible.Store(true)
	return s
}

func (s *StatsService) SetVisible(visible bool) {
	s.visible.Store(visible)
}

func (s *StatsService) SetSleeping(sleeping bool) {
	s.sleeping.Store(sleeping)
}

func (s *StatsService) Snapshot(ctx context.Context) ([]domain.ContainerStats, error) {
	return s.wslc.Stats(ctx)
}

func (s *StatsService) Start() {
	s.mu.Lock()
	if s.cancel != nil {
		s.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.cancel = cancel
	s.mu.Unlock()

	go func() {
		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()

		poll := func() {
			if s.sleeping.Load() || (!s.visible.Load() && !s.alertsEnabled()) {
				return
			}
			pollCtx, pollCancel := context.WithTimeout(ctx, 5*time.Second)
			items, err := s.wslc.Stats(pollCtx)
			pollCancel()
			if err != nil {
				return
			}
			s.evaluateAlerts(items)
			if s.emitter == nil {
				return
			}
			s.emitter.Emit("hub:stats", domain.StatsSnapshotEvent{
				StreamID: s.streamID,
				Items:    items,
			})
		}

		poll()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				poll()
			}
		}
	}()
}

func (s *StatsService) Stop() {
	s.mu.Lock()
	cancel := s.cancel
	s.cancel = nil
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}


// SetAlertHooks wires the settings source and the OS notification sender.
func (s *StatsService) SetAlertHooks(get func() config.AppSettings, notify func(title, body string)) {
	s.getSettings = get
	s.notify = notify
}

func (s *StatsService) alertsEnabled() bool {
	return s.getSettings != nil && s.notify != nil && s.getSettings().AlertsEnabled
}

func parsePercent(raw string) float64 {
	v, err := strconv.ParseFloat(strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(raw), "%")), 64)
	if err != nil {
		return 0
	}
	return v
}

const alertCooldown = 5 * time.Minute

// evaluateAlerts fires a notification when a container stays above the CPU or
// memory threshold for the configured number of seconds.
func (s *StatsService) evaluateAlerts(items []domain.ContainerStats) {
	if !s.alertsEnabled() {
		return
	}
	cfg := s.getSettings()
	es := cfg.Language == "es"
	now := time.Now()
	hold := time.Duration(cfg.AlertSeconds) * time.Second

	s.alertMu.Lock()
	defer s.alertMu.Unlock()

	seen := map[string]bool{}
	check := func(id, name, metric string, value float64, limit int) {
		key := id + ":" + metric
		seen[key] = true
		if value < float64(limit) {
			delete(s.breachSince, key)
			return
		}
		start, ok := s.breachSince[key]
		if !ok {
			s.breachSince[key] = now
			return
		}
		if now.Sub(start) < hold {
			return
		}
		if last, sent := s.lastAlert[key]; sent && now.Sub(last) < alertCooldown {
			return
		}
		s.lastAlert[key] = now
		var title, body string
		if metric == "cpu" {
			if es {
				title = "CPU alta"
				body = fmt.Sprintf("%s lleva %ds con CPU al %.0f%%", name, cfg.AlertSeconds, value)
			} else {
				title = "High CPU"
				body = fmt.Sprintf("%s has been at %.0f%% CPU for %ds", name, value, cfg.AlertSeconds)
			}
		} else {
			if es {
				title = "Memoria alta"
				body = fmt.Sprintf("%s lleva %ds con memoria al %.0f%%", name, cfg.AlertSeconds, value)
			} else {
				title = "High memory"
				body = fmt.Sprintf("%s has been at %.0f%% memory for %ds", name, value, cfg.AlertSeconds)
			}
		}
		go s.notify(title, body)
	}

	for _, it := range items {
		id := it.ID
		if id == "" {
			id = it.Name
		}
		name := it.Name
		if name == "" {
			name = it.ShortID
		}
		check(id, name, "cpu", parsePercent(it.CPUPerc), cfg.AlertCPUPercent)
		check(id, name, "mem", parsePercent(it.MemPerc), cfg.AlertMemPercent)
	}
	for key := range s.breachSince {
		if !seen[key] {
			delete(s.breachSince, key)
		}
	}
}
