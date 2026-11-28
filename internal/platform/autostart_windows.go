//go:build windows

package platform

import (
	"errors"
	"os"

	"golang.org/x/sys/windows/registry"
)

const runRegistryKeyPath = `Software\Microsoft\Windows\CurrentVersion\Run`
const runRegistryValueName = "wslc-desktop"

func SetStartOnLogin(enabled bool) error {
	key, _, err := registry.CreateKey(registry.CURRENT_USER, runRegistryKeyPath, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer key.Close()

	if !enabled {
		err = key.DeleteValue(runRegistryValueName)
		if errors.Is(err, registry.ErrNotExist) {
			return nil
		}
		return err
	}

	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	return key.SetStringValue(runRegistryValueName, `"`+exePath+`"`)
}
