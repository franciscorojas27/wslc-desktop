package platform

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"wslc-desktop/internal/domain"
)

type RegistryClient struct {
	httpClient *http.Client
}

func NewRegistryClient() *RegistryClient {
	return &RegistryClient{
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
	}
}

type dockerHubSearchResponse struct {
	Results []struct {
		RepoName         string `json:"repo_name"`
		ShortDescription string `json:"short_description"`
		StarCount        int    `json:"star_count"`
		PullCount        int64  `json:"pull_count"`
		IsOfficial       bool   `json:"is_official"`
	} `json:"results"`
}

func (c *RegistryClient) SearchDockerHub(ctx context.Context, query string) ([]domain.RegistrySearchResult, error) {
	q := strings.TrimSpace(query)
	if q == "" {
		return []domain.RegistrySearchResult{}, nil
	}

	endpoint := "https://hub.docker.com/v2/search/repositories/?query=" + url.QueryEscape(q) + "&page_size=24"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "wslc-desktop/1.0")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to query Docker Hub: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Docker Hub search returned HTTP %d", resp.StatusCode)
	}

	var payload dockerHubSearchResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, fmt.Errorf("failed to decode Docker Hub response: %w", err)
	}

	results := make([]domain.RegistrySearchResult, 0, len(payload.Results))
	for _, item := range payload.Results {
		results = append(results, domain.RegistrySearchResult{
			Name:        item.RepoName,
			Description: item.ShortDescription,
			StarCount:   item.StarCount,
			PullCount:   item.PullCount,
			IsOfficial:  item.IsOfficial,
		})
	}
	return results, nil
}

func splitDockerHubRepo(fullName string) (string, string) {
	cleaned := strings.TrimSpace(fullName)
	cleaned = strings.TrimPrefix(cleaned, "docker.io/")
	if idx := strings.Index(cleaned, ":"); idx >= 0 {
		cleaned = cleaned[:idx]
	}
	if ns, repo, ok := strings.Cut(cleaned, "/"); ok && ns != "" && repo != "" {
		return ns, repo
	}
	return "library", cleaned
}

type dockerHubRepoDetailResponse struct {
	User            string `json:"user"`
	Namespace       string `json:"namespace"`
	Name            string `json:"name"`
	Description     string `json:"description"`
	FullDescription string `json:"full_description"`
	StarCount       int    `json:"star_count"`
	PullCount       int64  `json:"pull_count"`
	IsPrivate       bool   `json:"is_private"`
	LastUpdated     string `json:"last_updated"`
}

func (c *RegistryClient) GetRepositoryDetail(ctx context.Context, fullName string, jwtToken string) (domain.RegistryRepoDetail, error) {
	ns, repo := splitDockerHubRepo(fullName)
	if repo == "" {
		return domain.RegistryRepoDetail{}, domain.ErrNotFound
	}

	endpoint := fmt.Sprintf("https://hub.docker.com/v2/repositories/%s/%s/", url.PathEscape(ns), url.PathEscape(repo))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return domain.RegistryRepoDetail{}, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "wslc-desktop/1.0")
	if strings.TrimSpace(jwtToken) != "" {
		req.Header.Set("Authorization", "JWT "+strings.TrimSpace(jwtToken))
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return domain.RegistryRepoDetail{}, fmt.Errorf("failed to fetch repository detail: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return domain.RegistryRepoDetail{}, domain.ErrNotFound
	}
	if resp.StatusCode != http.StatusOK {
		return domain.RegistryRepoDetail{}, fmt.Errorf("Docker Hub repository returned HTTP %d", resp.StatusCode)
	}

	var raw dockerHubRepoDetailResponse
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return domain.RegistryRepoDetail{}, err
	}

	resolvedNS := raw.Namespace
	if resolvedNS == "" {
		resolvedNS = raw.User
	}
	if resolvedNS == "" {
		resolvedNS = ns
	}
	displayFull := resolvedNS + "/" + raw.Name
	if resolvedNS == "library" {
		displayFull = raw.Name
	}

	return domain.RegistryRepoDetail{
		Namespace:       resolvedNS,
		Name:            raw.Name,
		FullName:        displayFull,
		Description:     raw.Description,
		FullDescription: raw.FullDescription,
		StarCount:       raw.StarCount,
		PullCount:       raw.PullCount,
		IsOfficial:      resolvedNS == "library",
		IsPrivate:       raw.IsPrivate,
		LastUpdated:     raw.LastUpdated,
	}, nil
}

type dockerHubTagsResponse struct {
	Count   int    `json:"count"`
	Next    string `json:"next"`
	Results []struct {
		Name        string `json:"name"`
		FullSize    int64  `json:"full_size"`
		Digest      string `json:"digest"`
		LastUpdated string `json:"last_updated"`
		Images      []struct {
			Architecture string `json:"architecture"`
			OS           string `json:"os"`
			Variant      string `json:"variant"`
			Digest       string `json:"digest"`
			Size         int64  `json:"size"`
		} `json:"images"`
	} `json:"results"`
}

func (c *RegistryClient) ListRepositoryTags(ctx context.Context, fullName string, page int, nameFilter string, jwtToken string) (domain.RegistryTagPage, error) {
	ns, repo := splitDockerHubRepo(fullName)
	if repo == "" {
		return domain.RegistryTagPage{}, domain.ErrNotFound
	}
	if page <= 0 {
		page = 1
	}

	params := url.Values{}
	params.Set("page", fmt.Sprintf("%d", page))
	params.Set("page_size", "20")
	if trimmed := strings.TrimSpace(nameFilter); trimmed != "" {
		params.Set("name", trimmed)
	}

	endpoint := fmt.Sprintf("https://hub.docker.com/v2/repositories/%s/%s/tags/?%s", url.PathEscape(ns), url.PathEscape(repo), params.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return domain.RegistryTagPage{}, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "wslc-desktop/1.0")
	if strings.TrimSpace(jwtToken) != "" {
		req.Header.Set("Authorization", "JWT "+strings.TrimSpace(jwtToken))
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return domain.RegistryTagPage{}, fmt.Errorf("failed to fetch tags: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return domain.RegistryTagPage{}, fmt.Errorf("Docker Hub tags returned HTTP %d", resp.StatusCode)
	}

	var raw dockerHubTagsResponse
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return domain.RegistryTagPage{}, err
	}

	tags := make([]domain.RegistryTag, 0, len(raw.Results))
	for _, item := range raw.Results {
		archSet := make(map[string]bool)
		var archs []string
		digest := strings.TrimSpace(item.Digest)
		sizeBytes := item.FullSize

		for _, img := range item.Images {
			if digest == "" && strings.TrimSpace(img.Digest) != "" {
				digest = strings.TrimSpace(img.Digest)
			}
			if sizeBytes == 0 && img.Size > 0 {
				sizeBytes = img.Size
			}
			if img.OS != "" && img.Architecture != "" && img.Architecture != "unknown" {
				label := img.OS + "/" + img.Architecture
				if img.Variant != "" {
					label += "/" + img.Variant
				}
				if !archSet[label] {
					archSet[label] = true
					archs = append(archs, label)
				}
			}
		}
		sort.Strings(archs)

		tags = append(tags, domain.RegistryTag{
			Name:          item.Name,
			Digest:        digest,
			ShortDigest:   shortenDigest(digest),
			SizeBytes:     sizeBytes,
			SizeFormatted: formatByteSize(sizeBytes),
			LastUpdated:   item.LastUpdated,
			Architectures: archs,
		})
	}

	return domain.RegistryTagPage{
		Tags:       tags,
		Page:       page,
		HasMore:    raw.Next != "",
		TotalCount: raw.Count,
	}, nil
}

func (c *RegistryClient) AuthenticateDockerHub(ctx context.Context, username string, password string) (string, error) {
	body, err := json.Marshal(map[string]string{
		"username": strings.TrimSpace(username),
		"password": password,
	})
	if err != nil {
		return "", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://hub.docker.com/v2/users/login/", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "wslc-desktop/1.0")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("Docker Hub auth returned HTTP %d", resp.StatusCode)
	}

	var parsed struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", err
	}
	return parsed.Token, nil
}

type dockerHubUserReposResponse struct {
	Results []struct {
		User        string `json:"user"`
		Namespace   string `json:"namespace"`
		Name        string `json:"name"`
		Description string `json:"description"`
		IsPrivate   bool   `json:"is_private"`
		StarCount   int    `json:"star_count"`
		PullCount   int64  `json:"pull_count"`
		LastUpdated string `json:"last_updated"`
	} `json:"results"`
}

func (c *RegistryClient) ListUserRepositories(ctx context.Context, username string, jwtToken string) ([]domain.RegistryUserRepo, error) {
	ns := strings.TrimSpace(username)
	if ns == "" {
		return []domain.RegistryUserRepo{}, nil
	}

	endpoint := fmt.Sprintf("https://hub.docker.com/v2/namespaces/%s/repositories/?page_size=50", url.PathEscape(ns))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "wslc-desktop/1.0")
	if strings.TrimSpace(jwtToken) != "" {
		req.Header.Set("Authorization", "JWT "+strings.TrimSpace(jwtToken))
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to list user repositories: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Docker Hub repositories returned HTTP %d", resp.StatusCode)
	}

	var raw dockerHubUserReposResponse
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return nil, err
	}

	repos := make([]domain.RegistryUserRepo, 0, len(raw.Results))
	for _, item := range raw.Results {
		resolvedNS := item.Namespace
		if resolvedNS == "" {
			resolvedNS = item.User
		}
		if resolvedNS == "" {
			resolvedNS = ns
		}
		repos = append(repos, domain.RegistryUserRepo{
			Namespace:   resolvedNS,
			Name:        item.Name,
			FullName:    resolvedNS + "/" + item.Name,
			Description: item.Description,
			IsPrivate:   item.IsPrivate,
			StarCount:   item.StarCount,
			PullCount:   item.PullCount,
			LastUpdated: item.LastUpdated,
		})
	}
	return repos, nil
}

func shortenDigest(digest string) string {
	d := strings.TrimSpace(digest)
	if d == "" || d == "<none>" {
		return ""
	}
	if strings.HasPrefix(d, "sha256:") && len(d) > 19 {
		return d[:19]
	}
	if len(d) > 16 {
		return d[:16]
	}
	return d
}

func formatByteSize(bytesVal int64) string {
	if bytesVal <= 0 {
		return "—"
	}
	const unit = 1024.0
	f := float64(bytesVal)
	switch {
	case f >= unit*unit*unit:
		return fmt.Sprintf("%.2f GB", f/(unit*unit*unit))
	case f >= unit*unit:
		return fmt.Sprintf("%.1f MB", f/(unit*unit))
	case f >= unit:
		return fmt.Sprintf("%.1f KB", f/unit)
	default:
		return fmt.Sprintf("%d B", bytesVal)
	}
}
