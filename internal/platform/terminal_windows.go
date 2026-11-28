//go:build windows

package platform

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	kernel32DLL                   = windows.NewLazySystemDLL("kernel32.dll")
	procUpdateProcThreadAttribute = kernel32DLL.NewProc("UpdateProcThreadAttribute")
)

type TerminalProcess struct {
	mu      sync.Mutex
	closed  bool
	usePTY  bool
	hpc     windows.Handle
	proc    windows.Handle
	thread  windows.Handle
	inFile  *os.File
	outFile *os.File
	cmd     *exec.Cmd
	stdin   io.WriteCloser
	cancel  context.CancelFunc
	doneCh  chan struct{}
}

func StartContainerTerminal(ctx context.Context, runner *CommandRunner, containerID string, defaultShell string, cols int, rows int, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	bin, err := runner.ResolveWSLC()
	if err != nil {
		return nil, err
	}
	if cols <= 0 {
		cols = 100
	}
	if rows <= 0 {
		rows = 28
	}

	shellCmd := `sh`
	if strings.EqualFold(strings.TrimSpace(defaultShell), "bash") {
		shellCmd = `sh -c "command -v bash >/dev/null 2>&1 && exec bash || exec sh"`
	}
	cmdLine := fmt.Sprintf(`"%s" exec -it %s %s`, bin, containerID, shellCmd)
	if tp, ptyErr := startConPTYCommand(ctx, cmdLine, "", cols, rows, onData, onExit); ptyErr == nil {
		return tp, nil
	}
	return startPipeCommand(ctx, bin, []string{"exec", "-i", containerID, "sh"}, "", onData, onExit)
}

func StartLocalShell(ctx context.Context, runner *CommandRunner, cols int, rows int, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	if cols <= 0 {
		cols = 100
	}
	if rows <= 0 {
		rows = 28
	}

	workDir, _ := os.UserHomeDir()
	shellBin, err := runner.ResolveBinary("pwsh.exe", "powershell.exe", "cmd.exe")
	if err != nil {
		shellBin = "powershell.exe"
	}
	cmdLine := fmt.Sprintf(`"%s" -NoLogo`, shellBin)
	if strings.HasSuffix(strings.ToLower(shellBin), "cmd.exe") {
		cmdLine = fmt.Sprintf(`"%s"`, shellBin)
	}
	if tp, ptyErr := startConPTYCommand(ctx, cmdLine, workDir, cols, rows, onData, onExit); ptyErr == nil {
		return tp, nil
	}
	return startPipeCommand(ctx, "cmd.exe", []string{"/Q"}, workDir, onData, onExit)
}

func startConPTYCommand(parentCtx context.Context, cmdLine string, workDir string, cols int, rows int, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	var inRead, inWrite windows.Handle
	var outRead, outWrite windows.Handle

	if err := windows.CreatePipe(&inRead, &inWrite, nil, 0); err != nil {
		return nil, err
	}
	if err := windows.CreatePipe(&outRead, &outWrite, nil, 0); err != nil {
		windows.CloseHandle(inRead)
		windows.CloseHandle(inWrite)
		return nil, err
	}

	var hpc windows.Handle
	coord := windows.Coord{X: int16(cols), Y: int16(rows)}
	if err := windows.CreatePseudoConsole(coord, inRead, outWrite, 0, &hpc); err != nil {
		windows.CloseHandle(inRead)
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		windows.CloseHandle(outWrite)
		return nil, err
	}

	windows.CloseHandle(inRead)
	windows.CloseHandle(outWrite)

	attrList, err := windows.NewProcThreadAttributeList(1)
	if err != nil {
		windows.ClosePseudoConsole(hpc)
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		return nil, err
	}
	defer attrList.Delete()

	r1, _, callErr := procUpdateProcThreadAttribute.Call(
		uintptr(unsafe.Pointer(attrList.List())),
		0,
		windows.PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE,
		uintptr(hpc),
		unsafe.Sizeof(hpc),
		0,
		0,
	)
	if r1 == 0 {
		windows.ClosePseudoConsole(hpc)
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		return nil, callErr
	}

	cmdPtr, err := windows.UTF16PtrFromString(cmdLine)
	if err != nil {
		windows.ClosePseudoConsole(hpc)
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		return nil, err
	}

	var dirPtr *uint16
	if strings.TrimSpace(workDir) != "" {
		dirPtr, _ = windows.UTF16PtrFromString(workDir)
	}

	var siEx windows.StartupInfoEx
	siEx.Cb = uint32(unsafe.Sizeof(siEx))
	siEx.ProcThreadAttributeList = attrList.List()
	siEx.Flags = windows.STARTF_USESTDHANDLES

	var pi windows.ProcessInformation
	flags := uint32(windows.EXTENDED_STARTUPINFO_PRESENT)
	if err := windows.CreateProcess(nil, cmdPtr, nil, nil, false, flags, nil, dirPtr, &siEx.StartupInfo, &pi); err != nil {
		windows.ClosePseudoConsole(hpc)
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		return nil, err
	}

	ctx, cancel := context.WithCancel(parentCtx)
	tp := &TerminalProcess{
		usePTY:  true,
		hpc:     hpc,
		proc:    pi.Process,
		thread:  pi.Thread,
		inFile:  os.NewFile(uintptr(inWrite), "conpty-in"),
		outFile: os.NewFile(uintptr(outRead), "conpty-out"),
		cancel:  cancel,
		doneCh:  make(chan struct{}),
	}

	go func() {
		<-ctx.Done()
		_ = tp.Close()
	}()

	go func() {
		defer close(tp.doneCh)
		buf := make([]byte, 4096)
		for {
			n, readErr := tp.outFile.Read(buf)
			if n > 0 && onData != nil {
				chunk := make([]byte, n)
				copy(chunk, buf[:n])
				onData(chunk)
			}
			if readErr != nil {
				break
			}
		}
		_, _ = windows.WaitForSingleObject(tp.proc, 2000)
		_ = tp.Close()
		if onExit != nil {
			reason := "session closed"
			if ctx.Err() != nil {
				reason = "closed"
			}
			onExit(reason)
		}
	}()

	return tp, nil
}

func startPipeCommand(parentCtx context.Context, bin string, args []string, workDir string, onData func([]byte), onExit func(string)) (*TerminalProcess, error) {
	ctx, cancel := context.WithCancel(parentCtx)
	cmd := exec.CommandContext(ctx, bin, args...)
	configureCommandProcess(cmd)
	if strings.TrimSpace(workDir) != "" {
		cmd.Dir = workDir
	}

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
		usePTY: false,
		cmd:    cmd,
		stdin:  stdinPipe,
		cancel: cancel,
		doneCh: make(chan struct{}),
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
		defer close(tp.doneCh)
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
	return t.usePTY
}

func (t *TerminalProcess) Write(data []byte) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed {
		return syscall.EINVAL
	}
	if t.usePTY && t.inFile != nil {
		_, err := t.inFile.Write(data)
		return err
	}
	if t.stdin != nil {
		_, err := t.stdin.Write(data)
		return err
	}
	return nil
}

func (t *TerminalProcess) Resize(cols int, rows int) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed || !t.usePTY || t.hpc == 0 {
		return nil
	}
	if cols <= 0 {
		cols = 80
	}
	if rows <= 0 {
		rows = 24
	}
	return windows.ResizePseudoConsole(t.hpc, windows.Coord{X: int16(cols), Y: int16(rows)})
}

func (t *TerminalProcess) Close() error {
	t.mu.Lock()
	if t.closed {
		t.mu.Unlock()
		return nil
	}
	t.closed = true
	cancel := t.cancel
	usePTY := t.usePTY
	hpc := t.hpc
	proc := t.proc
	thread := t.thread
	inFile := t.inFile
	outFile := t.outFile
	stdin := t.stdin
	t.hpc = 0
	t.proc = 0
	t.thread = 0
	t.inFile = nil
	t.outFile = nil
	t.stdin = nil
	t.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if usePTY {
		if inFile != nil {
			_ = inFile.Close()
		}
		if hpc != 0 {
			windows.ClosePseudoConsole(hpc)
		}
		if proc != 0 {
			_ = windows.TerminateProcess(proc, 0)
			_ = windows.CloseHandle(proc)
		}
		if thread != 0 {
			_ = windows.CloseHandle(thread)
		}
		if outFile != nil {
			_ = outFile.Close()
		}
	} else if stdin != nil {
		_ = stdin.Close()
	}
	return nil
}
