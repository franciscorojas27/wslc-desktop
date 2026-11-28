import { FormEvent, useState } from "react";
import type { RunContainerRequest } from "../types/models";
import { CloseIcon, PlayIcon } from "./Icons";

interface RunImageModalProps {
  imageRef: string;
  allowEditImage?: boolean;
  busy: boolean;
  onSubmit: (req: RunContainerRequest) => void;
  onClose: () => void;
}

export function RunImageModal({
  imageRef,
  allowEditImage = false,
  busy,
  onSubmit,
  onClose,
}: RunImageModalProps) {
  const [image, setImage] = useState(imageRef);
  const [name, setName] = useState("");
  const [portsText, setPortsText] = useState("");
  const [volumesText, setVolumesText] = useState("");
  const [envText, setEnvText] = useState("");
  const [command, setCommand] = useState("");
  const [restart, setRestart] = useState("no");

  const splitLines = (raw: string) =>
    raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const targetImage = image.trim();
    if (!targetImage) {
      return;
    }
    onSubmit({
      image: targetImage,
      name: name.trim(),
      ports: splitLines(portsText),
      volumes: splitLines(volumesText),
      env: splitLines(envText),
      command: command.trim(),
      restart,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">Run Container</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <label className="field-label">Image</label>
            <input
              className="field-input mono"
              placeholder="e.g. nginx:alpine, postgres:16"
              value={image}
              disabled={!allowEditImage}
              autoFocus={allowEditImage}
              onChange={(e) => setImage(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Container name (optional)</label>
            <input
              className="field-input mono"
              placeholder="e.g. local-redis"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Port mappings (one per line, e.g. 127.0.0.1:8080:80)</label>
            <textarea
              className="field-textarea"
              rows={2}
              placeholder="127.0.0.1:8080:80"
              value={portsText}
              onChange={(e) => setPortsText(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Volumes (one per line, e.g. my_vol:/data)</label>
            <textarea
              className="field-textarea"
              rows={2}
              placeholder="my_data:/var/lib/data"
              value={volumesText}
              onChange={(e) => setVolumesText(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Environment variables (KEY=VALUE, one per line)</label>
            <textarea
              className="field-textarea"
              rows={3}
              placeholder="POSTGRES_PASSWORD=dev"
              value={envText}
              onChange={(e) => setEnvText(e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: "10px" }}>
            <div className="field-group">
              <label className="field-label">Command override (optional)</label>
              <input
                className="field-input mono"
                placeholder="sh -c ..."
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">Restart policy</label>
              <select
                className="field-input"
                value={restart}
                onChange={(e) => setRestart(e.target.value)}
              >
                <option value="no">no</option>
                <option value="unless-stopped">unless-stopped</option>
                <option value="always">always</option>
                <option value="on-failure">on-failure</option>
              </select>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !image.trim()}>
            <PlayIcon size={12} />
            {busy ? "Starting..." : "Run"}
          </button>
        </div>
      </form>
    </div>
  );
}
