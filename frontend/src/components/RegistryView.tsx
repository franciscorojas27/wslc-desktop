import { FormEvent, useCallback, useEffect, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type {
  PullProgressEvent,
  RegistryProfile,
  RegistrySearchResult,
  RegistryUserRepo,
} from "../types/models";
import { DownloadIcon, KeyIcon, RefreshIcon, SearchIcon, TrashIcon } from "./Icons";
import { RepositoryDetailDrawer } from "./RepositoryDetailDrawer";

interface RegistryViewProps {
  t: Translations;
  pullProgress: PullProgressEvent | null;
  onClearPull: () => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
  onToast: (msg: string) => void;
}

type RegistryMode = "explore" | "mine";

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) {
    return `${(n / 1_000_000_000).toFixed(1)}B`;
  }
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1)}M`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1)}K`;
  }
  return String(n);
}

export function RegistryView({
  t,
  pullProgress,
  onClearPull,
  onCopy,
  onError,
  onToast,
}: RegistryViewProps) {
  const [mode, setMode] = useState<RegistryMode>("explore");
  const [query, setQuery] = useState("");
  const [directRef, setDirectRef] = useState("");
  const [results, setResults] = useState<RegistrySearchResult[]>([]);
  const [myRepos, setMyRepos] = useState<RegistryUserRepo[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [searching, setSearching] = useState(false);

  const [profiles, setProfiles] = useState<RegistryProfile[]>([]);
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [server, setServer] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    try {
      const list = await hubApi.listRegistries();
      setProfiles(list ?? []);
    } catch {
      return;
    }
  }, []);

  const loadMyRepositories = useCallback(async () => {
    setLoadingMine(true);
    try {
      const list = await hubApi.listMyRepositories();
      setMyRepos(list ?? []);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMine(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (mode === "mine") {
      void loadMyRepositories();
    }
  }, [mode, loadMyRepositories]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      return;
    }
    setLoggingIn(true);
    try {
      const profile = await hubApi.loginRegistry({
        server: server.trim(),
        username: username.trim(),
        password,
      });
      setPassword("");
      setShowLoginForm(false);
      await loadProfiles();
      onToast(`Signed in to ${profile.name} as ${profile.username}`);
      if (mode === "mine") {
        void loadMyRepositories();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async (profile: RegistryProfile) => {
    try {
      await hubApi.logoutRegistry(profile.server);
      await loadProfiles();
      if (profile.server === "docker.io") {
        setMyRepos([]);
      }
      onToast(`Signed out from ${profile.name}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemoveProfile = async (profile: RegistryProfile) => {
    try {
      await hubApi.removeRegistry(profile.id);
      await loadProfiles();
      onToast(`Removed ${profile.name}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      return;
    }
    setSearching(true);
    try {
      const list = await hubApi.searchRegistry(q);
      setResults(list ?? []);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

  const triggerPull = async (imageRef: string) => {
    const target = imageRef.trim();
    if (!target) {
      return;
    }
    try {
      await hubApi.pullImage(target);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDirectPull = async (e: FormEvent) => {
    e.preventDefault();
    await triggerPull(directRef);
  };

  const hasDockerHubSession = profiles.some((p) => p.active && p.server === "docker.io");

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navRegistry}</h1>
          <p className="view-subtitle">{t.registrySubtitle}</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => setShowLoginForm((prev) => !prev)}
        >
          <KeyIcon size={13} />
          {showLoginForm ? t.hideLogin : t.signIn}
        </button>
      </div>

      {profiles.length > 0 && (
        <div className="registry-profiles">
          {profiles.map((p) => (
            <div key={p.id} className="registry-profile-row">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className={`status-dot ${p.active ? "running" : ""}`} />
                <span className="item-name">{p.name}</span>
                <span className="mono muted" style={{ fontSize: "11.5px" }}>
                  {p.server} · {p.username}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                {p.active ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void handleLogout(p)}
                  >
                    {t.logout}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setServer(p.server === "docker.io" ? "" : p.server);
                      setUsername(p.username);
                      setShowLoginForm(true);
                    }}
                  >
                    {t.signIn}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn danger"
                  title="Remove saved profile"
                  onClick={() => void handleRemoveProfile(p)}
                >
                  <TrashIcon size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showLoginForm && (
        <form className="login-card" onSubmit={handleLogin}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <KeyIcon size={14} />
            <span style={{ fontWeight: 500 }}>{t.registryLoginTitle}</span>
            <span className="muted" style={{ fontSize: "11.5px" }}>
              Leave server blank for Docker Hub or specify ghcr.io / private registry
            </span>
          </div>
          <div className="login-grid">
            <input
              className="field-input mono"
              placeholder={t.registryServerPh}
              value={server}
              onChange={(e) => setServer(e.target.value)}
            />
            <input
              className="field-input"
              placeholder={t.registryUserPh}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <input
              className="field-input"
              type="password"
              placeholder={t.registryPassPh}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loggingIn || !username.trim() || !password}
            >
              {loggingIn ? "Signing in..." : "Sign In"}
            </button>
          </div>
        </form>
      )}

      <form className="registry-bar" onSubmit={handleDirectPull}>
        <input
          className="search-input"
          style={{ paddingLeft: "12px", maxWidth: "380px" }}
          placeholder={t.registryPullDirectPh}
          value={directRef}
          onChange={(e) => setDirectRef(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!directRef.trim()}>
          <DownloadIcon size={13} />
          Pull Image
        </button>
      </form>

      {pullProgress && (
        <div className="pull-card">
          <div className="pull-top">
            <span className="mono">
              {pullProgress.action || "pull"} · {pullProgress.image}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="mono secondary">{pullProgress.percent}%</span>
              {pullProgress.done && (
                <button type="button" className="btn btn-sm" onClick={onClearPull}>
                  Dismiss
                </button>
              )}
            </div>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${pullProgress.percent}%`,
                background:
                  pullProgress.status === "error"
                    ? "var(--red)"
                    : pullProgress.status === "done"
                    ? "var(--green)"
                    : "#fafafa",
              }}
            />
          </div>
          <span className="mono muted" style={{ fontSize: "11.5px" }}>
            {pullProgress.detail}
          </span>
        </div>
      )}

      <div className="toolbar">
        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${mode === "explore" ? "active" : ""}`}
            onClick={() => setMode("explore")}
          >
            Explore Docker Hub
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === "mine" ? "active" : ""}`}
            onClick={() => setMode("mine")}
          >
            My Repositories
          </button>
        </div>

        {mode === "explore" ? (
          <form style={{ display: "flex", gap: "8px", flex: 1 }} onSubmit={handleSearch}>
            <div className="search-box" style={{ maxWidth: "400px" }}>
              <span className="search-icon">
                <SearchIcon />
              </span>
              <input
                className="search-input"
                placeholder={t.registrySearchPh}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button type="submit" className="btn" disabled={searching || !query.trim()}>
              {searching ? "Searching..." : "Search"}
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={loadingMine || !hasDockerHubSession}
            onClick={() => void loadMyRepositories()}
          >
            <RefreshIcon size={13} />
            Refresh
          </button>
        )}
      </div>

      {mode === "explore" ? (
        results.length === 0 ? (
          <div className="empty-state">
            <p className="empty-title">{t.registrySearchTitle}</p>
            <p className="empty-desc">
              Enter a keyword like nginx, postgres, redis, or golang. Click any repository to browse its tags, architectures, and README.
            </p>
          </div>
        ) : (
          <div className="table-card">
            <table className="data-table">
              <colgroup>
                <col style={{ width: "26%" }} />
                <col style={{ width: "44%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "10%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th>{t.colRepository}</th>
                  <th>Description</th>
                  <th>{t.colStars}</th>
                  <th>{t.colPulls}</th>
                  <th style={{ textAlign: "right" }}>{t.colAction}</th>
                </tr>
              </thead>
              <tbody>
                {results.map((item) => (
                  <tr key={item.name}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                        <button
                          type="button"
                          className="item-name-btn mono"
                          title={t.viewTagsReadme}
                          onClick={() => setSelectedRepo(item.name)}
                        >
                          {item.name}
                        </button>
                        {item.isOfficial && <span className="tag">Official</span>}
                      </div>
                    </td>
                    <td>
                      <span className="secondary ellipsis" title={item.description || ""}>
                        {item.description || "—"}
                      </span>
                    </td>
                    <td>
                      <span className="mono muted">{formatCompact(item.starCount)}</span>
                    </td>
                    <td>
                      <span className="mono muted">{formatCompact(item.pullCount)}</span>
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedRepo(item.name)}
                        >
                          Tags
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !hasDockerHubSession ? (
        <div className="empty-state">
          <p className="empty-title">Sign in to Docker Hub</p>
          <p className="empty-desc">
            Sign in with your Docker Hub account to browse your public and private repositories.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: "8px" }}
            onClick={() => setShowLoginForm(true)}
          >
            <KeyIcon size={13} />
            Sign In to Docker Hub
          </button>
        </div>
      ) : loadingMine ? (
        <div className="empty-state">
          <p className="empty-title">Loading your repositories...</p>
        </div>
      ) : myRepos.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No repositories found</p>
          <p className="empty-desc">Your Docker Hub account has no repositories yet.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col style={{ width: "28%" }} />
              <col style={{ width: "40%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t.colRepository}</th>
                <th>Description</th>
                <th>Visibility</th>
                <th>{t.colPulls}</th>
                <th style={{ textAlign: "right" }}>{t.colAction}</th>
              </tr>
            </thead>
            <tbody>
              {myRepos.map((repo) => (
                <tr key={repo.fullName}>
                  <td>
                    <button
                      type="button"
                      className="item-name-btn mono"
                      onClick={() => setSelectedRepo(repo.fullName)}
                    >
                      {repo.fullName}
                    </button>
                  </td>
                  <td>
                    <span className="secondary ellipsis">{repo.description || "—"}</span>
                  </td>
                  <td>
                    <span className="tag">{repo.isPrivate ? "Private" : "Public"}</span>
                  </td>
                  <td>
                    <span className="mono muted">{formatCompact(repo.pullCount)}</span>
                  </td>
                  <td>
                    <div className="actions-row">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setSelectedRepo(repo.fullName)}
                      >
                        Tags
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedRepo && (
        <RepositoryDetailDrawer
          t={t}
          repoName={selectedRepo}
          onPull={(ref) => {
            void triggerPull(ref);
            setSelectedRepo(null);
          }}
          onCopy={onCopy}
          onError={onError}
          onClose={() => setSelectedRepo(null)}
        />
      )}
    </div>
  );
}
