package services

import (
	"sync"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/platform"
)

type SettingsService struct {
	filePath string
	runner   *platform.CommandRunner
	emitter  EventEmitter
	onChange func(config.AppSettings)

	mu       sync.RWMutex
	current  config.AppSettings
}

func NewSettingsService(filePath string, runner *platform.CommandRunner, emitter EventEmitter, onChange func(config.AppSettings)) *SettingsService {
	loaded, err := config.LoadSettings(filePath)
	if err != nil {
		loaded = config.DefaultSettings()
	}
	runner.SetBinaryOverrides(loaded.WSLCPath, loaded.ComposePath)
	return &SettingsService{
		filePath: filePath,
		runner:   runner,
		emitter:  emitter,
		onChange: onChange,
		current:  loaded,
	}
}

func (s *SettingsService) Get() config.AppSettings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.current
}

func (s *SettingsService) Save(next config.AppSettings) (config.AppSettings, error) {
	normalized := config.NormalizeSettings(next)
	if err := config.SaveSettings(s.filePath, normalized); err != nil {
		return config.AppSettings{}, err
	}

	s.mu.Lock()
	prevLogin := s.current.StartOnLogin
	s.current = normalized
	s.mu.Unlock()

	s.runner.SetBinaryOverrides(normalized.WSLCPath, normalized.ComposePath)
	if prevLogin != normalized.StartOnLogin {
		_ = platform.SetStartOnLogin(normalized.StartOnLogin)
	}
	if s.emitter != nil {
		s.emitter.Emit("hub:settings", normalized)
	}
	if s.onChange != nil {
		s.onChange(normalized)
	}
	return normalized, nil
}
