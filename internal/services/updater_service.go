package services

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/updater"

	"wslc-desktop/internal/domain"
)

type UpdaterService struct {
	mu      sync.RWMutex
	updater *updater.Updater
	emitter EventEmitter
	status  domain.UpdateStatus

	lastEmit time.Time
}

// ReportProgress is called by the download stream; it throttles UI events.
func (s *UpdaterService) ReportProgress(written, total int64) {
	pct := 0
	if total > 0 {
		pct = int(written * 100 / total)
	}
	s.mu.Lock()
	changed := pct != s.status.Progress
	done := total > 0 && written >= total
	if !done && (!changed || time.Since(s.lastEmit) < 120*time.Millisecond) {
		s.status.Downloaded = written
		s.status.Total = total
		s.mu.Unlock()
		return
	}
	s.lastEmit = time.Now()
	s.mu.Unlock()
	s.setStatus(func(st *domain.UpdateStatus) {
		st.Progress = pct
		st.Downloaded = written
		st.Total = total
	})
}

func NewUpdaterService(currentVersion string, emitter EventEmitter) *UpdaterService {
	return &UpdaterService{
		emitter: emitter,
		status: domain.UpdateStatus{
			CurrentVersion: currentVersion,
			State:          "idle",
		},
	}
}

func (s *UpdaterService) SetUpdater(u *updater.Updater) {
	s.mu.Lock()
	s.updater = u
	if u != nil && u.CurrentVersion() != "" {
		s.status.CurrentVersion = u.CurrentVersion()
	}
	s.mu.Unlock()
}

func (s *UpdaterService) GetStatus() domain.UpdateStatus {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.status
}

func (s *UpdaterService) setStatus(fn func(*domain.UpdateStatus)) domain.UpdateStatus {
	s.mu.Lock()
	fn(&s.status)
	snap := s.status
	emitter := s.emitter
	s.mu.Unlock()

	if emitter != nil {
		emitter.Emit("hub:update", snap)
	}
	return snap
}

func (s *UpdaterService) Check(autoDownload bool) (domain.UpdateStatus, error) {
	s.mu.RLock()
	u := s.updater
	s.mu.RUnlock()

	if u == nil {
		return s.GetStatus(), fmt.Errorf("updater not configured")
	}

	s.setStatus(func(st *domain.UpdateStatus) {
		st.State = "checking"
		st.Error = ""
	})

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	rel, err := u.Check(ctx)
	if err != nil {
		snap := s.setStatus(func(st *domain.UpdateStatus) {
			st.State = "error"
			st.Error = err.Error()
		})
		return snap, err
	}

	if rel == nil {
		snap := s.setStatus(func(st *domain.UpdateStatus) {
			st.State = "up-to-date"
			st.AvailableVersion = ""
			st.ReleaseName = ""
			st.ReleaseNotes = ""
			st.Error = ""
		})
		return snap, nil
	}

	snap := s.setStatus(func(st *domain.UpdateStatus) {
		st.State = "available"
		st.AvailableVersion = rel.Version
		st.ReleaseName = rel.Name
		st.ReleaseNotes = rel.Notes
		st.Prerelease = strings.Contains(rel.Version, "-")
		st.Error = ""
	})

	if autoDownload {
		go func() {
			_, _ = s.DownloadAndInstall()
		}()
	}

	return snap, nil
}

func (s *UpdaterService) DownloadAndInstall() (domain.UpdateStatus, error) {
	s.mu.RLock()
	u := s.updater
	s.mu.RUnlock()

	if u == nil {
		return s.GetStatus(), fmt.Errorf("updater not configured")
	}

	s.setStatus(func(st *domain.UpdateStatus) {
		st.State = "downloading"
		st.Progress = 0
		st.Downloaded = 0
		st.Total = 0
		st.Error = ""
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	if err := u.DownloadAndInstall(ctx); err != nil {
		snap := s.setStatus(func(st *domain.UpdateStatus) {
			st.State = "error"
			st.Error = err.Error()
		})
		return snap, err
	}

	snap := s.setStatus(func(st *domain.UpdateStatus) {
		st.State = "ready"
		st.Progress = 100
		st.Error = ""
	})
	return snap, nil
}

func (s *UpdaterService) RestartAndApply() error {
	s.mu.RLock()
	u := s.updater
	s.mu.RUnlock()

	if u == nil {
		return fmt.Errorf("updater not configured")
	}
	return u.Restart(context.Background())
}
