package services

import (
	"context"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"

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
}

func NewStatsService(wslc *platform.WSLCClient, emitter EventEmitter) *StatsService {
	s := &StatsService{
		wslc:     wslc,
		emitter:  emitter,
		streamID: uuid.NewString(),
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
			if !s.visible.Load() || s.sleeping.Load() {
				return
			}
			pollCtx, pollCancel := context.WithTimeout(ctx, 5*time.Second)
			items, err := s.wslc.Stats(pollCtx)
			pollCancel()
			if err != nil || s.emitter == nil {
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
