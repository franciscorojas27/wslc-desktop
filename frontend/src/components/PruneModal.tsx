import type { PruneSummary } from "../types/models";
import { CloseIcon, TrashIcon } from "./Icons";

interface PruneModalProps {
  busy: boolean;
  result: PruneSummary | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function PruneModal({ busy, result, onConfirm, onClose }: PruneModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Prune Unused Resources</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          {result ? (
            <div className="kv-grid">
              <span className="kv-key">Containers</span>
              <span className="kv-val mono">{result.removedContainers} removed</span>
              <span className="kv-key">Images</span>
              <span className="kv-val mono">{result.removedImages} removed</span>
              <span className="kv-key">Volumes</span>
              <span className="kv-val mono">{result.removedVolumes} removed</span>
              {result.errors && result.errors.length > 0 && (
                <>
                  <span className="kv-key">Warnings</span>
                  <span className="kv-val mono" style={{ color: "#fca5a5" }}>
                    {result.errors.join("; ")}
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="secondary" style={{ margin: 0 }}>
              This will permanently remove all stopped containers, unused images, and orphan volumes not attached to any active container. Running containers will not be affected.
            </p>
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
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
                <TrashIcon size={13} />
                {busy ? "Pruning..." : "Prune Everything Unused"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
