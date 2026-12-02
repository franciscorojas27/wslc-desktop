package config

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
)

type AppSettings struct {
	ID                string `json:"id"`
	Language          string `json:"language"`
	Theme             string `json:"theme"`
	RefreshIntervalMs int    `json:"refreshIntervalMs"`
	DefaultShell      string `json:"defaultShell"`
	ConsoleFontSize   int    `json:"consoleFontSize"`
	CloseToTray       bool   `json:"closeToTray"`
	StartOnLogin      bool   `json:"startOnLogin"`
	AutoUpdate        bool   `json:"autoUpdate"`
	BetaChannel       bool   `json:"betaChannel"`
	StartTab          string `json:"startTab"`
	AlertsEnabled     bool   `json:"alertsEnabled"`
	AlertCPUPercent        int    `json:"alertCpuPercent"`
	AlertMemPercent        int    `json:"alertMemPercent"`
	AlertSeconds           int    `json:"alertSeconds"`
	AutoRestartEnabled     bool   `json:"autoRestartEnabled"`
	AutoRestartMaxAttempts int    `json:"autoRestartMaxAttempts"`
	WSLCPath               string `json:"wslcPath"`
	ComposePath       string `json:"composePath"`
}

func DefaultSettings() AppSettings {
	return AppSettings{
		ID:                uuid.NewString(),
		Language:          "en",
		Theme:             "system",
		RefreshIntervalMs: 5000,
		DefaultShell:      "sh",
		ConsoleFontSize:   13,
		CloseToTray:       true,
		StartOnLogin:      false,
		AutoUpdate:        true,
		StartTab:          "containers",
		AlertsEnabled:     true,
		AlertCPUPercent:        85,
		AlertMemPercent:        85,
		AlertSeconds:           30,
		AutoRestartEnabled:     false,
		AutoRestartMaxAttempts: 3,
		WSLCPath:               "",
		ComposePath:       "",
	}
}

func NormalizeSettings(s AppSettings) AppSettings {
	if strings.TrimSpace(s.ID) == "" {
		s.ID = uuid.NewString()
	}
	if s.Language != "es" {
		s.Language = "en"
	}
	switch s.Theme {
	case "system", "dark", "light":
	default:
		s.Theme = "system"
	}
	switch s.RefreshIntervalMs {
	case 2000, 3000, 5000, 10000:
	default:
		s.RefreshIntervalMs = 5000
	}
	if s.DefaultShell != "bash" {
		s.DefaultShell = "sh"
	}
	if s.ConsoleFontSize < 12 || s.ConsoleFontSize > 16 {
		s.ConsoleFontSize = 13
	}
	switch s.StartTab {
	case "dashboard", "containers", "stacks", "images", "volumes", "networks", "registry":
	default:
		s.StartTab = "containers"
	}
	if s.AlertCPUPercent < 10 || s.AlertCPUPercent > 100 {
		s.AlertCPUPercent = 85
	}
	if s.AlertMemPercent < 10 || s.AlertMemPercent > 100 {
		s.AlertMemPercent = 85
	}
	if s.AlertSeconds < 5 || s.AlertSeconds > 600 {
		s.AlertSeconds = 30
	}
	if s.AutoRestartMaxAttempts < 1 || s.AutoRestartMaxAttempts > 20 {
		s.AutoRestartMaxAttempts = 3
	}
	s.WSLCPath = strings.TrimSpace(s.WSLCPath)
	s.ComposePath = strings.TrimSpace(s.ComposePath)
	return s
}

func LoadSettings(filePath string) (AppSettings, error) {
	raw, err := os.ReadFile(filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			def := DefaultSettings()
			_ = SaveSettings(filePath, def)
			return def, nil
		}
		return DefaultSettings(), err
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		return DefaultSettings(), nil
	}
	var s AppSettings
	if err := json.Unmarshal(raw, &s); err != nil {
		return DefaultSettings(), err
	}
	return NormalizeSettings(s), nil
}

func SaveSettings(filePath string, s AppSettings) error {
	normalized := NormalizeSettings(s)
	if err := os.MkdirAll(filepath.Dir(filePath), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(normalized, "", "  ")
	if err != nil {
		return err
	}
	tmp := filePath + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, filePath)
}
