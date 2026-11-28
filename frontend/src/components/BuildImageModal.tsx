import { FormEvent, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { BuildImageRequest } from "../types/models";
import { CloseIcon, FolderOpenIcon, HammerIcon } from "./Icons";

interface BuildImageModalProps {
  t: Translations;
  onSubmit: (req: BuildImageRequest) => void;
  onClose: () => void;
}

export function BuildImageModal({ t, onSubmit, onClose }: BuildImageModalProps) {
  const [contextDir, setContextDir] = useState("");
  const [dockerfile, setDockerfile] = useState("");
  const [tag, setTag] = useState("");
  const [buildArgsText, setBuildArgsText] = useState("");
  const [noCache, setNoCache] = useState(false);

  const pickContext = async () => {
    try {
      const dir = await hubApi.pickDirectory(t.buildContextLabel);
      if (dir) {
        setContextDir(dir);
      }
    } catch {
      return;
    }
  };

  const pickDockerfile = async () => {
    try {
      const file = await hubApi.pickFile(t.buildDockerfileLabel, "Dockerfile (*.*)", "*.*");
      if (file) {
        setDockerfile(file);
      }
    } catch {
      return;
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!contextDir.trim()) {
      return;
    }
    const buildArgs = buildArgsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    onSubmit({
      contextDir: contextDir.trim(),
      dockerfile: dockerfile.trim(),
      tag: tag.trim(),
      buildArgs,
      noCache,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <HammerIcon size={15} />
            <h2 className="modal-title">{t.buildImageTitle}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <label className="field-label">{t.buildContextLabel}</label>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                className="field-input mono"
                placeholder="C:\projects\my-app"
                value={contextDir}
                onChange={(e) => setContextDir(e.target.value)}
                autoFocus
              />
              <button type="button" className="btn btn-sm" onClick={() => void pickContext()}>
                <FolderOpenIcon size={12} />
                {t.envBrowse}
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t.buildDockerfileLabel}</label>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                className="field-input mono"
                placeholder="Dockerfile"
                value={dockerfile}
                onChange={(e) => setDockerfile(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={() => void pickDockerfile()}>
                <FolderOpenIcon size={12} />
                {t.envBrowse}
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t.buildTagLabel}</label>
            <input
              className="field-input mono"
              placeholder="my-app:latest"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">{t.buildArgsLabel}</label>
            <textarea
              className="field-textarea"
              rows={3}
              placeholder="NODE_ENV=production"
              value={buildArgsText}
              onChange={(e) => setBuildArgsText(e.target.value)}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={noCache}
              onChange={(e) => setNoCache(e.target.checked)}
            />
            <span>{t.buildNoCache}</span>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={!contextDir.trim()}>
            <HammerIcon size={13} />
            {t.buildStart}
          </button>
        </div>
      </form>
    </div>
  );
}
