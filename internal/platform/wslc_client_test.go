package platform

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"wslc-desktop/internal/domain"
)

func TestParseWSLCContainerLabelsAndPorts(t *testing.T) {
	raw := rawWSLCContainer{
		ID:     "1f3e8a5e9f50",
		Names:  "wslc-compose-web-1",
		Image:  "nginx:alpine",
		State:  "exited",
		Status: "Exited (255) Less than a second ago",
		Labels: `com.microsoft.wsl.container.metadata={"V1":{"Ports":[{"BindingAddress":"127.0.0.1","ContainerPort":80,"Family":2,"HostPort":8080,"Protocol":6,"VmPort":20003}]}},com.wslc.compose.project=wslc-compose,com.wslc.compose.service=web`,
	}

	c := mapRawContainer(raw)
	if c.ComposeProject != "wslc-compose" {
		t.Fatalf("expected compose project wslc-compose, got %q", c.ComposeProject)
	}
	if c.ComposeService != "web" {
		t.Fatalf("expected compose service web, got %q", c.ComposeService)
	}
	if len(c.Ports) != 1 || c.Ports[0].Address != "127.0.0.1:8080" || c.Ports[0].ContainerPort != 80 {
		t.Fatalf("unexpected ports parsed: %+v", c.Ports)
	}
}

func TestParseInspectJSON(t *testing.T) {
	raw := `[{"Id":"1f3e8a5e9f5016fe1e5a50ca3ef913b392d0302895372d73a18a985982f6f929","Name":"/web","Config":{"Image":"nginx:alpine","Env":["API_KEY=secret123","PORT=80"],"Cmd":["nginx"]},"State":{"Status":"exited","Running":false,"ExitCode":0},"NetworkSettings":{"Networks":{"front":{"IPAddress":"172.19.0.2"}}},"Ports":{"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"8080"}]}}]`
	detail, err := parseInspectJSON(raw)
	if err != nil {
		t.Fatalf("parseInspectJSON failed: %v", err)
	}
	if detail.IPAddress != "172.19.0.2" {
		t.Fatalf("expected IP 172.19.0.2, got %q", detail.IPAddress)
	}
	if len(detail.Ports) != 1 || detail.Ports[0].Address != "127.0.0.1:8080" {
		t.Fatalf("unexpected inspect ports: %+v", detail.Ports)
	}
	foundSensitive := false
	for _, e := range detail.Env {
		if e.Key == "API_KEY" && e.Sensitive {
			foundSensitive = true
		}
	}
	if !foundSensitive {
		t.Fatalf("expected API_KEY to be flagged sensitive")
	}
}

func TestLiveWSLCClientIntegration(t *testing.T) {
	runner := NewCommandRunner()
	client := NewWSLCClient(runner)
	if !client.IsAvailable() {
		t.Skip("wslc not available")
	}

	ctx := context.Background()
	containers, err := client.ListContainers(ctx)
	if err != nil {
		t.Skipf("wslc live call blocked in current environment: %v", err)
	}
	images, err := client.ListImages(ctx)
	if err != nil {
		t.Fatalf("ListImages failed: %v", err)
	}
	volumes, err := client.ListVolumes(ctx)
	if err != nil {
		t.Fatalf("ListVolumes failed: %v", err)
	}
	if len(containers) > 0 {
		detail, inspectErr := client.InspectContainer(ctx, containers[0].ID)
		if inspectErr != nil {
			t.Fatalf("InspectContainer failed: %v", inspectErr)
		}
		if detail.ID == "" {
			t.Fatalf("expected non-empty inspect ID")
		}
	}
	t.Logf("live wslc: %d containers, %d images, %d volumes", len(containers), len(images), len(volumes))
}

func TestLocalShellInteractiveEcho(t *testing.T) {
	runner := NewCommandRunner()
	var (
		mu  sync.Mutex
		out strings.Builder
	)
	proc, err := StartLocalShell(
		context.Background(),
		runner,
		100,
		28,
		func(data []byte) {
			mu.Lock()
			out.Write(data)
			mu.Unlock()
		},
		nil,
	)
	if err != nil {
		t.Fatalf("StartLocalShell failed: %v", err)
	}
	defer func() { _ = proc.Close() }()

	if err := proc.Write([]byte("echo WSLC_SHELL_OK\r\n")); err != nil {
		t.Fatalf("Write failed: %v", err)
	}

	deadline := time.Now().Add(6 * time.Second)
	for time.Now().Before(deadline) {
		mu.Lock()
		text := out.String()
		mu.Unlock()
		if strings.Contains(text, "WSLC_SHELL_OK") {
			t.Logf("local shell responded (pty=%v)", proc.UsePTY())
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	mu.Lock()
	finalText := out.String()
	mu.Unlock()
	t.Fatalf("local shell did not echo expected marker, got: %q", finalText)
}

func TestParseImageInspectAndRegistryStore(t *testing.T) {
	raw := `[{"Id":"sha256:ad0c3809","Architecture":"amd64","Os":"linux","Size":69080476,"RepoTags":["nginx:alpine"],"RepoDigests":["nginx@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae"],"RootFS":{"Layers":["sha256:aaa","sha256:bbb"]},"Config":{"ExposedPorts":{"80/tcp":{}},"Env":["NGINX_VERSION=1.31.10"]}}]`
	detail, err := parseImageInspectJSON(raw)
	if err != nil {
		t.Fatalf("parseImageInspectJSON failed: %v", err)
	}
	if len(detail.Layers) != 2 || detail.Architecture != "amd64" || len(detail.ExposedPorts) != 1 {
		t.Fatalf("unexpected image inspect parsed: %+v", detail)
	}

	tmpFile := filepath.Join(t.TempDir(), "registries.json")
	store := NewRegistryStore(tmpFile)
	profile, err := store.UpsertActive("https://hub.docker.com/", "alice")
	if err != nil {
		t.Fatalf("UpsertActive failed: %v", err)
	}
	if profile.ID == "" || profile.Server != "docker.io" || !profile.Active {
		t.Fatalf("unexpected profile: %+v", profile)
	}
	if err := store.MarkInactive("docker.io"); err != nil {
		t.Fatalf("MarkInactive failed: %v", err)
	}
	content, err := os.ReadFile(tmpFile)
	if err != nil {
		t.Fatalf("ReadFile failed: %v", err)
	}
	if strings.Contains(strings.ToLower(string(content)), "password") || strings.Contains(strings.ToLower(string(content)), "token") {
		t.Fatalf("registry store must not persist secrets")
	}
}

func TestClassifyStaleBindMountError(t *testing.T) {
	raw := `invalid mount config for type "bind": bind source path does not exist: /mnt/{5c41e822-172b-46a3-8d66-e98fb84dd1e8}/default.conf Error code: E_INVALIDARG If this error was unexpected, please consider searching for existing issues or filing a new issue at https://github.com/microsoft/WSL/issues.`
	err := classifyCommandError(raw, errors.New("exit status 1"))
	if !errors.Is(err, domain.ErrStaleBindMount) {
		t.Fatalf("expected ErrStaleBindMount, got %v", err)
	}
	if strings.Contains(err.Error(), "github.com/microsoft/WSL") {
		t.Fatalf("expected WSL boilerplate to be stripped, got %q", err.Error())
	}
}

func TestParseNetworkInspectJSON(t *testing.T) {
	raw := `[{"Id":"6d78a820de41","Name":"wslc-compose_backend","Driver":"bridge","Scope":"local","Internal":false,"EnableIPv6":false,"IPAM":{"Config":[{"Subnet":"172.18.0.0/16","Gateway":"172.18.0.1"}]},"Labels":{"tier":"internal"},"Containers":{"1f3e8a5e9f5016fe":{"Name":"/web","IPv4Address":"172.18.0.2/16","MacAddress":"02:42:ac:12:00:02"}}}]`
	detail, err := parseNetworkInspectJSON(raw)
	if err != nil {
		t.Fatalf("parseNetworkInspectJSON failed: %v", err)
	}
	if detail.Subnet != "172.18.0.0/16" || detail.Gateway != "172.18.0.1" || len(detail.Containers) != 1 {
		t.Fatalf("unexpected network inspect: %+v", detail)
	}
}


func TestBuildRunContainerArgs(t *testing.T) {
	args := buildRunContainerArgs(domain.RunContainerRequest{
		Image:      "nginx:alpine",
		Name:       "web",
		Network:    "app-net",
		Ports:      []string{"127.0.0.1:8080:80"},
		Volumes:    []string{"html:/usr/share/nginx/html"},
		Env:        []string{"ENV=prod"},
		Command:    "nginx -g daemon off;",
		Restart:    "always",
		AutoRemove: true,
		Entrypoint: "/bin/sh",
		Workdir:    "/app",
		Labels:     []string{"tier=web", "owner=fr"},
		Memory:     "512m",
		CPUs:       "1.5",
	})
	joined := strings.Join(args, " ")
	for _, want := range []string{
		"--name web",
		"--network app-net",
		"--rm",
		"--entrypoint /bin/sh",
		"-w /app",
		"--memory 512m",
		"--cpus 1.5",
		"-l tier=web",
		"-l owner=fr",
		"-p 127.0.0.1:8080:80",
		"-v html:/usr/share/nginx/html",
		"-e ENV=prod",
		"nginx:alpine",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("expected %q in args: %s", want, joined)
		}
	}
	if strings.Contains(joined, "--restart") {
		t.Fatalf("expected --restart omitted when AutoRemove is true: %s", joined)
	}
}


func TestVolumeFileExplorerParsing(t *testing.T) {
	if _, err := sanitizeVolumeRelPath("../etc/passwd"); err == nil {
		t.Fatalf("expected traversal error")
	}
	rel, err := sanitizeVolumeRelPath("/data/sub/")
	if err != nil || rel != "data/sub" {
		t.Fatalf("unexpected sanitized path: %q (%v)", rel, err)
	}
	raw := "file\t1024\t1700000000\tconfig.json\ndir\t4096\t1700000000\tlogs\n"
	entries := parseVolumeFileEntries(raw, "data")
	if len(entries) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(entries))
	}
	if !entries[0].IsDir || entries[0].Name != "logs" || entries[0].Path != "data/logs" {
		t.Fatalf("expected dir first, got %+v", entries[0])
	}
	if entries[1].IsDir || entries[1].Name != "config.json" || entries[1].SizeLabel != "1.0 KB" {
		t.Fatalf("unexpected file entry: %+v", entries[1])
	}
}
