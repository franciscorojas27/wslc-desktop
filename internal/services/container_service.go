package services

import (
	"context"
	"errors"
	"strings"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type ContainerService struct {
	wslc *platform.WSLCClient
}

func NewContainerService(wslc *platform.WSLCClient) *ContainerService {
	return &ContainerService{wslc: wslc}
}

func (s *ContainerService) List(ctx context.Context) ([]domain.Container, error) {
	return s.wslc.ListContainers(ctx)
}

func (s *ContainerService) Inspect(ctx context.Context, id string) (domain.ContainerInspect, error) {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ContainerInspect{}, domain.ErrNotFound
	}
	return s.wslc.InspectContainer(ctx, target)
}

func (s *ContainerService) Run(ctx context.Context, req domain.RunContainerRequest) (string, error) {
	if strings.TrimSpace(req.Image) == "" {
		return "", domain.ErrNotFound
	}
	return s.wslc.RunContainer(ctx, req)
}

func (s *ContainerService) Start(ctx context.Context, id string) error {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.StartContainer(ctx, target)
}

func (s *ContainerService) Stop(ctx context.Context, id string) error {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.StopContainer(ctx, target)
}

func (s *ContainerService) StartAllStopped(ctx context.Context) (int, error) {
	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return 0, err
	}
	started := 0
	var errs []error
	for _, c := range containers {
		if c.State == "running" {
			continue
		}
		if startErr := s.wslc.StartContainer(ctx, c.ID); startErr != nil {
			errs = append(errs, startErr)
			continue
		}
		started++
	}
	return started, errors.Join(errs...)
}

func (s *ContainerService) StopAllRunning(ctx context.Context) (int, error) {
	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return 0, err
	}
	stopped := 0
	var errs []error
	for _, c := range containers {
		if c.State != "running" {
			continue
		}
		if stopErr := s.wslc.StopContainer(ctx, c.ID); stopErr != nil {
			errs = append(errs, stopErr)
			continue
		}
		stopped++
	}
	return stopped, errors.Join(errs...)
}

func (s *ContainerService) Restart(ctx context.Context, id string) error {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RestartContainer(ctx, target)
}

func (s *ContainerService) Remove(ctx context.Context, id string, force bool) error {
	target := strings.TrimSpace(id)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RemoveContainer(ctx, target, force)
}
