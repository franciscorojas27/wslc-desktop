import { FormEvent, useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { Image, ImageInspect, Network, PullProgressEvent } from "../types/models";
import {
  CloseIcon,
  CopyIcon,
  InspectIcon,
  PlayIcon,
  RefreshIcon,
  SearchIcon,
  TagIcon,
  TrashIcon,
  UploadIcon,
} from "./Icons";
import { ImageInspectDrawer } from "./ImageInspectDrawer";
import { RunImageModal } from "./RunImageModal";

interface ImagesViewProps {
  t: Translations;
  images: Image[];
  networks: Network[];
  pullProgress: PullProgressEvent | null;
  busyKey: string | null;
  onRefresh: () => void;
  onClearPull: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
}

export function ImagesView({
  t,
  images,
  networks,
  pullProgress,
  busyKey,
  onRefresh,
  onClearPull,
  onRunAction,
  onCopy,
  onError,
}: ImagesViewProps) {
  const [query, setQuery] = useState("");
  const [runTarget, setRunTarget] = useState<string | null>(null);
  const [tagSource, setTagSource] = useState<string | null>(null);
  const [tagTarget, setTagTarget] = useState("");
  const [inspectDetail, setInspectDetail] = useState<ImageInspect | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return images;
    }
    return images.filter(
      (img) =>
        img.repository.toLowerCase().includes(q) ||
        img.tag.toLowerCase().includes(q) ||
        img.id.toLowerCase().includes(q) ||
        img.digest.toLowerCase().includes(q)
    );
  }, [images, query]);

  const handleTagSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!tagSource || !tagTarget.trim()) {
      return;
    }
    const src = tagSource;
    const dst = tagTarget.trim();
    onRunAction(
      `img:tag:${src}`,
      async () => {
        await hubApi.tagImage(src, dst);
        setTagSource(null);
        setTagTarget("");
      },
      `Tagged ${dst}`
    );
  };

  const handlePush = async (imageRef: string) => {
    try {
      await hubApi.pushImage(imageRef);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleInspect = async (imageRef: string) => {
    try {
      const detail = await hubApi.inspectImage(imageRef);
      setInspectDetail(detail);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">Images</h1>
          <p className="view-subtitle">{images.length} local images</p>
        </div>
        <button type="button" className="btn" onClick={onRefresh}>
          <RefreshIcon size={13} />
          Refresh
        </button>
      </div>

      {pullProgress && pullProgress.action === "push" && (
        <div className="pull-card">
          <div className="pull-top">
            <span className="mono">push · {pullProgress.image}</span>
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
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder="Filter by repository, tag, digest or ID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No images found</p>
          <p className="empty-desc">Pull images from the Registry tab or run a stack.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col style={{ width: "22%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "20%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Repository</th>
                <th>Tag</th>
                <th>Digest</th>
                <th>Size</th>
                <th>Usage</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((img) => {
                const rowBusy = busyKey === `img:${img.id}`;
                return (
                  <tr key={`${img.id}-${img.reference}`}>
                    <td>
                      <button
                        type="button"
                        className="item-name-btn"
                        title={img.repository}
                        onClick={() => void handleInspect(img.reference || img.id)}
                      >
                        {img.repository}
                      </button>
                    </td>
                    <td>
                      <span className="mono secondary ellipsis" title={img.tag || "latest"}>
                        {img.tag || "latest"}
                      </span>
                    </td>
                    <td>
                      {img.shortDigest ? (
                        <div style={{ display: "flex", alignItems: "center", gap: "5px", minWidth: 0 }}>
                          <span className="mono muted ellipsis" title={img.digest}>
                            {img.shortDigest}
                          </span>
                          <button
                            type="button"
                            className="port-copy"
                            title="Copy full sha256 digest"
                            onClick={() => onCopy(img.digest)}
                          >
                            <CopyIcon size={11} />
                          </button>
                        </div>
                      ) : (
                        <span className="mono muted">{img.id}</span>
                      )}
                    </td>
                    <td>
                      <span className="mono secondary">{img.size}</span>
                    </td>
                    <td>
                      <span className={`status-text ${img.inUse ? "running" : ""}`}>
                        {img.inUse ? `${img.containers} container(s)` : "Unused"}
                      </span>
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Run container from image"
                          onClick={() => setRunTarget(img.reference)}
                        >
                          <PlayIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Inspect image & layers"
                          onClick={() => void handleInspect(img.reference || img.id)}
                        >
                          <InspectIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Tag image"
                          onClick={() => {
                            setTagSource(img.reference);
                            setTagTarget(img.reference);
                          }}
                        >
                          <TagIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Push image to registry"
                          onClick={() => void handlePush(img.reference)}
                        >
                          <UploadIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title={img.inUse ? "In use by container" : "Remove image"}
                          disabled={rowBusy || img.inUse}
                          onClick={() =>
                            onRunAction(
                              `img:${img.id}`,
                              () => hubApi.removeImage(img.id, false),
                              `Removed ${img.reference}`
                            )
                          }
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {inspectDetail && (
        <ImageInspectDrawer
          detail={inspectDetail}
          onCopy={onCopy}
          onClose={() => setInspectDetail(null)}
        />
      )}

      {runTarget && (
        <RunImageModal
          t={t}
          imageRef={runTarget}
          images={images}
          networks={networks}
          busy={busyKey === `img:run:${runTarget}`}
          onClose={() => setRunTarget(null)}
          onSubmit={(req) =>
            onRunAction(
              `img:run:${runTarget}`,
              async () => {
                await hubApi.runContainer(req);
                setRunTarget(null);
              },
              `Started container from ${req.image}`
            )
          }
        />
      )}

      {tagSource && (
        <div className="modal-backdrop" onClick={() => setTagSource(null)}>
          <form
            className="modal-card"
            style={{ width: "min(440px, 95vw)" }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleTagSubmit}
          >
            <div className="modal-header">
              <h2 className="modal-title">Tag Image</h2>
              <button type="button" className="icon-btn" onClick={() => setTagSource(null)}>
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <div className="field-group">
                <label className="field-label">Source image</label>
                <input className="field-input mono" value={tagSource} disabled />
              </div>
              <div className="field-group">
                <label className="field-label">Target reference (registry/repo:tag)</label>
                <input
                  className="field-input mono"
                  placeholder="username/my-app:v1.0"
                  value={tagTarget}
                  onChange={(e) => setTagTarget(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setTagSource(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={!tagTarget.trim()}>
                Apply Tag
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
