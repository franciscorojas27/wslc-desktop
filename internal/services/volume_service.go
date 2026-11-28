package services

import (
	"context"
	"strings"

	"wslc-hub/internal/domain"
	"wslc-hub/internal/platform"
)

type VolumeService struct {
	wslc *platform.WSLCClient
}

func NewVolumeService(wslc *platform.WSLCClient) *VolumeService {
	return &VolumeService{wslc: wslc}
}

func (s *VolumeService) List(ctx context.Context) ([]domain.Volume, error) {
	return s.wslc.ListVolumes(ctx)
}

func (s *VolumeService) Remove(ctx context.Context, name string, force bool) error {
	target := strings.TrimSpace(name)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RemoveVolume(ctx, target, force)
}
