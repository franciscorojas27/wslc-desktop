package config

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode"

	"gopkg.in/yaml.v3"
)

var defaultComposeFileNames = []string{
	"compose.yaml",
	"compose.yml",
	"docker-compose.yml",
	"docker-compose.yaml",
}

type ComposeServiceSpec struct {
	Name          string
	ContainerName string
	Image         string
}

type ComposeProjectSpec struct {
	ProjectName string
	Directory   string
	ComposeFile string
	Services    []ComposeServiceSpec
}

type rawComposeDocument struct {
	Name     string                       `yaml:"name"`
	Services map[string]rawComposeService `yaml:"services"`
}

type rawComposeService struct {
	ContainerName string `yaml:"container_name"`
	Image         string `yaml:"image"`
}

func FindComposeFile(dir string) (string, error) {
	cleaned := filepath.Clean(strings.TrimSpace(dir))
	if cleaned == "" {
		return "", fmt.Errorf("directory path is required")
	}
	info, err := os.Stat(cleaned)
	if err != nil {
		return "", fmt.Errorf("cannot access directory %q: %w", cleaned, err)
	}
	if !info.IsDir() {
		return cleaned, nil
	}
	for _, name := range defaultComposeFileNames {
		candidate := filepath.Join(cleaned, name)
		if stat, statErr := os.Stat(candidate); statErr == nil && !stat.IsDir() {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("no compose.yaml or compose.yml found in %q", cleaned)
}

func ParseComposeProject(dir string) (ComposeProjectSpec, error) {
	composePath, err := FindComposeFile(dir)
	if err != nil {
		return ComposeProjectSpec{}, err
	}
	absFile, err := filepath.Abs(composePath)
	if err != nil {
		absFile = composePath
	}
	projectDir := filepath.Dir(absFile)

	raw, err := os.ReadFile(absFile)
	if err != nil {
		return ComposeProjectSpec{}, fmt.Errorf("failed to read compose file: %w", err)
	}

	var doc rawComposeDocument
	if err := yaml.Unmarshal(raw, &doc); err != nil {
		return ComposeProjectSpec{}, fmt.Errorf("failed to parse compose file: %w", err)
	}
	if len(doc.Services) == 0 {
		return ComposeProjectSpec{}, fmt.Errorf("compose file %q defines no services", absFile)
	}

	projectName := strings.TrimSpace(doc.Name)
	if projectName == "" {
		projectName = filepath.Base(projectDir)
	}
	projectName = SanitizeProjectName(projectName)

	names := make([]string, 0, len(doc.Services))
	for name := range doc.Services {
		names = append(names, name)
	}
	sort.Strings(names)

	services := make([]ComposeServiceSpec, 0, len(names))
	for _, svcName := range names {
		svc := doc.Services[svcName]
		containerName := strings.TrimSpace(svc.ContainerName)
		if containerName == "" {
			containerName = fmt.Sprintf("%s-%s-1", projectName, svcName)
		}
		services = append(services, ComposeServiceSpec{
			Name:          svcName,
			ContainerName: containerName,
			Image:         strings.TrimSpace(svc.Image),
		})
	}

	return ComposeProjectSpec{
		ProjectName: projectName,
		Directory:   projectDir,
		ComposeFile: absFile,
		Services:    services,
	}, nil
}

func SanitizeProjectName(name string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(name)) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '-' || r == '_' {
			b.WriteRune(r)
		}
	}
	cleaned := strings.TrimLeft(b.String(), "-_")
	if cleaned == "" {
		return "default"
	}
	return cleaned
}
