import { useEffect, useMemo, useRef, useState } from "react";
import { Events } from "@wailsio/runtime";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { hubApi } from "../api/hub";
import { unwrapEventData } from "../hooks/useHub";
import type {
  ConsoleTab,
  LogLine,
  TerminalClosedEvent,
  TerminalOutputEvent,
} from "../types/models";
import {
  CloseIcon,
  ConsoleIcon,
  LogLinesIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from "./Icons";

interface TerminalPaneProps {
  tab: ConsoleTab;
  active: boolean;
  onSessionClosed: (sessionId: string, reason: string) => void;
}

function TerminalPane({ tab, active, onSessionClosed }: TerminalPaneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) {
      return;
    }

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 12.5,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      theme: {
        background: "#000000",
        foreground: "#fafafa",
        cursor: "#fafafa",
        selectionBackground: "rgba(255, 255, 255, 0.2)",
        black: "#09090b",
        red: "#ef4444",
        green: "#22c55e",
        yellow: "#eab308",
        blue: "#60a5fa",
        magenta: "#c084fc",
        cyan: "#22d3ee",
        white: "#fafafa",
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(mount);
    fitRef.current = fitAddon;
    termRef.current = term;

    let liveReceived = false;
    void hubApi.readTerminalBuffer(tab.sessionId).then((buffered) => {
      if (buffered && !liveReceived && termRef.current === term) {
        term.write(buffered);
      }
    });

    const syncSize = () => {
      try {
        fitAddon.fit();
        void hubApi.resizeTerminal(tab.sessionId, term.cols, term.rows);
      } catch {
        return;
      }
    };

    syncSize();

    const dataDisposable = term.onData((data) => {
      const payload = !tab.usePty && data === "\r" ? "\n" : data;
      if (!tab.usePty) {
        term.write(data === "\r" ? "\r\n" : data);
      }
      void hubApi.writeTerminal(tab.sessionId, payload);
    });

    const offData = Events.On("hub:terminal:data", (ev) => {
      const msg = unwrapEventData<TerminalOutputEvent>(ev);
      if (msg && msg.sessionId === tab.sessionId) {
        liveReceived = true;
        term.write(msg.data);
      }
    });

    const offClosed = Events.On("hub:terminal:closed", (ev) => {
      const closed = unwrapEventData<TerminalClosedEvent>(ev);
      if (closed && closed.sessionId === tab.sessionId) {
        onSessionClosed(tab.sessionId, closed.reason || "closed");
        term.write(`\r\n\x1b[90m[${closed.reason || "session closed"}]\x1b[0m\r\n`);
      }
    });

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(mount);

    return () => {
      observer.disconnect();
      offData();
      offClosed();
      dataDisposable.dispose();
      term.dispose();
      fitRef.current = null;
      termRef.current = null;
    };
  }, [tab.sessionId, tab.usePty, onSessionClosed]);

  useEffect(() => {
    if (active && fitRef.current && termRef.current) {
      try {
        fitRef.current.fit();
        void hubApi.resizeTerminal(tab.sessionId, termRef.current.cols, termRef.current.rows);
        termRef.current.focus();
      } catch {
        return;
      }
    }
  }, [active, tab.sessionId]);

  return <div ref={mountRef} className="xterm-mount" />;
}

interface LogsPaneProps {
  tab: ConsoleTab;
  lines: LogLine[];
  onClear: (sessionId: string) => void;
}

function LogsPane({ tab, lines, onClear }: LogsPaneProps) {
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
    <>
      <div className="log-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className={`tag ${tab.closedReason ? "" : "running"}`}>
            {tab.closedReason ? tab.closedReason : "live"}
          </span>
          <span className="mono muted" style={{ fontSize: "11px" }}>
            {visibleLines.length} lines
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <input
            className="log-filter"
            placeholder="Filter logs..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button type="button" className="btn btn-sm" onClick={() => setPaused((p) => !p)}>
            {paused ? <PlayIcon size={11} /> : <PauseIcon size={11} />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => onClear(tab.sessionId)}>
            <TrashIcon size={12} />
            Clear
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
    </>
  );
}

interface ConsoleDockProps {
  tabs: ConsoleTab[];
  activeTabId: string;
  logsBySession: Record<string, LogLine[]>;
  onSelectTab: (id: string) => void;
  onCloseTab: (tab: ConsoleTab) => void;
  onCloseAll: () => void;
  onNewShell: () => void;
  onClearLogs: (sessionId: string) => void;
  onSessionClosed: (sessionId: string, reason: string) => void;
  onHide: () => void;
}

export function ConsoleDock({
  tabs,
  activeTabId,
  logsBySession,
  onSelectTab,
  onCloseTab,
  onCloseAll,
  onNewShell,
  onClearLogs,
  onSessionClosed,
  onHide,
}: ConsoleDockProps) {
  const [height, setHeight] = useState(310);
  const [maximized, setMaximized] = useState(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = height;

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(Math.max(startHeight + (startY - ev.clientY), 180), window.innerHeight - 140);
      setHeight(next);
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <section
      className={`console-dock ${maximized ? "maximized" : ""}`}
      style={{ height: maximized ? undefined : `${height}px` }}
    >
      {!maximized && <div className="console-resize-handle" onMouseDown={startResize} />}

      <div className="console-tabbar">
        <div className="console-tabs">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`console-tab ${tab.id === activeTabId ? "active" : ""}`}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.kind === "logs" ? <LogLinesIcon size={12} /> : <ConsoleIcon size={12} />}
              <span>{tab.title}</span>
              <button
                type="button"
                className="console-tab-close"
                title="Close tab"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab);
                }}
              >
                <CloseIcon size={11} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="icon-btn accent"
            title="New WSLC Shell tab"
            onClick={onNewShell}
          >
            <PlusIcon size={13} />
          </button>
        </div>

        <div className="console-actions">
          {tabs.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              title="Close all tabs"
              onClick={onCloseAll}
            >
              Close All
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title={maximized ? "Restore panel size" : "Maximize console"}
            onClick={() => setMaximized((m) => !m)}
          >
            {maximized ? <MinimizeIcon /> : <MaximizeIcon />}
          </button>
          <button type="button" className="icon-btn" title="Hide console (Ctrl + `)" onClick={onHide}>
            <CloseIcon />
          </button>
        </div>
      </div>

      <div className="console-pane-wrap">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div key={tab.id} className={`console-pane ${isActive ? "" : "hidden"}`}>
              {tab.kind === "logs" ? (
                <LogsPane
                  tab={tab}
                  lines={logsBySession[tab.sessionId] || []}
                  onClear={onClearLogs}
                />
              ) : (
                <TerminalPane
                  tab={tab}
                  active={isActive}
                  onSessionClosed={onSessionClosed}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
