import { FormEvent, useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { Volume, VolumeInspect } from "../types/models";
import {
  CloseIcon,
  CopyIcon,
  FolderOpenIcon,
  InspectIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
} from "./Icons";

interface VolumesViewProps {
  t: Translations;
  volumes: Volume[];
  busyKey: string | null;
  onRefresh: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
}

export function VolumesView({
  t,
  volumes,
  busyKey,
  onRefresh,
  onRunAction,
  onCopy,
  onError,
}: VolumesViewProps) {
  const [query, setQuery] = useState("");
  const [inspectDetail, setInspectDetail] = useState<VolumeInspect | null>(null);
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

  const handleInspect = async (name: string) => {
    try {
      const detail = await hubApi.inspectVolume(name);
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

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navVolumes}</h1>
          <p className="view-subtitle">{volumes.length} persistent volumes</p>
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
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            {t.refresh}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder="Filter by volume name or mountpoint..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No volumes found</p>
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
              <col style={{ width: "86px" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Volume Name</th>
                <th>Driver</th>
                <th>Mountpoint</th>
                <th>Size</th>
                <th style={{ textAlign: "right" }}>Actions</th>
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
                        onClick={() => void handleInspect(vol.name)}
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
                          title="Inspect volume"
                          onClick={() => void handleInspect(vol.name)}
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
          <aside className="inspect-panel" onClick={(e) => e.stopPropagation()}>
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

            <div className="inspect-body">
              <div className="inspect-section">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span className="inspect-section-title">Overview</span>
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
                  <span className="kv-key">Name</span>
                  <span className="kv-val mono">{inspectDetail.name}</span>
                  <span className="kv-key">Driver</span>
                  <span className="kv-val mono">{inspectDetail.driver || "local"}</span>
                  <span className="kv-key">Size</span>
                  <span className="kv-val mono">{inspectDetail.size || "—"}</span>
                  <span className="kv-key">Created</span>
                  <span className="kv-val mono">{inspectDetail.createdAt || "—"}</span>
                  <span className="kv-key">Mountpoint</span>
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
                  <span className="muted">Not mounted by any container</span>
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
                  <span className="muted">No labels</span>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
