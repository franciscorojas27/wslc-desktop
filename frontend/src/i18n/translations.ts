export type Language = "en" | "es";

export interface Translations {
  navDashboard: string;
  dashSubtitle: string;
  settingsBetaChannel: string;
  settingsBetaChannelDesc: string;
  updatePrerelease: string;
  updateProgressLabel: string;
  settingsStartTab: string;
  settingsStartTabDesc: string;
  settingsAlertsTitle: string;
  settingsAlertsEnabled: string;
  settingsAlertsEnabledDesc: string;
  settingsAlertCpu: string;
  settingsAlertMem: string;
  settingsAlertSeconds: string;
  rangePause: string;
  rangeResume: string;
  rangeFrozen: string;
  rangeNoData: string;
  dashSortBy: string;
  dashSortCpu: string;
  dashSortMem: string;
  dashSortNet: string;
  dashFilter: string;
  dashPin: string;
  dashUnpin: string;
  healthTitle: string;
  healthAllGood: string;
  healthRestarting: string;
  healthUnhealthy: string;
  healthCrashed: string;
  healthPaused: string;
  healthStopped: string;
  settingsAutoRestartTitle: string;
  settingsAutoRestartEnabled: string;
  settingsAutoRestartDesc: string;
  settingsAutoRestartMax: string;
  logLevelAll: string;
  logLevelError: string;
  logLevelWarn: string;
  copyLogs: string;
  copyMetrics: string;
  copiedShort: string;
  exportCsv: string;
  exportJson: string;
  compareContainers: string;
  compareTitle: string;
  compareSubtitle: string;
  comparePickHint: string;
  diskSpaceTitle: string;
  diskSpaceSubtitle: string;
  diskCleanBtn: string;
  diskTopImages: string;
  diskTopVolumes: string;
  stackMetricsTitle: string;
  stackByService: string;
  editCompose: string;
  composeEditorTitle: string;
  composeTabEdit: string;
  composeTabDiff: string;
  composeNoChanges: string;
  composeSaveOnly: string;
  composeSaveAndUp: string;
  composeFormat: string;
  composeErrors: string;
  composeWarnings: string;
  composeFixErrorsHint: string;
  waitingLogs: string;
  linesUnit: string;
  closeTab: string;
  newShellTab: string;
  stopAction: string;
  startAction: string;
  liveLogsTitle: string;
  moreActions: string;
  loadingContainers: string;
  imagesEmptyDesc: string;
  runFromImageTitle: string;
  inspectImageTitle: string;
  tagImageTitle: string;
  sourceImageLabel: string;
  targetRefLabel: string;
  metadataTitle: string;
  platformLabel: string;
  sizeLabel: string;
  workingDirLabel: string;
  exposedPortsLabel: string;
  entrypointLabel: string;
  commandLabel: string;
  digestsTitle: string;
  noLayerInfo: string;
  overviewTitle: string;
  stateLabel: string;
  liveResourcesTitle: string;
  netIOLabel: string;
  blockIOLabel: string;
  portsTitle: string;
  noPublishedPorts: string;
  mountsTitle: string;
  noMounts: string;
  noEnvVars: string;
  systemTag: string;
  createNetworkTitle: string;
  networkNameLabel: string;
  driverLabel: string;
  gatewayOptionalLabel: string;
  internalNetworkLabel: string;
  subnetLabel: string;
  gatewayLabel: string;
  internalLabel: string;
  selectContainerConnect: string;
  noContainersAttached: string;
  loadingFiles: string;
  nameLabel: string;
  createdLabel: string;
  mountpointLabel: string;
  notMountedByAny: string;
  noLabels: string;
  warningsLabel: string;
  registryLoginTitle: string;
  registryServerPh: string;
  registryUserPh: string;
  registryPassPh: string;
  registryPullDirectPh: string;
  registrySearchPh: string;
  registrySearchTitle: string;
  colStars: string;
  colPulls: string;
  colAction: string;
  viewTagsReadme: string;
  officialTag: string;
  privateTag: string;
  loadingRepoDetails: string;
  filterTagsPh: string;
  noTagsFound: string;
  secondsUnit: string;
  templatesTitle: string;
  templatesSaveBtn: string;
  templatesNamePlaceholder: string;
  templatesEmpty: string;
  templatesDelete: string;
  dashLive: string;
  dashWaiting: string;
  dashCpuTotal: string;
  dashMemTotal: string;
  dashNetRate: string;
  dashDiskRate: string;
  dashPids: string;
  dashCpuHistory: string;
  dashMemHistory: string;
  dashNetHistory: string;
  dashDiskHistory: string;
  dashTopConsumers: string;
  dashMemShare: string;
  dashNoRunning: string;
  dashHost: string;
  statsTitle: string;
  statsOpen: string;
  statsCpu: string;
  statsMemory: string;
  statsNetwork: string;
  statsDisk: string;
  statsProcesses: string;
  statsRx: string;
  statsTx: string;
  statsRead: string;
  statsWrite: string;
  statsPeak: string;
  statsAvg: string;
  statsLimit: string;
  statsTotalRx: string;
  statsTotalTx: string;
  statsNotRunning: string;
  navContainers: string;
  navStacks: string;
  navImages: string;
  navVolumes: string;
  navNetworks: string;
  navRegistry: string;
  navSettings: string;
  searchPlaceholder: string;
  running: string;
  total: string;
  all: string;
  stopped: string;
  refresh: string;
  prune: string;
  console: string;
  registerStack: string;
  groupLogs: string;
  startAll: string;
  stopAll: string;
  restartGroup: string;
  linkFolder: string;
  autoDetected: string;
  standaloneContainers: string;
  composeGroup: string;
  palettePlaceholder: string;
  paletteNoResults: string;
  paletteComposeStacks: string;
  paletteContainers: string;
  paletteNavigation: string;
  paletteQuickActions: string;
  paletteSettingsLang: string;
  settingsTitle: string;
  settingsSubtitle: string;
  settingsGeneral: string;
  settingsLanguage: string;
  settingsRefreshInterval: string;
  settingsConsole: string;
  settingsDefaultShell: string;
  settingsConsoleFontSize: string;
  settingsSystem: string;
  settingsCloseToTray: string;
  settingsCloseToTrayDesc: string;
  settingsStartOnLogin: string;
  settingsStartOnLoginDesc: string;
  settingsPaths: string;
  settingsWslcPath: string;
  settingsComposePath: string;
  settingsPathPlaceholder: string;
  settingsSave: string;
  settingsSaved: string;
  switchLanguage: string;
  openShell: string;
  toggleConsole: string;
  startAllContainers: string;
  stopAllContainers: string;
  pruneUnused: string;
  noContainers: string;
  noStacks: string;
  runContainer: string;
  startUp: string;
  startContainer: string;
  engineStopped: string;
  wake: string;
  shutdownEngine: string;
  shutdownEngineDesc: string;
  shutdownEngineConfirmTitle: string;
  shutdownEngineConfirmMsg: string;
  shutdownConfirmBtn: string;
  cancel: string;
  wakeEngine: string;
  wakeEngineDesc: string;
  sleepCardTitle: string;
  sleepCardDesc: string;
  settingsAppearance: string;
  settingsThemeSystem: string;
  settingsThemeSystemDesc: string;
  settingsThemeManual: string;
  settingsThemeManualDesc: string;
  themeDark: string;
  themeLight: string;
  themeSystemActive: string;
  runModalTitle: string;
  runImageLabel: string;
  runImagePlaceholder: string;
  runNameLabel: string;
  runNamePlaceholder: string;
  runNetworkLabel: string;
  runNetworkDefault: string;
  runPortsLabel: string;
  runExposedPorts: string;
  runAddAllPorts: string;
  runVolumesLabel: string;
  runEnvLabel: string;
  runCommandLabel: string;
  runRestartLabel: string;
  runAutoRemove: string;
  runAdvancedOptions: string;
  runEntrypointLabel: string;
  runWorkdirLabel: string;
  runLabelsLabel: string;
  runMemoryLabel: string;
  runCpusLabel: string;
  runStarting: string;
  runSubmit: string;
  envDiagTitle: string;
  envDiagSubtitle: string;
  envMissingBanner: string;
  envReady: string;
  envMissing: string;
  envBrowse: string;
  envRecheck: string;
  cloneContainer: string;
  buildImage: string;
  buildImageTitle: string;
  buildContextLabel: string;
  buildDockerfileLabel: string;
  buildTagLabel: string;
  buildArgsLabel: string;
  buildNoCache: string;
  buildStart: string;
  diskUsageTitle: string;
  systemPrune: string;
  pruneIncludeVolumes: string;
  openInExplorer: string;
  filesTab: string;
  overviewTab: string;
  uploadFile: string;
  uploadFolder: string;
  downloadFromContainer: string;
  containerDestPath: string;
  containerSrcPath: string;
  timestamps: string;
  exportLog: string;
  createVolume: string;
  createVolumeTitle: string;
  volumeNameLabel: string;
  volumeDriverLabel: string;
  volumeLabelsLabel: string;
  volumeOptionsLabel: string;
  creating: string;
  create: string;
  exploreFiles: string;
  newFolder: string;
  newFolderPlaceholder: string;
  emptyFolder: string;
  filePreview: string;
  loadTar: string;
  exportTar: string;
  colContainer: string;
  colImage: string;
  colCpuRam: string;
  colPorts: string;
  colStatus: string;
  colActions: string;
  colService: string;
  colRepository: string;
  colTag: string;
  colDigest: string;
  colSize: string;
  colUsage: string;
  colVolumeName: string;
  colDriver: string;
  colMountpoint: string;
  colNetwork: string;
  colNetworkId: string;
  colScope: string;
  colMode: string;
  filterContainersPlaceholder: string;
  filterImagesPlaceholder: string;
  filterVolumesPlaceholder: string;
  filterNetworksPlaceholder: string;
  localImagesSubtitle: string;
  persistentVolumesSubtitle: string;
  wslNetworksSubtitle: string;
  composeStacksSubtitle: string;
  registrySubtitle: string;
  createNetwork: string;
  noImagesFound: string;
  noVolumesFound: string;
  noNetworksFound: string;
  restartAction: string;
  inspectAction: string;
  removeAction: string;
  tagImageAction: string;
  pushRegistryAction: string;
  openInVSCode: string;
  editEnv: string;
  unregisterAction: string;
  signIn: string;
  hideLogin: string;
  logout: string;
  dismiss: string;
  done: string;
  pruning: string;
  pruneWarningDesc: string;
  clearLogs: string;
  pauseLogs: string;
  resumeLogs: string;
  closeAllTabs: string;
  filterLogsPlaceholder: string;
  hideTime: string;
  unused: string;
  paletteServices: string;
  paletteExecShell: string;
  paletteOpenShellDesc: string;
  paletteToggleConsoleDesc: string;
  paletteStoppedCount: string;
  palettePruneDesc: string;
  paletteRefreshDesc: string;
  paletteImagesCount: string;
  paletteVolumesDesc: string;
  paletteNetworksDesc: string;
  paletteRegistryDesc: string;
  paletteFooterNavigate: string;
  paletteFooterRun: string;
  paletteFooterPalette: string;
  paletteFooterConsole: string;
  settingsAutoUpdate: string;
  settingsAutoUpdateDesc: string;
  checkForUpdates: string;
  checkingUpdates: string;
  updateUpToDate: string;
  updateAvailable: string;
  updateDownloading: string;
  updateReady: string;
  downloadUpdate: string;
  installAndRestart: string;
  updateModalTitle: string;
  releaseNotes: string;
  retry: string;
}

const en: Translations = {
  navDashboard: "Dashboard",
  dashSubtitle: "Real-time telemetry across every running container",
  settingsBetaChannel: "Beta channel",
  settingsBetaChannelDesc: "Receive pre-releases before they are published as stable.",
  updatePrerelease: "Pre-release",
  updateProgressLabel: "Downloading update",
  settingsStartTab: "Start page",
  settingsStartTabDesc: "Tab shown when the app opens.",
  settingsAlertsTitle: "Resource alerts",
  settingsAlertsEnabled: "Enable alerts",
  settingsAlertsEnabledDesc: "Windows notification when a container stays above the limits.",
  settingsAlertCpu: "CPU limit (%)",
  settingsAlertMem: "Memory limit (%)",
  settingsAlertSeconds: "Sustained for (seconds)",
  rangePause: "Pause",
  rangeResume: "Resume",
  rangeFrozen: "Paused",
  rangeNoData: "No data in this range yet",
  dashSortBy: "Sort by",
  dashSortCpu: "CPU",
  dashSortMem: "Memory",
  dashSortNet: "Network",
  dashFilter: "Filter containers…",
  dashPin: "Pin to top",
  dashUnpin: "Unpin",
  healthTitle: "Health",
  healthAllGood: "All containers healthy",
  healthRestarting: "Restarting",
  healthUnhealthy: "Unhealthy",
  healthCrashed: "Crashed",
  healthPaused: "Paused",
  healthStopped: "stopped",
  settingsAutoRestartTitle: "Auto-restart on crash",
  settingsAutoRestartEnabled: "Automatically restart crashed containers",
  settingsAutoRestartDesc: "Restarts containers that exit with a non-zero code or die.",
  settingsAutoRestartMax: "Max attempts per crash",
  logLevelAll: "All",
  logLevelError: "Error",
  logLevelWarn: "Warn",
  copyLogs: "Copy",
  copyMetrics: "Copy",
  copiedShort: "Copied",
  exportCsv: "CSV",
  exportJson: "JSON",
  compareContainers: "Compare",
  compareTitle: "Compare containers",
  compareSubtitle: "Select 2 or 3 running containers to overlay their metrics",
  comparePickHint: "Select at least 2 containers above to compare.",
  diskSpaceTitle: "Disk space breakdown",
  diskSpaceSubtitle: "Largest images and volumes on disk",
  diskCleanBtn: "Clean up",
  diskTopImages: "Largest images",
  diskTopVolumes: "Largest volumes",
  stackMetricsTitle: "Stack metrics",
  stackByService: "by service",
  editCompose: "Edit docker-compose.yml",
  composeEditorTitle: "Compose editor",
  composeTabEdit: "Editor",
  composeTabDiff: "Visual diff",
  composeNoChanges: "No changes yet. Edit the compose file to preview the diff.",
  composeSaveOnly: "Save",
  composeSaveAndUp: "Save & Up",
  composeFormat: "Format",
  composeErrors: "errors",
  composeWarnings: "warnings",
  composeFixErrorsHint: "Fix YAML errors before running Up",
  waitingLogs: "Waiting for log output...",
  linesUnit: "lines",
  closeTab: "Close tab",
  newShellTab: "New Shell tab",
  stopAction: "Stop",
  startAction: "Start",
  liveLogsTitle: "Live logs",
  moreActions: "More actions",
  loadingContainers: "Loading containers...",
  imagesEmptyDesc: "Pull images from the Registry tab or run a stack.",
  runFromImageTitle: "Run container from image",
  inspectImageTitle: "Inspect image & layers",
  tagImageTitle: "Tag Image",
  sourceImageLabel: "Source image",
  targetRefLabel: "Target reference (registry/repo:tag)",
  metadataTitle: "Metadata",
  platformLabel: "Platform",
  sizeLabel: "Size",
  workingDirLabel: "Working Dir",
  exposedPortsLabel: "Exposed Ports",
  entrypointLabel: "Entrypoint",
  commandLabel: "Command",
  digestsTitle: "Digests",
  noLayerInfo: "No layer information",
  overviewTitle: "Overview",
  stateLabel: "State",
  liveResourcesTitle: "Live Resources",
  netIOLabel: "Net I/O",
  blockIOLabel: "Block I/O",
  portsTitle: "Ports",
  noPublishedPorts: "No published ports",
  mountsTitle: "Mounts",
  noMounts: "No mounts",
  noEnvVars: "No environment variables",
  systemTag: "System",
  createNetworkTitle: "Create Network",
  networkNameLabel: "Network Name",
  driverLabel: "Driver",
  gatewayOptionalLabel: "Gateway (optional)",
  internalNetworkLabel: "Internal network (restrict external access)",
  subnetLabel: "Subnet",
  gatewayLabel: "Gateway",
  internalLabel: "Internal",
  selectContainerConnect: "Select container to connect...",
  noContainersAttached: "No containers attached to this network.",
  loadingFiles: "Loading files...",
  nameLabel: "Name",
  createdLabel: "Created",
  mountpointLabel: "Mountpoint",
  notMountedByAny: "Not mounted by any container",
  noLabels: "No labels",
  warningsLabel: "Warnings",
  registryLoginTitle: "Registry Login",
  registryServerPh: "Server (optional, e.g. ghcr.io)",
  registryUserPh: "Username",
  registryPassPh: "Password or Personal Access Token",
  registryPullDirectPh: "Pull directly (e.g. nginx:alpine, postgres:16-alpine)",
  registrySearchPh: "Search Docker Hub repositories...",
  registrySearchTitle: "Search Docker Hub",
  colStars: "Stars",
  colPulls: "Pulls",
  colAction: "Action",
  viewTagsReadme: "View tags and README",
  officialTag: "Official",
  privateTag: "Private",
  loadingRepoDetails: "Loading repository details...",
  filterTagsPh: "Filter tags (e.g. alpine, 16, latest)...",
  noTagsFound: "No tags found for this filter.",
  secondsUnit: "seconds",
  templatesTitle: "Templates",
  templatesSaveBtn: "Save as template",
  templatesNamePlaceholder: "Template name…",
  templatesEmpty: "Save your current configuration to reuse it later in 1 click.",
  templatesDelete: "Delete template",
  dashLive: "LIVE",
  dashWaiting: "Collecting samples…",
  dashCpuTotal: "Total CPU",
  dashMemTotal: "Total memory",
  dashNetRate: "Network I/O",
  dashDiskRate: "Disk I/O",
  dashPids: "Processes",
  dashCpuHistory: "CPU by container",
  dashMemHistory: "Memory by container",
  dashNetHistory: "Network throughput",
  dashDiskHistory: "Disk throughput",
  dashTopConsumers: "Top consumers",
  dashMemShare: "Memory share",
  dashNoRunning: "No running containers. Start one to see live metrics.",
  dashHost: "of host",
  statsTitle: "Metrics",
  statsOpen: "Metrics & charts",
  statsCpu: "CPU",
  statsMemory: "Memory",
  statsNetwork: "Network",
  statsDisk: "Disk I/O",
  statsProcesses: "Processes",
  statsRx: "RX",
  statsTx: "TX",
  statsRead: "Read",
  statsWrite: "Write",
  statsPeak: "Peak",
  statsAvg: "Avg",
  statsLimit: "Limit",
  statsTotalRx: "Total received",
  statsTotalTx: "Total sent",
  statsNotRunning: "Container is not running — no live metrics.",
  navContainers: "Containers",
  navStacks: "Stacks",
  navImages: "Images",
  navVolumes: "Volumes",
  navNetworks: "Networks",
  navRegistry: "Registry",
  navSettings: "Settings",
  searchPlaceholder: "Search...",
  running: "running",
  total: "total",
  all: "All",
  stopped: "Stopped",
  refresh: "Refresh",
  prune: "Prune",
  console: "Console",
  registerStack: "Register Stack",
  groupLogs: "Group Logs",
  startAll: "Start All",
  stopAll: "Stop All",
  restartGroup: "Restart Group",
  linkFolder: "Link Folder",
  autoDetected: "Auto-detected",
  standaloneContainers: "Standalone Containers",
  composeGroup: "Compose Group",
  palettePlaceholder: "Search stacks, containers, views, or run a command...",
  paletteNoResults: "No matching commands",
  paletteComposeStacks: "Compose Stacks",
  paletteContainers: "Containers",
  paletteNavigation: "Navigation",
  paletteQuickActions: "Quick Actions",
  paletteSettingsLang: "Settings & Language",
  settingsTitle: "Settings",
  settingsSubtitle: "Configure language, polling, console behavior, and Windows integration",
  settingsGeneral: "General",
  settingsLanguage: "Interface & Tray Language",
  settingsRefreshInterval: "Refresh Interval",
  settingsConsole: "Integrated Console",
  settingsDefaultShell: "Default Container Shell",
  settingsConsoleFontSize: "Console Font Size",
  settingsSystem: "Windows Behavior",
  settingsCloseToTray: "Close to System Tray",
  settingsCloseToTrayDesc: "Hide window to tray instead of quitting when clicking close",
  settingsStartOnLogin: "Start on Windows Login",
  settingsStartOnLoginDesc: "Register wslc-desktop in Windows startup (HKCU Run)",
  settingsPaths: "Binary Overrides (Optional)",
  settingsWslcPath: "Custom wslc.exe Path",
  settingsComposePath: "Custom wslc-compose.exe Path",
  settingsPathPlaceholder: "Auto-detect from system PATH",
  settingsSave: "Save Settings",
  settingsSaved: "Settings saved",
  switchLanguage: "Switch Language to Español",
  openShell: "Open WSLC Shell",
  toggleConsole: "Toggle Integrated Console",
  startAllContainers: "Start All Stopped Containers",
  stopAllContainers: "Stop All Running Containers",
  pruneUnused: "Prune Unused Resources",
  noContainers: "No containers found",
  noStacks: "No stacks detected yet",
  runContainer: "Run Container",
  startUp: "Start / Up",
  startContainer: "Start",
  engineStopped: "Engine stopped",
  wake: "Wake",
  shutdownEngine: "Shutdown WSL Engine",
  shutdownEngineDesc: "Run wsl --shutdown and enter sleep mode to free RAM",
  shutdownEngineConfirmTitle: "Shutdown WSL Engine",
  shutdownEngineConfirmMsg:
    "Shut down WSL2 (wsl --shutdown) to free system RAM? All running containers, logs, and terminal sessions will be closed.",
  shutdownConfirmBtn: "Shutdown Engine",
  cancel: "Cancel",
  wakeEngine: "Wake WSL Engine",
  wakeEngineDesc: "Resume polling and reconnect to the WSL container engine",
  sleepCardTitle: "WSL engine is stopped",
  sleepCardDesc:
    "WSL2 was shut down to free system RAM. Wake the engine to manage your containers and stacks.",
  settingsAppearance: "Appearance",
  settingsThemeSystem: "Follow System Theme (Recommended)",
  settingsThemeSystemDesc: "Always prioritize Windows light or dark mode automatically",
  settingsThemeManual: "Light / Dark Mode",
  settingsThemeManualDesc: "Switch between light and pure black dark mode manually",
  themeDark: "Dark",
  themeLight: "Light",
  themeSystemActive: "System",
  runModalTitle: "Run Container",
  runImageLabel: "Image",
  runImagePlaceholder: "Select local image or type e.g. nginx:alpine",
  runNameLabel: "Container name (optional)",
  runNamePlaceholder: "e.g. local-redis",
  runNetworkLabel: "Network",
  runNetworkDefault: "default",
  runPortsLabel: "Port mappings (one per line, e.g. 127.0.0.1:8080:80)",
  runExposedPorts: "Exposed ports",
  runAddAllPorts: "Add all",
  runVolumesLabel: "Volumes (one per line, e.g. my_vol:/data)",
  runEnvLabel: "Environment variables (KEY=VALUE, one per line)",
  runCommandLabel: "Command override (optional)",
  runRestartLabel: "Restart policy",
  runAutoRemove: "Remove automatically when stopped (--rm)",
  runAdvancedOptions: "Advanced options",
  runEntrypointLabel: "Entrypoint (--entrypoint)",
  runWorkdirLabel: "Working directory (-w)",
  runLabelsLabel: "Labels (KEY=VALUE, one per line)",
  runMemoryLabel: "Memory limit (--memory)",
  runCpusLabel: "CPU limit (--cpus)",
  runStarting: "Starting...",
  runSubmit: "Run",
  envDiagTitle: "Environment Diagnostics",
  envDiagSubtitle: "Verify wsl.exe, wslc, and wslc-compose binaries or browse manually",
  envMissingBanner: "Some required WSL tools were not detected in PATH. Configure their paths or install them.",
  envReady: "Ready",
  envMissing: "Missing",
  envBrowse: "Browse...",
  envRecheck: "Re-check",
  cloneContainer: "Clone / Recreate",
  buildImage: "Build Image",
  buildImageTitle: "Build Image from Dockerfile",
  buildContextLabel: "Build context folder",
  buildDockerfileLabel: "Dockerfile path (optional)",
  buildTagLabel: "Image tag (-t)",
  buildArgsLabel: "Build args (KEY=VALUE, one per line)",
  buildNoCache: "Disable build cache (--no-cache)",
  buildStart: "Start Build",
  diskUsageTitle: "Disk Usage",
  systemPrune: "System Prune",
  pruneIncludeVolumes: "Include unused volumes",
  openInExplorer: "Open in Explorer",
  filesTab: "Files",
  overviewTab: "Overview",
  uploadFile: "Upload File",
  uploadFolder: "Upload Folder",
  downloadFromContainer: "Download from Container",
  containerDestPath: "Destination path inside container",
  containerSrcPath: "Source path inside container",
  timestamps: "Timestamps",
  exportLog: "Export .log",
  createVolume: "Create Volume",
  createVolumeTitle: "Create Volume",
  volumeNameLabel: "Volume name",
  volumeDriverLabel: "Driver (-d)",
  volumeLabelsLabel: "Labels (KEY=VALUE, one per line)",
  volumeOptionsLabel: "Driver options (KEY=VALUE, one per line)",
  creating: "Creating...",
  create: "Create",
  exploreFiles: "Explore Files",
  newFolder: "New Folder",
  newFolderPlaceholder: "Folder name",
  emptyFolder: "This folder is empty",
  filePreview: "File Preview",
  loadTar: "Load .tar",
  exportTar: "Export .tar",
  colContainer: "Container",
  colImage: "Image",
  colCpuRam: "CPU / RAM",
  colPorts: "Ports",
  colStatus: "Status",
  colActions: "Actions",
  colService: "Service",
  colRepository: "Repository",
  colTag: "Tag",
  colDigest: "Digest",
  colSize: "Size",
  colUsage: "Usage",
  colVolumeName: "Volume Name",
  colDriver: "Driver",
  colMountpoint: "Mountpoint",
  colNetwork: "Network",
  colNetworkId: "Network ID",
  colScope: "Scope",
  colMode: "Mode",
  filterContainersPlaceholder: "Filter by name, image, stack or ID...",
  filterImagesPlaceholder: "Filter by repository, tag, digest or ID...",
  filterVolumesPlaceholder: "Filter by volume name or mountpoint...",
  filterNetworksPlaceholder: "Filter by network name, driver or ID...",
  localImagesSubtitle: "local images",
  persistentVolumesSubtitle: "persistent volumes",
  wslNetworksSubtitle: "WSL networks",
  composeStacksSubtitle: "compose stack(s)",
  registrySubtitle: "Browse tags, inspect READMEs, manage registry sessions, and pull OCI images",
  createNetwork: "Create Network",
  noImagesFound: "No images found",
  noVolumesFound: "No volumes found",
  noNetworksFound: "No networks found",
  restartAction: "Restart",
  inspectAction: "Inspect",
  removeAction: "Remove",
  tagImageAction: "Tag image",
  pushRegistryAction: "Push to registry",
  openInVSCode: "Open in VS Code",
  editEnv: "Edit .env",
  unregisterAction: "Unregister",
  signIn: "Sign In",
  hideLogin: "Hide Login",
  logout: "Logout",
  dismiss: "Dismiss",
  done: "Done",
  pruning: "Pruning...",
  pruneWarningDesc:
    "This will permanently remove all stopped containers and unused images. Running containers will not be affected.",
  clearLogs: "Clear",
  pauseLogs: "Pause",
  resumeLogs: "Resume",
  closeAllTabs: "Close All",
  filterLogsPlaceholder: "Filter logs...",
  hideTime: "Hide time",
  unused: "Unused",
  paletteServices: "services",
  paletteExecShell: "exec interactive shell",
  paletteOpenShellDesc: "PowerShell / wslc CLI tab",
  paletteToggleConsoleDesc: "Show or hide bottom console dock",
  paletteStoppedCount: "stopped",
  palettePruneDesc: "Stopped containers, unused images, orphan volumes",
  paletteRefreshDesc: "Reload workspace state",
  paletteImagesCount: "images",
  paletteVolumesDesc: "Persistent WSL volumes",
  paletteNetworksDesc: "WSL bridge & compose networks",
  paletteRegistryDesc: "Docker Hub, tags, README, login",
  paletteFooterNavigate: "navigate",
  paletteFooterRun: "run",
  paletteFooterPalette: "palette",
  paletteFooterConsole: "console",
  settingsAutoUpdate: "Automatic Updates",
  settingsAutoUpdateDesc: "Automatically download new releases from GitHub in the background",
  checkForUpdates: "Check for Updates",
  checkingUpdates: "Checking for updates...",
  updateUpToDate: "You are up to date",
  updateAvailable: "Update available",
  updateDownloading: "Downloading update...",
  updateReady: "Update ready to install",
  downloadUpdate: "Download Update",
  installAndRestart: "Install & Restart",
  updateModalTitle: "Software Update",
  releaseNotes: "Release notes",
  retry: "Retry",
};

const es: Translations = {
  navDashboard: "Dashboard",
  dashSubtitle: "Telemetría en tiempo real de todos los contenedores activos",
  settingsBetaChannel: "Canal beta",
  settingsBetaChannelDesc: "Recibe pre-releases antes de que se publiquen como estables.",
  updatePrerelease: "Pre-release",
  updateProgressLabel: "Descargando actualización",
  settingsStartTab: "Pantalla de inicio",
  settingsStartTabDesc: "Pestaña que se muestra al abrir la app.",
  settingsAlertsTitle: "Alertas de recursos",
  settingsAlertsEnabled: "Activar alertas",
  settingsAlertsEnabledDesc: "Notificación de Windows cuando un contenedor supera los límites.",
  settingsAlertCpu: "Límite de CPU (%)",
  settingsAlertMem: "Límite de memoria (%)",
  settingsAlertSeconds: "Sostenido durante (segundos)",
  rangePause: "Pausar",
  rangeResume: "Reanudar",
  rangeFrozen: "En pausa",
  rangeNoData: "Aún no hay datos en este rango",
  dashSortBy: "Ordenar por",
  dashSortCpu: "CPU",
  dashSortMem: "Memoria",
  dashSortNet: "Red",
  dashFilter: "Filtrar contenedores…",
  dashPin: "Fijar arriba",
  dashUnpin: "Quitar fijado",
  healthTitle: "Salud",
  healthAllGood: "Todos los contenedores sanos",
  healthRestarting: "Reiniciándose",
  healthUnhealthy: "No saludable",
  healthCrashed: "Caído",
  healthPaused: "Pausado",
  healthStopped: "detenidos",
  settingsAutoRestartTitle: "Auto-reinicio ante caídas",
  settingsAutoRestartEnabled: "Reiniciar automáticamente contenedores caídos",
  settingsAutoRestartDesc: "Reinicia contenedores que terminen con error (código distinto de 0).",
  settingsAutoRestartMax: "Máximo de intentos por caída",
  logLevelAll: "Todos",
  logLevelError: "Error",
  logLevelWarn: "Warn",
  copyLogs: "Copiar",
  copyMetrics: "Copiar",
  copiedShort: "Copiado",
  exportCsv: "CSV",
  exportJson: "JSON",
  compareContainers: "Comparar",
  compareTitle: "Comparar contenedores",
  compareSubtitle: "Elige 2 o 3 contenedores activos para superponer sus gráficas",
  comparePickHint: "Selecciona al menos 2 contenedores arriba para comparar.",
  diskSpaceTitle: "Uso de espacio en disco",
  diskSpaceSubtitle: "Imágenes y volúmenes que más espacio ocupan",
  diskCleanBtn: "Limpiar",
  diskTopImages: "Imágenes más pesadas",
  diskTopVolumes: "Volúmenes más pesados",
  stackMetricsTitle: "Métricas del stack",
  stackByService: "por servicio",
  editCompose: "Editar docker-compose.yml",
  composeEditorTitle: "Editor de Compose",
  composeTabEdit: "Editor",
  composeTabDiff: "Diff visual",
  composeNoChanges: "Sin cambios todavía. Edita el archivo compose para ver el diff.",
  composeSaveOnly: "Guardar",
  composeSaveAndUp: "Guardar y Up",
  composeFormat: "Formatear",
  composeErrors: "errores",
  composeWarnings: "avisos",
  composeFixErrorsHint: "Corrige los errores de YAML antes de ejecutar Up",
  waitingLogs: "Esperando salida de logs...",
  linesUnit: "líneas",
  closeTab: "Cerrar pestaña",
  newShellTab: "Nueva pestaña Shell",
  stopAction: "Detener",
  startAction: "Iniciar",
  liveLogsTitle: "Logs en vivo",
  moreActions: "Más acciones",
  loadingContainers: "Cargando contenedores...",
  imagesEmptyDesc: "Descarga imágenes desde la pestaña Registry o ejecuta un stack.",
  runFromImageTitle: "Ejecutar contenedor desde imagen",
  inspectImageTitle: "Inspeccionar imagen y capas",
  tagImageTitle: "Etiquetar imagen",
  sourceImageLabel: "Imagen origen",
  targetRefLabel: "Referencia destino (registry/repo:tag)",
  metadataTitle: "Metadatos",
  platformLabel: "Plataforma",
  sizeLabel: "Tamaño",
  workingDirLabel: "Directorio de trabajo",
  exposedPortsLabel: "Puertos expuestos",
  entrypointLabel: "Entrypoint",
  commandLabel: "Comando",
  digestsTitle: "Digests",
  noLayerInfo: "Sin información de capas",
  overviewTitle: "Resumen",
  stateLabel: "Estado",
  liveResourcesTitle: "Recursos en vivo",
  netIOLabel: "Red E/S",
  blockIOLabel: "Disco E/S",
  portsTitle: "Puertos",
  noPublishedPorts: "Sin puertos publicados",
  mountsTitle: "Montajes",
  noMounts: "Sin montajes",
  noEnvVars: "Sin variables de entorno",
  systemTag: "Sistema",
  createNetworkTitle: "Crear red",
  networkNameLabel: "Nombre de la red",
  driverLabel: "Driver",
  gatewayOptionalLabel: "Gateway (opcional)",
  internalNetworkLabel: "Red interna (restringir acceso externo)",
  subnetLabel: "Subred",
  gatewayLabel: "Gateway",
  internalLabel: "Interna",
  selectContainerConnect: "Selecciona un contenedor para conectar...",
  noContainersAttached: "No hay contenedores conectados a esta red.",
  loadingFiles: "Cargando archivos...",
  nameLabel: "Nombre",
  createdLabel: "Creado",
  mountpointLabel: "Punto de montaje",
  notMountedByAny: "No montado por ningún contenedor",
  noLabels: "Sin etiquetas",
  warningsLabel: "Avisos",
  registryLoginTitle: "Iniciar sesión en Registry",
  registryServerPh: "Servidor (opcional, ej. ghcr.io)",
  registryUserPh: "Usuario",
  registryPassPh: "Contraseña o Personal Access Token",
  registryPullDirectPh: "Descargar directo (ej. nginx:alpine, postgres:16-alpine)",
  registrySearchPh: "Buscar repositorios en Docker Hub...",
  registrySearchTitle: "Buscar en Docker Hub",
  colStars: "Estrellas",
  colPulls: "Descargas",
  colAction: "Acción",
  viewTagsReadme: "Ver tags y README",
  officialTag: "Oficial",
  privateTag: "Privado",
  loadingRepoDetails: "Cargando detalles del repositorio...",
  filterTagsPh: "Filtrar tags (ej. alpine, 16, latest)...",
  noTagsFound: "No se encontraron tags para este filtro.",
  secondsUnit: "segundos",
  templatesTitle: "Plantillas",
  templatesSaveBtn: "Guardar plantilla",
  templatesNamePlaceholder: "Nombre de la plantilla…",
  templatesEmpty: "Guarda tu configuración actual para reutilizarla en 1 clic.",
  templatesDelete: "Eliminar plantilla",
  dashLive: "EN VIVO",
  dashWaiting: "Recolectando muestras…",
  dashCpuTotal: "CPU total",
  dashMemTotal: "Memoria total",
  dashNetRate: "Red E/S",
  dashDiskRate: "Disco E/S",
  dashPids: "Procesos",
  dashCpuHistory: "CPU por contenedor",
  dashMemHistory: "Memoria por contenedor",
  dashNetHistory: "Tráfico de red",
  dashDiskHistory: "Tráfico de disco",
  dashTopConsumers: "Mayores consumidores",
  dashMemShare: "Reparto de memoria",
  dashNoRunning: "No hay contenedores activos. Inicia uno para ver métricas en vivo.",
  dashHost: "del host",
  statsTitle: "Métricas",
  statsOpen: "Métricas y gráficas",
  statsCpu: "CPU",
  statsMemory: "Memoria",
  statsNetwork: "Red",
  statsDisk: "Disco E/S",
  statsProcesses: "Procesos",
  statsRx: "RX",
  statsTx: "TX",
  statsRead: "Lectura",
  statsWrite: "Escritura",
  statsPeak: "Pico",
  statsAvg: "Prom",
  statsLimit: "Límite",
  statsTotalRx: "Total recibido",
  statsTotalTx: "Total enviado",
  statsNotRunning: "El contenedor no está corriendo — sin métricas en vivo.",
  navContainers: "Contenedores",
  navStacks: "Stacks",
  navImages: "Imágenes",
  navVolumes: "Volúmenes",
  navNetworks: "Redes",
  navRegistry: "Registry",
  navSettings: "Ajustes",
  searchPlaceholder: "Buscar...",
  running: "activos",
  total: "total",
  all: "Todos",
  stopped: "Detenidos",
  refresh: "Actualizar",
  prune: "Limpiar",
  console: "Consola",
  registerStack: "Registrar Stack",
  groupLogs: "Logs de Grupo",
  startAll: "Iniciar Todos",
  stopAll: "Detener Todos",
  restartGroup: "Reiniciar Grupo",
  linkFolder: "Vincular Carpeta",
  autoDetected: "Auto-detectado",
  standaloneContainers: "Contenedores Independientes",
  composeGroup: "Grupo Compose",
  palettePlaceholder: "Buscar stacks, contenedores, vistas o ejecutar una acción...",
  paletteNoResults: "Sin comandos coincidentes",
  paletteComposeStacks: "Stacks Compose",
  paletteContainers: "Contenedores",
  paletteNavigation: "Navegación",
  paletteQuickActions: "Acciones Rápidas",
  paletteSettingsLang: "Ajustes e Idioma",
  settingsTitle: "Ajustes",
  settingsSubtitle: "Configura idioma, refresco, consola integrada e integración con Windows",
  settingsGeneral: "General",
  settingsLanguage: "Idioma de Interfaz y Bandeja",
  settingsRefreshInterval: "Intervalo de Refresco",
  settingsConsole: "Consola Integrada",
  settingsDefaultShell: "Shell por Defecto en Contenedores",
  settingsConsoleFontSize: "Tamaño de Fuente en Consola",
  settingsSystem: "Comportamiento en Windows",
  settingsCloseToTray: "Cerrar a la Bandeja del Sistema",
  settingsCloseToTrayDesc: "Ocultar la ventana en el tray al cerrar en lugar de salir",
  settingsStartOnLogin: "Iniciar con Windows",
  settingsStartOnLoginDesc: "Registrar wslc-desktop en el inicio automático de Windows (HKCU Run)",
  settingsPaths: "Rutas de Binarios (Opcional)",
  settingsWslcPath: "Ruta personalizada de wslc.exe",
  settingsComposePath: "Ruta personalizada de wslc-compose.exe",
  settingsPathPlaceholder: "Detectar automáticamente desde PATH",
  settingsSave: "Guardar Ajustes",
  settingsSaved: "Ajustes guardados",
  switchLanguage: "Cambiar Idioma a English",
  openShell: "Abrir Consola WSLC",
  toggleConsole: "Mostrar / Ocultar Consola",
  startAllContainers: "Iniciar Contenedores Detenidos",
  stopAllContainers: "Detener Contenedores Activos",
  pruneUnused: "Limpiar Recursos sin Uso",
  noContainers: "No se encontraron contenedores",
  noStacks: "No hay stacks detectados",
  runContainer: "Ejecutar Contenedor",
  startUp: "Iniciar / Up",
  startContainer: "Iniciar",
  engineStopped: "Motor apagado",
  wake: "Encender",
  shutdownEngine: "Apagar motor WSL",
  shutdownEngineDesc: "Ejecutar wsl --shutdown y entrar en modo reposo para liberar RAM",
  shutdownEngineConfirmTitle: "Apagar motor WSL",
  shutdownEngineConfirmMsg:
    "¿Apagar WSL2 (wsl --shutdown) para liberar memoria RAM? Se detendrán todos los contenedores, logs y sesiones de terminal activas.",
  shutdownConfirmBtn: "Apagar motor",
  cancel: "Cancelar",
  wakeEngine: "Encender motor WSL",
  wakeEngineDesc: "Reanudar el sondeo y reconectar con el motor de contenedores WSL",
  sleepCardTitle: "Motor WSL apagado",
  sleepCardDesc:
    "WSL2 se apagó para liberar memoria RAM. Enciende el motor para gestionar tus contenedores y stacks.",
  settingsAppearance: "Apariencia",
  settingsThemeSystem: "Usar tono del sistema (Recomendado)",
  settingsThemeSystemDesc: "Prioriza siempre el modo claro u oscuro de Windows automáticamente",
  settingsThemeManual: "Modo Claro / Oscuro",
  settingsThemeManualDesc: "Cambia manualmente entre modo claro y modo oscuro negro puro",
  themeDark: "Oscuro",
  themeLight: "Claro",
  themeSystemActive: "Sistema",
  runModalTitle: "Ejecutar Contenedor",
  runImageLabel: "Imagen",
  runImagePlaceholder: "Elige una imagen local o escribe ej. nginx:alpine",
  runNameLabel: "Nombre del contenedor (opcional)",
  runNamePlaceholder: "ej. local-redis",
  runNetworkLabel: "Red",
  runNetworkDefault: "default",
  runPortsLabel: "Puertos (uno por línea, ej. 127.0.0.1:8080:80)",
  runExposedPorts: "Puertos expuestos",
  runAddAllPorts: "Agregar todos",
  runVolumesLabel: "Volúmenes (uno por línea, ej. my_vol:/data)",
  runEnvLabel: "Variables de entorno (CLAVE=VALOR, una por línea)",
  runCommandLabel: "Comando personalizado (opcional)",
  runRestartLabel: "Política de reinicio",
  runAutoRemove: "Eliminar automáticamente al detenerse (--rm)",
  runAdvancedOptions: "Opciones avanzadas",
  runEntrypointLabel: "Entrypoint (--entrypoint)",
  runWorkdirLabel: "Directorio de trabajo (-w)",
  runLabelsLabel: "Etiquetas (CLAVE=VALOR, una por línea)",
  runMemoryLabel: "Límite de memoria (--memory)",
  runCpusLabel: "Límite de CPU (--cpus)",
  runStarting: "Iniciando...",
  runSubmit: "Ejecutar",
  envDiagTitle: "Diagnóstico de Dependencias",
  envDiagSubtitle: "Verifica wsl.exe, wslc y wslc-compose o selecciona sus rutas manualmente",
  envMissingBanner: "Faltan herramientas WSL en PATH. Configura sus rutas manualmente o instálalas.",
  envReady: "Listo",
  envMissing: "Faltante",
  envBrowse: "Buscar...",
  envRecheck: "Verificar",
  cloneContainer: "Clonar / Recrear",
  buildImage: "Construir Imagen",
  buildImageTitle: "Construir Imagen desde Dockerfile",
  buildContextLabel: "Carpeta de contexto",
  buildDockerfileLabel: "Ruta de Dockerfile (opcional)",
  buildTagLabel: "Tag de imagen (-t)",
  buildArgsLabel: "Argumentos de build (CLAVE=VALOR, uno por línea)",
  buildNoCache: "Desactivar caché de build (--no-cache)",
  buildStart: "Iniciar Build",
  diskUsageTitle: "Uso de Disco",
  systemPrune: "Limpieza del Sistema",
  pruneIncludeVolumes: "Incluir volúmenes sin uso",
  openInExplorer: "Abrir en Explorador",
  filesTab: "Archivos",
  overviewTab: "Resumen",
  uploadFile: "Subir Archivo",
  uploadFolder: "Subir Carpeta",
  downloadFromContainer: "Descargar del Contenedor",
  containerDestPath: "Ruta destino dentro del contenedor",
  containerSrcPath: "Ruta origen dentro del contenedor",
  timestamps: "Timestamps",
  exportLog: "Exportar .log",
  createVolume: "Crear Volumen",
  createVolumeTitle: "Crear Volumen",
  volumeNameLabel: "Nombre del volumen",
  volumeDriverLabel: "Driver (-d)",
  volumeLabelsLabel: "Etiquetas (CLAVE=VALOR, una por línea)",
  volumeOptionsLabel: "Opciones del driver (CLAVE=VALOR, una por línea)",
  creating: "Creando...",
  create: "Crear",
  exploreFiles: "Explorar Archivos",
  newFolder: "Nueva Carpeta",
  newFolderPlaceholder: "Nombre de carpeta",
  emptyFolder: "Esta carpeta está vacía",
  filePreview: "Vista previa",
  loadTar: "Cargar .tar",
  exportTar: "Exportar .tar",
  colContainer: "Contenedor",
  colImage: "Imagen",
  colCpuRam: "CPU / RAM",
  colPorts: "Puertos",
  colStatus: "Estado",
  colActions: "Acciones",
  colService: "Servicio",
  colRepository: "Repositorio",
  colTag: "Tag",
  colDigest: "Digest",
  colSize: "Tamaño",
  colUsage: "Uso",
  colVolumeName: "Nombre del Volumen",
  colDriver: "Driver",
  colMountpoint: "Punto de Montaje",
  colNetwork: "Red",
  colNetworkId: "ID de Red",
  colScope: "Ámbito",
  colMode: "Modo",
  filterContainersPlaceholder: "Filtrar por nombre, imagen, stack o ID...",
  filterImagesPlaceholder: "Filtrar por repositorio, tag, digest o ID...",
  filterVolumesPlaceholder: "Filtrar por nombre de volumen o montaje...",
  filterNetworksPlaceholder: "Filtrar por nombre de red, driver o ID...",
  localImagesSubtitle: "imágenes locales",
  persistentVolumesSubtitle: "volúmenes persistentes",
  wslNetworksSubtitle: "redes WSL",
  composeStacksSubtitle: "stack(s) compose",
  registrySubtitle: "Explora tags, lee READMEs, gestiona sesiones y descarga imágenes OCI",
  createNetwork: "Crear Red",
  noImagesFound: "No se encontraron imágenes",
  noVolumesFound: "No se encontraron volúmenes",
  noNetworksFound: "No se encontraron redes",
  restartAction: "Reiniciar",
  inspectAction: "Inspeccionar",
  removeAction: "Eliminar",
  tagImageAction: "Etiquetar imagen",
  pushRegistryAction: "Subir al registro",
  openInVSCode: "Abrir en VS Code",
  editEnv: "Editar .env",
  unregisterAction: "Desvincular",
  signIn: "Iniciar Sesión",
  hideLogin: "Ocultar Login",
  logout: "Cerrar Sesión",
  dismiss: "Cerrar",
  done: "Listo",
  pruning: "Limpiando...",
  pruneWarningDesc:
    "Esto eliminará permanentemente todos los contenedores detenidos e imágenes sin uso. Los contenedores activos no se verán afectados.",
  clearLogs: "Limpiar",
  pauseLogs: "Pausar",
  resumeLogs: "Reanudar",
  closeAllTabs: "Cerrar Todo",
  filterLogsPlaceholder: "Filtrar logs...",
  hideTime: "Ocultar hora",
  unused: "Sin uso",
  paletteServices: "servicios",
  paletteExecShell: "abrir shell interactiva",
  paletteOpenShellDesc: "Pestaña de PowerShell / wslc CLI",
  paletteToggleConsoleDesc: "Mostrar u ocultar la consola inferior",
  paletteStoppedCount: "detenidos",
  palettePruneDesc: "Contenedores detenidos, imágenes sin uso y volúmenes huérfanos",
  paletteRefreshDesc: "Recargar el estado del espacio de trabajo",
  paletteImagesCount: "imágenes",
  paletteVolumesDesc: "Volúmenes persistentes de WSL",
  paletteNetworksDesc: "Redes bridge y compose de WSL",
  paletteRegistryDesc: "Docker Hub, tags, README, inicio de sesión",
  paletteFooterNavigate: "navegar",
  paletteFooterRun: "ejecutar",
  paletteFooterPalette: "paleta",
  paletteFooterConsole: "consola",
  settingsAutoUpdate: "Actualizaciones Automáticas",
  settingsAutoUpdateDesc: "Descargar nuevas versiones desde GitHub automáticamente en segundo plano",
  checkForUpdates: "Buscar actualizaciones",
  checkingUpdates: "Buscando actualizaciones...",
  updateUpToDate: "Estás en la última versión",
  updateAvailable: "Actualización disponible",
  updateDownloading: "Descargando actualización...",
  updateReady: "Actualización lista para instalar",
  downloadUpdate: "Descargar actualización",
  installAndRestart: "Instalar y reiniciar",
  updateModalTitle: "Actualización de Software",
  releaseNotes: "Notas de la versión",
  retry: "Reintentar",
};

export function getTranslations(lang: string): Translations {
  return lang === "es" ? es : en;
}
