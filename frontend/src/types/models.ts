export type NavTab =
  | "dashboard"
  | "containers"
  | "stacks"
  | "images"
  | "volumes"
  | "networks"
  | "registry"
  | "settings";

export type ThemeMode = "system" | "dark" | "light";

export interface AppSettings {
  id: string;
  language: "en" | "es";
  theme: ThemeMode;
  refreshIntervalMs: number;
  defaultShell: "sh" | "bash";
  consoleFontSize: number;
  closeToTray: boolean;
  startOnLogin: boolean;
  autoUpdate: boolean;
  betaChannel: boolean;
  startTab: NavTab;
  alertsEnabled: boolean;
  alertCpuPercent: number;
  alertMemPercent: number;
  alertSeconds: number;
  autoRestartEnabled: boolean;
  autoRestartMaxAttempts: number;
  wslcPath: string;
  composePath: string;
}

export interface EngineStateEvent {
  sleeping: boolean;
}

export interface TrayCommandEvent {
  action: "group-logs" | "terminal" | "logs" | "shell";
  targetId: string;
  targetName: string;
  projectName: string;
}

export interface PortMapping {
  hostIp: string;
  hostPort: number;
  containerPort: number;
  protocol: string;
  address: string;
  url: string;
}

export interface Container {
  id: string;
  shortId: string;
  name: string;
  image: string;
  state: string;
  status: string;
  createdAt: string;
  runningFor: string;
  ports: PortMapping[];
  networks: string[];
  composeProject: string;
  composeService: string;
}

export interface ContainerMount {
  type: string;
  name: string;
  source: string;
  destination: string;
  readWrite: boolean;
}

export interface ContainerNetworkInfo {
  name: string;
  ipAddress: string;
  gateway: string;
  macAddress: string;
}

export interface EnvVar {
  key: string;
  value: string;
  sensitive: boolean;
}

export interface ContainerInspect {
  id: string;
  shortId: string;
  name: string;
  image: string;
  state: string;
  running: boolean;
  exitCode: number;
  createdAt: string;
  startedAt: string;
  finishedAt: string;
  workingDir: string;
  user: string;
  entrypoint: string[];
  command: string[];
  ipAddress: string;
  networks: ContainerNetworkInfo[];
  ports: PortMapping[];
  mounts: ContainerMount[];
  env: EnvVar[];
  labels: Record<string, string>;
}

export interface ContainerStats {
  id: string;
  shortId: string;
  name: string;
  cpuPerc: string;
  memUsage: string;
  memPerc: string;
  netIO: string;
  blockIO: string;
  pids: number;
}

export interface StatsSnapshotEvent {
  streamId: string;
  items: ContainerStats[];
}

export interface RunContainerRequest {
  image: string;
  name: string;
  network: string;
  ports: string[];
  volumes: string[];
  env: string[];
  command: string;
  restart: string;
  autoRemove: boolean;
  entrypoint: string;
  workdir: string;
  labels: string[];
  memory: string;
  cpus: string;
}

export interface Image {
  id: string;
  repository: string;
  tag: string;
  reference: string;
  digest: string;
  shortDigest: string;
  size: string;
  createdSince: string;
  containers: number;
  inUse: boolean;
}

export interface ImageInspect {
  id: string;
  reference: string;
  architecture: string;
  os: string;
  created: string;
  size: number;
  sizeLabel: string;
  repoTags: string[];
  repoDigests: string[];
  layers: string[];
  entrypoint: string[];
  command: string[];
  workingDir: string;
  user: string;
  exposedPorts: string[];
  env: EnvVar[];
  labels: Record<string, string>;
}

export interface Volume {
  name: string;
  driver: string;
  mountpoint: string;
  scope: string;
  size: string;
}

export interface CreateVolumeRequest {
  name: string;
  driver: string;
  labels: string[];
  options: string[];
}

export interface Network {
  id: string;
  name: string;
  driver: string;
  scope: string;
  internal: boolean;
  ipv6: boolean;
  createdAt: string;
  builtIn: boolean;
}

export interface NetworkContainer {
  id: string;
  name: string;
  ipv4Address: string;
  macAddress: string;
}

export interface NetworkInspect {
  id: string;
  name: string;
  driver: string;
  scope: string;
  internal: boolean;
  enableIpv6: boolean;
  created: string;
  subnet: string;
  gateway: string;
  labels: Record<string, string>;
  containers: NetworkContainer[];
}

export interface CreateNetworkRequest {
  name: string;
  driver: string;
  subnet: string;
  gateway: string;
  internal: boolean;
  ipv6: boolean;
}

export interface StackService {
  name: string;
  containerName: string;
  image: string;
  state: string;
  status: string;
  containerId: string;
  ports: PortMapping[];
}

export interface Stack {
  id: string;
  name: string;
  projectName: string;
  directory: string;
  composeFile: string;
  discovered: boolean;
  services: StackService[];
  runningCount: number;
  totalCount: number;
  status: string;
  createdAt: string;
}

export interface StackEnvFile {
  stackId: string;
  path: string;
  content: string;
  exists: boolean;
}

export interface LogSession {
  sessionId: string;
  containerId: string;
  containerName: string;
  isGroup?: boolean;
  projectName?: string;
  services?: string[];
}

export interface LogLine {
  sessionId: string;
  containerId: string;
  serviceName?: string;
  stream: string;
  text: string;
  timestamp: string;
}

export interface LogClosedEvent {
  sessionId: string;
  containerId: string;
  reason: string;
}

export interface TerminalSession {
  sessionId: string;
  kind: "shell" | "exec";
  title: string;
  containerId: string;
  containerName: string;
  usePty: boolean;
}

export interface ConsoleTab {
  id: string;
  kind: "shell" | "exec" | "logs";
  title: string;
  sessionId: string;
  containerId?: string;
  containerName?: string;
  isGroup?: boolean;
  services?: string[];
  usePty?: boolean;
  closedReason?: string;
}

export interface TerminalOutputEvent {
  sessionId: string;
  data: string;
}

export interface TerminalClosedEvent {
  sessionId: string;
  reason: string;
}

export interface SystemSummary {
  runningContainers: number;
  totalContainers: number;
  imagesCount: number;
  volumesCount: number;
  networksCount: number;
  stacksCount: number;
  wslcReady: boolean;
  composeReady: boolean;
  engineSleeping: boolean;
  error: string;
}

export interface OperationEvent {
  id: string;
  target: string;
  action: string;
  status: string;
  message: string;
  timestamp: string;
}

export interface RegistrySearchResult {
  name: string;
  description: string;
  starCount: number;
  pullCount: number;
  isOfficial: boolean;
}

export interface RegistryLoginRequest {
  server: string;
  username: string;
  password: string;
}

export interface RegistryProfile {
  id: string;
  name: string;
  server: string;
  username: string;
  active: boolean;
  updatedAt: string;
}

export interface RegistryRepoDetail {
  namespace: string;
  name: string;
  fullName: string;
  description: string;
  fullDescription: string;
  starCount: number;
  pullCount: number;
  isOfficial: boolean;
  isPrivate: boolean;
  lastUpdated: string;
}

export interface RegistryTag {
  name: string;
  digest: string;
  shortDigest: string;
  sizeBytes: number;
  sizeFormatted: string;
  lastUpdated: string;
  architectures: string[];
}

export interface RegistryTagPage {
  tags: RegistryTag[];
  page: number;
  hasMore: boolean;
  totalCount: number;
}

export interface RegistryUserRepo {
  namespace: string;
  name: string;
  fullName: string;
  description: string;
  isPrivate: boolean;
  starCount: number;
  pullCount: number;
  lastUpdated: string;
}

export interface PullProgressEvent {
  sessionId: string;
  image: string;
  action: string;
  percent: number;
  detail: string;
  status: string;
  done: boolean;
  error: string;
}

export interface PruneSummary {
  operationId: string;
  removedContainers: number;
  removedImages: number;
  removedVolumes: number;
  errors: string[];
}

export interface ToolDiagnostic {
  name: string;
  available: boolean;
  path: string;
  version: string;
  error: string;
}

export interface EnvironmentStatus {
  wsl: ToolDiagnostic;
  wslc: ToolDiagnostic;
  compose: ToolDiagnostic;
  allReady: boolean;
}

export interface BuildImageRequest {
  contextDir: string;
  dockerfile: string;
  tag: string;
  buildArgs: string[];
  noCache: boolean;
}

export interface DiskUsageItem {
  type: string;
  totalCount: number;
  activeCount: number;
  sizeBytes: number;
  sizeLabel: string;
}

export interface DiskUsageSummary {
  images: DiskUsageItem;
  containers: DiskUsageItem;
  volumes: DiskUsageItem;
  totalBytes: number;
  totalLabel: string;
  source: string;
}

export interface VolumeInspect {
  name: string;
  driver: string;
  scope: string;
  mountpoint: string;
  createdAt: string;
  size: string;
  labels: Record<string, string>;
  containers: string[];
}

export interface VolumeFileEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  sizeLabel: string;
  modTime: string;
}


export interface UpdateStatus {
  currentVersion: string;
  state: "idle" | "checking" | "up-to-date" | "available" | "downloading" | "verifying" | "installing" | "ready" | "error";
  availableVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  error?: string;
  progress?: number;
  downloaded?: number;
  total?: number;
  prerelease?: boolean;
}
