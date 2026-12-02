import { useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { ContainerInspect, ContainerStats } from "../types/models";
import { CloseIcon, CopyIcon, DownloadIcon, EyeIcon, EyeOffIcon, FolderOpenIcon, UploadIcon } from "./Icons";

interface InspectDrawerProps {
  t: Translations;
  detail: ContainerInspect;
  stats?: ContainerStats;
  onClose: () => void;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export function InspectDrawer({
  t,
  detail,
  stats,
  onClose,
  onCopy,
  onOpenUrl,
  onToast,
  onError,
}: InspectDrawerProps) {
  const [tab, setTab] = useState<"overview" | "files">("overview");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [uploadDest, setUploadDest] = useState("/tmp");
  const [downloadSrc, setDownloadSrc] = useState("/etc/hosts");
  const [transferBusy, setTransferBusy] = useState(false);

  const toggleReveal = (key: string) => {
    setRevealed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleUpload = async (pickDir: boolean) => {
    if (!uploadDest.trim()) {
      return;
    }
    setTransferBusy(true);
    try {
      const picked = await hubApi.pickAndUploadToContainer(detail.id, uploadDest.trim(), pickDir);
      if (picked) {
        onToast(`Uploaded ${picked} → ${uploadDest.trim()}`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setTransferBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!downloadSrc.trim()) {
      return;
    }
    setTransferBusy(true);
    try {
      const saved = await hubApi.pickAndDownloadFromContainer(detail.id, downloadSrc.trim());
      if (saved) {
        onToast(`Downloaded → ${saved}`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <div className="inspect-overlay" onClick={onClose}>
      <aside className="inspect-panel" onClick={(e) => e.stopPropagation()}>
        <div className="inspect-header">
          <div className="cell-stack">
            <span className="modal-title">{detail.name || detail.shortId}</span>
            <span className="mono muted" style={{ fontSize: "11px" }}>
              {detail.image}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="drawer-tabs">
          <button
            type="button"
            className={`drawer-tab ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            {t.overviewTab}
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === "files" ? "active" : ""}`}
            onClick={() => setTab("files")}
          >
            {t.filesTab}
          </button>
        </div>

        <div className="inspect-body">
          {tab === "files" ? (
            <>
              <div className="inspect-section">
                <span className="inspect-section-title">{t.uploadFile}</span>
                <div className="field-group">
                  <label className="field-label">{t.containerDestPath}</label>
                  <input
                    className="field-input mono"
                    placeholder="/tmp"
                    value={uploadDest}
                    onChange={(e) => setUploadDest(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={transferBusy || !uploadDest.trim()}
                    onClick={() => void handleUpload(false)}
                  >
                    <UploadIcon size={13} />
                    {t.uploadFile}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={transferBusy || !uploadDest.trim()}
                    onClick={() => void handleUpload(true)}
                  >
                    <FolderOpenIcon size={13} />
                    {t.uploadFolder}
                  </button>
                </div>
              </div>

              <div className="inspect-section">
                <span className="inspect-section-title">{t.downloadFromContainer}</span>
                <div className="field-group">
                  <label className="field-label">{t.containerSrcPath}</label>
                  <input
                    className="field-input mono"
                    placeholder="/app/config.json"
                    value={downloadSrc}
                    onChange={(e) => setDownloadSrc(e.target.value)}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={transferBusy || !downloadSrc.trim()}
                    onClick={() => void handleDownload()}
                  >
                    <DownloadIcon size={13} />
                    {t.downloadFromContainer}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
          <div className="inspect-section">
            <span className="inspect-section-title">{t.overviewTitle}</span>
            <div className="kv-grid">
              <span className="kv-key">Container ID</span>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span className="kv-val mono">{detail.id}</span>
                <button
                  type="button"
                  className="port-copy"
                  title="Copy ID"
                  onClick={() => onCopy(detail.id)}
                >
                  <CopyIcon size={11} />
                </button>
              </div>
              <span className="kv-key">{t.stateLabel}</span>
              <span className="kv-val">
                <span className={`tag ${detail.running ? "running" : ""}`}>
                  {detail.state} {detail.running ? "" : `(exit ${detail.exitCode})`}
                </span>
              </span>
              <span className="kv-key">Internal IP</span>
              <span className="kv-val mono">{detail.ipAddress || "—"}</span>
              <span className="kv-key">{t.workingDirLabel}</span>
              <span className="kv-val mono">{detail.workingDir || "/"}</span>
              <span className="kv-key">{t.entrypointLabel}</span>
              <span className="kv-val mono">
                {detail.entrypoint && detail.entrypoint.length > 0
                  ? detail.entrypoint.join(" ")
                  : "—"}
              </span>
              <span className="kv-key">{t.commandLabel}</span>
              <span className="kv-val mono">
                {detail.command && detail.command.length > 0 ? detail.command.join(" ") : "—"}
              </span>
            </div>
          </div>

          {stats && detail.running && (
            <div className="inspect-section">
              <span className="inspect-section-title">{t.liveResourcesTitle}</span>
              <div className="kv-grid">
                <span className="kv-key">CPU</span>
                <span className="kv-val mono">{stats.cpuPerc}</span>
                <span className="kv-key">{t.statsMemory}</span>
                <span className="kv-val mono">
                  {stats.memUsage} ({stats.memPerc})
                </span>
                <span className="kv-key">{t.netIOLabel}</span>
                <span className="kv-val mono">{stats.netIO}</span>
                <span className="kv-key">{t.blockIOLabel}</span>
                <span className="kv-val mono">{stats.blockIO}</span>
                <span className="kv-key">PIDs</span>
                <span className="kv-val mono">{stats.pids}</span>
              </div>
            </div>
          )}

          <div className="inspect-section">
            <span className="inspect-section-title">{t.portsTitle}</span>
            {detail.ports && detail.ports.length > 0 ? (
              <div className="ports-list">
                {detail.ports.map((p) => (
                  <span key={`${p.address}:${p.containerPort}`} className="port-pill">
                    <button
                      type="button"
                      className="port-link"
                      onClick={() => onOpenUrl(p.url)}
                    >
                      {p.address}
                    </button>
                    <span className="muted">
                      →{p.containerPort}/{p.protocol}
                    </span>
                    <button
                      type="button"
                      className="port-copy"
                      onClick={() => onCopy(p.address)}
                    >
                      <CopyIcon size={11} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <span className="muted">{t.noPublishedPorts}</span>
            )}
          </div>

          <div className="inspect-section">
            <span className="inspect-section-title">{t.mountsTitle}</span>
            {detail.mounts && detail.mounts.length > 0 ? (
              <div className="env-list">
                {detail.mounts.map((m, i) => (
                  <div key={`${m.destination}-${i}`} className="env-row">
                    <div className="cell-stack">
                      <span className="mono">{m.destination}</span>
                      <span className="mono muted" style={{ fontSize: "11px" }}>
                        {m.source || m.name} ({m.type}, {m.readWrite ? "rw" : "ro"})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <span className="muted">{t.noMounts}</span>
            )}
          </div>

          <div className="inspect-section">
            <span className="inspect-section-title">
              Environment ({detail.env ? detail.env.length : 0})
            </span>
            {detail.env && detail.env.length > 0 ? (
              <div className="env-list">
                {detail.env.map((item) => {
                  const hidden = item.sensitive && !revealed[item.key];
                  return (
                    <div key={item.key} className="env-row">
                      <div className="cell-stack" style={{ flex: 1 }}>
                        <span className="mono" style={{ fontSize: "11.5px" }}>
                          {item.key}
                        </span>
                        <span
                          className="mono secondary"
                          style={{ fontSize: "11.5px", wordBreak: "break-all" }}
                        >
                          {hidden ? "••••••••••••" : item.value}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: "4px" }}>
                        {item.sensitive && (
                          <button
                            type="button"
                            className="icon-btn"
                            title={hidden ? "Reveal value" : "Hide value"}
                            onClick={() => toggleReveal(item.key)}
                          >
                            {hidden ? <EyeIcon /> : <EyeOffIcon />}
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          title="Copy value"
                          onClick={() => onCopy(`${item.key}=${item.value}`)}
                        >
                          <CopyIcon size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <span className="muted">{t.noEnvVars}</span>
            )}
          </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
