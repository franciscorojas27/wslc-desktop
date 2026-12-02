import type { Translations } from "../i18n/translations";
import type { ImageInspect } from "../types/models";
import { CloseIcon, CopyIcon } from "./Icons";

interface ImageInspectDrawerProps {
  t: Translations;
  detail: ImageInspect;
  onCopy: (text: string) => void;
  onClose: () => void;
}

export function ImageInspectDrawer({ t, detail, onCopy, onClose }: ImageInspectDrawerProps) {
  return (
    <div className="inspect-overlay" onClick={onClose}>
      <aside className="inspect-panel" onClick={(e) => e.stopPropagation()}>
        <div className="inspect-header">
          <div className="cell-stack">
            <span className="modal-title mono">{detail.reference}</span>
            <span className="mono muted" style={{ fontSize: "11px" }}>
              {detail.os}/{detail.architecture} · {detail.sizeLabel}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="inspect-body">
          <div className="inspect-section">
            <span className="inspect-section-title">{t.metadataTitle}</span>
            <div className="kv-grid">
              <span className="kv-key">Image ID</span>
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
              <span className="kv-key">{t.platformLabel}</span>
              <span className="kv-val mono">
                {detail.os}/{detail.architecture}
              </span>
              <span className="kv-key">{t.sizeLabel}</span>
              <span className="kv-val mono">{detail.sizeLabel}</span>
              <span className="kv-key">{t.workingDirLabel}</span>
              <span className="kv-val mono">{detail.workingDir || "/"}</span>
              <span className="kv-key">{t.exposedPortsLabel}</span>
              <span className="kv-val mono">
                {detail.exposedPorts && detail.exposedPorts.length > 0
                  ? detail.exposedPorts.join(", ")
                  : "—"}
              </span>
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

          {detail.repoDigests && detail.repoDigests.length > 0 && (
            <div className="inspect-section">
              <span className="inspect-section-title">{t.digestsTitle}</span>
              <div className="env-list">
                {detail.repoDigests.map((d) => (
                  <div key={d} className="env-row">
                    <span className="mono secondary" style={{ fontSize: "11.5px", wordBreak: "break-all" }}>
                      {d}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Copy digest"
                      onClick={() => onCopy(d)}
                    >
                      <CopyIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="inspect-section">
            <span className="inspect-section-title">
              Layers ({detail.layers ? detail.layers.length : 0})
            </span>
            {detail.layers && detail.layers.length > 0 ? (
              <div className="env-list">
                {detail.layers.map((layer, idx) => (
                  <div key={`${layer}-${idx}`} className="env-row">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <span className="mono muted" style={{ fontSize: "11px" }}>
                        #{idx + 1}
                      </span>
                      <span className="mono secondary ellipsis" style={{ fontSize: "11.5px" }} title={layer}>
                        {layer}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Copy layer digest"
                      onClick={() => onCopy(layer)}
                    >
                      <CopyIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <span className="muted">{t.noLayerInfo}</span>
            )}
          </div>

          {detail.env && detail.env.length > 0 && (
            <div className="inspect-section">
              <span className="inspect-section-title">Environment ({detail.env.length})</span>
              <div className="env-list">
                {detail.env.map((e) => (
                  <div key={e.key} className="env-row">
                    <div className="cell-stack" style={{ flex: 1 }}>
                      <span className="mono" style={{ fontSize: "11.5px" }}>
                        {e.key}
                      </span>
                      <span className="mono secondary" style={{ fontSize: "11.5px", wordBreak: "break-all" }}>
                        {e.value}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Copy env"
                      onClick={() => onCopy(`${e.key}=${e.value}`)}
                    >
                      <CopyIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
