package services

import (
	"context"
	"regexp"
	"strconv"
	"strings"
	"sync"

	"github.com/google/uuid"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

var pullPercentRe = regexp.MustCompile(`(\d{1,3})(?:\.\d+)?%`)

type ImageService struct {
	wslc     *platform.WSLCClient
	registry *platform.RegistryClient
	store    *platform.RegistryStore
	emitter  EventEmitter

	mu             sync.Mutex
	activeTransfer map[string]context.CancelFunc
	hubTokens      map[string]string
}

func NewImageService(wslc *platform.WSLCClient, registry *platform.RegistryClient, store *platform.RegistryStore, emitter EventEmitter) *ImageService {
	return &ImageService{
		wslc:           wslc,
		registry:       registry,
		store:          store,
		emitter:        emitter,
		activeTransfer: make(map[string]context.CancelFunc),
		hubTokens:      make(map[string]string),
	}
}

func (s *ImageService) List(ctx context.Context) ([]domain.Image, error) {
	return s.wslc.ListImages(ctx)
}

func (s *ImageService) Inspect(ctx context.Context, id string) (domain.ImageInspect, error) {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ImageInspect{}, domain.ErrNotFound
	}
	return s.wslc.InspectImage(ctx, target)
}

func (s *ImageService) Remove(ctx context.Context, id string, force bool) error {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RemoveImage(ctx, target, force)
}

func (s *ImageService) Tag(ctx context.Context, source string, target string) error {
	if strings.TrimSpace(source) == "" || strings.TrimSpace(target) == "" {
		return domain.ErrNotFound
	}
	return s.wslc.TagImage(ctx, source, target)
}

func (s *ImageService) ListRegistries() ([]domain.RegistryProfile, error) {
	return s.store.List()
}

func (s *ImageService) RemoveRegistry(id string) error {
	return s.store.Remove(strings.TrimSpace(id))
}

func (s *ImageService) Login(ctx context.Context, req domain.RegistryLoginRequest) (domain.RegistryProfile, error) {
	if strings.TrimSpace(req.Username) == "" || req.Password == "" {
		return domain.RegistryProfile{}, domain.ErrInvalidStack
	}
	if err := s.wslc.LoginRegistry(ctx, req); err != nil {
		return domain.RegistryProfile{}, err
	}

	normServer := platform.NormalizeRegistryServer(req.Server)
	if normServer == "docker.io" {
		if token, authErr := s.registry.AuthenticateDockerHub(ctx, req.Username, req.Password); authErr == nil && token != "" {
			s.mu.Lock()
			s.hubTokens[strings.ToLower(strings.TrimSpace(req.Username))] = token
			s.mu.Unlock()
		}
	}

	return s.store.UpsertActive(normServer, req.Username)
}

func (s *ImageService) Logout(ctx context.Context, server string) error {
	normServer := platform.NormalizeRegistryServer(server)
	if err := s.wslc.LogoutRegistry(ctx, normServer); err != nil {
		return err
	}
	if normServer == "docker.io" {
		s.mu.Lock()
		s.hubTokens = make(map[string]string)
		s.mu.Unlock()
	}
	return s.store.MarkInactive(normServer)
}

func (s *ImageService) activeDockerHubSession() (string, string) {
	profiles, err := s.store.List()
	if err != nil {
		return "", ""
	}
	for _, p := range profiles {
		if p.Active && platform.NormalizeRegistryServer(p.Server) == "docker.io" && p.Username != "" {
			s.mu.Lock()
			token := s.hubTokens[strings.ToLower(strings.TrimSpace(p.Username))]
			s.mu.Unlock()
			return p.Username, token
		}
	}
	return "", ""
}

func (s *ImageService) ListMyRepositories(ctx context.Context) ([]domain.RegistryUserRepo, error) {
	username, token := s.activeDockerHubSession()
	if username == "" {
		return []domain.RegistryUserRepo{}, nil
	}
	return s.registry.ListUserRepositories(ctx, username, token)
}

func (s *ImageService) GetRepositoryDetail(ctx context.Context, fullName string) (domain.RegistryRepoDetail, error) {
	_, token := s.activeDockerHubSession()
	return s.registry.GetRepositoryDetail(ctx, fullName, token)
}

func (s *ImageService) ListRepositoryTags(ctx context.Context, fullName string, page int, filter string) (domain.RegistryTagPage, error) {
	_, token := s.activeDockerHubSession()
	return s.registry.ListRepositoryTags(ctx, fullName, page, filter, token)
}

func (s *ImageService) SearchRegistry(ctx context.Context, query string) ([]domain.RegistrySearchResult, error) {
	return s.registry.SearchDockerHub(ctx, query)
}

func (s *ImageService) Pull(image string) (string, error) {
	return s.startTransfer("pull", image, func(ctx context.Context, ref string, onLine func(string, string)) error {
		return s.wslc.PullImageStream(ctx, ref, onLine)
	})
}

func (s *ImageService) Push(image string) (string, error) {
	return s.startTransfer("push", image, func(ctx context.Context, ref string, onLine func(string, string)) error {
		return s.wslc.PushImageStream(ctx, ref, onLine)
	})
}

func (s *ImageService) startTransfer(action string, image string, fn func(context.Context, string, func(string, string)) error) (string, error) {
	ref := strings.TrimSpace(image)
	if ref == "" {
		return "", domain.ErrNotFound
	}

	sessionID := uuid.NewString()
	transferCtx, cancel := context.WithCancel(context.Background())

	s.mu.Lock()
	s.activeTransfer[sessionID] = cancel
	s.mu.Unlock()

	s.emitTransfer(domain.PullProgressEvent{
		SessionID: sessionID,
		Image:     ref,
		Action:    action,
		Percent:   0,
		Detail:    "Starting " + action + "...",
		Status:    "running",
	})

	go func() {
		defer func() {
			cancel()
			s.mu.Lock()
			delete(s.activeTransfer, sessionID)
			s.mu.Unlock()
		}()

		lastPct := 0
		err := fn(transferCtx, ref, func(_ string, line string) {
			trimmed := strings.TrimSpace(line)
			if trimmed == "" {
				return
			}
			if m := pullPercentRe.FindStringSubmatch(trimmed); len(m) >= 2 {
				if val, convErr := strconv.Atoi(m[1]); convErr == nil {
					if val > 100 {
						val = 100
					}
					if val > lastPct {
						lastPct = val
					}
				}
			}
			s.emitTransfer(domain.PullProgressEvent{
				SessionID: sessionID,
				Image:     ref,
				Action:    action,
				Percent:   lastPct,
				Detail:    trimmed,
				Status:    "running",
			})
		})

		if err != nil {
			s.emitTransfer(domain.PullProgressEvent{
				SessionID: sessionID,
				Image:     ref,
				Action:    action,
				Percent:   lastPct,
				Detail:    err.Error(),
				Status:    "error",
				Done:      true,
				Error:     err.Error(),
			})
			return
		}

		s.emitTransfer(domain.PullProgressEvent{
			SessionID: sessionID,
			Image:     ref,
			Action:    action,
			Percent:   100,
			Detail:    "Completed " + action + " for " + ref,
			Status:    "done",
			Done:      true,
		})
	}()

	return sessionID, nil
}

func (s *ImageService) CancelAllPulls() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, cancel := range s.activeTransfer {
		cancel()
		delete(s.activeTransfer, id)
	}
}

func (s *ImageService) emitTransfer(ev domain.PullProgressEvent) {
	if s.emitter != nil {
		s.emitter.Emit("hub:pull", ev)
	}
}
