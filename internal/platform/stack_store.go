package platform

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"wslc-desktop/internal/domain"
)

type StackStore struct {
	mu       sync.RWMutex
	filePath string
}

func NewStackStore(filePath string) *StackStore {
	return &StackStore{filePath: filePath}
}

func (s *StackStore) List() ([]domain.StackRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.readLocked()
}

func (s *StackStore) Add(record domain.StackRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	records, err := s.readLocked()
	if err != nil {
		return err
	}
	normDir := strings.ToLower(filepath.Clean(record.Directory))
	for _, existing := range records {
		if strings.ToLower(filepath.Clean(existing.Directory)) == normDir {
			return domain.ErrAlreadyExists
		}
	}
	records = append(records, record)
	return s.writeLocked(records)
}

func (s *StackStore) Remove(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	records, err := s.readLocked()
	if err != nil {
		return err
	}
	filtered := make([]domain.StackRecord, 0, len(records))
	found := false
	for _, rec := range records {
		if rec.ID == id {
			found = true
			continue
		}
		filtered = append(filtered, rec)
	}
	if !found {
		return domain.ErrNotFound
	}
	return s.writeLocked(filtered)
}

func (s *StackStore) Get(id string) (domain.StackRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	records, err := s.readLocked()
	if err != nil {
		return domain.StackRecord{}, err
	}
	for _, rec := range records {
		if rec.ID == id {
			return rec, nil
		}
	}
	return domain.StackRecord{}, domain.ErrNotFound
}

func (s *StackStore) readLocked() ([]domain.StackRecord, error) {
	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []domain.StackRecord{}, nil
		}
		return nil, err
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		return []domain.StackRecord{}, nil
	}
	var records []domain.StackRecord
	if err := json.Unmarshal(raw, &records); err != nil {
		return nil, err
	}
	return records, nil
}

func (s *StackStore) writeLocked(records []domain.StackRecord) error {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(records, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := s.filePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.filePath)
}
