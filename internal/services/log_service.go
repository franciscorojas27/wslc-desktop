package services

import (
	"context"
	"errors"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type GroupLogTarget struct {
	ContainerID string
	ServiceName string
}

type LogService struct {
	wslc    *platform.WSLCClient
	emitter EventEmitter

	mu       sync.Mutex
	sessions map[string]context.CancelFunc
}

func NewLogService(wslc *platform.WSLCClient, emitter EventEmitter) *LogService {
	return &LogService{
		wslc:     wslc,
		emitter:  emitter,
		sessions: make(map[string]context.CancelFunc),
	}
}

func (s *LogService) Start(containerID string, containerName string, tail string) (domain.LogSession, error) {
	target := strings.TrimSpace(containerID)
	if target == "" {
		return domain.LogSession{}, domain.ErrNotFound
	}
	if strings.TrimSpace(tail) == "" {
		tail = config.DefaultLogTail
	}

	sessionID := uuid.NewString()
	streamCtx, cancel := context.WithCancel(context.Background())

	s.mu.Lock()
	s.sessions[sessionID] = cancel
	s.mu.Unlock()

	session := domain.LogSession{
		SessionID:     sessionID,
		ContainerID:   target,
		ContainerName: strings.TrimSpace(containerName),
	}

	go func() {
		err := s.wslc.StreamLogs(streamCtx, target, tail, func(stream string, line string) {
			if streamCtx.Err() != nil {
				return
			}
			if s.emitter != nil {
				s.emitter.Emit("hub:logs:line", domain.LogLine{
					SessionID:   sessionID,
					ContainerID: target,
					Stream:      stream,
					Text:        line,
					Timestamp:   time.Now().Format("15:04:05"),
				})
			}
		})

		s.mu.Lock()
		delete(s.sessions, sessionID)
		s.mu.Unlock()

		reason := "stream ended"
		if err != nil {
			if errors.Is(err, context.Canceled) {
				reason = "closed"
			} else {
				reason = err.Error()
			}
		}
		if s.emitter != nil {
			s.emitter.Emit("hub:logs:closed", domain.LogClosedEvent{
				SessionID:   sessionID,
				ContainerID: target,
				Reason:      reason,
			})
		}
	}()

	return session, nil
}

func (s *LogService) StartGroup(projectName string, targets []GroupLogTarget, tail string) (domain.LogSession, error) {
	if len(targets) == 0 {
		return domain.LogSession{}, domain.ErrNotFound
	}
	if strings.TrimSpace(tail) == "" {
		tail = "100"
	}

	sessionID := uuid.NewString()
	streamCtx, cancel := context.WithCancel(context.Background())

	s.mu.Lock()
	s.sessions[sessionID] = cancel
	s.mu.Unlock()

	serviceNames := make([]string, 0, len(targets))
	seen := make(map[string]bool, len(targets))
	for _, t := range targets {
		name := strings.TrimSpace(t.ServiceName)
		if name == "" {
			name = t.ContainerID
		}
		if !seen[name] {
			seen[name] = true
			serviceNames = append(serviceNames, name)
		}
	}
	sort.Strings(serviceNames)

	session := domain.LogSession{
		SessionID:     sessionID,
		ContainerName: projectName,
		IsGroup:       true,
		ProjectName:   projectName,
		Services:      serviceNames,
	}

	go func() {
		var wg sync.WaitGroup
		for _, item := range targets {
			t := item
			svc := strings.TrimSpace(t.ServiceName)
			if svc == "" {
				svc = t.ContainerID
			}
			wg.Add(1)
			go func() {
				defer wg.Done()
				_ = s.wslc.StreamLogs(streamCtx, t.ContainerID, tail, func(stream string, line string) {
					if streamCtx.Err() != nil {
						return
					}
					if s.emitter != nil {
						s.emitter.Emit("hub:logs:line", domain.LogLine{
							SessionID:   sessionID,
							ContainerID: t.ContainerID,
							ServiceName: svc,
							Stream:      stream,
							Text:        line,
							Timestamp:   time.Now().Format("15:04:05"),
						})
					}
				})
			}()
		}
		wg.Wait()

		s.mu.Lock()
		delete(s.sessions, sessionID)
		s.mu.Unlock()

		reason := "stream ended"
		if streamCtx.Err() != nil {
			reason = "closed"
		}
		if s.emitter != nil {
			s.emitter.Emit("hub:logs:closed", domain.LogClosedEvent{
				SessionID: sessionID,
				Reason:    reason,
			})
		}
	}()

	return session, nil
}

func (s *LogService) StopSession(sessionID string) {
	key := strings.TrimSpace(sessionID)
	s.mu.Lock()
	cancel := s.sessions[key]
	delete(s.sessions, key)
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

func (s *LogService) Stop() {
	s.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(s.sessions))
	for id, cancel := range s.sessions {
		cancels = append(cancels, cancel)
		delete(s.sessions, id)
	}
	s.mu.Unlock()
	for _, cancel := range cancels {
		cancel()
	}
}
