//go:build !windows

package platform

import "os/exec"

func configureCommandProcess(cmd *exec.Cmd) {}
