package services

import (
	"context"

	"github.com/google/uuid"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type PruneService struct {
	wslc *platform.WSLCClient
}

func NewPruneService(wslc *platform.WSLCClient) *PruneService {
	return &PruneService{wslc: wslc}
}

func (s *PruneService) PruneAll(ctx context.Context) (domain.PruneSummary, error) {
	return s.PruneAllWithOptions(ctx, true)
}

func (s *PruneService) PruneAllWithOptions(ctx context.Context, includeVolumes bool) (domain.PruneSummary, error) {
	summary := domain.PruneSummary{
		OperationID: uuid.NewString(),
		Errors:      []string{},
	}

	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return summary, err
	}
	for _, c := range containers {
		if c.State == "running" {
			continue
		}
		if rmErr := s.wslc.RemoveContainer(ctx, c.ID, false); rmErr != nil {
			summary.Errors = append(summary.Errors, c.Name+": "+rmErr.Error())
			continue
		}
		summary.RemovedContainers++
	}

	images, err := s.wslc.ListImages(ctx)
	if err == nil {
		for _, img := range images {
			if img.InUse {
				continue
			}
			if rmErr := s.wslc.RemoveImage(ctx, img.ID, false); rmErr != nil {
				summary.Errors = append(summary.Errors, img.Reference+": "+rmErr.Error())
				continue
			}
			summary.RemovedImages++
		}
	}

	if includeVolumes {
		volumesBefore, volErr := s.wslc.ListVolumes(ctx)
		if volErr == nil {
			if pruneErr := s.wslc.PruneVolumes(ctx); pruneErr != nil {
				summary.Errors = append(summary.Errors, "volumes: "+pruneErr.Error())
			} else if volumesAfter, afterErr := s.wslc.ListVolumes(ctx); afterErr == nil {
				diff := len(volumesBefore) - len(volumesAfter)
				if diff > 0 {
					summary.RemovedVolumes = diff
				}
			}
		}
	}

	return summary, nil
}
