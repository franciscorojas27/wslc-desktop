package services

import (
	"context"
	"strings"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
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

func (s *VolumeService) Create(ctx context.Context, req domain.CreateVolumeRequest) error {
	return s.wslc.CreateVolume(ctx, req)
}

func (s *VolumeService) Remove(ctx context.Context, name string, force bool) error {
	target := strings.TrimSpace(name)
	if target == "" {
		return domain.ErrNotFound
	}
	return s.wslc.RemoveVolume(ctx, target, force)
}

func (s *VolumeService) Inspect(ctx context.Context, name string) (domain.VolumeInspect, error) {
	target := strings.TrimSpace(name)
	if target == "" {
		return domain.VolumeInspect{}, domain.ErrNotFound
	}
	detail, err := s.wslc.InspectVolume(ctx, target)
	if err != nil {
		return domain.VolumeInspect{}, err
	}
	if vols, listErr := s.wslc.ListVolumes(ctx); listErr == nil {
		for _, v := range vols {
			if v.Name == detail.Name && detail.Size == "" {
				detail.Size = v.Size
				if detail.Mountpoint == "" {
					detail.Mountpoint = v.Mountpoint
				}
				break
			}
		}
	}
	attached := make([]string, 0)
	if containers, cErr := s.wslc.ListContainers(ctx); cErr == nil {
		for _, c := range containers {
			insp, iErr := s.wslc.InspectContainer(ctx, c.ID)
			if iErr != nil {
				continue
			}
			for _, m := range insp.Mounts {
				if m.Name == detail.Name || (detail.Mountpoint != "" && m.Source == detail.Mountpoint) {
					label := c.Name
					if label == "" {
						label = c.ShortID
					}
					attached = append(attached, label)
					break
				}
			}
		}
	}
	detail.Containers = attached
	return detail, nil
}
