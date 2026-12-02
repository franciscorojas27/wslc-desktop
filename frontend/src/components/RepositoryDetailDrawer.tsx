import { FormEvent, useCallback, useEffect, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { RegistryRepoDetail, RegistryTag } from "../types/models";
import { CloseIcon, CopyIcon, DownloadIcon, SearchIcon } from "./Icons";

interface RepositoryDetailDrawerProps {
  t: Translations;
  repoName: string;
  onPull: (imageRef: string) => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
  onClose: () => void;
}

type DetailTab = "tags" | "readme";

function formatCount(n: number): string {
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

function formatDate(iso: string): string {
  if (!iso) {
    return "—";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString();
}

function renderReadmeBlocks(markdown: string) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const elements: JSX.Element[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        elements.push(
          <pre key={`code-${idx}`} className="readme-code">
            <code>{codeLines.join("\n")}</code>
          </pre>
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }
    if (inCode) {
      codeLines.push(line);
      return;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }
    if (trimmed.startsWith("### ")) {
      elements.push(
        <h4 key={idx} className="readme-h3">
          {trimmed.slice(4)}
        </h4>
      );
      return;
    }
    if (trimmed.startsWith("## ")) {
      elements.push(
        <h3 key={idx} className="readme-h2">
          {trimmed.slice(3)}
        </h3>
      );
      return;
    }
    if (trimmed.startsWith("# ")) {
      elements.push(
        <h2 key={idx} className="readme-h1">
          {trimmed.slice(2)}
        </h2>
      );
      return;
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      elements.push(
        <div key={idx} className="readme-li">
          • {trimmed.slice(2)}
        </div>
      );
      return;
    }
    elements.push(
      <p key={idx} className="readme-p">
        {trimmed}
      </p>
    );
  });

  return elements;
}

export function RepositoryDetailDrawer({
  t,
  repoName,
  onPull,
  onCopy,
  onError,
  onClose,
}: RepositoryDetailDrawerProps) {
  const [tab, setTab] = useState<DetailTab>("tags");
  const [detail, setDetail] = useState<RegistryRepoDetail | null>(null);
  const [tags, setTags] = useState<RegistryTag[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalTags, setTotalTags] = useState(0);
  const [tagFilter, setTagFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadTags = useCallback(
    async (nextPage: number, filterVal: string, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      }
      try {
        const res = await hubApi.listRepositoryTags(repoName, nextPage, filterVal);
        setTags((prev) => (append ? [...prev, ...(res.tags || [])] : res.tags || []));
        setPage(res.page);
        setHasMore(res.hasMore);
        setTotalTags(res.totalCount);
      } catch (err) {
        onError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingMore(false);
      }
    },
    [repoName, onError]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setTags([]);
    setPage(1);
    setTagFilter("");

    Promise.all([
      hubApi.getRepositoryDetail(repoName),
      hubApi.listRepositoryTags(repoName, 1, ""),
    ])
      .then(([repoDetail, tagPage]) => {
        if (!active) {
          return;
        }
        setDetail(repoDetail);
        setTags(tagPage.tags || []);
        setPage(tagPage.page);
        setHasMore(tagPage.hasMore);
        setTotalTags(tagPage.totalCount);
      })
      .catch((err) => {
        if (active) {
          onError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [repoName, onError]);

  const handleFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadTags(1, tagFilter, false);
  };

  return (
    <div className="inspect-overlay" onClick={onClose}>
      <aside className="inspect-panel" style={{ width: "min(680px, 94vw)" }} onClick={(e) => e.stopPropagation()}>
        <div className="inspect-header">
          <div className="cell-stack">
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="modal-title mono">{detail?.fullName || repoName}</span>
              {detail?.isOfficial && <span className="tag">{t.officialTag}</span>}
              {detail?.isPrivate && <span className="tag">{t.privateTag}</span>}
            </div>
            <span className="muted" style={{ fontSize: "12px" }}>
              {detail
                ? `${formatCount(detail.starCount)} stars · ${formatCount(detail.pullCount)} pulls`
                : "Loading repository..."}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="drawer-tabs">
          <button
            type="button"
            className={`drawer-tab ${tab === "tags" ? "active" : ""}`}
            onClick={() => setTab("tags")}
          >
            Tags {totalTags > 0 ? `(${totalTags})` : ""}
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === "readme" ? "active" : ""}`}
            onClick={() => setTab("readme")}
          >
            README
          </button>
        </div>

        <div className="inspect-body">
          {loading ? (
            <div className="muted">{t.loadingRepoDetails}</div>
          ) : tab === "tags" ? (
            <>
              <form className="toolbar" style={{ marginBottom: "6px" }} onSubmit={handleFilterSubmit}>
                <div className="search-box" style={{ maxWidth: "320px" }}>
                  <span className="search-icon">
                    <SearchIcon />
                  </span>
                  <input
                    className="search-input"
                    placeholder={t.filterTagsPh}
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-sm">
                  Filter
                </button>
              </form>

              {tags.length === 0 ? (
                <div className="muted">{t.noTagsFound}</div>
              ) : (
                <div className="env-list">
                  {tags.map((t) => (
                    <div key={t.name} className="tag-row">
                      <div className="cell-stack" style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span className="mono item-name">{t.name}</span>
                          <span className="mono muted" style={{ fontSize: "11px" }}>
                            {t.sizeFormatted}
                          </span>
                          <span className="muted" style={{ fontSize: "11px" }}>
                            {formatDate(t.lastUpdated)}
                          </span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                          {(t.architectures || []).slice(0, 6).map((arch) => (
                            <span key={arch} className="tag mono">
                              {arch}
                            </span>
                          ))}
                          {t.shortDigest && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              <span className="mono muted" style={{ fontSize: "11px" }}>
                                {t.shortDigest}
                              </span>
                              <button
                                type="button"
                                className="port-copy"
                                title="Copy full digest"
                                onClick={() => onCopy(t.digest)}
                              >
                                <CopyIcon size={11} />
                              </button>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onPull(`${detail?.fullName || repoName}:${t.name}`)}
                      >
                        <DownloadIcon size={12} />
                        Pull
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {hasMore && (
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={loadingMore}
                    onClick={() => void loadTags(page + 1, tagFilter, true)}
                  >
                    {loadingMore ? "Loading..." : "Load More Tags"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="readme-body">
              {detail?.fullDescription ? (
                renderReadmeBlocks(detail.fullDescription)
              ) : (
                <p className="muted">{detail?.description || "No README available for this repository."}</p>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
