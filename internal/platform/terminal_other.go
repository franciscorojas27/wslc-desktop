//go:build !windows

package platform

import (
	"context"
	"io"
	"os/exec"
	"strings"
	"sync"
)

type TerminalProcess struct {
	mu     sync.Mutex
	closed bool
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	cancel context.CancelFunc
}

func StartLocalShell(parentCtx context.Context, runner *CommandRunner, cols int, rows int, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	return StartContainerTerminal(parentCtx, runner, "", "sh", cols, rows, onData, onExit)
}

func StartContainerTerminal(parentCtx context.Context, runner *CommandRunner, containerID string, _ string, _ int, _ int, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	bin, err := runner.ResolveWSLC()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancel(parentCtx)
	cmd := exec.CommandContext(ctx, bin, "exec", "-i", containerID, "sh")

	stdinPipe, err := cmd.StdinPipe()
	if err != nil {
		cancel()
		return nil, err
	}
	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		cancel()
		return nil, err
	}
	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		cancel()
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		cancel()
		return nil, err
	}

	tp := &TerminalProcess{
		cmd:    cmd,
		stdin:  stdinPipe,
		cancel: cancel,
	}

	var wg sync.WaitGroup
	readPipe := func(r io.Reader) {
		defer wg.Done()
		buf := make([]byte, 4096)
		for {
			n, readErr := r.Read(buf)
			if n > 0 && onData != nil {
				chunk := make([]byte, n)
				copy(chunk, buf[:n])
				onData(chunk)
			}
			if readErr != nil {
				return
			}
		}
	}

	wg.Add(2)
	go readPipe(stdoutPipe)
	go readPipe(stderrPipe)

	go func() {
		wg.Wait()
		err := cmd.Wait()
		if onExit != nil {
			reason := "session closed"
			if err != nil && ctx.Err() == nil {
				reason = strings.TrimSpace(err.Error())
			}
			onExit(reason)
		}
	}()

	return tp, nil
}

func (t *TerminalProcess) UsePTY() bool {
	return false
}

func (t *TerminalProcess) Write(data []byte) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed || t.stdin == nil {
		return io.ErrClosedPipe
	}
	_, err := t.stdin.Write(data)
	return err
}

func (t *TerminalProcess) Resize(_ int, _ int) error {
	return nil
}

func (t *TerminalProcess) Close() error {
	t.mu.Lock()
	if t.closed {
		t.mu.Unlock()
		return nil
	}
	t.closed = true
	cancel := t.cancel
	stdin := t.stdin
	t.stdin = nil
	t.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if stdin != nil {
		_ = stdin.Close()
	}
	return nil
}
