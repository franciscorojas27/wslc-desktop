package services

import (
	"context"
	"strings"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type NetworkService struct {
	wslc *platform.WSLCClient
}

func NewNetworkService(wslc *platform.WSLCClient) *NetworkService {
	return &NetworkService{wslc: wslc}
}

func (s *NetworkService) List(ctx context.Context) ([]domain.Network, error) {
	return s.wslc.ListNetworks(ctx)
}

func (s *NetworkService) Inspect(ctx context.Context, name string) (domain.NetworkInspect, error) {
	target := strings.TrimSpace(name)
	if target == "" {
		return domain.NetworkInspect{}, domain.ErrNotFound
	}
	return s.wslc.InspectNetwork(ctx, target)
}

func (s *NetworkService) Create(ctx context.Context, req domain.CreateNetworkRequest) error {
	if strings.TrimSpace(req.Name) == "" {
		return domain.ErrInvalidStack
	}
	return s.wslc.CreateNetwork(ctx, req)
}

func (s *NetworkService) Remove(ctx context.Context, name string, force bool) error {
	target := strings.TrimSpace(name)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RemoveNetwork(ctx, target, force)
}

func (s *NetworkService) Connect(ctx context.Context, network string, container string) error {
	if strings.TrimSpace(network) == "" || strings.TrimSpace(container) == "" {
		return domain.ErrNotFound
	}
	return s.wslc.ConnectNetwork(ctx, network, container)
}

func (s *NetworkService) Disconnect(ctx context.Context, network string, container string) error {
	if strings.TrimSpace(network) == "" || strings.TrimSpace(container) == "" {
		return domain.ErrNotFound
	}
	return s.wslc.DisconnectNetwork(ctx, network, container)
}

func (s *NetworkService) Prune(ctx context.Context) error {
	return s.wslc.PruneNetworks(ctx)
}
