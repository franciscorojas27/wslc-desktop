package config

import (
	"os"
	"path/filepath"
	"time"
)

const (
	AppName             = "wslc-desktop"
	DefaultPollInterval = 4 * time.Second
	DefaultLogTail      = "200"
)

type AppPaths struct {
	ConfigDir      string
	StacksFile     string
	RegistriesFile string
	SettingsFile   string
}

func ResolvePaths() (AppPaths, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return AppPaths{}, err
	}
	dir := filepath.Join(base, AppName)
	return AppPaths{
		ConfigDir:      dir,
		StacksFile:     filepath.Join(dir, "stacks.json"),
		RegistriesFile: filepath.Join(dir, "registries.json"),
		SettingsFile:   filepath.Join(dir, "settings.json"),
	}, nil
}
