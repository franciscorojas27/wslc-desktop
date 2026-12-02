import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { DiskUsageSummary, Image, Volume, VolumeFileEntry, VolumeInspect } from "../types/models";
import { formatBytes, parseSize } from "../utils/statsHistory";
import {
  CloseIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  InspectIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SparkleIcon,
  TrashIcon,
  UploadIcon,
} from "./Icons";

interface VolumesViewProps {
  t: Translations;
  volumes: Volume[];
  images: Image[];
  diskUsage: DiskUsageSummary | null;
  busyKey: string | null;
  onRefresh: () => void;
  onOpenPrune: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
}

export function VolumesView({
  t,
  volumes,
  images,
  diskUsage,
  busyKey,
  onRefresh,
  onOpenPrune,
  onRunAction,
  onCopy,
  onError,
}: VolumesViewProps) {
  const [query, setQuery] = useState("");
  const [inspectDetail, setInspectDetail] = useState<VolumeInspect | null>(null);
  const [drawerTab, setDrawerTab] = useState<"overview" | "files">("overview");
  const [currentPath, setCurrentPath] = useState("");
  const [files, setFiles] = useState<VolumeFileEntry[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState("");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [preview, setPreview] = useState<{ path: string; content: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [volName, setVolName] = useState("");
  const [volDriver, setVolDriver] = useState("guest");
  const [volLabels, setVolLabels] = useState("");
  const [volOptions, setVolOptions] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState("");

  const resetCreateForm = () => {
    setVolName("");
    setVolDriver("guest");
    setVolLabels("");
    setVolOptions("");
    setCreateError("");
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError("");
    setCreateBusy(true);
    try {
      const splitLines = (raw: string) =>
        raw
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
      await hubApi.createVolume({
        name: volName.trim(),
        driver: volDriver,
        labels: splitLines(volLabels),
        options: splitLines(volOptions),
      });
      setCreateOpen(false);
      resetCreateForm();
      onRefresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const loadFiles = useCallback(async (volumeName: string, relPath: string) => {
    setFilesLoading(true);
    setFilesError("");
    try {
      const list = await hubApi.listVolumeFiles(volumeName, relPath);
      setFiles(list ?? []);
      setCurrentPath(relPath);
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
      setFiles([]);
    } finally {
      setFilesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (inspectDetail && drawerTab === "files") {
      void loadFiles(inspectDetail.name, currentPath);
    }
  }, [inspectDetail, drawerTab, loadFiles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return volumes;
    }
    return volumes.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.driver.toLowerCase().includes(q) ||
        v.mountpoint.toLowerCase().includes(q)
    );
  }, [volumes, query]);

  const handleInspect = async (name: string, initialTab: "overview" | "files" = "overview") => {
    try {
      const detail = await hubApi.inspectVolume(name);
      setCurrentPath("");
      setFiles([]);
      setFilesError("");
      setPreview(null);
      setNewFolderOpen(false);
      setNewFolderName("");
      setDrawerTab(initialTab);
      setInspectDetail(detail);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenExplorer = async (mountpoint: string) => {
    try {
      await hubApi.openPathInExplorer(mountpoint);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!inspectDetail || !newFolderName.trim()) {
      return;
    }
    const target = currentPath
      ? `${currentPath}/${newFolderName.trim()}`
      : newFolderName.trim();
    setFilesError("");
    try {
      await hubApi.createVolumeFolder(inspectDetail.name, target);
      setNewFolderName("");
      setNewFolderOpen(false);
      await loadFiles(inspectDetail.name, currentPath);
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUploadFile = async () => {
    if (!inspectDetail) {
      return;
    }
    setFilesError("");
    try {
      const uploaded = await hubApi.pickAndUploadToVolume(inspectDetail.name, currentPath);
      if (uploaded) {
        await loadFiles(inspectDetail.name, currentPath);
      }
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDownloadFile = async (entry: VolumeFileEntry) => {
    if (!inspectDetail) {
      return;
    }
    setFilesError("");
    try {
      await hubApi.pickAndDownloadFromVolume(inspectDetail.name, entry.path);
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePreviewFile = async (entry: VolumeFileEntry) => {
    if (!inspectDetail) {
      return;
    }
    setFilesError("");
    try {
      const content = await hubApi.readVolumeFile(inspectDetail.name, entry.path);
      setPreview({ path: entry.path, content });
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteEntry = async (entry: VolumeFileEntry) => {
    if (!inspectDetail) {
      return;
    }
    setFilesError("");
    try {
      await hubApi.deleteVolumePath(inspectDetail.name, entry.path);
      if (preview?.path === entry.path) {
        setPreview(null);
      }
      await loadFiles(inspectDetail.name, currentPath);
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : String(err));
    }
  };

  const pathSegments = currentPath ? currentPath.split("/").filter(Boolean) : [];
  const parentPath = pathSegments.length > 1 ? pathSegments.slice(0, -1).join("/") : "";

  const topImages = useMemo(() => {
    return images
      .map((img) => ({
        name: img.reference || img.shortDigest,
        bytes: parseSize(img.size),
        label: img.size || "0 B",
      }))
      .filter((x) => x.bytes > 0)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5);
  }, [images]);

  const topVolumes = useMemo(() => {
    return volumes
      .map((v) => ({
        name: v.name,
        bytes: parseSize(v.size),
        label: v.size || "—",
      }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5);
  }, [volumes]);

  const maxImgBytes = topImages[0]?.bytes || 1;
  const maxVolBytes = topVolumes[0]?.bytes || 1;
  const diskImagesBytes = diskUsage?.images.sizeBytes || images.reduce((acc, i) => acc + parseSize(i.size), 0);
  const diskVolumesBytes = diskUsage?.volumes.sizeBytes || volumes.reduce((acc, v) => acc + parseSize(v.size), 0);
  const diskContainersBytes = diskUsage?.containers.sizeBytes || 0;
  const diskTotalBytes = diskImagesBytes + diskVolumesBytes + diskContainersBytes;

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navVolumes}</h1>
          <p className="view-subtitle">
            {volumes.length} {t.persistentVolumesSubtitle}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
          >
            <PlusIcon size={13} />
            {t.createVolume}
          </button>
          <button type="button" className="btn" onClick={onOpenPrune}>
            <SparkleIcon size={13} />
            {t.prune}
          </button>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            {t.refresh}
          </button>
        </div>
      </div>

      <div className="disk-panel">
        <div className="disk-panel-head">
          <div>
            <div className="chart-card-title">{t.diskSpaceTitle}</div>
            <div className="muted" style={{ fontSize: "11.5px" }}>
              {t.diskSpaceSubtitle}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="mono" style={{ fontSize: "14px", fontWeight: 600 }}>
              {diskUsage?.totalLabel || formatBytes(diskTotalBytes)}
            </span>
            <button type="button" className="btn btn-sm" onClick={onOpenPrune}>
              <SparkleIcon size={11} />
              {t.diskCleanBtn}
            </button>
          </div>
        </div>

        <div className="disk-seg-bar">
          {diskTotalBytes > 0 ? (
            <>
              {diskImagesBytes > 0 && (
                <span
                  style={{ flexGrow: diskImagesBytes, background: "#3b82f6" }}
                  title={`${t.navImages}: ${diskUsage?.images.sizeLabel || formatBytes(diskImagesBytes)}`}
                />
              )}
              {diskVolumesBytes > 0 && (
                <span
                  style={{ flexGrow: diskVolumesBytes, background: "#22c55e" }}
                  title={`${t.navVolumes}: ${diskUsage?.volumes.sizeLabel || formatBytes(diskVolumesBytes)}`}
                />
              )}
              {diskContainersBytes > 0 && (
                <span
                  style={{ flexGrow: diskContainersBytes, background: "#f59e0b" }}
                  title={`${t.navContainers}: ${diskUsage?.containers.sizeLabel || formatBytes(diskContainersBytes)}`}
                />
              )}
            </>
          ) : (
            <span style={{ flexGrow: 1, background: "var(--border-subtle)" }} />
          )}
        </div>

        <div className="disk-legend">
          <span>
            <i className="chart-swatch" style={{ background: "#3b82f6" }} />
            {t.navImages} ({images.length}): <strong className="mono">{diskUsage?.images.sizeLabel || formatBytes(diskImagesBytes)}</strong>
          </span>
          <span>
            <i className="chart-swatch" style={{ background: "#22c55e" }} />
            {t.navVolumes} ({volumes.length}): <strong className="mono">{diskUsage?.volumes.sizeLabel || formatBytes(diskVolumesBytes)}</strong>
          </span>
          <span>
            <i className="chart-swatch" style={{ background: "#f59e0b" }} />
            {t.navContainers}: <strong className="mono">{diskUsage?.containers.sizeLabel || formatBytes(diskContainersBytes)}</strong>
          </span>
        </div>

        <div className="disk-bars-grid">
          <div className="disk-bars-col">
            <div className="disk-bars-title">{t.diskTopImages}</div>
            {topImages.length === 0 ? (
              <div className="muted" style={{ fontSize: "11.5px" }}>—</div>
            ) : (
              topImages.map((item) => (
                <div key={item.name} className="disk-bar-row">
                  <span className="ellipsis mono" title={item.name}>{item.name}</span>
                  <span className="disk-bar-track">
                    <span
                      className="disk-bar-fill"
                      style={{ width: `${Math.max(4, (item.bytes / maxImgBytes) * 100)}%`, background: "#3b82f6" }}
                    />
                  </span>
                  <span className="mono muted">{item.label}</span>
                </div>
              ))
            )}
          </div>
          <div className="disk-bars-col">
            <div className="disk-bars-title">{t.diskTopVolumes}</div>
            {topVolumes.length === 0 ? (
              <div className="muted" style={{ fontSize: "11.5px" }}>—</div>
            ) : (
              topVolumes.map((item) => (
                <div key={item.name} className="disk-bar-row">
                  <span className="ellipsis mono" title={item.name}>{item.name}</span>
                  <span className="disk-bar-track">
                    <span
                      className="disk-bar-fill"
                      style={{
                        width: `${item.bytes > 0 ? Math.max(4, (item.bytes / maxVolBytes) * 100) : 6}%`,
                        background: "#22c55e",
                      }}
                    />
                  </span>
                  <span className="mono muted">{item.label}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder={t.filterVolumesPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{t.noVolumesFound}</p>
          <p className="empty-desc">Persistent WSL container volumes will appear here.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col style={{ width: "26%" }} />
              <col style={{ width: "12%" }} />
              <col />
              <col style={{ width: "11%" }} />
              <col style={{ width: "118px" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t.colVolumeName}</th>
                <th>{t.colDriver}</th>
                <th>{t.colMountpoint}</th>
                <th>{t.colSize}</th>
                <th style={{ textAlign: "right" }}>{t.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((vol) => {
                const rowBusy = busyKey === `vol:${vol.name}`;
                return (
                  <tr key={vol.name}>
                    <td>
                      <button
                        type="button"
                        className="item-name-btn mono"
                        title={vol.name}
                        onClick={() => void handleInspect(vol.name, "files")}
                      >
                        {vol.name}
                      </button>
                    </td>
                    <td>
                      <span className="tag">{vol.driver}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                        <span className="mono muted ellipsis" title={vol.mountpoint || "—"}>
                          {vol.mountpoint || "—"}
                        </span>
                        {vol.mountpoint && (
                          <button
                            type="button"
                            className="port-copy"
                            title="Copy mountpoint"
                            onClick={() => onCopy(vol.mountpoint)}
                          >
                            <CopyIcon size={11} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="mono secondary">{vol.size}</span>
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="icon-btn"
                          title={t.exploreFiles}
                          onClick={() => void handleInspect(vol.name, "files")}
                        >
                          <FolderOpenIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Inspect volume"
                          onClick={() => void handleInspect(vol.name, "overview")}
                        >
                          <InspectIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Remove volume"
                          disabled={rowBusy}
                          onClick={() =>
                            onRunAction(
                              `vol:${vol.name}`,
                              () => hubApi.removeVolume(vol.name, false),
                              `Removed volume ${vol.name}`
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

      {createOpen && (
        <div className="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateSubmit(e)}
          >
            <div className="modal-header">
              <h2 className="modal-title">{t.createVolumeTitle}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCreateOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              {createError && (
                <div className="banner error" style={{ marginBottom: 0 }}>
                  <span style={{ wordBreak: "break-word" }}>{createError}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setCreateError("")}
                  >
                    <CloseIcon size={11} />
                  </button>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: "10px" }}>
                <div className="field-group">
                  <label className="field-label">{t.volumeNameLabel}</label>
                  <input
                    className="field-input mono"
                    placeholder="pg-data"
                    value={volName}
                    onChange={(e) => setVolName(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.volumeDriverLabel}</label>
                  <select
                    className="field-input mono"
                    value={volDriver}
                    onChange={(e) => setVolDriver(e.target.value)}
                  >
                    <option value="guest">guest</option>
                    <option value="vhd">vhd</option>
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.volumeLabelsLabel}</label>
                <textarea
                  className="field-textarea"
                  rows={2}
                  placeholder="env=dev"
                  value={volLabels}
                  onChange={(e) => setVolLabels(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label">{t.volumeOptionsLabel}</label>
                <textarea
                  className="field-textarea"
                  rows={2}
                  placeholder="size=10G"
                  value={volOptions}
                  onChange={(e) => setVolOptions(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                disabled={createBusy}
                onClick={() => setCreateOpen(false)}
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={createBusy || !volName.trim()}
              >
                <PlusIcon size={13} />
                {createBusy ? t.creating : t.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {inspectDetail && (
        <div className="inspect-overlay" onClick={() => setInspectDetail(null)}>
          <aside
            className="inspect-panel"
            style={{ width: "min(640px, 94vw)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inspect-header">
              <div className="cell-stack">
                <span className="modal-title mono">{inspectDetail.name}</span>
                <span className="mono muted" style={{ fontSize: "11px" }}>
                  {inspectDetail.driver} · {inspectDetail.scope || "local"}
                </span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setInspectDetail(null)}
              >
                <CloseIcon />
              </button>
            </div>

            <div className="drawer-tabs">
              <button
                type="button"
                className={`drawer-tab ${drawerTab === "overview" ? "active" : ""}`}
                onClick={() => setDrawerTab("overview")}
              >
                {t.overviewTab}
              </button>
              <button
                type="button"
                className={`drawer-tab ${drawerTab === "files" ? "active" : ""}`}
                onClick={() => setDrawerTab("files")}
              >
                {t.filesTab}
              </button>
            </div>

            <div className="inspect-body">
              {drawerTab === "files" ? (
                <>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", minWidth: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm mono"
                        onClick={() => void loadFiles(inspectDetail.name, "")}
                      >
                        /
                      </button>
                      {pathSegments.map((seg, idx) => {
                        const segPath = pathSegments.slice(0, idx + 1).join("/");
                        return (
                          <button
                            key={segPath}
                            type="button"
                            className="btn btn-sm mono"
                            onClick={() => void loadFiles(inspectDetail.name, segPath)}
                          >
                            {seg}
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      {currentPath && (
                        <button
                          type="button"
                          className="btn btn-sm mono"
                          onClick={() => void loadFiles(inspectDetail.name, parentPath)}
                        >
                          ..
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setNewFolderOpen((o) => !o)}
                      >
                        <FolderPlusIcon size={12} />
                        {t.newFolder}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void handleUploadFile()}
                      >
                        <UploadIcon size={12} />
                        {t.uploadFile}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void loadFiles(inspectDetail.name, currentPath)}
                      >
                        <RefreshIcon size={12} />
                      </button>
                    </div>
                  </div>

                  {newFolderOpen && (
                    <form
                      style={{ display: "flex", gap: "6px" }}
                      onSubmit={(e) => void handleCreateFolder(e)}
                    >
                      <input
                        className="field-input mono"
                        placeholder={t.newFolderPlaceholder}
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={!newFolderName.trim()}
                      >
                        {t.create}
                      </button>
                    </form>
                  )}

                  {filesError && (
                    <div className="banner error" style={{ marginBottom: 0 }}>
                      <span style={{ wordBreak: "break-word" }}>{filesError}</span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setFilesError("")}
                      >
                        <CloseIcon size={11} />
                      </button>
                    </div>
                  )}

                  {filesLoading ? (
                    <div className="empty-state" style={{ padding: "28px 16px" }}>
                      <span className="muted">{t.loadingFiles}</span>
                    </div>
                  ) : files.length === 0 ? (
                    <div className="empty-state" style={{ padding: "28px 16px" }}>
                      <span className="muted">{t.emptyFolder}</span>
                    </div>
                  ) : (
                    <div className="env-list">
                      {files.map((entry) => (
                        <div key={entry.path} className="env-row">
                          <button
                            type="button"
                            className="item-name-btn"
                            style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1 }}
                            onClick={() => {
                              if (entry.isDir) {
                                setPreview(null);
                                void loadFiles(inspectDetail.name, entry.path);
                              } else {
                                void handlePreviewFile(entry);
                              }
                            }}
                          >
                            {entry.isDir ? <FolderOpenIcon size={14} /> : <FileTextIcon size={14} />}
                            <span className="mono ellipsis">{entry.name}</span>
                          </button>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                            <span className="mono muted" style={{ fontSize: "11px" }}>
                              {entry.sizeLabel}
                            </span>
                            {!entry.isDir && (
                              <>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={t.filePreview}
                                  onClick={() => void handlePreviewFile(entry)}
                                >
                                  <EyeIcon />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={t.downloadFromContainer}
                                  onClick={() => void handleDownloadFile(entry)}
                                >
                                  <DownloadIcon size={12} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Delete"
                              onClick={() => void handleDeleteEntry(entry)}
                            >
                              <TrashIcon size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {preview && (
                    <div className="inspect-section">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                        <span className="inspect-section-title mono">
                          {t.filePreview}: /{preview.path}
                        </span>
                        <div style={{ display: "flex", gap: "4px" }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onCopy(preview.content)}
                          >
                            <CopyIcon size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setPreview(null)}
                          >
                            <CloseIcon size={11} />
                          </button>
                        </div>
                      </div>
                      <pre className="readme-code" style={{ maxHeight: "260px", overflow: "auto", whiteSpace: "pre-wrap" }}>
                        {preview.content || "(empty file)"}
                      </pre>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="inspect-section">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span className="inspect-section-title">{t.overviewTitle}</span>
                      {inspectDetail.mountpoint && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void handleOpenExplorer(inspectDetail.mountpoint)}
                        >
                          <FolderOpenIcon size={12} />
                          {t.openInExplorer}
                        </button>
                      )}
                    </div>
                    <div className="kv-grid">
                      <span className="kv-key">{t.nameLabel}</span>
                      <span className="kv-val mono">{inspectDetail.name}</span>
                      <span className="kv-key">{t.driverLabel}</span>
                      <span className="kv-val mono">{inspectDetail.driver || "local"}</span>
                      <span className="kv-key">{t.sizeLabel}</span>
                      <span className="kv-val mono">{inspectDetail.size || "—"}</span>
                      <span className="kv-key">{t.createdLabel}</span>
                      <span className="kv-val mono">{inspectDetail.createdAt || "—"}</span>
                      <span className="kv-key">{t.mountpointLabel}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span className="kv-val mono">{inspectDetail.mountpoint || "—"}</span>
                        {inspectDetail.mountpoint && (
                          <button
                            type="button"
                            className="port-copy"
                            onClick={() => onCopy(inspectDetail.mountpoint)}
                          >
                            <CopyIcon size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="inspect-section">
                    <span className="inspect-section-title">
                      {t.navContainers} ({inspectDetail.containers.length})
                    </span>
                    {inspectDetail.containers.length > 0 ? (
                      <div className="env-list">
                        {inspectDetail.containers.map((name) => (
                          <div key={name} className="env-row">
                            <span className="mono">{name}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">{t.notMountedByAny}</span>
                    )}
                  </div>

                  <div className="inspect-section">
                    <span className="inspect-section-title">
                      Labels ({Object.keys(inspectDetail.labels || {}).length})
                    </span>
                    {Object.keys(inspectDetail.labels || {}).length > 0 ? (
                      <div className="env-list">
                        {Object.entries(inspectDetail.labels).map(([k, v]) => (
                          <div key={k} className="env-row">
                            <div className="cell-stack">
                              <span className="mono" style={{ fontSize: "11.5px" }}>{k}</span>
                              <span className="mono secondary" style={{ fontSize: "11.5px" }}>{v}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">{t.noLabels}</span>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
