package platform

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"

	"wslc-desktop/internal/domain"
)

type WSLCClient struct {
	runner *CommandRunner
}

func NewWSLCClient(runner *CommandRunner) *WSLCClient {
	return &WSLCClient{runner: runner}
}

func (c *WSLCClient) IsAvailable() bool {
	_, err := c.runner.ResolveWSLC()
	return err == nil
}

func (c *WSLCClient) ShutdownWSL(ctx context.Context) error {
	bin, err := c.runner.ResolveBinary("wsl.exe", "wsl")
	if err != nil {
		return err
	}
	_, err = c.runner.Run(ctx, bin, "", "--shutdown")
	return err
}

func (c *WSLCClient) runWSLC(ctx context.Context, args ...string) (string, error) {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return "", err
	}
	return c.runner.Run(ctx, bin, "", args...)
}

type rawWSLCContainer struct {
	ID         string `json:"ID"`
	Names      string `json:"Names"`
	Image      string `json:"Image"`
	State      string `json:"State"`
	Status     string `json:"Status"`
	CreatedAt  string `json:"CreatedAt"`
	RunningFor string `json:"RunningFor"`
	Ports      string `json:"Ports"`
	Networks   string `json:"Networks"`
	Labels     string `json:"Labels"`
}

type wslContainerMetadata struct {
	V1 struct {
		Ports []struct {
			BindingAddress string `json:"BindingAddress"`
			ContainerPort  int    `json:"ContainerPort"`
			HostPort       int    `json:"HostPort"`
			Protocol       int    `json:"Protocol"`
		} `json:"Ports"`
	} `json:"V1"`
}

func (c *WSLCClient) ListContainers(ctx context.Context) ([]domain.Container, error) {
	out, err := c.runWSLC(ctx, "list", "--all", "--format", "json")
	if err != nil {
		return nil, err
	}

	containers := make([]domain.Container, 0)
	for _, line := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || !strings.HasPrefix(trimmed, "{") {
			continue
		}
		var raw rawWSLCContainer
		if unmarshalErr := json.Unmarshal([]byte(trimmed), &raw); unmarshalErr != nil {
			continue
		}
		containers = append(containers, mapRawContainer(raw))
	}

	sort.Slice(containers, func(i, j int) bool {
		if containers[i].State != containers[j].State {
			if containers[i].State == "running" {
				return true
			}
			if containers[j].State == "running" {
				return false
			}
		}
		return strings.ToLower(containers[i].Name) < strings.ToLower(containers[j].Name)
	})

	return containers, nil
}

func mapRawContainer(raw rawWSLCContainer) domain.Container {
	id := strings.TrimSpace(raw.ID)
	shortID := id
	if len(shortID) > 12 {
		shortID = shortID[:12]
	}

	name := strings.TrimPrefix(strings.TrimSpace(raw.Names), "/")
	state := normalizeContainerState(raw.State, raw.Status)
	labels := parseWSLCContainerLabels(raw.Labels)
	ports := extractContainerPorts(raw.Ports, labels["com.microsoft.wsl.container.metadata"])

	var networks []string
	for _, n := range strings.Split(raw.Networks, ",") {
		cleaned := strings.TrimSpace(n)
		if cleaned != "" {
			networks = append(networks, cleaned)
		}
	}

	return domain.Container{
		ID:             id,
		ShortID:        shortID,
		Name:           name,
		Image:          strings.TrimSpace(raw.Image),
		State:          state,
		Status:         strings.TrimSpace(raw.Status),
		CreatedAt:      strings.TrimSpace(raw.CreatedAt),
		RunningFor:     strings.TrimSpace(raw.RunningFor),
		Ports:          ports,
		Networks:       networks,
		ComposeProject: labels["com.wslc.compose.project"],
		ComposeService: labels["com.wslc.compose.service"],
	}
}

func normalizeContainerState(state string, status string) string {
	s := strings.ToLower(strings.TrimSpace(state))
	if s != "" {
		return s
	}
	lower := strings.ToLower(strings.TrimSpace(status))
	switch {
	case strings.HasPrefix(lower, "up"), strings.HasPrefix(lower, "running"):
		return "running"
	case strings.HasPrefix(lower, "exited"):
		return "exited"
	case strings.HasPrefix(lower, "paused"):
		return "paused"
	case strings.HasPrefix(lower, "restarting"):
		return "restarting"
	case strings.HasPrefix(lower, "created"):
		return "created"
	default:
		return "unknown"
	}
}

func parseWSLCContainerLabels(raw string) map[string]string {
	labels := make(map[string]string)
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return labels
	}

	depth := 0
	inQuote := false
	escaped := false
	start := 0

	consumePart := func(part string) {
		if k, v, ok := strings.Cut(strings.TrimSpace(part), "="); ok && k != "" {
			labels[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}

	for i := 0; i < len(trimmed); i++ {
		ch := trimmed[i]
		if escaped {
			escaped = false
			continue
		}
		if ch == '\\' && inQuote {
			escaped = true
			continue
		}
		if ch == '"' {
			inQuote = !inQuote
			continue
		}
		if !inQuote {
			switch ch {
			case '{', '[':
				depth++
			case '}', ']':
				if depth > 0 {
					depth--
				}
			case ',':
				if depth == 0 {
					consumePart(trimmed[start:i])
					start = i + 1
				}
			}
		}
	}
	if start < len(trimmed) {
		consumePart(trimmed[start:])
	}
	return labels
}

func extractContainerPorts(portsField string, metadataJSON string) []domain.PortMapping {
	seen := make(map[string]bool)
	result := make([]domain.PortMapping, 0)

	addPort := func(hostIP string, hostPort int, containerPort int, proto string) {
		if hostPort <= 0 {
			return
		}
		ip := strings.TrimSpace(hostIP)
		if ip == "" || ip == "0.0.0.0" || ip == "::" {
			ip = "127.0.0.1"
		}
		if proto == "" {
			proto = "tcp"
		}
		key := fmt.Sprintf("%s:%d->%d/%s", ip, hostPort, containerPort, proto)
		if seen[key] {
			return
		}
		seen[key] = true
		addr := fmt.Sprintf("%s:%d", ip, hostPort)
		result = append(result, domain.PortMapping{
			HostIP:        ip,
			HostPort:      hostPort,
			ContainerPort: containerPort,
			Protocol:      proto,
			Address:       addr,
			URL:           "http://" + addr,
		})
	}

	if metadataJSON != "" {
		var meta wslContainerMetadata
		if err := json.Unmarshal([]byte(metadataJSON), &meta); err == nil {
			for _, p := range meta.V1.Ports {
				proto := "tcp"
				if p.Protocol == 17 {
					proto = "udp"
				}
				addPort(p.BindingAddress, p.HostPort, p.ContainerPort, proto)
			}
		}
	}

	for _, entry := range strings.Split(portsField, ",") {
		part := strings.TrimSpace(entry)
		if part == "" || !strings.Contains(part, "->") {
			continue
		}
		hostSide, containerSide, ok := strings.Cut(part, "->")
		if !ok {
			continue
		}
		hostIP := "127.0.0.1"
		hostPortStr := strings.TrimSpace(hostSide)
		if idx := strings.LastIndex(hostPortStr, ":"); idx >= 0 {
			hostIP = strings.Trim(hostPortStr[:idx], "[]")
			hostPortStr = hostPortStr[idx+1:]
		}
		hostPort, err := strconv.Atoi(hostPortStr)
		if err != nil {
			continue
		}
		containerPortStr := strings.TrimSpace(containerSide)
		proto := "tcp"
		if pStr, pr, hasProto := strings.Cut(containerPortStr, "/"); hasProto {
			containerPortStr = pStr
			proto = strings.ToLower(strings.TrimSpace(pr))
		}
		containerPort, _ := strconv.Atoi(containerPortStr)
		addPort(hostIP, hostPort, containerPort, proto)
	}

	sort.Slice(result, func(i, j int) bool {
		if result[i].HostPort != result[j].HostPort {
			return result[i].HostPort < result[j].HostPort
		}
		return result[i].ContainerPort < result[j].ContainerPort
	})

	return result
}

type rawInspectDocument struct {
	ID      string            `json:"Id"`
	Name    string            `json:"Name"`
	Created string            `json:"Created"`
	Labels  map[string]string `json:"Labels"`
	Config  struct {
		Cmd        []string          `json:"Cmd"`
		Entrypoint []string          `json:"Entrypoint"`
		Env        []string          `json:"Env"`
		Image      string            `json:"Image"`
		WorkingDir string            `json:"WorkingDir"`
		User       string            `json:"User"`
		Labels     map[string]string `json:"Labels"`
	} `json:"Config"`
	State struct {
		Status     string `json:"Status"`
		Running    bool   `json:"Running"`
		ExitCode   int    `json:"ExitCode"`
		StartedAt  string `json:"StartedAt"`
		FinishedAt string `json:"FinishedAt"`
	} `json:"State"`
	Mounts []struct {
		Type        string `json:"Type"`
		Name        string `json:"Name"`
		Source      string `json:"Source"`
		Destination string `json:"Destination"`
		ReadWrite   bool   `json:"ReadWrite"`
	} `json:"Mounts"`
	NetworkSettings struct {
		Networks map[string]struct {
			IPAddress  string `json:"IPAddress"`
			Gateway    string `json:"Gateway"`
			MacAddress string `json:"MacAddress"`
		} `json:"Networks"`
	} `json:"NetworkSettings"`
	Ports map[string][]struct {
		HostIP   string `json:"HostIp"`
		HostPort string `json:"HostPort"`
	} `json:"Ports"`
}

func (c *WSLCClient) InspectContainer(ctx context.Context, id string) (domain.ContainerInspect, error) {
	out, err := c.runWSLC(ctx, "inspect", id)
	if err != nil {
		return domain.ContainerInspect{}, err
	}
	return parseInspectJSON(out)
}

func parseInspectJSON(raw string) (domain.ContainerInspect, error) {
	var docs []rawInspectDocument
	if err := json.Unmarshal([]byte(raw), &docs); err != nil {
		var single rawInspectDocument
		if singleErr := json.Unmarshal([]byte(raw), &single); singleErr != nil {
			return domain.ContainerInspect{}, fmt.Errorf("failed to parse inspect output: %w", err)
		}
		docs = []rawInspectDocument{single}
	}
	if len(docs) == 0 {
		return domain.ContainerInspect{}, domain.ErrNotFound
	}
	doc := docs[0]

	shortID := doc.ID
	if len(shortID) > 12 {
		shortID = shortID[:12]
	}

	networks := make([]domain.ContainerNetworkInfo, 0, len(doc.NetworkSettings.Networks))
	primaryIP := ""
	netNames := make([]string, 0, len(doc.NetworkSettings.Networks))
	for name := range doc.NetworkSettings.Networks {
		netNames = append(netNames, name)
	}
	sort.Strings(netNames)
	for _, name := range netNames {
		n := doc.NetworkSettings.Networks[name]
		if primaryIP == "" && strings.TrimSpace(n.IPAddress) != "" {
			primaryIP = strings.TrimSpace(n.IPAddress)
		}
		networks = append(networks, domain.ContainerNetworkInfo{
			Name:       name,
			IPAddress:  n.IPAddress,
			Gateway:    n.Gateway,
			MacAddress: n.MacAddress,
		})
	}

	ports := make([]domain.PortMapping, 0)
	for containerKey, bindings := range doc.Ports {
		cPortStr, proto, hasProto := strings.Cut(containerKey, "/")
		if !hasProto || proto == "" {
			proto = "tcp"
		}
		cPort, _ := strconv.Atoi(strings.TrimSpace(cPortStr))
		for _, b := range bindings {
			hPort, err := strconv.Atoi(strings.TrimSpace(b.HostPort))
			if err != nil || hPort <= 0 {
				continue
			}
			ip := strings.TrimSpace(b.HostIP)
			if ip == "" || ip == "0.0.0.0" || ip == "::" {
				ip = "127.0.0.1"
			}
			addr := fmt.Sprintf("%s:%d", ip, hPort)
			ports = append(ports, domain.PortMapping{
				HostIP:        ip,
				HostPort:      hPort,
				ContainerPort: cPort,
				Protocol:      proto,
				Address:       addr,
				URL:           "http://" + addr,
			})
		}
	}
	sort.Slice(ports, func(i, j int) bool {
		return ports[i].HostPort < ports[j].HostPort
	})

	mounts := make([]domain.ContainerMount, 0, len(doc.Mounts))
	for _, m := range doc.Mounts {
		mounts = append(mounts, domain.ContainerMount{
			Type:        m.Type,
			Name:        m.Name,
			Source:      m.Source,
			Destination: m.Destination,
			ReadWrite:   m.ReadWrite,
		})
	}

	envVars := make([]domain.EnvVar, 0, len(doc.Config.Env))
	for _, entry := range doc.Config.Env {
		k, v, ok := strings.Cut(entry, "=")
		if !ok {
			k = entry
			v = ""
		}
		envVars = append(envVars, domain.EnvVar{
			Key:       k,
			Value:     v,
			Sensitive: isSensitiveEnvKey(k),
		})
	}
	sort.Slice(envVars, func(i, j int) bool {
		return strings.ToLower(envVars[i].Key) < strings.ToLower(envVars[j].Key)
	})

	labels := doc.Config.Labels
	if len(labels) == 0 {
		labels = doc.Labels
	}
	if labels == nil {
		labels = map[string]string{}
	}

	return domain.ContainerInspect{
		ID:         doc.ID,
		ShortID:    shortID,
		Name:       strings.TrimPrefix(strings.TrimSpace(doc.Name), "/"),
		Image:      doc.Config.Image,
		State:      strings.ToLower(strings.TrimSpace(doc.State.Status)),
		Running:    doc.State.Running,
		ExitCode:   doc.State.ExitCode,
		CreatedAt:  doc.Created,
		StartedAt:  doc.State.StartedAt,
		FinishedAt: doc.State.FinishedAt,
		WorkingDir: doc.Config.WorkingDir,
		User:       doc.Config.User,
		Entrypoint: doc.Config.Entrypoint,
		Command:    doc.Config.Cmd,
		IPAddress:  primaryIP,
		Networks:   networks,
		Ports:      ports,
		Mounts:     mounts,
		Env:        envVars,
		Labels:     labels,
	}, nil
}

func isSensitiveEnvKey(key string) bool {
	upper := strings.ToUpper(strings.TrimSpace(key))
	for _, token := range []string{"PASS", "SECRET", "TOKEN", "KEY", "AUTH", "CREDENTIAL", "PRIVATE", "DSN"} {
		if strings.Contains(upper, token) {
			return true
		}
	}
	return false
}

type rawWSLCStats struct {
	ID       string `json:"ID"`
	Name     string `json:"Name"`
	CPUPerc  string `json:"CPUPerc"`
	MemUsage string `json:"MemUsage"`
	MemPerc  string `json:"MemPerc"`
	NetIO    string `json:"NetIO"`
	BlockIO  string `json:"BlockIO"`
	PIDs     int    `json:"PIDs"`
}

func (c *WSLCClient) Stats(ctx context.Context) ([]domain.ContainerStats, error) {
	out, err := c.runWSLC(ctx, "stats", "--format", "json")
	if err != nil {
		return nil, err
	}
	items := make([]domain.ContainerStats, 0)
	for _, line := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || !strings.HasPrefix(trimmed, "{") {
			continue
		}
		var raw rawWSLCStats
		if unmarshalErr := json.Unmarshal([]byte(trimmed), &raw); unmarshalErr != nil {
			continue
		}
		shortID := raw.ID
		if len(shortID) > 12 {
			shortID = shortID[:12]
		}
		items = append(items, domain.ContainerStats{
			ID:       raw.ID,
			ShortID:  shortID,
			Name:     strings.TrimPrefix(strings.TrimSpace(raw.Name), "/"),
			CPUPerc:  strings.TrimSpace(raw.CPUPerc),
			MemUsage: strings.TrimSpace(raw.MemUsage),
			MemPerc:  strings.TrimSpace(raw.MemPerc),
			NetIO:    strings.TrimSpace(raw.NetIO),
			BlockIO:  strings.TrimSpace(raw.BlockIO),
			PIDs:     raw.PIDs,
		})
	}
	return items, nil
}

func buildRunContainerArgs(req domain.RunContainerRequest) []string {
	args := []string{"run", "-d"}
	if name := strings.TrimSpace(req.Name); name != "" {
		args = append(args, "--name", name)
	}
	if netName := strings.TrimSpace(req.Network); netName != "" && !strings.EqualFold(netName, "default") {
		args = append(args, "--network", netName)
	}
	if req.AutoRemove {
		args = append(args, "--rm")
	} else if restart := strings.TrimSpace(req.Restart); restart != "" {
		args = append(args, "--restart", restart)
	}
	if ep := strings.TrimSpace(req.Entrypoint); ep != "" {
		args = append(args, "--entrypoint", ep)
	}
	if wd := strings.TrimSpace(req.Workdir); wd != "" {
		args = append(args, "-w", wd)
	}
	if mem := strings.TrimSpace(req.Memory); mem != "" {
		args = append(args, "--memory", mem)
	}
	if cpus := strings.TrimSpace(req.CPUs); cpus != "" {
		args = append(args, "--cpus", cpus)
	}
	for _, lbl := range req.Labels {
		if trimmed := strings.TrimSpace(lbl); trimmed != "" {
			args = append(args, "-l", trimmed)
		}
	}
	for _, p := range req.Ports {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			args = append(args, "-p", trimmed)
		}
	}
	for _, v := range req.Volumes {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			args = append(args, "-v", trimmed)
		}
	}
	for _, e := range req.Env {
		if trimmed := strings.TrimSpace(e); trimmed != "" {
			args = append(args, "-e", trimmed)
		}
	}
	args = append(args, strings.TrimSpace(req.Image))
	if cmdStr := strings.TrimSpace(req.Command); cmdStr != "" {
		args = append(args, strings.Fields(cmdStr)...)
	}
	return args
}

func (c *WSLCClient) RunContainer(ctx context.Context, req domain.RunContainerRequest) (string, error) {
	return c.runWSLC(ctx, buildRunContainerArgs(req)...)
}

func (c *WSLCClient) StartContainer(ctx context.Context, id string) error {
	_, err := c.runWSLC(ctx, "start", id)
	return err
}

func (c *WSLCClient) StopContainer(ctx context.Context, id string) error {
	_, err := c.runWSLC(ctx, "stop", id)
	return err
}

func (c *WSLCClient) RestartContainer(ctx context.Context, id string) error {
	_, err := c.runWSLC(ctx, "restart", id)
	return err
}

func (c *WSLCClient) RemoveContainer(ctx context.Context, id string, force bool) error {
	args := []string{"remove"}
	if force {
		args = append(args, "-f")
	}
	args = append(args, id)
	_, err := c.runWSLC(ctx, args...)
	return err
}

type rawWSLCImage struct {
	ID           string `json:"ID"`
	Repository   string `json:"Repository"`
	Tag          string `json:"Tag"`
	Digest       string `json:"Digest"`
	Size         string `json:"Size"`
	CreatedSince string `json:"CreatedSince"`
	Containers   string `json:"Containers"`
}

func (c *WSLCClient) ListImages(ctx context.Context) ([]domain.Image, error) {
	out, err := c.runWSLC(ctx, "images", "--digests", "--format", "json")
	if err != nil {
		return nil, err
	}

	images := make([]domain.Image, 0)
	for _, line := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || !strings.HasPrefix(trimmed, "{") {
			continue
		}
		var raw rawWSLCImage
		if unmarshalErr := json.Unmarshal([]byte(trimmed), &raw); unmarshalErr != nil {
			continue
		}
		repo := strings.TrimSpace(raw.Repository)
		tag := strings.TrimSpace(raw.Tag)
		ref := repo
		if tag != "" && tag != "<none>" {
			ref = repo + ":" + tag
		}
		digest := strings.TrimSpace(raw.Digest)
		if digest == "<none>" {
			digest = ""
		}
		count, _ := strconv.Atoi(strings.TrimSpace(raw.Containers))
		images = append(images, domain.Image{
			ID:           strings.TrimSpace(raw.ID),
			Repository:   repo,
			Tag:          tag,
			Reference:    ref,
			Digest:       digest,
			ShortDigest:  shortenDigest(digest),
			Size:         strings.TrimSpace(raw.Size),
			CreatedSince: strings.TrimSpace(raw.CreatedSince),
			Containers:   count,
			InUse:        count > 0,
		})
	}

	sort.Slice(images, func(i, j int) bool {
		return strings.ToLower(images[i].Reference) < strings.ToLower(images[j].Reference)
	})

	return images, nil
}

type rawImageInspectDocument struct {
	ID           string   `json:"Id"`
	Architecture string   `json:"Architecture"`
	OS           string   `json:"Os"`
	Created      string   `json:"Created"`
	Size         int64    `json:"Size"`
	RepoTags     []string `json:"RepoTags"`
	RepoDigests  []string `json:"RepoDigests"`
	RootFS       struct {
		Layers []string `json:"Layers"`
	} `json:"RootFS"`
	Config struct {
		Cmd          []string            `json:"Cmd"`
		Entrypoint   []string            `json:"Entrypoint"`
		Env          []string            `json:"Env"`
		ExposedPorts map[string]struct{} `json:"ExposedPorts"`
		Labels       map[string]string   `json:"Labels"`
		WorkingDir   string              `json:"WorkingDir"`
		User         string              `json:"User"`
	} `json:"Config"`
}

func (c *WSLCClient) InspectImage(ctx context.Context, id string) (domain.ImageInspect, error) {
	out, err := c.runWSLC(ctx, "image", "inspect", strings.TrimSpace(id))
	if err != nil {
		return domain.ImageInspect{}, err
	}
	return parseImageInspectJSON(out)
}

func parseImageInspectJSON(raw string) (domain.ImageInspect, error) {
	var docs []rawImageInspectDocument
	if err := json.Unmarshal([]byte(raw), &docs); err != nil {
		var single rawImageInspectDocument
		if singleErr := json.Unmarshal([]byte(raw), &single); singleErr != nil {
			return domain.ImageInspect{}, fmt.Errorf("failed to parse image inspect output: %w", err)
		}
		docs = []rawImageInspectDocument{single}
	}
	if len(docs) == 0 {
		return domain.ImageInspect{}, domain.ErrNotFound
	}
	doc := docs[0]

	exposed := make([]string, 0, len(doc.Config.ExposedPorts))
	for port := range doc.Config.ExposedPorts {
		exposed = append(exposed, port)
	}
	sort.Strings(exposed)

	envVars := make([]domain.EnvVar, 0, len(doc.Config.Env))
	for _, entry := range doc.Config.Env {
		k, v, ok := strings.Cut(entry, "=")
		if !ok {
			k = entry
			v = ""
		}
		envVars = append(envVars, domain.EnvVar{
			Key:       k,
			Value:     v,
			Sensitive: isSensitiveEnvKey(k),
		})
	}
	sort.Slice(envVars, func(i, j int) bool {
		return strings.ToLower(envVars[i].Key) < strings.ToLower(envVars[j].Key)
	})

	ref := doc.ID
	if len(doc.RepoTags) > 0 && doc.RepoTags[0] != "" {
		ref = doc.RepoTags[0]
	}

	labels := doc.Config.Labels
	if labels == nil {
		labels = map[string]string{}
	}

	return domain.ImageInspect{
		ID:           doc.ID,
		Reference:    ref,
		Architecture: doc.Architecture,
		OS:           doc.OS,
		Created:      doc.Created,
		Size:         doc.Size,
		SizeLabel:    formatByteSize(doc.Size),
		RepoTags:     doc.RepoTags,
		RepoDigests:  doc.RepoDigests,
		Layers:       doc.RootFS.Layers,
		Entrypoint:   doc.Config.Entrypoint,
		Command:      doc.Config.Cmd,
		WorkingDir:   doc.Config.WorkingDir,
		User:         doc.Config.User,
		ExposedPorts: exposed,
		Env:          envVars,
		Labels:       labels,
	}, nil
}

func (c *WSLCClient) RemoveImage(ctx context.Context, id string, force bool) error {
	args := []string{"rmi"}
	if force {
		args = append(args, "-f")
	}
	args = append(args, id)
	_, err := c.runWSLC(ctx, args...)
	return err
}

func (c *WSLCClient) TagImage(ctx context.Context, source string, target string) error {
	_, err := c.runWSLC(ctx, "tag", strings.TrimSpace(source), strings.TrimSpace(target))
	return err
}

func (c *WSLCClient) PullImageStream(ctx context.Context, image string, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return err
	}
	return c.runner.RunStream(ctx, bin, "", onLine, "pull", image)
}

func (c *WSLCClient) PushImageStream(ctx context.Context, image string, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return err
	}
	return c.runner.RunStream(ctx, bin, "", onLine, "push", image)
}

func (c *WSLCClient) LoginRegistry(ctx context.Context, req domain.RegistryLoginRequest) error {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return err
	}
	args := []string{"login", "-u", strings.TrimSpace(req.Username), "--password-stdin"}
	if server := strings.TrimSpace(req.Server); server != "" && NormalizeRegistryServer(server) != "docker.io" {
		args = append(args, server)
	}
	_, err = c.runner.RunWithStdin(ctx, bin, "", req.Password+"\n", args...)
	return err
}

func (c *WSLCClient) LogoutRegistry(ctx context.Context, server string) error {
	args := []string{"logout"}
	if trimmed := strings.TrimSpace(server); trimmed != "" && NormalizeRegistryServer(trimmed) != "docker.io" {
		args = append(args, trimmed)
	}
	_, err := c.runWSLC(ctx, args...)
	return err
}

type rawWSLCVolume struct {
	Name       string `json:"Name"`
	Driver     string `json:"Driver"`
	Mountpoint string `json:"Mountpoint"`
	Scope      string `json:"Scope"`
	Size       string `json:"Size"`
}

func (c *WSLCClient) ListVolumes(ctx context.Context) ([]domain.Volume, error) {
	out, err := c.runWSLC(ctx, "volume", "list", "--format", "json")
	if err != nil {
		return nil, err
	}

	volumes := make([]domain.Volume, 0)
	for _, line := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || !strings.HasPrefix(trimmed, "{") {
			continue
		}
		var raw rawWSLCVolume
		if unmarshalErr := json.Unmarshal([]byte(trimmed), &raw); unmarshalErr != nil {
			continue
		}
		size := strings.TrimSpace(raw.Size)
		if size == "" || size == "N/A" {
			size = "—"
		}
		volumes = append(volumes, domain.Volume{
			Name:       strings.TrimSpace(raw.Name),
			Driver:     strings.TrimSpace(raw.Driver),
			Mountpoint: strings.TrimSpace(raw.Mountpoint),
			Scope:      strings.TrimSpace(raw.Scope),
			Size:       size,
		})
	}

	sort.Slice(volumes, func(i, j int) bool {
		return strings.ToLower(volumes[i].Name) < strings.ToLower(volumes[j].Name)
	})

	return volumes, nil
}

func (c *WSLCClient) RemoveVolume(ctx context.Context, name string, force bool) error {
	args := []string{"volume", "remove"}
	if force {
		args = append(args, "-f")
	}
	args = append(args, name)
	_, err := c.runWSLC(ctx, args...)
	return err
}

func (c *WSLCClient) PruneVolumes(ctx context.Context) error {
	_, err := c.runWSLC(ctx, "volume", "prune", "-a", "-f")
	return err
}

type rawWSLCNetwork struct {
	ID        string `json:"ID"`
	Name      string `json:"Name"`
	Driver    string `json:"Driver"`
	Scope     string `json:"Scope"`
	Internal  string `json:"Internal"`
	IPv6      string `json:"IPv6"`
	CreatedAt string `json:"CreatedAt"`
}

func (c *WSLCClient) ListNetworks(ctx context.Context) ([]domain.Network, error) {
	out, err := c.runWSLC(ctx, "network", "list", "--format", "json")
	if err != nil {
		return nil, err
	}

	networks := make([]domain.Network, 0)
	for _, line := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || !strings.HasPrefix(trimmed, "{") {
			continue
		}
		var raw rawWSLCNetwork
		if unmarshalErr := json.Unmarshal([]byte(trimmed), &raw); unmarshalErr != nil {
			continue
		}
		name := strings.TrimSpace(raw.Name)
		builtIn := name == "bridge" || name == "host" || name == "none"
		networks = append(networks, domain.Network{
			ID:        strings.TrimSpace(raw.ID),
			Name:      name,
			Driver:    strings.TrimSpace(raw.Driver),
			Scope:     strings.TrimSpace(raw.Scope),
			Internal:  strings.EqualFold(strings.TrimSpace(raw.Internal), "true"),
			IPv6:      strings.EqualFold(strings.TrimSpace(raw.IPv6), "true"),
			CreatedAt: strings.TrimSpace(raw.CreatedAt),
			BuiltIn:   builtIn,
		})
	}

	sort.Slice(networks, func(i, j int) bool {
		if networks[i].BuiltIn != networks[j].BuiltIn {
			return !networks[i].BuiltIn
		}
		return strings.ToLower(networks[i].Name) < strings.ToLower(networks[j].Name)
	})
	return networks, nil
}

type rawNetworkInspectDocument struct {
	ID         string            `json:"Id"`
	Name       string            `json:"Name"`
	Driver     string            `json:"Driver"`
	Scope      string            `json:"Scope"`
	Internal   bool              `json:"Internal"`
	EnableIPv6 bool              `json:"EnableIPv6"`
	Created    string            `json:"Created"`
	Labels     map[string]string `json:"Labels"`
	IPAM       struct {
		Config []struct {
			Subnet  string `json:"Subnet"`
			Gateway string `json:"Gateway"`
		} `json:"Config"`
	} `json:"IPAM"`
	Containers map[string]struct {
		Name        string `json:"Name"`
		IPv4Address string `json:"IPv4Address"`
		MacAddress  string `json:"MacAddress"`
	} `json:"Containers"`
}

func (c *WSLCClient) InspectNetwork(ctx context.Context, name string) (domain.NetworkInspect, error) {
	out, err := c.runWSLC(ctx, "network", "inspect", strings.TrimSpace(name))
	if err != nil {
		return domain.NetworkInspect{}, err
	}
	return parseNetworkInspectJSON(out)
}

func parseNetworkInspectJSON(raw string) (domain.NetworkInspect, error) {
	var docs []rawNetworkInspectDocument
	if err := json.Unmarshal([]byte(raw), &docs); err != nil {
		var single rawNetworkInspectDocument
		if singleErr := json.Unmarshal([]byte(raw), &single); singleErr != nil {
			return domain.NetworkInspect{}, fmt.Errorf("failed to parse network inspect output: %w", err)
		}
		docs = []rawNetworkInspectDocument{single}
	}
	if len(docs) == 0 {
		return domain.NetworkInspect{}, domain.ErrNotFound
	}
	doc := docs[0]

	subnet := ""
	gateway := ""
	if len(doc.IPAM.Config) > 0 {
		subnet = doc.IPAM.Config[0].Subnet
		gateway = doc.IPAM.Config[0].Gateway
	}

	attached := make([]domain.NetworkContainer, 0, len(doc.Containers))
	for cid, info := range doc.Containers {
		short := cid
		if len(short) > 12 {
			short = short[:12]
		}
		attached = append(attached, domain.NetworkContainer{
			ID:          short,
			Name:        strings.TrimPrefix(strings.TrimSpace(info.Name), "/"),
			IPv4Address: info.IPv4Address,
			MacAddress:  info.MacAddress,
		})
	}
	sort.Slice(attached, func(i, j int) bool {
		return strings.ToLower(attached[i].Name) < strings.ToLower(attached[j].Name)
	})

	labels := doc.Labels
	if labels == nil {
		labels = map[string]string{}
	}

	return domain.NetworkInspect{
		ID:         doc.ID,
		Name:       doc.Name,
		Driver:     doc.Driver,
		Scope:      doc.Scope,
		Internal:   doc.Internal,
		EnableIPv6: doc.EnableIPv6,
		Created:    doc.Created,
		Subnet:     subnet,
		Gateway:    gateway,
		Labels:     labels,
		Containers: attached,
	}, nil
}

func (c *WSLCClient) CreateNetwork(ctx context.Context, req domain.CreateNetworkRequest) error {
	args := []string{"network", "create"}
	if driver := strings.TrimSpace(req.Driver); driver != "" {
		args = append(args, "-d", driver)
	}
	if subnet := strings.TrimSpace(req.Subnet); subnet != "" {
		args = append(args, "--subnet", subnet)
	}
	if gateway := strings.TrimSpace(req.Gateway); gateway != "" {
		args = append(args, "--gateway", gateway)
	}
	if req.Internal {
		args = append(args, "--internal")
	}
	if req.IPv6 {
		args = append(args, "--ipv6")
	}
	args = append(args, strings.TrimSpace(req.Name))
	_, err := c.runWSLC(ctx, args...)
	return err
}

func (c *WSLCClient) RemoveNetwork(ctx context.Context, name string, force bool) error {
	args := []string{"network", "remove"}
	if force {
		args = append(args, "-f")
	}
	args = append(args, strings.TrimSpace(name))
	_, err := c.runWSLC(ctx, args...)
	return err
}

func (c *WSLCClient) ConnectNetwork(ctx context.Context, network string, container string) error {
	_, err := c.runWSLC(ctx, "network", "connect", strings.TrimSpace(network), strings.TrimSpace(container))
	return err
}

func (c *WSLCClient) DisconnectNetwork(ctx context.Context, network string, container string) error {
	_, err := c.runWSLC(ctx, "network", "disconnect", strings.TrimSpace(network), strings.TrimSpace(container))
	return err
}

func (c *WSLCClient) PruneNetworks(ctx context.Context) error {
	_, err := c.runWSLC(ctx, "network", "prune", "-f")
	return err
}

func (c *WSLCClient) StreamLogs(ctx context.Context, containerID string, tail string, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return err
	}
	args := []string{"logs", "-f", "-t"}
	if strings.TrimSpace(tail) != "" {
		args = append(args, "--tail", strings.TrimSpace(tail))
	}
	args = append(args, containerID)
	return c.runner.RunStream(ctx, bin, "", onLine, args...)
}


func (c *WSLCClient) CheckEnvironment(ctx context.Context) domain.EnvironmentStatus {
	checkTool := func(name string, resolve func() (string, error), versionArgs ...string) domain.ToolDiagnostic {
		diag := domain.ToolDiagnostic{Name: name}
		bin, err := resolve()
		if err != nil {
			diag.Error = err.Error()
			return diag
		}
		diag.Path = bin
		out, vErr := c.runner.Run(ctx, bin, "", versionArgs...)
		if vErr != nil {
			diag.Available = true
			diag.Version = "installed"
			return diag
		}
		diag.Available = true
		clean := strings.ReplaceAll(out, "\x00", "")
		for _, line := range strings.Split(clean, "\n") {
			trimmed := strings.TrimSpace(line)
			if trimmed == "" || strings.HasPrefix(trimmed, "Copyright") || strings.HasPrefix(trimmed, "For privacy") {
				continue
			}
			diag.Version = trimmed
			break
		}
		if diag.Version == "" {
			diag.Version = "installed"
		}
		return diag
	}

	wslDiag := checkTool("wsl.exe", func() (string, error) {
		return c.runner.ResolveBinary("wsl.exe", "wsl")
	}, "--version")
	wslcDiag := checkTool("wslc", c.runner.ResolveWSLC, "--version")
	composeDiag := checkTool("wslc-compose", c.runner.ResolveCompose, "--version")

	return domain.EnvironmentStatus{
		WSL:      wslDiag,
		WSLC:     wslcDiag,
		Compose:  composeDiag,
		AllReady: wslDiag.Available && wslcDiag.Available && composeDiag.Available,
	}
}

func buildImageArgs(req domain.BuildImageRequest) []string {
	args := []string{"build", "--progress", "plain"}
	if tag := strings.TrimSpace(req.Tag); tag != "" {
		args = append(args, "-t", tag)
	}
	if df := strings.TrimSpace(req.Dockerfile); df != "" {
		args = append(args, "-f", df)
	}
	if req.NoCache {
		args = append(args, "--no-cache")
	}
	for _, ba := range req.BuildArgs {
		if trimmed := strings.TrimSpace(ba); trimmed != "" {
			args = append(args, "--build-arg", trimmed)
		}
	}
	contextDir := strings.TrimSpace(req.ContextDir)
	if contextDir == "" {
		contextDir = "."
	}
	args = append(args, contextDir)
	return args
}

func (c *WSLCClient) BuildImageStream(ctx context.Context, req domain.BuildImageRequest, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveWSLC()
	if err != nil {
		return err
	}
	return c.runner.RunStream(ctx, bin, strings.TrimSpace(req.ContextDir), onLine, buildImageArgs(req)...)
}

func (c *WSLCClient) LoadImageTar(ctx context.Context, tarPath string) (string, error) {
	src := strings.TrimSpace(tarPath)
	if src == "" {
		return "", fmt.Errorf("tar file path is required")
	}
	return c.runWSLC(ctx, "load", "-i", src)
}

func (c *WSLCClient) SaveImageTar(ctx context.Context, imageRef string, tarPath string) error {
	ref := strings.TrimSpace(imageRef)
	dst := strings.TrimSpace(tarPath)
	if ref == "" || dst == "" {
		return fmt.Errorf("image reference and output path are required")
	}
	_, err := c.runWSLC(ctx, "save", "-o", dst, ref)
	return err
}

func (c *WSLCClient) CopyToContainer(ctx context.Context, containerID string, localPath string, containerPath string) error {
	src := strings.TrimSpace(localPath)
	dst := strings.TrimSpace(containerPath)
	if src == "" || dst == "" {
		return fmt.Errorf("source and destination paths are required")
	}
	_, err := c.runWSLC(ctx, "cp", src, strings.TrimSpace(containerID)+":"+dst)
	return err
}

func (c *WSLCClient) CopyFromContainer(ctx context.Context, containerID string, containerPath string, localPath string) error {
	src := strings.TrimSpace(containerPath)
	dst := strings.TrimSpace(localPath)
	if src == "" || dst == "" {
		return fmt.Errorf("source and destination paths are required")
	}
	_, err := c.runWSLC(ctx, "cp", strings.TrimSpace(containerID)+":"+src, dst)
	return err
}

type rawVolumeInspect struct {
	Name       string            `json:"Name"`
	Driver     string            `json:"Driver"`
	Scope      string            `json:"Scope"`
	Mountpoint string            `json:"Mountpoint"`
	CreatedAt  string            `json:"CreatedAt"`
	Labels     map[string]string `json:"Labels"`
}

func parseVolumeInspectJSON(raw string) (domain.VolumeInspect, error) {
	var docs []rawVolumeInspect
	if err := json.Unmarshal([]byte(raw), &docs); err != nil {
		var single rawVolumeInspect
		if singleErr := json.Unmarshal([]byte(raw), &single); singleErr != nil {
			return domain.VolumeInspect{}, fmt.Errorf("failed to parse volume inspect output: %w", err)
		}
		docs = []rawVolumeInspect{single}
	}
	if len(docs) == 0 {
		return domain.VolumeInspect{}, domain.ErrNotFound
	}
	doc := docs[0]
	labels := doc.Labels
	if labels == nil {
		labels = map[string]string{}
	}
	return domain.VolumeInspect{
		Name:       strings.TrimSpace(doc.Name),
		Driver:     strings.TrimSpace(doc.Driver),
		Scope:      strings.TrimSpace(doc.Scope),
		Mountpoint: strings.TrimSpace(doc.Mountpoint),
		CreatedAt:  strings.TrimSpace(doc.CreatedAt),
		Labels:     labels,
		Containers: []string{},
	}, nil
}

func (c *WSLCClient) InspectVolume(ctx context.Context, name string) (domain.VolumeInspect, error) {
	out, err := c.runWSLC(ctx, "volume", "inspect", strings.TrimSpace(name))
	if err != nil {
		return domain.VolumeInspect{}, err
	}
	return parseVolumeInspectJSON(out)
}

func (c *WSLCClient) CreateVolume(ctx context.Context, req domain.CreateVolumeRequest) error {
	args := []string{"volume", "create"}
	if driver := strings.TrimSpace(req.Driver); driver != "" {
		args = append(args, "-d", driver)
	}
	for _, lbl := range req.Labels {
		if trimmed := strings.TrimSpace(lbl); trimmed != "" {
			args = append(args, "-l", trimmed)
		}
	}
	for _, opt := range req.Options {
		if trimmed := strings.TrimSpace(opt); trimmed != "" {
			args = append(args, "-o", trimmed)
		}
	}
	if name := strings.TrimSpace(req.Name); name != "" {
		args = append(args, name)
	}
	_, err := c.runWSLC(ctx, args...)
	return err
}

func (c *WSLCClient) OpenInExplorer(targetPath string) error {
	trimmed := strings.TrimSpace(targetPath)
	if trimmed == "" {
		return fmt.Errorf("path is empty")
	}
	return c.runner.StartDetached("explorer.exe", "", trimmed)
}

func parseHumanSizeBytes(raw string) int64 {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "—" || trimmed == "-" {
		return 0
	}
	i := 0
	for i < len(trimmed) && ((trimmed[i] >= '0' && trimmed[i] <= '9') || trimmed[i] == '.') {
		i++
	}
	if i == 0 {
		return 0
	}
	val, err := strconv.ParseFloat(trimmed[:i], 64)
	if err != nil {
		return 0
	}
	unit := strings.ToLower(strings.TrimSpace(trimmed[i:]))
	switch unit {
	case "b":
		return int64(val)
	case "kb", "kib":
		return int64(val * 1024)
	case "mb", "mib":
		return int64(val * 1024 * 1024)
	case "gb", "gib":
		return int64(val * 1024 * 1024 * 1024)
	case "tb", "tib":
		return int64(val * 1024 * 1024 * 1024 * 1024)
	default:
		return int64(val)
	}
}

func formatSizeBytes(bytes int64) string {
	if bytes <= 0 {
		return "0 B"
	}
	const (
		kb = 1024
		mb = kb * 1024
		gb = mb * 1024
	)
	switch {
	case bytes >= gb:
		return fmt.Sprintf("%.2f GB", float64(bytes)/float64(gb))
	case bytes >= mb:
		return fmt.Sprintf("%.1f MB", float64(bytes)/float64(mb))
	case bytes >= kb:
		return fmt.Sprintf("%.1f KB", float64(bytes)/float64(kb))
	default:
		return fmt.Sprintf("%d B", bytes)
	}
}

type rawSystemDFRow struct {
	Type        string `json:"Type"`
	TotalCount  string `json:"TotalCount"`
	Active      string `json:"Active"`
	Size        string `json:"Size"`
}

func (c *WSLCClient) DiskUsage(ctx context.Context) (domain.DiskUsageSummary, error) {
	summary := domain.DiskUsageSummary{
		Images:     domain.DiskUsageItem{Type: "Images", SizeLabel: "0 B"},
		Containers: domain.DiskUsageItem{Type: "Containers", SizeLabel: "0 B"},
		Volumes:    domain.DiskUsageItem{Type: "Volumes", SizeLabel: "0 B"},
		TotalLabel: "0 B",
		Source:     "computed",
	}

	if out, err := c.runWSLC(ctx, "system", "df", "--format", "json"); err == nil && strings.TrimSpace(out) != "" {
		parsedAny := false
		for _, line := range strings.Split(out, "\n") {
			trimmed := strings.TrimSpace(line)
			if !strings.HasPrefix(trimmed, "{") {
				continue
			}
			var row rawSystemDFRow
			if uErr := json.Unmarshal([]byte(trimmed), &row); uErr != nil {
				continue
			}
			parsedAny = true
			totalN, _ := strconv.Atoi(strings.TrimSpace(row.TotalCount))
			activeN, _ := strconv.Atoi(strings.TrimSpace(row.Active))
			szBytes := parseHumanSizeBytes(row.Size)
			item := domain.DiskUsageItem{
				Type:        row.Type,
				TotalCount:  totalN,
				ActiveCount: activeN,
				SizeBytes:   szBytes,
				SizeLabel:   formatSizeBytes(szBytes),
			}
			switch strings.ToLower(strings.TrimSpace(row.Type)) {
			case "images":
				summary.Images = item
			case "containers":
				summary.Containers = item
			case "local volumes", "volumes":
				summary.Volumes = item
			}
		}
		if parsedAny {
			summary.Source = "wslc"
			summary.TotalBytes = summary.Images.SizeBytes + summary.Containers.SizeBytes + summary.Volumes.SizeBytes
			summary.TotalLabel = formatSizeBytes(summary.TotalBytes)
			return summary, nil
		}
	}

	if imgs, err := c.ListImages(ctx); err == nil {
		var imgBytes int64
		active := 0
		for _, img := range imgs {
			imgBytes += parseHumanSizeBytes(img.Size)
			if img.InUse {
				active++
			}
		}
		summary.Images = domain.DiskUsageItem{
			Type:        "Images",
			TotalCount:  len(imgs),
			ActiveCount: active,
			SizeBytes:   imgBytes,
			SizeLabel:   formatSizeBytes(imgBytes),
		}
	}

	if containers, err := c.ListContainers(ctx); err == nil {
		running := 0
		for _, ctr := range containers {
			if ctr.State == "running" {
				running++
			}
		}
		summary.Containers = domain.DiskUsageItem{
			Type:        "Containers",
			TotalCount:  len(containers),
			ActiveCount: running,
			SizeBytes:   0,
			SizeLabel:   fmt.Sprintf("%d/%d", running, len(containers)),
		}
	}

	if vols, err := c.ListVolumes(ctx); err == nil {
		var volBytes int64
		for _, v := range vols {
			volBytes += parseHumanSizeBytes(v.Size)
		}
		summary.Volumes = domain.DiskUsageItem{
			Type:        "Volumes",
			TotalCount:  len(vols),
			ActiveCount: len(vols),
			SizeBytes:   volBytes,
			SizeLabel:   formatSizeBytes(volBytes),
		}
	}

	summary.TotalBytes = summary.Images.SizeBytes + summary.Containers.SizeBytes + summary.Volumes.SizeBytes
	summary.TotalLabel = formatSizeBytes(summary.TotalBytes)
	return summary, nil
}


func sanitizeVolumeRelPath(relPath string) (string, error) {
	cleaned := strings.ReplaceAll(strings.TrimSpace(relPath), "\\", "/")
	cleaned = strings.TrimPrefix(cleaned, "/")
	cleaned = strings.TrimSuffix(cleaned, "/")
	if cleaned == "" || cleaned == "." {
		return "", nil
	}
	parts := strings.Split(cleaned, "/")
	safe := make([]string, 0, len(parts))
	for _, p := range parts {
		if p == "" || p == "." {
			continue
		}
		if p == ".." {
			return "", fmt.Errorf("invalid path traversal")
		}
		safe = append(safe, p)
	}
	return strings.Join(safe, "/"), nil
}

func (c *WSLCClient) resolveVolumeHelperImage(ctx context.Context) string {
	imgs, err := c.ListImages(ctx)
	if err == nil && len(imgs) > 0 {
		var bestAlpine string
		var bestAlpineBytes int64 = -1
		var smallestAny string
		var smallestAnyBytes int64 = -1
		for _, img := range imgs {
			ref := strings.TrimSpace(img.Reference)
			if ref == "" || strings.Contains(ref, "<none>") {
				continue
			}
			sz := parseHumanSizeBytes(img.Size)
			lower := strings.ToLower(ref)
			if strings.Contains(lower, "busybox") || strings.Contains(lower, "alpine") {
				if bestAlpine == "" || (sz > 0 && (bestAlpineBytes < 0 || sz < bestAlpineBytes)) {
					bestAlpine = ref
					bestAlpineBytes = sz
				}
			}
			if smallestAny == "" || (sz > 0 && (smallestAnyBytes < 0 || sz < smallestAnyBytes)) {
				smallestAny = ref
				smallestAnyBytes = sz
			}
		}
		if bestAlpine != "" {
			return bestAlpine
		}
		if smallestAny != "" {
			return smallestAny
		}
	}
	return "alpine:latest"
}

func parseVolumeFileEntries(raw string, baseRel string) []domain.VolumeFileEntry {
	entries := make([]domain.VolumeFileEntry, 0)
	for _, line := range strings.Split(raw, "\n") {
		trimmed := strings.TrimRight(line, "\r")
		if trimmed == "" {
			continue
		}
		parts := strings.SplitN(trimmed, "\t", 4)
		if len(parts) < 4 {
			continue
		}
		kind := strings.TrimSpace(parts[0])
		sz, _ := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
		modUnix, _ := strconv.ParseInt(strings.TrimSpace(parts[2]), 10, 64)
		name := parts[3]
		if name == "" || name == "." || name == ".." {
			continue
		}
		rel := name
		if baseRel != "" {
			rel = baseRel + "/" + name
		}
		isDir := kind == "dir"
		sizeLabel := "—"
		if !isDir {
			sizeLabel = formatSizeBytes(sz)
		}
		modTime := ""
		if modUnix > 0 {
			modTime = strconv.FormatInt(modUnix, 10)
		}
		entries = append(entries, domain.VolumeFileEntry{
			Name:      name,
			Path:      rel,
			IsDir:     isDir,
			SizeBytes: sz,
			SizeLabel: sizeLabel,
			ModTime:   modTime,
		})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].IsDir != entries[j].IsDir {
			return entries[i].IsDir
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})
	return entries
}

func (c *WSLCClient) ListVolumeFiles(ctx context.Context, volumeName string, relPath string) ([]domain.VolumeFileEntry, error) {
	vol := strings.TrimSpace(volumeName)
	if vol == "" {
		return nil, domain.ErrNotFound
	}
	rel, err := sanitizeVolumeRelPath(relPath)
	if err != nil {
		return nil, err
	}
	target := "/vol"
	if rel != "" {
		target = "/vol/" + rel
	}
	script := `cd "$1" || exit 1
for f in .* *; do
  [ "$f" = "." ] || [ "$f" = ".." ] && continue
  [ -e "$f" ] || [ -L "$f" ] || continue
  if [ -d "$f" ]; then k="dir"; else k="file"; fi
  sz=$(stat -c '%s' "$f" 2>/dev/null || echo 0)
  mt=$(stat -c '%Y' "$f" 2>/dev/null || echo 0)
  printf '%s\t%s\t%s\t%s\n' "$k" "$sz" "$mt" "$f"
done`
	helper := c.resolveVolumeHelperImage(ctx)
	out, runErr := c.runWSLC(ctx, "run", "--rm", "-v", vol+":/vol", "--entrypoint", "/bin/sh", helper, "-c", script, "sh", target)
	if runErr != nil {
		return nil, runErr
	}
	return parseVolumeFileEntries(out, rel), nil
}

func (c *WSLCClient) ReadVolumeFile(ctx context.Context, volumeName string, relPath string) (string, error) {
	vol := strings.TrimSpace(volumeName)
	rel, err := sanitizeVolumeRelPath(relPath)
	if vol == "" || err != nil || rel == "" {
		return "", fmt.Errorf("valid volume file path is required")
	}
	helper := c.resolveVolumeHelperImage(ctx)
	return c.runWSLC(ctx, "run", "--rm", "-v", vol+":/vol:ro", "--entrypoint", "/bin/sh", helper, "-c", `head -c 262144 "$1"`, "sh", "/vol/"+rel)
}

func (c *WSLCClient) CreateVolumeFolder(ctx context.Context, volumeName string, relPath string) error {
	vol := strings.TrimSpace(volumeName)
	rel, err := sanitizeVolumeRelPath(relPath)
	if vol == "" || err != nil || rel == "" {
		return fmt.Errorf("valid folder path is required")
	}
	helper := c.resolveVolumeHelperImage(ctx)
	_, runErr := c.runWSLC(ctx, "run", "--rm", "-v", vol+":/vol", "--entrypoint", "/bin/sh", helper, "-c", `mkdir -p "$1"`, "sh", "/vol/"+rel)
	return runErr
}

func (c *WSLCClient) DeleteVolumePath(ctx context.Context, volumeName string, relPath string) error {
	vol := strings.TrimSpace(volumeName)
	rel, err := sanitizeVolumeRelPath(relPath)
	if vol == "" || err != nil || rel == "" {
		return fmt.Errorf("refusing to delete volume root")
	}
	helper := c.resolveVolumeHelperImage(ctx)
	_, runErr := c.runWSLC(ctx, "run", "--rm", "-v", vol+":/vol", "--entrypoint", "/bin/sh", helper, "-c", `rm -rf "$1"`, "sh", "/vol/"+rel)
	return runErr
}

func (c *WSLCClient) UploadToVolume(ctx context.Context, volumeName string, relDir string, localPath string, helperName string) error {
	vol := strings.TrimSpace(volumeName)
	rel, err := sanitizeVolumeRelPath(relDir)
	if vol == "" || err != nil || strings.TrimSpace(localPath) == "" {
		return fmt.Errorf("valid volume and local path are required")
	}
	dest := "/vol"
	if rel != "" {
		dest = "/vol/" + rel
	}
	helper := c.resolveVolumeHelperImage(ctx)
	if _, err := c.runWSLC(ctx, "run", "-d", "--name", helperName, "-v", vol+":/vol", "--entrypoint", "/bin/sh", helper, "-c", "sleep 60"); err != nil {
		return err
	}
	defer func() {
		_, _ = c.runWSLC(context.Background(), "remove", "-f", helperName)
	}()
	return c.CopyToContainer(ctx, helperName, localPath, dest)
}

func (c *WSLCClient) DownloadFromVolume(ctx context.Context, volumeName string, relPath string, localDest string, helperName string) error {
	vol := strings.TrimSpace(volumeName)
	rel, err := sanitizeVolumeRelPath(relPath)
	if vol == "" || err != nil || rel == "" || strings.TrimSpace(localDest) == "" {
		return fmt.Errorf("valid volume file and destination are required")
	}
	helper := c.resolveVolumeHelperImage(ctx)
	if _, err := c.runWSLC(ctx, "run", "-d", "--name", helperName, "-v", vol+":/vol:ro", "--entrypoint", "/bin/sh", helper, "-c", "sleep 60"); err != nil {
		return err
	}
	defer func() {
		_, _ = c.runWSLC(context.Background(), "remove", "-f", helperName)
	}()
	return c.CopyFromContainer(ctx, helperName, "/vol/"+rel, localDest)
}
