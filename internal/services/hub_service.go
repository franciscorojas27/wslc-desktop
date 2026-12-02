package services

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
)

type HubService struct {
	containers      *ContainerService
	stacks          *StackService
	images          *ImageService
	volumes         *VolumeService
	networks        *NetworkService
	logs            *LogService
	terminal        *TerminalService
	stats           *StatsService
	prune           *PruneService
	settings        *SettingsService
	updater         *UpdaterService
	wslc            *platform.WSLCClient
	compose         *platform.ComposeClient
	host            DesktopHost
	engineSleeping  atomic.Bool
	onEngineStateMu sync.RWMutex
	onEngineState   func(bool)
}

func NewHubService(
	containers *ContainerService,
	stacks *StackService,
	images *ImageService,
	volumes *VolumeService,
	networks *NetworkService,
	logs *LogService,
	terminal *TerminalService,
	stats *StatsService,
	prune *PruneService,
	settings *SettingsService,
	wslc *platform.WSLCClient,
	compose *platform.ComposeClient,
	host DesktopHost,
) *HubService {
	return &HubService{
		containers: containers,
		stacks:     stacks,
		images:     images,
		volumes:    volumes,
		networks:   networks,
		logs:       logs,
		terminal:   terminal,
		stats:      stats,
		prune:      prune,
		settings:   settings,
		wslc:       wslc,
		compose:    compose,
		host:       host,
	}
}

func (h *HubService) commandContext(timeout time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), timeout)
}

func (h *HubService) SetEngineStateCallback(fn func(bool)) {
	h.onEngineStateMu.Lock()
	h.onEngineState = fn
	h.onEngineStateMu.Unlock()
}

func (h *HubService) IsEngineSleeping() bool {
	return h.engineSleeping.Load()
}

func (h *HubService) setEngineSleeping(sleeping bool) {
	prev := h.engineSleeping.Swap(sleeping)
	h.stats.SetSleeping(sleeping)
	if prev != sleeping {
		if h.host != nil {
			h.host.Emit("hub:engine:sleeping", domain.EngineStateEvent{Sleeping: sleeping})
		}
		h.onEngineStateMu.RLock()
		cb := h.onEngineState
		h.onEngineStateMu.RUnlock()
		if cb != nil {
			go cb(sleeping)
		}
	}
}

func (h *HubService) wakeIfSleeping() {
	if h.engineSleeping.Load() {
		h.setEngineSleeping(false)
	}
}

func (h *HubService) ShutdownWSLEngine() error {
	h.logs.Stop()
	h.terminal.CloseAll()
	h.images.CancelAllPulls()
	h.setEngineSleeping(true)

	ctx, cancel := h.commandContext(20 * time.Second)
	defer cancel()
	err := h.wslc.ShutdownWSL(ctx)

	if h.host != nil {
		h.host.Emit("hub:stats", domain.StatsSnapshotEvent{
			StreamID: "sleep",
			Items:    []domain.ContainerStats{},
		})
		h.host.Emit("hub:summary", domain.SystemSummary{
			WSLCReady:      h.wslc.IsAvailable(),
			ComposeReady:   h.compose.IsAvailable(),
			EngineSleeping: true,
		})
	}
	return err
}

func (h *HubService) WakeWSLEngine() error {
	h.setEngineSleeping(false)
	if h.host != nil {
		h.host.Emit("hub:refresh", "wake")
	}
	return nil
}

func (h *HubService) GetSummary() domain.SystemSummary {
	summary := domain.SystemSummary{
		WSLCReady:      h.wslc.IsAvailable(),
		ComposeReady:   h.compose.IsAvailable(),
		EngineSleeping: h.engineSleeping.Load(),
	}
	if summary.EngineSleeping {
		return summary
	}
	ctx, cancel := h.commandContext(10 * time.Second)
	defer cancel()

	containers, err := h.containers.List(ctx)
	if err != nil {
		summary.Error = err.Error()
		return summary
	}
	summary.TotalContainers = len(containers)
	for _, c := range containers {
		if c.State == "running" {
			summary.RunningContainers++
		}
	}

	if imgs, imgErr := h.images.List(ctx); imgErr == nil {
		summary.ImagesCount = len(imgs)
	}
	if vols, volErr := h.volumes.List(ctx); volErr == nil {
		summary.VolumesCount = len(vols)
	}
	if nets, netErr := h.networks.List(ctx); netErr == nil {
		summary.NetworksCount = len(nets)
	}
	if stacks, stErr := h.stacks.List(ctx); stErr == nil {
		summary.StacksCount = len(stacks)
	}

	if h.host != nil {
		h.host.UpdateTrayRunningCount(summary.RunningContainers)
	}
	return summary
}

func (h *HubService) ListContainers() ([]domain.Container, error) {
	if h.engineSleeping.Load() {
		return []domain.Container{}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	list, err := h.containers.List(ctx)
	if err != nil {
		return nil, err
	}
	running := 0
	for _, c := range list {
		if c.State == "running" {
			running++
		}
	}
	if h.host != nil {
		h.host.UpdateTrayRunningCount(running)
	}
	return list, nil
}

func (h *HubService) InspectContainer(id string) (domain.ContainerInspect, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.containers.Inspect(ctx, id)
}

func (h *HubService) GetStats() ([]domain.ContainerStats, error) {
	if h.engineSleeping.Load() {
		return []domain.ContainerStats{}, nil
	}
	ctx, cancel := h.commandContext(10 * time.Second)
	defer cancel()
	return h.stats.Snapshot(ctx)
}

func (h *HubService) RunContainer(req domain.RunContainerRequest) (string, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.containers.Run(ctx, req)
}

func (h *HubService) StartContainer(id string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.containers.Start(ctx, id)
}

func (h *HubService) StopContainer(id string) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.containers.Stop(ctx, id)
}

func (h *HubService) StartAllStoppedContainers() (int, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.containers.StartAllStopped(ctx)
}

func (h *HubService) StopAllRunningContainers() (int, error) {
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.containers.StopAllRunning(ctx)
}

func (h *HubService) RestartContainer(id string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(45 * time.Second)
	defer cancel()
	return h.containers.Restart(ctx, id)
}

func (h *HubService) RemoveContainer(id string, force bool) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.containers.Remove(ctx, id, force)
}

func (h *HubService) ListStacks() ([]domain.Stack, error) {
	if h.engineSleeping.Load() {
		return []domain.Stack{}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.stacks.List(ctx)
}

func (h *HubService) PickAndRegisterStack() (domain.StackRecord, error) {
	if h.host == nil {
		return domain.StackRecord{}, domain.ErrRuntimeUnavailable
	}
	dir, err := h.host.PickDirectory("Select folder with compose.yaml")
	if err != nil || dir == "" {
		return domain.StackRecord{}, err
	}
	return h.stacks.Register(dir)
}

func (h *HubService) RegisterStack(dir string) (domain.StackRecord, error) {
	return h.stacks.Register(dir)
}

func (h *HubService) UnregisterStack(id string) error {
	return h.stacks.Unregister(id)
}

func (h *HubService) OpenStackInVSCode(id string) error {
	return h.stacks.OpenInVSCode(id)
}

func (h *HubService) ReadStackEnv(id string) (domain.StackEnvFile, error) {
	return h.stacks.ReadEnvFile(id)
}

func (h *HubService) SaveStackEnv(id string, content string, recreate bool) error {
	ctx, cancel := h.commandContext(5 * time.Minute)
	defer cancel()
	return h.stacks.SaveEnvFile(ctx, id, content, recreate)
}

func (h *HubService) ReadStackCompose(id string) (domain.StackEnvFile, error) {
	return h.stacks.ReadComposeFile(id)
}

func (h *HubService) SaveStackCompose(id string, content string, applyUp bool) error {
	ctx, cancel := h.commandContext(10 * time.Minute)
	defer cancel()
	return h.stacks.SaveComposeFile(ctx, id, content, applyUp)
}

func (h *HubService) StackUp(id string, rebuild bool) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(10 * time.Minute)
	defer cancel()
	return h.stacks.Up(ctx, id, rebuild)
}

func (h *HubService) StackDown(id string) error {
	ctx, cancel := h.commandContext(3 * time.Minute)
	defer cancel()
	return h.stacks.Down(ctx, id)
}

func (h *HubService) StackRestart(id string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(3 * time.Minute)
	defer cancel()
	return h.stacks.Restart(ctx, id)
}

func (h *HubService) ListImages() ([]domain.Image, error) {
	if h.engineSleeping.Load() {
		return []domain.Image{}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.List(ctx)
}

func (h *HubService) InspectImage(id string) (domain.ImageInspect, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.Inspect(ctx, id)
}

func (h *HubService) RemoveImage(id string, force bool) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.images.Remove(ctx, id, force)
}

func (h *HubService) TagImage(source string, target string) error {
	ctx, cancel := h.commandContext(20 * time.Second)
	defer cancel()
	return h.images.Tag(ctx, source, target)
}

func (h *HubService) ListRegistries() ([]domain.RegistryProfile, error) {
	return h.images.ListRegistries()
}

func (h *HubService) RemoveRegistry(id string) error {
	return h.images.RemoveRegistry(id)
}

func (h *HubService) LoginRegistry(req domain.RegistryLoginRequest) (domain.RegistryProfile, error) {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.images.Login(ctx, req)
}

func (h *HubService) LogoutRegistry(server string) error {
	ctx, cancel := h.commandContext(20 * time.Second)
	defer cancel()
	return h.images.Logout(ctx, server)
}

func (h *HubService) ListMyRepositories() ([]domain.RegistryUserRepo, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.ListMyRepositories(ctx)
}

func (h *HubService) GetRepositoryDetail(fullName string) (domain.RegistryRepoDetail, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.GetRepositoryDetail(ctx, fullName)
}

func (h *HubService) ListRepositoryTags(fullName string, page int, filter string) (domain.RegistryTagPage, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.ListRepositoryTags(ctx, fullName, page, filter)
}

func (h *HubService) SearchRegistry(query string) ([]domain.RegistrySearchResult, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.images.SearchRegistry(ctx, query)
}

func (h *HubService) PullImage(image string) (string, error) {
	h.wakeIfSleeping()
	return h.images.Pull(image)
}

func (h *HubService) PushImage(image string) (string, error) {
	h.wakeIfSleeping()
	return h.images.Push(image)
}

func (h *HubService) PickAndLoadImageTar() (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	picked, err := h.host.PickFile("Load Image from Tar Archive", "Tar Archives (*.tar;*.tar.gz;*.tgz)", "*.tar;*.tar.gz;*.tgz")
	if err != nil || picked == "" {
		return "", err
	}
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(10 * time.Minute)
	defer cancel()
	out, loadErr := h.wslc.LoadImageTar(ctx, picked)
	if loadErr != nil {
		return "", loadErr
	}
	if strings.TrimSpace(out) != "" {
		return strings.TrimSpace(out), nil
	}
	return filepath.Base(picked), nil
}

func (h *HubService) PickAndSaveImageTar(imageRef string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	ref := strings.TrimSpace(imageRef)
	if ref == "" {
		return "", domain.ErrNotFound
	}
	replacer := strings.NewReplacer("/", "-", ":", "-", "\\", "-", " ", "-")
	defaultName := replacer.Replace(ref) + ".tar"
	dst, err := h.host.SaveFile("Export Image to Tar Archive", defaultName, "Tar Archive (*.tar)", "*.tar")
	if err != nil || dst == "" {
		return "", err
	}
	if !strings.HasSuffix(strings.ToLower(dst), ".tar") {
		dst += ".tar"
	}
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(10 * time.Minute)
	defer cancel()
	if saveErr := h.wslc.SaveImageTar(ctx, ref, dst); saveErr != nil {
		return "", saveErr
	}
	return dst, nil
}

func (h *HubService) ListVolumes() ([]domain.Volume, error) {
	if h.engineSleeping.Load() {
		return []domain.Volume{}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.volumes.List(ctx)
}

func (h *HubService) RemoveVolume(name string, force bool) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.Remove(ctx, name, force)
}

func (h *HubService) CreateVolume(req domain.CreateVolumeRequest) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.Create(ctx, req)
}

func (h *HubService) ListNetworks() ([]domain.Network, error) {
	if h.engineSleeping.Load() {
		return []domain.Network{}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.networks.List(ctx)
}

func (h *HubService) InspectNetwork(name string) (domain.NetworkInspect, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.networks.Inspect(ctx, name)
}

func (h *HubService) CreateNetwork(req domain.CreateNetworkRequest) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.networks.Create(ctx, req)
}

func (h *HubService) RemoveNetwork(name string, force bool) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.networks.Remove(ctx, name, force)
}

func (h *HubService) ConnectNetwork(network string, container string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.networks.Connect(ctx, network, container)
}

func (h *HubService) DisconnectNetwork(network string, container string) error {
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.networks.Disconnect(ctx, network, container)
}

func (h *HubService) PruneNetworks() error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.networks.Prune(ctx)
}

func (h *HubService) PruneAll() (domain.PruneSummary, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	return h.prune.PruneAll(ctx)
}

func (h *HubService) StartStackByProject(projectName string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.stacks.StartProjectContainers(ctx, projectName)
}

func (h *HubService) StopStackByProject(projectName string) error {
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.stacks.StopProjectContainers(ctx, projectName)
}

func (h *HubService) GetSettings() config.AppSettings {
	return h.settings.Get()
}

func (h *HubService) SaveSettings(next config.AppSettings) (config.AppSettings, error) {
	return h.settings.Save(next)
}

func (h *HubService) RestartStackByProject(projectName string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(60 * time.Second)
	defer cancel()
	return h.stacks.RestartProjectContainers(ctx, projectName)
}

func (h *HubService) StartGroupLogs(projectName string, tail string) (domain.LogSession, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	containers, err := h.containers.List(ctx)
	if err != nil {
		return domain.LogSession{}, err
	}
	targets := make([]GroupLogTarget, 0)
	for _, c := range containers {
		if strings.EqualFold(c.ComposeProject, strings.TrimSpace(projectName)) {
			svc := c.ComposeService
			if svc == "" {
				svc = c.Name
			}
			targets = append(targets, GroupLogTarget{
				ContainerID: c.ID,
				ServiceName: svc,
			})
		}
	}
	return h.logs.StartGroup(projectName, targets, tail)
}

func (h *HubService) StartLogs(containerID string, containerName string, tail string) (domain.LogSession, error) {
	h.wakeIfSleeping()
	return h.logs.Start(containerID, containerName, tail)
}

func (h *HubService) StopLogSession(sessionID string) {
	h.logs.StopSession(sessionID)
}

func (h *HubService) StopLogs() {
	h.logs.Stop()
}

func (h *HubService) StartLocalShell(cols int, rows int) (domain.TerminalSession, error) {
	h.wakeIfSleeping()
	return h.terminal.StartLocalShell(cols, rows)
}

func (h *HubService) StartTerminal(containerID string, containerName string, cols int, rows int) (domain.TerminalSession, error) {
	h.wakeIfSleeping()
	shell := h.settings.Get().DefaultShell
	return h.terminal.Start(containerID, containerName, shell, cols, rows)
}

func (h *HubService) ReadTerminalBuffer(sessionID string) string {
	return h.terminal.ReadBuffer(sessionID)
}

func (h *HubService) WriteTerminal(sessionID string, data string) error {
	return h.terminal.Write(sessionID, data)
}

func (h *HubService) ResizeTerminal(sessionID string, cols int, rows int) error {
	return h.terminal.Resize(sessionID, cols, rows)
}

func (h *HubService) CloseTerminal(sessionID string) {
	h.terminal.Close(sessionID)
}

func (h *HubService) CloseAllTerminals() {
	h.terminal.CloseAll()
}

func (h *HubService) OpenURL(target string) error {
	if h.host == nil {
		return nil
	}
	return h.host.OpenURL(target)
}

func (h *HubService) CopyText(text string) bool {
	if h.host == nil {
		return false
	}
	return h.host.CopyText(text)
}

func (h *HubService) CheckEnvironment() domain.EnvironmentStatus {
	ctx, cancel := h.commandContext(10 * time.Second)
	defer cancel()
	return h.wslc.CheckEnvironment(ctx)
}

func (h *HubService) GetDiskUsage() (domain.DiskUsageSummary, error) {
	if h.engineSleeping.Load() {
		return domain.DiskUsageSummary{
			Images:     domain.DiskUsageItem{Type: "Images", SizeLabel: "0 B"},
			Containers: domain.DiskUsageItem{Type: "Containers", SizeLabel: "0 B"},
			Volumes:    domain.DiskUsageItem{Type: "Volumes", SizeLabel: "0 B"},
			TotalLabel: "0 B",
			Source:     "sleeping",
		}, nil
	}
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.wslc.DiskUsage(ctx)
}

func (h *HubService) PickBinaryFile(title string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	return h.host.PickFile(title, "Executables (*.exe)", "*.exe")
}

func (h *HubService) PickDirectory(title string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	return h.host.PickDirectory(title)
}

func (h *HubService) PickFile(title string, filterName string, pattern string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	return h.host.PickFile(title, filterName, pattern)
}

func (h *HubService) SaveLogFile(defaultName string, content string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	name := strings.TrimSpace(defaultName)
	if name == "" {
		name = "wslc-logs.log"
	}
	if !strings.HasSuffix(strings.ToLower(name), ".log") && !strings.HasSuffix(strings.ToLower(name), ".txt") {
		name += ".log"
	}
	dst, err := h.host.SaveFile("Export Log", name, "Log Files (*.log;*.txt)", "*.log;*.txt")
	if err != nil || dst == "" {
		return "", err
	}
	if writeErr := os.WriteFile(dst, []byte(content), 0o644); writeErr != nil {
		return "", writeErr
	}
	return dst, nil
}

func (h *HubService) BuildImage(req domain.BuildImageRequest) (domain.LogSession, error) {
	h.wakeIfSleeping()
	sessionID := uuid.NewString()
	label := strings.TrimSpace(req.Tag)
	if label == "" {
		label = filepath.Base(strings.TrimSpace(req.ContextDir))
	}
	if label == "" || label == "." {
		label = "image"
	}
	session := domain.LogSession{
		SessionID:     sessionID,
		ContainerID:   "build:" + sessionID,
		ContainerName: "build: " + label,
	}

	go func() {
		ctx, cancel := h.commandContext(15 * time.Minute)
		defer cancel()
		err := h.wslc.BuildImageStream(ctx, req, func(stream string, line string) {
			if h.host != nil {
				h.host.Emit("hub:logs:line", domain.LogLine{
					SessionID:   sessionID,
					ContainerID: session.ContainerID,
					Stream:      stream,
					Text:        line,
					Timestamp:   time.Now().Format("15:04:05"),
				})
			}
		})
		reason := "build completed"
		if err != nil {
			reason = "build failed: " + err.Error()
			if h.host != nil {
				h.host.Emit("hub:logs:line", domain.LogLine{
					SessionID:   sessionID,
					ContainerID: session.ContainerID,
					Stream:      "stderr",
					Text:        err.Error(),
					Timestamp:   time.Now().Format("15:04:05"),
				})
			}
		}
		if h.host != nil {
			h.host.Emit("hub:logs:closed", domain.LogClosedEvent{
				SessionID:   sessionID,
				ContainerID: session.ContainerID,
				Reason:      reason,
			})
			h.host.Emit("hub:refresh", "build")
		}
	}()

	return session, nil
}

func (h *HubService) InspectVolume(name string) (domain.VolumeInspect, error) {
	ctx, cancel := h.commandContext(15 * time.Second)
	defer cancel()
	return h.volumes.Inspect(ctx, name)
}

func (h *HubService) ListVolumeFiles(volumeName string, relPath string) ([]domain.VolumeFileEntry, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.ListFiles(ctx, volumeName, relPath)
}

func (h *HubService) ReadVolumeFile(volumeName string, relPath string) (string, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.ReadFile(ctx, volumeName, relPath)
}

func (h *HubService) CreateVolumeFolder(volumeName string, relPath string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.CreateFolder(ctx, volumeName, relPath)
}

func (h *HubService) DeleteVolumePath(volumeName string, relPath string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(30 * time.Second)
	defer cancel()
	return h.volumes.DeletePath(ctx, volumeName, relPath)
}

func (h *HubService) PickAndUploadToVolume(volumeName string, relDir string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	localPath, err := h.host.PickFile("Select file to upload to volume", "All Files (*.*)", "*.*")
	if err != nil || localPath == "" {
		return "", err
	}
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	if upErr := h.volumes.UploadFile(ctx, volumeName, relDir, localPath); upErr != nil {
		return "", upErr
	}
	return localPath, nil
}

func (h *HubService) PickAndDownloadFromVolume(volumeName string, relPath string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	baseName := filepath.Base(strings.TrimSpace(relPath))
	if baseName == "" || baseName == "/" || baseName == "." {
		baseName = "download"
	}
	localDest, err := h.host.SaveFile("Save file from volume", baseName, "All Files (*.*)", "*.*")
	if err != nil || localDest == "" {
		return "", err
	}
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	if dlErr := h.volumes.DownloadFile(ctx, volumeName, relPath, localDest); dlErr != nil {
		return "", dlErr
	}
	return localDest, nil
}

func (h *HubService) OpenPathInExplorer(targetPath string) error {
	return h.wslc.OpenInExplorer(targetPath)
}

func (h *HubService) CopyToContainer(containerID string, localPath string, containerPath string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	return h.wslc.CopyToContainer(ctx, containerID, localPath, containerPath)
}

func (h *HubService) CopyFromContainer(containerID string, containerPath string, localPath string) error {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	return h.wslc.CopyFromContainer(ctx, containerID, containerPath, localPath)
}

func (h *HubService) PickAndUploadToContainer(containerID string, containerPath string, pickDir bool) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	var (
		localPath string
		err       error
	)
	if pickDir {
		localPath, err = h.host.PickDirectory("Select folder to upload")
	} else {
		localPath, err = h.host.PickFile("Select file to upload", "All Files (*.*)", "*.*")
	}
	if err != nil || localPath == "" {
		return "", err
	}
	if cpErr := h.CopyToContainer(containerID, localPath, containerPath); cpErr != nil {
		return "", cpErr
	}
	return localPath, nil
}

func (h *HubService) PickAndDownloadFromContainer(containerID string, containerPath string) (string, error) {
	if h.host == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	baseName := filepath.Base(strings.TrimSpace(containerPath))
	if baseName == "" || baseName == "/" || baseName == "." {
		baseName = "download"
	}
	localPath, err := h.host.SaveFile("Save file from container", baseName, "All Files (*.*)", "*.*")
	if err != nil || localPath == "" {
		return "", err
	}
	if cpErr := h.CopyFromContainer(containerID, containerPath, localPath); cpErr != nil {
		return "", cpErr
	}
	return localPath, nil
}

func (h *HubService) PruneAllWithOptions(includeVolumes bool) (domain.PruneSummary, error) {
	h.wakeIfSleeping()
	ctx, cancel := h.commandContext(2 * time.Minute)
	defer cancel()
	return h.prune.PruneAllWithOptions(ctx, includeVolumes)
}

func (h *HubService) Shutdown() {
	h.logs.Stop()
	h.terminal.CloseAll()
	h.stats.Stop()
	h.images.CancelAllPulls()
}


func (h *HubService) SetUpdaterService(u *UpdaterService) {
	h.updater = u
}

func (h *HubService) GetUpdateStatus() domain.UpdateStatus {
	if h.updater == nil {
		return domain.UpdateStatus{State: "idle"}
	}
	return h.updater.GetStatus()
}

func (h *HubService) CheckForUpdates() (domain.UpdateStatus, error) {
	if h.updater == nil {
		return domain.UpdateStatus{State: "idle"}, nil
	}
	return h.updater.Check(h.settings.Get().AutoUpdate)
}

func (h *HubService) DownloadUpdate() (domain.UpdateStatus, error) {
	if h.updater == nil {
		return domain.UpdateStatus{State: "idle"}, nil
	}
	return h.updater.DownloadAndInstall()
}

func (h *HubService) InstallUpdateAndRestart() error {
	if h.updater == nil {
		return nil
	}
	return h.updater.RestartAndApply()
}
