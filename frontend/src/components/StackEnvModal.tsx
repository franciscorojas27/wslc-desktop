import { useState } from "react";
import type { StackEnvFile } from "../types/models";
import { CloseIcon } from "./Icons";

interface StackEnvModalProps {
  stackName: string;
  envFile: StackEnvFile;
  busy: boolean;
  onSave: (content: string, recreate: boolean) => void;
  onClose: () => void;
}

export function StackEnvModal({
  stackName,
  envFile,
  busy,
  onSave,
  onClose,
}: StackEnvModalProps) {
  const [content, setContent] = useState(envFile.content);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: "min(620px, 95vw)" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="cell-stack">
            <h2 className="modal-title">.env · {stackName}</h2>
            <span className="mono muted" style={{ fontSize: "11px" }}>
              {envFile.path}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <textarea
            className="field-textarea"
            rows={14}
            placeholder="KEY=VALUE"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => onSave(content, false)}
          >
            Save
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onSave(content, true)}
          >
            {busy ? "Applying..." : "Save & Recreate Stack"}
          </button>
        </div>
      </div>
    </div>
  );
}
