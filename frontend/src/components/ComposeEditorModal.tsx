import { useMemo, useState } from "react";
import type { Translations } from "../i18n/translations";
import type { StackEnvFile } from "../types/models";
import { CloseIcon, PlayIcon } from "./Icons";

interface ComposeEditorModalProps {
  t: Translations;
  stackName: string;
  file: StackEnvFile;
  busy?: boolean;
  onSave: (content: string, applyUp: boolean) => void;
  onClose: () => void;
}

interface DiffLine {
  type: "same" | "add" | "del";
  oldLine?: number;
  newLine?: number;
  text: string;
}

function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n/g, "\n").split("\n");
  const b = after.replace(/\r\n/g, "\n").split("\n");
  const m = a.length;
  const n = b.length;

  // Guard for very large files: simple fallback
  if (m * n > 250_000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ type: "same", oldLine: i + 1, newLine: i + 1, text: a[i] });
      } else {
        if (i < m) out.push({ type: "del", oldLine: i + 1, text: a[i] });
        if (i < n) out.push({ type: "add", newLine: i + 1, text: b[i] });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "same", oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", oldLine: i + 1, text: a[i] });
      i++;
    } else {
      out.push({ type: "add", newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: "del", oldLine: i + 1, text: a[i] });
    i++;
  }
  while (j < n) {
    out.push({ type: "add", newLine: j + 1, text: b[j] });
    j++;
  }
  return out;
}

export function ComposeEditorModal({
  t,
  stackName,
  file,
  busy,
  onSave,
  onClose,
}: ComposeEditorModalProps) {
  const [content, setContent] = useState(file.content || "");
  const [tab, setTab] = useState<"edit" | "diff">("edit");

  const dirty = content !== (file.content || "");
  const diff = useMemo(() => computeLineDiff(file.content || "", content), [file.content, content]);
  const addedCount = useMemo(() => diff.filter((d) => d.type === "add").length, [diff]);
  const removedCount = useMemo(() => diff.filter((d) => d.type === "del").length, [diff]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card stats-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="modal-title">
              {t.composeEditorTitle} · {stackName}
            </h2>
            <div className="mono muted ellipsis" style={{ fontSize: "11px" }}>
              {file.path}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="dash-toolbar">
            <div className="range-seg">
              <button
                type="button"
                className={`range-seg-btn ${tab === "edit" ? "active" : ""}`}
                onClick={() => setTab("edit")}
              >
                {t.composeTabEdit}
              </button>
              <button
                type="button"
                className={`range-seg-btn ${tab === "diff" ? "active" : ""}`}
                onClick={() => setTab("diff")}
              >
                {t.composeTabDiff}
                {dirty && ` (+${addedCount} / -${removedCount})`}
              </button>
            </div>
            {dirty && (
              <span className="tag partial mono">
                +{addedCount} / -{removedCount}
              </span>
            )}
          </div>

          {tab === "edit" ? (
            <textarea
              className="compose-textarea mono"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              spellCheck={false}
              rows={20}
            />
          ) : (
            <div className="compose-diff mono">
              {!dirty ? (
                <div className="muted" style={{ padding: "18px", textAlign: "center" }}>
                  {t.composeNoChanges}
                </div>
              ) : (
                diff.map((line, idx) => (
                  <div key={idx} className={`diff-row diff-${line.type}`}>
                    <span className="diff-ln">{line.oldLine ?? ""}</span>
                    <span className="diff-ln">{line.newLine ?? ""}</span>
                    <span className="diff-sign">
                      {line.type === "add" ? "+" : line.type === "del" ? "-" : " "}
                    </span>
                    <span className="diff-text">{line.text || " "}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || !dirty}
            onClick={() => onSave(content, false)}
          >
            {t.composeSaveOnly}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => onSave(content, true)}
          >
            <PlayIcon size={12} />
            {t.composeSaveAndUp}
          </button>
        </div>
      </div>
    </div>
  );
}
