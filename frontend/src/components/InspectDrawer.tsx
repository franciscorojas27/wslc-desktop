import { useState } from "react";
import type { ContainerInspect, ContainerStats } from "../types/models";
import { CloseIcon, CopyIcon, EyeIcon, EyeOffIcon } from "./Icons";

interface InspectDrawerProps {
  detail: ContainerInspect;
  stats?: ContainerStats;
  onClose: () => void;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
}

export function InspectDrawer({
  detail,
  stats,
  onClose,
  onCopy,
  onOpenUrl,
}: InspectDrawerProps) {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const toggleReveal = (key: string) => {
    setRevealed((prev) => ({ ...prev, [key]: !prev[key] }));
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

        <div className="inspect-body">
          <div className="inspect-section">
            <span className="inspect-section-title">Overview</span>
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
              <span className="kv-key">State</span>
              <span className="kv-val">
                <span className={`tag ${detail.running ? "running" : ""}`}>
                  {detail.state} {detail.running ? "" : `(exit ${detail.exitCode})`}
                </span>
              </span>
              <span className="kv-key">Internal IP</span>
              <span className="kv-val mono">{detail.ipAddress || "—"}</span>
              <span className="kv-key">Working Dir</span>
              <span className="kv-val mono">{detail.workingDir || "/"}</span>
              <span className="kv-key">Entrypoint</span>
              <span className="kv-val mono">
                {detail.entrypoint && detail.entrypoint.length > 0
                  ? detail.entrypoint.join(" ")
                  : "—"}
              </span>
              <span className="kv-key">Command</span>
              <span className="kv-val mono">
                {detail.command && detail.command.length > 0 ? detail.command.join(" ") : "—"}
              </span>
            </div>
          </div>

          {stats && detail.running && (
            <div className="inspect-section">
              <span className="inspect-section-title">Live Resources</span>
              <div className="kv-grid">
                <span className="kv-key">CPU</span>
                <span className="kv-val mono">{stats.cpuPerc}</span>
                <span className="kv-key">Memory</span>
                <span className="kv-val mono">
                  {stats.memUsage} ({stats.memPerc})
                </span>
                <span className="kv-key">Net I/O</span>
                <span className="kv-val mono">{stats.netIO}</span>
                <span className="kv-key">Block I/O</span>
                <span className="kv-val mono">{stats.blockIO}</span>
                <span className="kv-key">PIDs</span>
                <span className="kv-val mono">{stats.pids}</span>
              </div>
            </div>
          )}

          <div className="inspect-section">
            <span className="inspect-section-title">Ports</span>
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
              <span className="muted">No published ports</span>
            )}
          </div>

          <div className="inspect-section">
            <span className="inspect-section-title">Mounts</span>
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
              <span className="muted">No mounts</span>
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
              <span className="muted">No environment variables</span>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
