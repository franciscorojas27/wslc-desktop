package services

import (
	"bytes"
	"context"
	"strings"
	"sync"

	"github.com/google/uuid"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

const maxTerminalReplayBytes = 64 * 1024

type managedTerminal struct {
	proc   *platform.TerminalProcess
	mu     sync.Mutex
	buffer bytes.Buffer
}

func (m *managedTerminal) appendOutput(data []byte) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.buffer.Write(data)
	if m.buffer.Len() > maxTerminalReplayBytes {
		excess := m.buffer.Len() - maxTerminalReplayBytes
		m.buffer.Next(excess)
	}
}

func (m *managedTerminal) snapshot() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.buffer.String()
}

type TerminalService struct {
	runner  *platform.CommandRunner
	emitter EventEmitter

	mu       sync.Mutex
	sessions map[string]*managedTerminal
}

func NewTerminalService(runner *platform.CommandRunner, emitter EventEmitter) *TerminalService {
	return &TerminalService{
		runner:   runner,
		emitter:  emitter,
		sessions: make(map[string]*managedTerminal),
	}
}

func (s *TerminalService) Start(containerID string, containerName string, defaultShell string, cols int, rows int) (domain.TerminalSession, error) {
	target := strings.TrimSpace(containerID)
	if target == "" {
		return domain.TerminalSession{}, domain.ErrNotFound
	}

	sessionID := uuid.NewString()
	entry := &managedTerminal{}

	proc, err := platform.StartContainerTerminal(
		context.Background(),
		s.runner,
		target,
		defaultShell,
		cols,
		rows,
		func(data []byte) {
			if len(data) == 0 {
				return
			}
			entry.appendOutput(data)
			if s.emitter != nil {
				s.emitter.Emit("hub:terminal:data", domain.TerminalOutputEvent{
					SessionID: sessionID,
					Data:      string(data),
				})
			}
		},
		func(reason string) {
			s.mu.Lock()
			delete(s.sessions, sessionID)
			s.mu.Unlock()
			if s.emitter != nil {
				s.emitter.Emit("hub:terminal:closed", domain.TerminalClosedEvent{
					SessionID: sessionID,
					Reason:    reason,
				})
			}
		},
	)
	if err != nil {
		return domain.TerminalSession{}, err
	}

	entry.proc = proc
	s.mu.Lock()
	s.sessions[sessionID] = entry
	s.mu.Unlock()

	name := strings.TrimSpace(containerName)
	if name == "" {
		name = target
	}
	return domain.TerminalSession{
		SessionID:     sessionID,
		Kind:          "exec",
		Title:         "exec: " + name,
		ContainerID:   target,
		ContainerName: name,
		UsePTY:        proc.UsePTY(),
	}, nil
}

func (s *TerminalService) StartLocalShell(cols int, rows int) (domain.TerminalSession, error) {
	sessionID := uuid.NewString()
	entry := &managedTerminal{}

	proc, err := platform.StartLocalShell(
		context.Background(),
		s.runner,
		cols,
		rows,
		func(data []byte) {
			if len(data) == 0 {
				return
			}
			entry.appendOutput(data)
			if s.emitter != nil {
				s.emitter.Emit("hub:terminal:data", domain.TerminalOutputEvent{
					SessionID: sessionID,
					Data:      string(data),
				})
			}
		},
		func(reason string) {
			s.mu.Lock()
			delete(s.sessions, sessionID)
			s.mu.Unlock()
			if s.emitter != nil {
				s.emitter.Emit("hub:terminal:closed", domain.TerminalClosedEvent{
					SessionID: sessionID,
					Reason:    reason,
				})
			}
		},
	)
	if err != nil {
		return domain.TerminalSession{}, err
	}

	entry.proc = proc
	s.mu.Lock()
	s.sessions[sessionID] = entry
	s.mu.Unlock()

	return domain.TerminalSession{
		SessionID: sessionID,
		Kind:      "shell",
		Title:     "Shell",
		UsePTY:    proc.UsePTY(),
	}, nil
}

func (s *TerminalService) ReadBuffer(sessionID string) string {
	s.mu.Lock()
	entry := s.sessions[strings.TrimSpace(sessionID)]
	s.mu.Unlock()
	if entry == nil {
		return ""
	}
	return entry.snapshot()
}

func (s *TerminalService) Write(sessionID string, data string) error {
	s.mu.Lock()
	entry := s.sessions[strings.TrimSpace(sessionID)]
	s.mu.Unlock()
	if entry == nil || entry.proc == nil {
		return domain.ErrNotFound
	}
	return entry.proc.Write([]byte(data))
}

func (s *TerminalService) Resize(sessionID string, cols int, rows int) error {
	s.mu.Lock()
	entry := s.sessions[strings.TrimSpace(sessionID)]
	s.mu.Unlock()
	if entry == nil || entry.proc == nil {
		return nil
	}
	return entry.proc.Resize(cols, rows)
}

func (s *TerminalService) Close(sessionID string) {
	key := strings.TrimSpace(sessionID)
	s.mu.Lock()
	entry := s.sessions[key]
	delete(s.sessions, key)
	s.mu.Unlock()
	if entry != nil && entry.proc != nil {
		_ = entry.proc.Close()
	}
}

func (s *TerminalService) CloseAll() {
	s.mu.Lock()
	entries := make([]*managedTerminal, 0, len(s.sessions))
	for id, e := range s.sessions {
		entries = append(entries, e)
		delete(s.sessions, id)
	}
	s.mu.Unlock()
	for _, e := range entries {
		if e.proc != nil {
			_ = e.proc.Close()
		}
	}
}
