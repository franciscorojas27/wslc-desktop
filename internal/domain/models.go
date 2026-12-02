package domain

type PortMapping struct {
	HostIP        string `json:"hostIp"`
	HostPort      int    `json:"hostPort"`
	ContainerPort int    `json:"containerPort"`
	Protocol      string `json:"protocol"`
	Address       string `json:"address"`
	URL           string `json:"url"`
}

type Container struct {
	ID             string        `json:"id"`
	ShortID        string        `json:"shortId"`
	Name           string        `json:"name"`
	Image          string        `json:"image"`
	State          string        `json:"state"`
	Status         string        `json:"status"`
	CreatedAt      string        `json:"createdAt"`
	RunningFor     string        `json:"runningFor"`
	Ports          []PortMapping `json:"ports"`
	Networks       []string      `json:"networks"`
	ComposeProject string        `json:"composeProject"`
	ComposeService string        `json:"composeService"`
}

type ContainerMount struct {
	Type        string `json:"type"`
	Name        string `json:"name"`
	Source      string `json:"source"`
	Destination string `json:"destination"`
	ReadWrite   bool   `json:"readWrite"`
}

type ContainerNetworkInfo struct {
	Name       string `json:"name"`
	IPAddress  string `json:"ipAddress"`
	Gateway    string `json:"gateway"`
	MacAddress string `json:"macAddress"`
}

type EnvVar struct {
	Key       string `json:"key"`
	Value     string `json:"value"`
	Sensitive bool   `json:"sensitive"`
}

type ContainerInspect struct {
	ID         string                 `json:"id"`
	ShortID    string                 `json:"shortId"`
	Name       string                 `json:"name"`
	Image      string                 `json:"image"`
	State      string                 `json:"state"`
	Running    bool                   `json:"running"`
	ExitCode   int                    `json:"exitCode"`
	CreatedAt  string                 `json:"createdAt"`
	StartedAt  string                 `json:"startedAt"`
	FinishedAt string                 `json:"finishedAt"`
	WorkingDir string                 `json:"workingDir"`
	User       string                 `json:"user"`
	Entrypoint []string               `json:"entrypoint"`
	Command    []string               `json:"command"`
	IPAddress  string                 `json:"ipAddress"`
	Networks   []ContainerNetworkInfo `json:"networks"`
	Ports      []PortMapping          `json:"ports"`
	Mounts     []ContainerMount       `json:"mounts"`
	Env        []EnvVar               `json:"env"`
	Labels     map[string]string      `json:"labels"`
}

type ContainerStats struct {
	ID       string `json:"id"`
	ShortID  string `json:"shortId"`
	Name     string `json:"name"`
	CPUPerc  string `json:"cpuPerc"`
	MemUsage string `json:"memUsage"`
	MemPerc  string `json:"memPerc"`
	NetIO    string `json:"netIO"`
	BlockIO  string `json:"blockIO"`
	PIDs     int    `json:"pids"`
}

type StatsSnapshotEvent struct {
	StreamID string           `json:"streamId"`
	Items    []ContainerStats `json:"items"`
}

type RunContainerRequest struct {
	Image      string   `json:"image"`
	Name       string   `json:"name"`
	Network    string   `json:"network"`
	Ports      []string `json:"ports"`
	Volumes    []string `json:"volumes"`
	Env        []string `json:"env"`
	Command    string   `json:"command"`
	Restart    string   `json:"restart"`
	AutoRemove bool     `json:"autoRemove"`
	Entrypoint string   `json:"entrypoint"`
	Workdir    string   `json:"workdir"`
	Labels     []string `json:"labels"`
	Memory     string   `json:"memory"`
	CPUs       string   `json:"cpus"`
}

type Image struct {
	ID           string `json:"id"`
	Repository   string `json:"repository"`
	Tag          string `json:"tag"`
	Reference    string `json:"reference"`
	Digest       string `json:"digest"`
	ShortDigest  string `json:"shortDigest"`
	Size         string `json:"size"`
	CreatedSince string `json:"createdSince"`
	Containers   int    `json:"containers"`
	InUse        bool   `json:"inUse"`
}

type ImageInspect struct {
	ID           string            `json:"id"`
	Reference    string            `json:"reference"`
	Architecture string            `json:"architecture"`
	OS           string            `json:"os"`
	Created      string            `json:"created"`
	Size         int64             `json:"size"`
	SizeLabel    string            `json:"sizeLabel"`
	RepoTags     []string          `json:"repoTags"`
	RepoDigests  []string          `json:"repoDigests"`
	Layers       []string          `json:"layers"`
	Entrypoint   []string          `json:"entrypoint"`
	Command      []string          `json:"command"`
	WorkingDir   string            `json:"workingDir"`
	User         string            `json:"user"`
	ExposedPorts []string          `json:"exposedPorts"`
	Env          []EnvVar          `json:"env"`
	Labels       map[string]string `json:"labels"`
}

type Volume struct {
	Name       string `json:"name"`
	Driver     string `json:"driver"`
	Mountpoint string `json:"mountpoint"`
	Scope      string `json:"scope"`
	Size       string `json:"size"`
}

type CreateVolumeRequest struct {
	Name    string   `json:"name"`
	Driver  string   `json:"driver"`
	Labels  []string `json:"labels"`
	Options []string `json:"options"`
}

type Network struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Driver    string `json:"driver"`
	Scope     string `json:"scope"`
	Internal  bool   `json:"internal"`
	IPv6      bool   `json:"ipv6"`
	CreatedAt string `json:"createdAt"`
	BuiltIn   bool   `json:"builtIn"`
}

type NetworkContainer struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	IPv4Address string `json:"ipv4Address"`
	MacAddress  string `json:"macAddress"`
}

type NetworkInspect struct {
	ID         string             `json:"id"`
	Name       string             `json:"name"`
	Driver     string             `json:"driver"`
	Scope      string             `json:"scope"`
	Internal   bool               `json:"internal"`
	EnableIPv6 bool               `json:"enableIpv6"`
	Created    string             `json:"created"`
	Subnet     string             `json:"subnet"`
	Gateway    string             `json:"gateway"`
	Labels     map[string]string  `json:"labels"`
	Containers []NetworkContainer `json:"containers"`
}

type CreateNetworkRequest struct {
	Name     string `json:"name"`
	Driver   string `json:"driver"`
	Subnet   string `json:"subnet"`
	Gateway  string `json:"gateway"`
	Internal bool   `json:"internal"`
	IPv6     bool   `json:"ipv6"`
}

type StackRecord struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	ProjectName string `json:"projectName"`
	Directory   string `json:"directory"`
	ComposeFile string `json:"composeFile"`
	CreatedAt   string `json:"createdAt"`
}

type StackService struct {
	Name          string        `json:"name"`
	ContainerName string        `json:"containerName"`
	Image         string        `json:"image"`
	State         string        `json:"state"`
	Status        string        `json:"status"`
	ContainerID   string        `json:"containerId"`
	Ports         []PortMapping `json:"ports"`
}

type Stack struct {
	ID           string         `json:"id"`
	Name         string         `json:"name"`
	ProjectName  string         `json:"projectName"`
	Directory    string         `json:"directory"`
	ComposeFile  string         `json:"composeFile"`
	Discovered   bool           `json:"discovered"`
	Services     []StackService `json:"services"`
	RunningCount int            `json:"runningCount"`
	TotalCount   int            `json:"totalCount"`
	Status       string         `json:"status"`
	CreatedAt    string         `json:"createdAt"`
}

type StackEnvFile struct {
	StackID string `json:"stackId"`
	Path    string `json:"path"`
	Content string `json:"content"`
	Exists  bool   `json:"exists"`
}

type LogSession struct {
	SessionID     string   `json:"sessionId"`
	ContainerID   string   `json:"containerId"`
	ContainerName string   `json:"containerName"`
	IsGroup       bool     `json:"isGroup"`
	ProjectName   string   `json:"projectName"`
	Services      []string `json:"services"`
}

type LogLine struct {
	SessionID   string `json:"sessionId"`
	ContainerID string `json:"containerId"`
	ServiceName string `json:"serviceName"`
	Stream      string `json:"stream"`
	Text        string `json:"text"`
	Timestamp   string `json:"timestamp"`
}

type TrayCommandEvent struct {
	Action      string `json:"action"`
	TargetID    string `json:"targetId"`
	TargetName  string `json:"targetName"`
	ProjectName string `json:"projectName"`
}

type LogClosedEvent struct {
	SessionID   string `json:"sessionId"`
	ContainerID string `json:"containerId"`
	Reason      string `json:"reason"`
}

type TerminalSession struct {
	SessionID     string `json:"sessionId"`
	Kind          string `json:"kind"`
	Title         string `json:"title"`
	ContainerID   string `json:"containerId"`
	ContainerName string `json:"containerName"`
	UsePTY        bool   `json:"usePty"`
}

type TerminalOutputEvent struct {
	SessionID string `json:"sessionId"`
	Data      string `json:"data"`
}

type TerminalClosedEvent struct {
	SessionID string `json:"sessionId"`
	Reason    string `json:"reason"`
}

type SystemSummary struct {
	RunningContainers int    `json:"runningContainers"`
	TotalContainers   int    `json:"totalContainers"`
	ImagesCount       int    `json:"imagesCount"`
	VolumesCount      int    `json:"volumesCount"`
	NetworksCount     int    `json:"networksCount"`
	StacksCount       int    `json:"stacksCount"`
	WSLCReady         bool   `json:"wslcReady"`
	ComposeReady      bool   `json:"composeReady"`
	EngineSleeping    bool   `json:"engineSleeping"`
	Error             string `json:"error"`
}

type EngineStateEvent struct {
	Sleeping bool `json:"sleeping"`
}

type OperationEvent struct {
	ID        string `json:"id"`
	Target    string `json:"target"`
	Action    string `json:"action"`
	Status    string `json:"status"`
	Message   string `json:"message"`
	Timestamp string `json:"timestamp"`
}

type RegistrySearchResult struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	StarCount   int    `json:"starCount"`
	PullCount   int64  `json:"pullCount"`
	IsOfficial  bool   `json:"isOfficial"`
}

type RegistryLoginRequest struct {
	Server   string `json:"server"`
	Username string `json:"username"`
	Password string `json:"password"`
}

type RegistryProfile struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Server    string `json:"server"`
	Username  string `json:"username"`
	Active    bool   `json:"active"`
	UpdatedAt string `json:"updatedAt"`
}

type RegistryRepoDetail struct {
	Namespace       string `json:"namespace"`
	Name            string `json:"name"`
	FullName        string `json:"fullName"`
	Description     string `json:"description"`
	FullDescription string `json:"fullDescription"`
	StarCount       int    `json:"starCount"`
	PullCount       int64  `json:"pullCount"`
	IsOfficial      bool   `json:"isOfficial"`
	IsPrivate       bool   `json:"isPrivate"`
	LastUpdated     string `json:"lastUpdated"`
}

type RegistryTag struct {
	Name          string   `json:"name"`
	Digest        string   `json:"digest"`
	ShortDigest   string   `json:"shortDigest"`
	SizeBytes     int64    `json:"sizeBytes"`
	SizeFormatted string   `json:"sizeFormatted"`
	LastUpdated   string   `json:"lastUpdated"`
	Architectures []string `json:"architectures"`
}

type RegistryTagPage struct {
	Tags       []RegistryTag `json:"tags"`
	Page       int           `json:"page"`
	HasMore    bool          `json:"hasMore"`
	TotalCount int           `json:"totalCount"`
}

type RegistryUserRepo struct {
	Namespace   string `json:"namespace"`
	Name        string `json:"name"`
	FullName    string `json:"fullName"`
	Description string `json:"description"`
	IsPrivate   bool   `json:"isPrivate"`
	StarCount   int    `json:"starCount"`
	PullCount   int64  `json:"pullCount"`
	LastUpdated string `json:"lastUpdated"`
}

type PullProgressEvent struct {
	SessionID string `json:"sessionId"`
	Image     string `json:"image"`
	Action    string `json:"action"`
	Percent   int    `json:"percent"`
	Detail    string `json:"detail"`
	Status    string `json:"status"`
	Done      bool   `json:"done"`
	Error     string `json:"error"`
}

type PruneSummary struct {
	OperationID       string   `json:"operationId"`
	RemovedContainers int      `json:"removedContainers"`
	RemovedImages     int      `json:"removedImages"`
	RemovedVolumes    int      `json:"removedVolumes"`
	Errors            []string `json:"errors"`
}

type ToolDiagnostic struct {
	Name      string `json:"name"`
	Available bool   `json:"available"`
	Path      string `json:"path"`
	Version   string `json:"version"`
	Error     string `json:"error"`
}

type EnvironmentStatus struct {
	WSL      ToolDiagnostic `json:"wsl"`
	WSLC     ToolDiagnostic `json:"wslc"`
	Compose  ToolDiagnostic `json:"compose"`
	AllReady bool           `json:"allReady"`
}

type BuildImageRequest struct {
	ContextDir string   `json:"contextDir"`
	Dockerfile string   `json:"dockerfile"`
	Tag        string   `json:"tag"`
	BuildArgs  []string `json:"buildArgs"`
	NoCache    bool     `json:"noCache"`
}

type DiskUsageItem struct {
	Type        string `json:"type"`
	TotalCount  int    `json:"totalCount"`
	ActiveCount int    `json:"activeCount"`
	SizeBytes   int64  `json:"sizeBytes"`
	SizeLabel   string `json:"sizeLabel"`
}

type DiskUsageSummary struct {
	Images     DiskUsageItem `json:"images"`
	Containers DiskUsageItem `json:"containers"`
	Volumes    DiskUsageItem `json:"volumes"`
	TotalBytes int64         `json:"totalBytes"`
	TotalLabel string        `json:"totalLabel"`
	Source     string        `json:"source"`
}

type VolumeInspect struct {
	Name       string            `json:"name"`
	Driver     string            `json:"driver"`
	Scope      string            `json:"scope"`
	Mountpoint string            `json:"mountpoint"`
	CreatedAt  string            `json:"createdAt"`
	Size       string            `json:"size"`
	Labels     map[string]string `json:"labels"`
	Containers []string          `json:"containers"`
}

type VolumeFileEntry struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	IsDir     bool   `json:"isDir"`
	SizeBytes int64  `json:"sizeBytes"`
	SizeLabel string `json:"sizeLabel"`
	ModTime   string `json:"modTime"`
}


type UpdateStatus struct {
	CurrentVersion   string `json:"currentVersion"`
	State            string `json:"state"`
	AvailableVersion string `json:"availableVersion,omitempty"`
	ReleaseName      string `json:"releaseName,omitempty"`
	ReleaseNotes     string `json:"releaseNotes,omitempty"`
	Error            string `json:"error,omitempty"`
	Progress         int    `json:"progress"`
	Downloaded       int64  `json:"downloaded"`
	Total            int64  `json:"total"`
	Prerelease       bool   `json:"prerelease"`
}
