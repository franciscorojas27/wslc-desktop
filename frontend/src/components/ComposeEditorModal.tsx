import { KeyboardEvent, useMemo, useRef, useState } from "react";
import type { Translations } from "../i18n/translations";
import type { StackEnvFile } from "../types/models";
import {
  formatComposeYaml,
  highlightYamlLine,
  lintComposeYaml,
  type YamlDiagnostic,
} from "../utils/yamlCompose";
import { CloseIcon, PlayIcon, SparkleIcon } from "./Icons";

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
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const isEs = t.composeTabDiff === "Diff visual";
  const dirty = content !== (file.content || "");
  const lines = useMemo(() => content.replace(/\r\n/g, "\n").split("\n"), [content]);
  const highlightedLines = useMemo(() => lines.map(highlightYamlLine), [lines]);
  const diagnostics = useMemo(() => lintComposeYaml(content, isEs), [content, isEs]);
  const errorCount = useMemo(
    () => diagnostics.filter((d) => d.severity === "error").length,
    [diagnostics]
  );
  const warnCount = useMemo(
    () => diagnostics.filter((d) => d.severity === "warn").length,
    [diagnostics]
  );

  const diagByLine = useMemo(() => {
    const map = new Map<number, YamlDiagnostic>();
    for (const d of diagnostics) {
      const prev = map.get(d.line);
      if (!prev || (prev.severity === "warn" && d.severity === "error")) {
        map.set(d.line, d);
      }
    }
    return map;
  }, [diagnostics]);

  const diff = useMemo(() => computeLineDiff(file.content || "", content), [file.content, content]);
  const addedCount = useMemo(() => diff.filter((d) => d.type === "add").length, [diff]);
  const removedCount = useMemo(() => diff.filter((d) => d.type === "del").length, [diff]);

  const syncScroll = () => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const jumpToLine = (lineNum: number) => {
    setTab("edit");
    window.requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      const arr = content.replace(/\r\n/g, "\n").split("\n");
      let offset = 0;
      for (let i = 0; i < Math.min(lineNum - 1, arr.length); i++) {
        offset += arr[i].length + 1;
      }
      ta.focus();
      ta.setSelectionRange(offset, offset + (arr[lineNum - 1]?.length ?? 0));
      ta.scrollTop = Math.max(0, (lineNum - 4) * 20);
      syncScroll();
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (dirty && !busy && errorCount === 0) {
        onSave(content, false);
      }
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (e.shiftKey) {
        const lineStart = content.lastIndexOf("\n", start - 1) + 1;
        if (content.slice(lineStart, lineStart + 2) === "  ") {
          const next = content.slice(0, lineStart) + content.slice(lineStart + 2);
          setContent(next);
          window.requestAnimationFrame(() => {
            ta.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
          });
        }
      } else {
        const next = content.slice(0, start) + "  " + content.slice(end);
        setContent(next);
        window.requestAnimationFrame(() => {
          ta.setSelectionRange(start + 2, start + 2);
        });
      }
    }
  };

  const handleFormat = () => {
    setContent((prev) => formatComposeYaml(prev));
  };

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

            <div className="dash-toolbar-right">
              {errorCount === 0 && warnCount === 0 ? (
                <span className="tag running mono">YAML OK</span>
              ) : (
                <span className={`tag mono ${errorCount > 0 ? "lint-err-tag" : "partial"}`}>
                  {errorCount > 0 ? `${errorCount} ${t.composeErrors}` : ""}
                  {errorCount > 0 && warnCount > 0 ? " · " : ""}
                  {warnCount > 0 ? `${warnCount} ${t.composeWarnings}` : ""}
                </span>
              )}
              <button type="button" className="btn btn-sm" onClick={handleFormat}>
                <SparkleIcon size={11} />
                {t.composeFormat}
              </button>
            </div>
          </div>

          {tab === "edit" ? (
            <div className="yaml-editor-shell">
              <div ref={gutterRef} className="yaml-gutter mono" aria-hidden="true">
                {lines.map((_, idx) => {
                  const ln = idx + 1;
                  const diag = diagByLine.get(ln);
                  return (
                    <div
                      key={ln}
                      className={`yaml-gutter-ln ${diag ? `has-${diag.severity}` : ""}`}
                      title={diag?.message}
                    >
                      {diag && <span className={`yaml-dot ${diag.severity}`} />}
                      <span>{ln}</span>
                    </div>
                  );
                })}
              </div>
              <div className="yaml-code-wrap">
                <pre ref={preRef} className="yaml-highlight mono" aria-hidden="true">
                  {highlightedLines.map((toks, idx) => {
                    const diag = diagByLine.get(idx + 1);
                    return (
                      <div
                        key={idx}
                        className={`yaml-code-line ${diag ? `line-${diag.severity}` : ""}`}
                      >
                        {toks.map((tk, ti) => (
                          <span key={ti} className={`yaml-tok-${tk.type}`}>
                            {tk.text}
                          </span>
                        ))}
                        {"\n"}
                      </div>
                    );
                  })}
                </pre>
                <textarea
                  ref={taRef}
                  className="yaml-textarea mono"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onScroll={syncScroll}
                  onKeyDown={handleKeyDown}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                />
              </div>
            </div>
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
                    <span className="diff-text">
                      {highlightYamlLine(line.text || " ").map((tk, ti) => (
                        <span key={ti} className={`yaml-tok-${tk.type}`}>
                          {tk.text}
                        </span>
                      ))}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {diagnostics.length > 0 && (
            <div className="yaml-lint-panel">
              {diagnostics.slice(0, 8).map((d, idx) => (
                <button
                  key={`${d.line}-${idx}`}
                  type="button"
                  className={`yaml-lint-row sev-${d.severity}`}
                  onClick={() => jumpToLine(d.line)}
                >
                  <span className={`yaml-dot ${d.severity}`} />
                  <span className="mono muted">L{d.line}</span>
                  <span>{d.message}</span>
                </button>
              ))}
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
            disabled={busy || errorCount > 0}
            title={errorCount > 0 ? t.composeFixErrorsHint : undefined}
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
