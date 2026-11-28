import { useState } from "react";
import type { Translations } from "../i18n/translations";
import type { PruneSummary } from "../types/models";
import { CloseIcon, TrashIcon } from "./Icons";

interface PruneModalProps {
  t: Translations;
  busy: boolean;
  result: PruneSummary | null;
  onConfirm: (includeVolumes: boolean) => void;
  onClose: () => void;
}

export function PruneModal({ t, busy, result, onConfirm, onClose }: PruneModalProps) {
  const [includeVolumes, setIncludeVolumes] = useState(true);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{t.pruneUnused}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          {result ? (
            <div className="kv-grid">
              <span className="kv-key">{t.navContainers}</span>
              <span className="kv-val mono">{result.removedContainers} removed</span>
              <span className="kv-key">{t.navImages}</span>
              <span className="kv-val mono">{result.removedImages} removed</span>
              <span className="kv-key">{t.navVolumes}</span>
              <span className="kv-val mono">{result.removedVolumes} removed</span>
              {result.errors && result.errors.length > 0 && (
                <>
                  <span className="kv-key">Warnings</span>
                  <span className="kv-val mono" style={{ color: "var(--red)" }}>
                    {result.errors.join("; ")}
                  </span>
                </>
              )}
            </div>
          ) : (
            <>
              <p className="secondary" style={{ margin: 0 }}>
                This will permanently remove all stopped containers and unused images. Running containers will not be affected.
              </p>
              <label className="checkbox-row" style={{ marginTop: "6px" }}>
                <input
                  type="checkbox"
                  checked={includeVolumes}
                  onChange={(e) => setIncludeVolumes(e.target.checked)}
                />
                <span>{t.pruneIncludeVolumes}</span>
              </label>
            </>
          )}
        </div>

        <div className="modal-footer">
          {result ? (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={onClose} disabled={busy}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => onConfirm(includeVolumes)}
                disabled={busy}
              >
                <TrashIcon size={13} />
                {busy ? "Pruning..." : t.systemPrune}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
