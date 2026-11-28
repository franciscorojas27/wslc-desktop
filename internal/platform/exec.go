package platform

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"regexp"
	goruntime "runtime"
	"strings"
	"sync"

	"wslc-desktop/internal/domain"
)

const maxStreamLineBytes = 512 * 1024

var ansiEscapeRe = regexp.MustCompile(`\x1b\[[0-9;?]*[a-zA-Z]`)

type CommandRunner struct {
	mu          sync.RWMutex
	wslcPath    string
	composePath string
}

func NewCommandRunner() *CommandRunner {
	return &CommandRunner{}
}

func (r *CommandRunner) SetBinaryOverrides(wslcPath string, composePath string) {
	r.mu.Lock()
	r.wslcPath = strings.TrimSpace(wslcPath)
	r.composePath = strings.TrimSpace(composePath)
	r.mu.Unlock()
}

func (r *CommandRunner) ResolveBinary(names ...string) (string, error) {
	var firstErr error
	for _, name := range names {
		p, err := exec.LookPath(name)
		if err == nil && p != "" {
			return p, nil
		}
		if firstErr == nil {
			firstErr = err
		}
	}
	return "", fmt.Errorf("%w: %v", domain.ErrRuntimeUnavailable, firstErr)
}

func (r *CommandRunner) ResolveWSLC() (string, error) {
	r.mu.RLock()
	override := r.wslcPath
	r.mu.RUnlock()
	if override != "" {
		return override, nil
	}
	if goruntime.GOOS == "windows" {
		return r.ResolveBinary("wslc.exe", "wslc")
	}
	return r.ResolveBinary("wslc", "wslc.exe")
}

func (r *CommandRunner) ResolveCompose() (string, error) {
	r.mu.RLock()
	override := r.composePath
	r.mu.RUnlock()
	if override != "" {
		return override, nil
	}
	if goruntime.GOOS == "windows" {
		return r.ResolveBinary("wslc-compose.exe", "wslc-compose")
	}
	return r.ResolveBinary("wslc-compose", "wslc-compose.exe")
}

func (r *CommandRunner) ResolveVSCode() (string, error) {
	if goruntime.GOOS == "windows" {
		return r.ResolveBinary("code.cmd", "code.exe", "code")
	}
	return r.ResolveBinary("code")
}

func (r *CommandRunner) Run(ctx context.Context, bin string, dir string, args ...string) (string, error) {
	return r.RunWithStdin(ctx, bin, dir, "", args...)
}

func (r *CommandRunner) RunWithStdin(ctx context.Context, bin string, dir string, stdin string, args ...string) (string, error) {
	cmd := exec.CommandContext(ctx, bin, args...)
	configureCommandProcess(cmd)
	if dir != "" {
		cmd.Dir = dir
	}
	if stdin != "" {
		cmd.Stdin = strings.NewReader(stdin)
	}

	var stdoutBuf bytes.Buffer
	var stderrBuf bytes.Buffer
	cmd.Stdout = &stdoutBuf
	cmd.Stderr = &stderrBuf

	err := cmd.Run()
	stdout := strings.TrimSpace(stdoutBuf.String())
	stderr := strings.TrimSpace(stderrBuf.String())

	if err != nil {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		rawErr := stderr
		if rawErr == "" {
			rawErr = stdout
		}
		return "", classifyCommandError(stripANSI(rawErr), err)
	}
	return stdout, nil
}

func (r *CommandRunner) StartDetached(bin string, dir string, args ...string) error {
	cmd := exec.Command(bin, args...)
	configureCommandProcess(cmd)
	if dir != "" {
		cmd.Dir = dir
	}
	return cmd.Start()
}

func (r *CommandRunner) RunStream(ctx context.Context, bin string, dir string, onLine func(stream string, line string), args ...string) error {
	cmd := exec.CommandContext(ctx, bin, args...)
	configureCommandProcess(cmd)
	if dir != "" {
		cmd.Dir = dir
	}

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		return err
	}

	if err := cmd.Start(); err != nil {
		return err
	}

	var (
		mu          sync.Mutex
		stderrLines []string
		wg          sync.WaitGroup
	)

	consume := func(reader io.Reader, stream string) {
		defer wg.Done()
		readStreamLines(reader, func(rawLine string) {
			clean := stripANSI(rawLine)
			mu.Lock()
			if stream == "stderr" && strings.TrimSpace(clean) != "" {
				if len(stderrLines) >= 64 {
					copy(stderrLines, stderrLines[1:])
					stderrLines[len(stderrLines)-1] = clean
				} else {
					stderrLines = append(stderrLines, clean)
				}
			}
			mu.Unlock()
			if onLine != nil {
				onLine(stream, clean)
			}
		})
	}

	wg.Add(2)
	go consume(stdoutPipe, "stdout")
	go consume(stderrPipe, "stderr")

	wg.Wait()
	waitErr := cmd.Wait()
	if waitErr != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return classifyCommandError(strings.Join(stderrLines, "\n"), waitErr)
	}
	return nil
}

func readStreamLines(r io.Reader, handle func(string)) {
	br := bufio.NewReaderSize(r, 64*1024)
	chunk := make([]byte, 32*1024)
	var lineBuf []byte
	skipLeadingLF := false

	emit := func() {
		handle(string(lineBuf))
		lineBuf = lineBuf[:0]
	}

	for {
		n, err := br.Read(chunk)
		if n > 0 {
			data := chunk[:n]
			if skipLeadingLF && data[0] == '\n' {
				data = data[1:]
			}
			skipLeadingLF = false

			start := 0
			for i := 0; i < len(data); i++ {
				b := data[i]
				if b == '\n' || b == '\r' {
					if i > start {
						lineBuf = append(lineBuf, data[start:i]...)
					}
					emit()
					if b == '\r' {
						if i+1 < len(data) {
							if data[i+1] == '\n' {
								i++
							}
						} else {
							skipLeadingLF = true
						}
					}
					start = i + 1
				} else if len(lineBuf)+(i-start) >= maxStreamLineBytes {
					lineBuf = append(lineBuf, data[start:i]...)
					emit()
					start = i
				}
			}

			if start < len(data) {
				lineBuf = append(lineBuf, data[start:]...)
				if len(lineBuf) >= maxStreamLineBytes {
					emit()
				}
			}
		}

		if err != nil {
			if len(lineBuf) > 0 {
				emit()
			}
			return
		}
	}
}

func stripANSI(s string) string {
	return ansiEscapeRe.ReplaceAllString(s, "")
}

func sanitizeWSLCError(raw string) string {
	cleaned := strings.TrimSpace(raw)
	if idx := strings.Index(cleaned, "If this error was unexpected"); idx >= 0 {
		cleaned = strings.TrimSpace(cleaned[:idx])
	}
	if idx := strings.Index(cleaned, "Error code:"); idx >= 0 {
		cleaned = strings.TrimSpace(cleaned[:idx])
	}
	return cleaned
}

func classifyCommandError(raw string, fallback error) error {
	trimmed := sanitizeWSLCError(raw)
	if trimmed == "" {
		return fallback
	}
	lower := strings.ToLower(trimmed)
	switch {
	case strings.Contains(lower, "invalid mount config") || strings.Contains(lower, "bind source path does not exist"):
		if strings.Contains(lower, "/mnt/{") {
			return fmt.Errorf("%w: WSL bind mount expired after a WSL restart. Link the stack folder and run Up, or remove and recreate the container", domain.ErrStaleBindMount)
		}
		return fmt.Errorf("%w: host bind mount path is missing (%s)", domain.ErrStaleBindMount, trimmed)
	case strings.Contains(lower, "in use") || strings.Contains(lower, "being used") || strings.Contains(lower, "cannot remove"):
		return fmt.Errorf("%w: %s", domain.ErrInUse, trimmed)
	case strings.Contains(lower, "already exists") || strings.Contains(lower, "error_already_exists"):
		return fmt.Errorf("%w: %s", domain.ErrAlreadyExists, trimmed)
	case strings.Contains(lower, "not found") || strings.Contains(lower, "no such") || strings.Contains(lower, "does not exist"):
		return fmt.Errorf("%w: %s", domain.ErrNotFound, trimmed)
	default:
		return errors.New(trimmed)
	}
}
