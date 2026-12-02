import { Call } from "@wailsio/runtime";
import type {
  AppSettings,
  BuildImageRequest,
  Container,
  ContainerInspect,
  ContainerStats,
  CreateNetworkRequest,
  CreateVolumeRequest,
  DiskUsageSummary,
  EnvironmentStatus,
  Image,
  ImageInspect,
  LogSession,
  Network,
  NetworkInspect,
  PruneSummary,
  RegistryLoginRequest,
  RegistryProfile,
  RegistryRepoDetail,
  RegistrySearchResult,
  RegistryTagPage,
  RegistryUserRepo,
  RunContainerRequest,
  Stack,
  StackEnvFile,
  SystemSummary,
  TerminalSession,
  UpdateStatus,
  Volume,
  VolumeFileEntry,
  VolumeInspect,
} from "../types/models";

const SERVICE = "wslc-desktop/internal/services.HubService";

function invoke<T>(method: string, ...args: unknown[]): Promise<T> {
  return Call.ByName(`${SERVICE}.${method}`, ...args) as Promise<T>;
}

export const hubApi = {
  getSummary: () => invoke<SystemSummary>("GetSummary"),
  checkEnvironment: () => invoke<EnvironmentStatus>("CheckEnvironment"),
  getDiskUsage: () => invoke<DiskUsageSummary>("GetDiskUsage"),
  pickBinaryFile: (title: string) => invoke<string>("PickBinaryFile", title),
  pickDirectory: (title: string) => invoke<string>("PickDirectory", title),
  pickFile: (title: string, filterName: string, pattern: string) =>
    invoke<string>("PickFile", title, filterName, pattern),
  saveLogFile: (defaultName: string, content: string) =>
    invoke<string>("SaveLogFile", defaultName, content),
  isEngineSleeping: () => invoke<boolean>("IsEngineSleeping"),
  shutdownWSLEngine: () => invoke<void>("ShutdownWSLEngine"),
  wakeWSLEngine: () => invoke<void>("WakeWSLEngine"),
  listContainers: () => invoke<Container[]>("ListContainers"),
  inspectContainer: (id: string) => invoke<ContainerInspect>("InspectContainer", id),
  getStats: () => invoke<ContainerStats[]>("GetStats"),
  runContainer: (req: RunContainerRequest) => invoke<string>("RunContainer", req),
  startContainer: (id: string) => invoke<void>("StartContainer", id),
  startAllStoppedContainers: () => invoke<number>("StartAllStoppedContainers"),
  stopContainer: (id: string) => invoke<void>("StopContainer", id),
  stopAllRunningContainers: () => invoke<number>("StopAllRunningContainers"),
  restartContainer: (id: string) => invoke<void>("RestartContainer", id),
  removeContainer: (id: string, force: boolean) => invoke<void>("RemoveContainer", id, force),

  listStacks: () => invoke<Stack[]>("ListStacks"),
  pickAndRegisterStack: () => invoke<{ id: string; name: string }>("PickAndRegisterStack"),
  unregisterStack: (id: string) => invoke<void>("UnregisterStack", id),
  openStackInVSCode: (id: string) => invoke<void>("OpenStackInVSCode", id),
  readStackEnv: (id: string) => invoke<StackEnvFile>("ReadStackEnv", id),
  saveStackEnv: (id: string, content: string, recreate: boolean) =>
    invoke<void>("SaveStackEnv", id, content, recreate),
  readStackCompose: (id: string) => invoke<StackEnvFile>("ReadStackCompose", id),
  saveStackCompose: (id: string, content: string, applyUp: boolean) =>
    invoke<void>("SaveStackCompose", id, content, applyUp),
  stackUp: (id: string, rebuild: boolean) => invoke<void>("StackUp", id, rebuild),
  stackDown: (id: string) => invoke<void>("StackDown", id),
  stackRestart: (id: string) => invoke<void>("StackRestart", id),
  startStackByProject: (projectName: string) => invoke<void>("StartStackByProject", projectName),
  stopStackByProject: (projectName: string) => invoke<void>("StopStackByProject", projectName),
  restartStackByProject: (projectName: string) =>
    invoke<void>("RestartStackByProject", projectName),

  getSettings: () => invoke<AppSettings>("GetSettings"),
  saveSettings: (settings: AppSettings) => invoke<AppSettings>("SaveSettings", settings),

  listImages: () => invoke<Image[]>("ListImages"),
  inspectImage: (id: string) => invoke<ImageInspect>("InspectImage", id),
  removeImage: (id: string, force: boolean) => invoke<void>("RemoveImage", id, force),
  tagImage: (source: string, target: string) => invoke<void>("TagImage", source, target),
  listRegistries: () => invoke<RegistryProfile[]>("ListRegistries"),
  removeRegistry: (id: string) => invoke<void>("RemoveRegistry", id),
  loginRegistry: (req: RegistryLoginRequest) => invoke<RegistryProfile>("LoginRegistry", req),
  logoutRegistry: (server: string) => invoke<void>("LogoutRegistry", server),
  listMyRepositories: () => invoke<RegistryUserRepo[]>("ListMyRepositories"),
  getRepositoryDetail: (fullName: string) =>
    invoke<RegistryRepoDetail>("GetRepositoryDetail", fullName),
  listRepositoryTags: (fullName: string, page: number, filter: string) =>
    invoke<RegistryTagPage>("ListRepositoryTags", fullName, page, filter),
  searchRegistry: (query: string) => invoke<RegistrySearchResult[]>("SearchRegistry", query),
  pullImage: (image: string) => invoke<string>("PullImage", image),
  pushImage: (image: string) => invoke<string>("PushImage", image),
  buildImage: (req: BuildImageRequest) => invoke<LogSession>("BuildImage", req),
  pickAndLoadImageTar: () => invoke<string>("PickAndLoadImageTar"),
  pickAndSaveImageTar: (imageRef: string) => invoke<string>("PickAndSaveImageTar", imageRef),

  listVolumes: () => invoke<Volume[]>("ListVolumes"),
  createVolume: (req: CreateVolumeRequest) => invoke<void>("CreateVolume", req),
  inspectVolume: (name: string) => invoke<VolumeInspect>("InspectVolume", name),
  listVolumeFiles: (volumeName: string, relPath: string) =>
    invoke<VolumeFileEntry[]>("ListVolumeFiles", volumeName, relPath),
  readVolumeFile: (volumeName: string, relPath: string) =>
    invoke<string>("ReadVolumeFile", volumeName, relPath),
  createVolumeFolder: (volumeName: string, relPath: string) =>
    invoke<void>("CreateVolumeFolder", volumeName, relPath),
  deleteVolumePath: (volumeName: string, relPath: string) =>
    invoke<void>("DeleteVolumePath", volumeName, relPath),
  pickAndUploadToVolume: (volumeName: string, relDir: string) =>
    invoke<string>("PickAndUploadToVolume", volumeName, relDir),
  pickAndDownloadFromVolume: (volumeName: string, relPath: string) =>
    invoke<string>("PickAndDownloadFromVolume", volumeName, relPath),
  openPathInExplorer: (path: string) => invoke<void>("OpenPathInExplorer", path),
  removeVolume: (name: string, force: boolean) => invoke<void>("RemoveVolume", name, force),
  copyToContainer: (containerId: string, localPath: string, containerPath: string) =>
    invoke<void>("CopyToContainer", containerId, localPath, containerPath),
  copyFromContainer: (containerId: string, containerPath: string, localPath: string) =>
    invoke<void>("CopyFromContainer", containerId, containerPath, localPath),
  pickAndUploadToContainer: (containerId: string, containerPath: string, pickDir: boolean) =>
    invoke<string>("PickAndUploadToContainer", containerId, containerPath, pickDir),
  pickAndDownloadFromContainer: (containerId: string, containerPath: string) =>
    invoke<string>("PickAndDownloadFromContainer", containerId, containerPath),
  listNetworks: () => invoke<Network[]>("ListNetworks"),
  inspectNetwork: (name: string) => invoke<NetworkInspect>("InspectNetwork", name),
  createNetwork: (req: CreateNetworkRequest) => invoke<void>("CreateNetwork", req),
  removeNetwork: (name: string, force: boolean) => invoke<void>("RemoveNetwork", name, force),
  connectNetwork: (network: string, container: string) =>
    invoke<void>("ConnectNetwork", network, container),
  disconnectNetwork: (network: string, container: string) =>
    invoke<void>("DisconnectNetwork", network, container),
  pruneNetworks: () => invoke<void>("PruneNetworks"),
  pruneAll: () => invoke<PruneSummary>("PruneAll"),
  pruneAllWithOptions: (includeVolumes: boolean) =>
    invoke<PruneSummary>("PruneAllWithOptions", includeVolumes),

  startGroupLogs: (projectName: string, tail = "100") =>
    invoke<LogSession>("StartGroupLogs", projectName, tail),
  startLogs: (containerId: string, containerName: string, tail = "200") =>
    invoke<LogSession>("StartLogs", containerId, containerName, tail),
  stopLogSession: (sessionId: string) => invoke<void>("StopLogSession", sessionId),
  stopLogs: () => invoke<void>("StopLogs"),

  startLocalShell: (cols: number, rows: number) =>
    invoke<TerminalSession>("StartLocalShell", cols, rows),
  startTerminal: (containerId: string, containerName: string, cols: number, rows: number) =>
    invoke<TerminalSession>("StartTerminal", containerId, containerName, cols, rows),
  readTerminalBuffer: (sessionId: string) => invoke<string>("ReadTerminalBuffer", sessionId),
  writeTerminal: (sessionId: string, data: string) =>
    invoke<void>("WriteTerminal", sessionId, data),
  resizeTerminal: (sessionId: string, cols: number, rows: number) =>
    invoke<void>("ResizeTerminal", sessionId, cols, rows),
  closeTerminal: (sessionId: string) => invoke<void>("CloseTerminal", sessionId),
  closeAllTerminals: () => invoke<void>("CloseAllTerminals"),

  openUrl: (url: string) => invoke<void>("OpenURL", url),
  copyText: (text: string) => invoke<boolean>("CopyText", text),

  getUpdateStatus: () => invoke<UpdateStatus>("GetUpdateStatus"),
  checkForUpdates: () => invoke<UpdateStatus>("CheckForUpdates"),
  downloadUpdate: () => invoke<UpdateStatus>("DownloadUpdate"),
  installUpdateAndRestart: () => invoke<void>("InstallUpdateAndRestart"),
};
