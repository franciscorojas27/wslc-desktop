package platform

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"wslc-desktop/internal/domain"
)

type RegistryStore struct {
	mu       sync.RWMutex
	filePath string
}

func NewRegistryStore(filePath string) *RegistryStore {
	return &RegistryStore{filePath: filePath}
}

func NormalizeRegistryServer(server string) string {
	s := strings.ToLower(strings.TrimSpace(server))
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	s = strings.TrimRight(s, "/")
	if s == "" || s == "index.docker.io" || s == "registry-1.docker.io" || s == "hub.docker.com" {
		return "docker.io"
	}
	return s
}

func (s *RegistryStore) List() ([]domain.RegistryProfile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	list, err := s.readLocked()
	if err != nil {
		return nil, err
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].Active != list[j].Active {
			return list[i].Active
		}
		return list[i].Server < list[j].Server
	})
	return list, nil
}

func (s *RegistryStore) UpsertActive(server string, username string) (domain.RegistryProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	norm := NormalizeRegistryServer(server)
	list, err := s.readLocked()
	if err != nil {
		return domain.RegistryProfile{}, err
	}

	now := time.Now().UTC().Format(time.RFC3339)
	for i := range list {
		if NormalizeRegistryServer(list[i].Server) == norm {
			list[i].Username = strings.TrimSpace(username)
			list[i].Active = true
			list[i].UpdatedAt = now
			if err := s.writeLocked(list); err != nil {
				return domain.RegistryProfile{}, err
			}
			return list[i], nil
		}
	}

	name := norm
	if norm == "docker.io" {
		name = "Docker Hub"
	}
	profile := domain.RegistryProfile{
		ID:        uuid.NewString(),
		Name:      name,
		Server:    norm,
		Username:  strings.TrimSpace(username),
		Active:    true,
		UpdatedAt: now,
	}
	list = append(list, profile)
	if err := s.writeLocked(list); err != nil {
		return domain.RegistryProfile{}, err
	}
	return profile, nil
}

func (s *RegistryStore) MarkInactive(server string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	norm := NormalizeRegistryServer(server)
	list, err := s.readLocked()
	if err != nil {
		return err
	}
	changed := false
	now := time.Now().UTC().Format(time.RFC3339)
	for i := range list {
		if NormalizeRegistryServer(list[i].Server) == norm {
			list[i].Active = false
			list[i].UpdatedAt = now
			changed = true
		}
	}
	if !changed {
		return nil
	}
	return s.writeLocked(list)
}

func (s *RegistryStore) Remove(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	list, err := s.readLocked()
	if err != nil {
		return err
	}
	filtered := make([]domain.RegistryProfile, 0, len(list))
	found := false
	for _, p := range list {
		if p.ID == id {
			found = true
			continue
		}
		filtered = append(filtered, p)
	}
	if !found {
		return domain.ErrNotFound
	}
	return s.writeLocked(filtered)
}

func (s *RegistryStore) readLocked() ([]domain.RegistryProfile, error) {
	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []domain.RegistryProfile{}, nil
		}
		return nil, err
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		return []domain.RegistryProfile{}, nil
	}
	var list []domain.RegistryProfile
	if err := json.Unmarshal(raw, &list); err != nil {
		return nil, err
	}
	return list, nil
}

func (s *RegistryStore) writeLocked(list []domain.RegistryProfile) error {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := s.filePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.filePath)
}
