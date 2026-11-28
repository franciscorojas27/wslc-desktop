import { useEffect, useMemo, useRef, useState } from "react";
import type { LogLine, LogSession } from "../types/models";
import { CloseIcon, PauseIcon, PlayIcon, TerminalIcon, TrashIcon } from "./Icons";

interface LogDrawerProps {
  session: LogSession;
  lines: LogLine[];
  closedReason: string;
  onClear: () => void;
  onClose: () => void;
}

export function LogDrawer({
  session,
  lines,
  closedReason,
  onClear,
  onClose,
}: LogDrawerProps) {
  const [filter, setFilter] = useState("");
  const [paused, setPaused] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const visibleLines = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) {
      return lines;
    }
    return lines.filter((line) => line.text.toLowerCase().includes(q));
  }, [lines, filter]);

  useEffect(() => {
    if (!paused && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [visibleLines, paused]);

  return (
    <section className="log-drawer">
      <div className="log-header">
        <div className="log-title">
          <TerminalIcon size={14} />
          <span>{session.containerName || session.containerId}</span>
          <span className={`tag ${closedReason ? "" : "running"}`}>
            {closedReason ? closedReason : "live"}
          </span>
        </div>

        <div className="log-controls">
          <input
            className="log-filter"
            placeholder="Filter logs..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <PlayIcon size={11} /> : <PauseIcon size={11} />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="btn btn-sm" onClick={onClear}>
            <TrashIcon size={12} />
            Clear
          </button>
          <button type="button" className="icon-btn" title="Close logs" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
      </div>

      <div ref={bodyRef} className="log-body">
        {visibleLines.length === 0 ? (
          <div className="muted">Waiting for log output...</div>
        ) : (
          visibleLines.map((line, idx) => (
            <div key={`${line.timestamp}-${idx}`} className="log-line">
              <span className="log-time">{line.timestamp}</span>
              <span className={`log-text ${line.stream === "stderr" ? "stderr" : ""}`}>
                {line.text}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
