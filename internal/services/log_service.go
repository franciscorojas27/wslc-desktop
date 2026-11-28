package services

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"wslc-hub/internal/config"
	"wslc-hub/internal/domain"
	"wslc-hub/internal/platform"
)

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
