package services

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type StackService struct {
	store   *platform.StackStore
	wslc    *platform.WSLCClient
	compose *platform.ComposeClient
	runner  *platform.CommandRunner
	emitter EventEmitter
}

func NewStackService(store *platform.StackStore, wslc *platform.WSLCClient, compose *platform.ComposeClient, runner *platform.CommandRunner, emitter EventEmitter) *StackService {
	return &StackService{
		store:   store,
		wslc:    wslc,
		compose: compose,
		runner:  runner,
		emitter: emitter,
	}
}

func (s *StackService) Register(dir string) (domain.StackRecord, error) {
	spec, err := config.ParseComposeProject(dir)
	if err != nil {
		return domain.StackRecord{}, fmt.Errorf("%w: %v", domain.ErrInvalidStack, err)
	}
	record := domain.StackRecord{
		ID:          uuid.NewString(),
		Name:        spec.ProjectName,
		ProjectName: spec.ProjectName,
		Directory:   spec.Directory,
		ComposeFile: spec.ComposeFile,
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
	}
	if err := s.store.Add(record); err != nil {
		return domain.StackRecord{}, err
	}
	return record, nil
}

func (s *StackService) Unregister(id string) error {
	return s.store.Remove(strings.TrimSpace(id))
}

func (s *StackService) OpenInVSCode(id string) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	bin, err := s.runner.ResolveVSCode()
	if err != nil {
		return fmt.Errorf("VS Code CLI ('code') was not found in PATH")
	}
	return s.runner.StartDetached(bin, rec.Directory, rec.Directory)
}

func (s *StackService) ReadEnvFile(id string) (domain.StackEnvFile, error) {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return domain.StackEnvFile{}, err
	}
	envPath := filepath.Join(rec.Directory, ".env")
	raw, readErr := os.ReadFile(envPath)
	if readErr != nil {
		if errors.Is(readErr, os.ErrNotExist) {
			return domain.StackEnvFile{
				StackID: rec.ID,
				Path:    envPath,
				Content: "",
				Exists:  false,
			}, nil
		}
		return domain.StackEnvFile{}, readErr
	}
	return domain.StackEnvFile{
		StackID: rec.ID,
		Path:    envPath,
		Content: string(raw),
		Exists:  true,
	}, nil
}

func (s *StackService) SaveEnvFile(ctx context.Context, id string, content string, recreate bool) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	envPath := filepath.Join(rec.Directory, ".env")
	if err := os.WriteFile(envPath, []byte(content), 0o644); err != nil {
		return err
	}
	if recreate {
		return s.Up(ctx, rec.ID, false)
	}
	return nil
}

func (s *StackService) ReadComposeFile(id string) (domain.StackEnvFile, error) {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return domain.StackEnvFile{}, err
	}
	composePath := strings.TrimSpace(rec.ComposeFile)
	if composePath == "" {
		composePath = filepath.Join(rec.Directory, "docker-compose.yml")
	} else if !filepath.IsAbs(composePath) {
		composePath = filepath.Join(rec.Directory, composePath)
	}
	raw, err := os.ReadFile(composePath)
	if err != nil {
		return domain.StackEnvFile{}, err
	}
	return domain.StackEnvFile{
		StackID: rec.ID,
		Path:    composePath,
		Content: string(raw),
		Exists:  true,
	}, nil
}

func (s *StackService) SaveComposeFile(ctx context.Context, id string, content string, applyUp bool) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	composePath := strings.TrimSpace(rec.ComposeFile)
	if composePath == "" {
		composePath = filepath.Join(rec.Directory, "docker-compose.yml")
	} else if !filepath.IsAbs(composePath) {
		composePath = filepath.Join(rec.Directory, composePath)
	}
	if err := os.WriteFile(composePath, []byte(content), 0o644); err != nil {
		return err
	}
	if applyUp {
		return s.Up(ctx, rec.ID, false)
	}
	return nil
}

func (s *StackService) List(ctx context.Context) ([]domain.Stack, error) {
	records, err := s.store.List()
	if err != nil {
		return nil, err
	}

	containers, _ := s.wslc.ListContainers(ctx)
	byName := make(map[string]domain.Container, len(containers))
	byProjectService := make(map[string]domain.Container, len(containers))
	for _, c := range containers {
		if c.Name != "" {
			byName[c.Name] = c
		}
		if c.ComposeProject != "" && c.ComposeService != "" {
			byProjectService[c.ComposeProject+":"+c.ComposeService] = c
		}
	}

	stacks := make([]domain.Stack, 0, len(records))
	registeredProjects := make(map[string]bool, len(records))
	for _, rec := range records {
		registeredProjects[strings.ToLower(strings.TrimSpace(rec.ProjectName))] = true
		stack := domain.Stack{
			ID:          rec.ID,
			Name:        rec.Name,
			ProjectName: rec.ProjectName,
			Directory:   rec.Directory,
			ComposeFile: rec.ComposeFile,
			Discovered:  false,
			Services:    []domain.StackService{},
			CreatedAt:   rec.CreatedAt,
		}

		spec, parseErr := config.ParseComposeProject(rec.Directory)
		if parseErr == nil {
			for _, svcSpec := range spec.Services {
				svc := domain.StackService{
					Name:          svcSpec.Name,
					ContainerName: svcSpec.ContainerName,
					Image:         svcSpec.Image,
					State:         "not created",
					Status:        "Not created",
					Ports:         []domain.PortMapping{},
				}
				if c, ok := byName[svcSpec.ContainerName]; ok {
					applyContainerToStackService(&svc, c)
				} else if c, ok := byProjectService[rec.ProjectName+":"+svcSpec.Name]; ok {
					applyContainerToStackService(&svc, c)
				}
				if svc.State == "running" {
					stack.RunningCount++
				}
				stack.Services = append(stack.Services, svc)
			}
		}

		stack.TotalCount = len(stack.Services)
		stack.Status = resolveStackStatus(stack.RunningCount, stack.TotalCount)
		stacks = append(stacks, stack)
	}

	discoveredGroups := make(map[string][]domain.Container)
	for _, c := range containers {
		proj := strings.TrimSpace(c.ComposeProject)
		if proj == "" {
			continue
		}
		if registeredProjects[strings.ToLower(proj)] {
			continue
		}
		discoveredGroups[proj] = append(discoveredGroups[proj], c)
	}

	for proj, group := range discoveredGroups {
		sort.Slice(group, func(i, j int) bool {
			return strings.ToLower(group[i].ComposeService) < strings.ToLower(group[j].ComposeService)
		})
		stack := domain.Stack{
			ID:          uuid.NewSHA1(uuid.NameSpaceOID, []byte("wslc-desktop:discovered:"+proj)).String(),
			Name:        proj,
			ProjectName: proj,
			Discovered:  true,
			Services:    make([]domain.StackService, 0, len(group)),
		}
		for _, c := range group {
			svcName := c.ComposeService
			if svcName == "" {
				svcName = c.Name
			}
			svc := domain.StackService{
				Name:          svcName,
				ContainerName: c.Name,
				Image:         c.Image,
				State:         c.State,
				Status:        c.Status,
				ContainerID:   c.ID,
				Ports:         c.Ports,
			}
			if svc.State == "running" {
				stack.RunningCount++
			}
			stack.Services = append(stack.Services, svc)
		}
		stack.TotalCount = len(stack.Services)
		stack.Status = resolveStackStatus(stack.RunningCount, stack.TotalCount)
		stacks = append(stacks, stack)
	}

	sort.Slice(stacks, func(i, j int) bool {
		return strings.ToLower(stacks[i].Name) < strings.ToLower(stacks[j].Name)
	})
	return stacks, nil
}

func resolveStackStatus(running int, total int) string {
	switch {
	case total == 0:
		return "empty"
	case running == total:
		return "running"
	case running > 0:
		return "partial"
	default:
		return "stopped"
	}
}

func (s *StackService) StartProjectContainers(ctx context.Context, projectName string) error {
	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, c := range containers {
		if !strings.EqualFold(c.ComposeProject, strings.TrimSpace(projectName)) {
			continue
		}
		if c.State == "running" {
			continue
		}
		if startErr := s.wslc.StartContainer(ctx, c.ID); startErr != nil {
			errs = append(errs, startErr)
		}
	}
	return errors.Join(errs...)
}

func (s *StackService) StopProjectContainers(ctx context.Context, projectName string) error {
	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, c := range containers {
		if !strings.EqualFold(c.ComposeProject, strings.TrimSpace(projectName)) {
			continue
		}
		if c.State != "running" {
			continue
		}
		if stopErr := s.wslc.StopContainer(ctx, c.ID); stopErr != nil {
			errs = append(errs, stopErr)
		}
	}
	return errors.Join(errs...)
}

func (s *StackService) RestartProjectContainers(ctx context.Context, projectName string) error {
	containers, err := s.wslc.ListContainers(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, c := range containers {
		if !strings.EqualFold(c.ComposeProject, strings.TrimSpace(projectName)) {
			continue
		}
		if restartErr := s.wslc.RestartContainer(ctx, c.ID); restartErr != nil {
			errs = append(errs, restartErr)
		}
	}
	return errors.Join(errs...)
}

func applyContainerToStackService(svc *domain.StackService, c domain.Container) {
	svc.ContainerID = c.ID
	svc.ContainerName = c.Name
	if c.Image != "" {
		svc.Image = c.Image
	}
	svc.State = c.State
	svc.Status = c.Status
	svc.Ports = c.Ports
}

func (s *StackService) Up(ctx context.Context, id string, rebuild bool) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	action := "up"
	if rebuild {
		action = "rebuild"
	}
	return s.runStackOperation(ctx, rec, action, func(onLine func(string, string)) error {
		return s.compose.Up(ctx, rec.Directory, rec.ComposeFile, rebuild, onLine)
	})
}

func (s *StackService) Down(ctx context.Context, id string) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	return s.runStackOperation(ctx, rec, "down", func(onLine func(string, string)) error {
		return s.compose.Down(ctx, rec.Directory, rec.ComposeFile, onLine)
	})
}

func (s *StackService) Restart(ctx context.Context, id string) error {
	rec, err := s.store.Get(strings.TrimSpace(id))
	if err != nil {
		return err
	}
	return s.runStackOperation(ctx, rec, "restart", func(onLine func(string, string)) error {
		return s.compose.Restart(ctx, rec.Directory, rec.ComposeFile, onLine)
	})
}

func (s *StackService) runStackOperation(ctx context.Context, rec domain.StackRecord, action string, fn func(onLine func(string, string)) error) error {
	opID := uuid.NewString()
	s.emitOperation(opID, rec.Name, action, "running", fmt.Sprintf("Running %s for stack %s", action, rec.Name))

	err := fn(func(_ string, line string) {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" {
			s.emitOperation(opID, rec.Name, action, "running", trimmed)
		}
	})
	if err != nil {
		s.emitOperation(opID, rec.Name, action, "error", err.Error())
		return err
	}
	s.emitOperation(opID, rec.Name, action, "done", fmt.Sprintf("Completed %s for stack %s", action, rec.Name))
	return nil
}

func (s *StackService) emitOperation(id string, target string, action string, status string, message string) {
	if s.emitter == nil {
		return
	}
	s.emitter.Emit("hub:operation", domain.OperationEvent{
		ID:        id,
		Target:    target,
		Action:    action,
		Status:    status,
		Message:   message,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}
