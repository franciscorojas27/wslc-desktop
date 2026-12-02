package main

import (
	"os"
	"path/filepath"
	"time"
)

// sweepUpdateLeftovers removes files the Windows updater leaves beside the
// executable: the previous binary (<exe>.old / <exe>.old.<n>) that could not be
// deleted while it was still running, and stale wails-update-* staging dirs.
// The old process may still be exiting right after a restart, so it retries.
func sweepUpdateLeftovers() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resolved
	}
	dir := filepath.Dir(exe)

	go func() {
		for attempt := 0; attempt < 12; attempt++ {
			if sweepOnce(exe, dir) {
				return
			}
			time.Sleep(5 * time.Second)
		}
	}()
}

// sweepOnce returns true when nothing is left to delete.
func sweepOnce(exe, dir string) bool {
	clean := true
	for _, pattern := range []string{exe + ".old", exe + ".old.*"} {
		matches, _ := filepath.Glob(pattern)
		for _, m := range matches {
			if err := os.RemoveAll(m); err != nil {
				clean = false
			}
		}
	}
	staging, _ := filepath.Glob(filepath.Join(dir, "wails-update-*"))
	for _, s := range staging {
		info, err := os.Stat(s)
		if err != nil || time.Since(info.ModTime()) < 10*time.Minute {
			continue
		}
		if err := os.RemoveAll(s); err != nil {
			clean = false
		}
	}
	return clean
}
