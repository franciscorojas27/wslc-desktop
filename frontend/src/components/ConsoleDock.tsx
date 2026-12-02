import { useEffect, useMemo, useRef, useState } from "react";
import { Events } from "@wailsio/runtime";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { hubApi } from "../api/hub";
import { saveOrDownload } from "../utils/exportData";
import { unwrapEventData } from "../hooks/useHub";
import type { Translations } from "../i18n/translations";
import type {
  ConsoleTab,
  LogLine,
  TerminalClosedEvent,
  TerminalOutputEvent,
} from "../types/models";
import {
  ClockIcon,
  CloseIcon,
  ConsoleIcon,
  CopyIcon,
  DownloadIcon,
  LogLinesIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from "./Icons";

const SERVICE_COLORS = [
  "#38bdf8",
  "#22c55e",
  "#eab308",
  "#f472b6",
  "#a78bfa",
  "#fb923c",
];

function serviceColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return SERVICE_COLORS[Math.abs(hash) % SERVICE_COLORS.length];
}

const DARK_TERM_THEME = {
  background: "#14171e",
  foreground: "#f4f6fa",
  cursor: "#f4f6fa",
  selectionBackground: "rgba(148, 163, 184, 0.28)",
  black: "#1b1f28",
  red: "#f87171",
  green: "#4ade80",
  yellow: "#facc15",
  blue: "#60a5fa",
  magenta: "#c084fc",
  cyan: "#22d3ee",
  white: "#f4f6fa",
  brightBlack: "#8e96a6",
  brightRed: "#fca5a5",
  brightGreen: "#86efac",
  brightYellow: "#fde047",
  brightBlue: "#93c5fd",
  brightMagenta: "#d8b4fe",
  brightCyan: "#67e8f9",
  brightWhite: "#ffffff",
};

const LIGHT_TERM_THEME = {
  background: "#fafafa",
  foreground: "#09090b",
  cursor: "#09090b",
  cursorAccent: "#fafafa",
  selectionBackground: "rgba(9, 9, 11, 0.16)",
  black: "#09090b",
  red: "#dc2626",
  green: "#15803d",
  yellow: "#a16207",
  blue: "#1d4ed8",
  magenta: "#7e22ce",
  cyan: "#0e7490",
  white: "#3f3f46",
  brightBlack: "#52525b",
  brightRed: "#b91c1c",
  brightGreen: "#166534",
  brightYellow: "#854d0e",
  brightBlue: "#1e40af",
  brightMagenta: "#6b21a8",
  brightCyan: "#155e75",
  brightWhite: "#18181b",
};

interface TerminalPaneProps {
  tab: ConsoleTab;
  active: boolean;
  fontSize: number;
  theme: "dark" | "light";
  onSessionClosed: (sessionId: string, reason: string) => void;
}

function TerminalPane({ tab, active, fontSize, theme, onSessionClosed }: TerminalPaneProps) {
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
      fontSize,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      theme: theme === "light" ? LIGHT_TERM_THEME : DARK_TERM_THEME,
      minimumContrastRatio: theme === "light" ? 4.5 : 1,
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
    if (termRef.current && fitRef.current) {
      termRef.current.options.fontSize = fontSize;
      try {
        fitRef.current.fit();
        void hubApi.resizeTerminal(tab.sessionId, termRef.current.cols, termRef.current.rows);
      } catch {
        return;
      }
    }
  }, [fontSize, tab.sessionId]);

  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = theme === "light" ? LIGHT_TERM_THEME : DARK_TERM_THEME;
      termRef.current.options.minimumContrastRatio = theme === "light" ? 4.5 : 1;
    }
  }, [theme]);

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
  t: Translations;
  tab: ConsoleTab;
  lines: LogLine[];
  fontSize: number;
  onClear: (sessionId: string) => void;
}

type LogLevel = "all" | "error" | "warn";

const ERROR_RE = /\b(error|err|fatal|panic|exception|fail(?:ed|ure)?|crit(?:ical)?)\b/i;
const WARN_RE = /\b(warn(?:ing)?|deprecated|alert)\b/i;

function detectLogLevel(line: LogLine): "error" | "warn" | "info" {
  if (line.stream === "stderr" || ERROR_RE.test(line.text)) return "error";
  if (WARN_RE.test(line.text)) return "warn";
  return "info";
}

function highlightText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  if (parts.length <= 1) return text;
  const lower = q.toLowerCase();
  return parts.map((part, i) =>
    part.toLowerCase() === lower ? (
      <mark key={i} className="log-mark">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function LogsPane({ t, tab, lines, fontSize, onClear }: LogsPaneProps) {
  const [filter, setFilter] = useState("");
  const [level, setLevel] = useState<LogLevel>("all");
  const [copied, setCopied] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [mutedServices, setMutedServices] = useState<Record<string, boolean>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const services = useMemo(() => {
    const set = new Set<string>(tab.services || []);
    for (const line of lines) {
      if (line.serviceName) {
        set.add(line.serviceName);
      }
    }
    return Array.from(set).sort();
  }, [tab.services, lines]);

  const toggleService = (svc: string) => {
    setMutedServices((prev) => ({ ...prev, [svc]: !prev[svc] }));
  };

  const levelCounts = useMemo(() => {
    let errors = 0;
    let warns = 0;
    for (const line of lines) {
      const lv = detectLogLevel(line);
      if (lv === "error") errors++;
      else if (lv === "warn") warns++;
    }
    return { errors, warns };
  }, [lines]);

  const visibleLines = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return lines.filter((line) => {
      if (line.serviceName && mutedServices[line.serviceName]) {
        return false;
      }
      if (level !== "all" && detectLogLevel(line) !== level) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        line.text.toLowerCase().includes(q) ||
        (line.serviceName || "").toLowerCase().includes(q)
      );
    });
  }, [lines, filter, level, mutedServices]);

  useEffect(() => {
    if (!paused && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [visibleLines, paused]);

  const formatVisibleText = () =>
    visibleLines
      .map((line) => {
        const parts: string[] = [];
        if (showTimestamps && line.timestamp) {
          parts.push(line.timestamp);
        }
        if (tab.isGroup && line.serviceName) {
          parts.push(`[${line.serviceName}]`);
        }
        parts.push(line.text);
        return parts.join(" ");
      })
      .join("\n");

  const safeName = (tab.containerName || tab.title || "logs").replace(/[^a-zA-Z0-9._-]+/g, "-");

  const handleExportLog = async () => {
    await saveOrDownload(`${safeName}.log`, formatVisibleText(), "text/plain;charset=utf-8");
  };

  const handleExportJSON = async () => {
    const payload = visibleLines.map((l) => ({
      timestamp: l.timestamp,
      stream: l.stream,
      level: detectLogLevel(l),
      service: l.serviceName || undefined,
      text: l.text,
    }));
    await saveOrDownload(
      `${safeName}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const handleCopyLogs = async () => {
    try {
      await hubApi.copyText(formatVisibleText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      return;
    }
  };

  return (
    <>
      <div className="log-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span className={`tag ${tab.closedReason ? "" : "running"}`}>
            {tab.closedReason ? tab.closedReason : "live"}
          </span>
          <span className="mono muted" style={{ fontSize: "11px" }}>
            {visibleLines.length} {t.linesUnit}
          </span>
          <div className="log-level-seg">
            <button
              type="button"
              className={`log-level-btn ${level === "all" ? "active" : ""}`}
              onClick={() => setLevel("all")}
            >
              {t.logLevelAll}
            </button>
            <button
              type="button"
              className={`log-level-btn lvl-error ${level === "error" ? "active" : ""}`}
              onClick={() => setLevel(level === "error" ? "all" : "error")}
            >
              {t.logLevelError}
              {levelCounts.errors > 0 && <span className="log-level-count">{levelCounts.errors}</span>}
            </button>
            <button
              type="button"
              className={`log-level-btn lvl-warn ${level === "warn" ? "active" : ""}`}
              onClick={() => setLevel(level === "warn" ? "all" : "warn")}
            >
              {t.logLevelWarn}
              {levelCounts.warns > 0 && <span className="log-level-count">{levelCounts.warns}</span>}
            </button>
          </div>
          {tab.isGroup &&
            services.map((svc) => {
              const muted = !!mutedServices[svc];
              const color = serviceColor(svc);
              return (
                <button
                  key={svc}
                  type="button"
                  className={`svc-chip ${muted ? "muted-chip" : ""}`}
                  style={{ borderColor: muted ? undefined : color, color: muted ? undefined : color }}
                  onClick={() => toggleService(svc)}
                >
                  {svc}
                </button>
              );
            })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <input
            className="log-filter"
            placeholder={t.filterLogsPlaceholder}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowTimestamps((v) => !v)}
          >
            <ClockIcon size={11} />
            {showTimestamps ? t.hideTime : t.timestamps}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleCopyLogs()}>
            <CopyIcon size={11} />
            {copied ? t.copiedShort : t.copyLogs}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportLog()}>
            <DownloadIcon size={11} />
            {t.exportLog}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportJSON()}>
            <DownloadIcon size={11} />
            JSON
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setPaused((p) => !p)}>
            {paused ? <PlayIcon size={11} /> : <PauseIcon size={11} />}
            {paused ? t.resumeLogs : t.pauseLogs}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => onClear(tab.sessionId)}>
            <TrashIcon size={12} />
            {t.clearLogs}
          </button>
        </div>
      </div>

      <div ref={bodyRef} className="log-body" style={{ fontSize: `${fontSize}px` }}>
        {visibleLines.length === 0 ? (
          <div className="muted">{t.waitingLogs}</div>
        ) : (
          visibleLines.map((line, idx) => {
            const lv = detectLogLevel(line);
            return (
              <div
                key={`${line.timestamp}-${idx}`}
                className={`log-line ${tab.isGroup ? "group-log-line" : ""} ${
                  lv === "error" ? "log-line-error" : lv === "warn" ? "log-line-warn" : ""
                }`}
                style={
                  !showTimestamps
                    ? { gridTemplateColumns: tab.isGroup ? "92px 1fr" : "1fr" }
                    : undefined
                }
              >
                {showTimestamps && <span className="log-time">{line.timestamp}</span>}
                {tab.isGroup && (
                  <span
                    className="log-service-tag"
                    style={{ color: serviceColor(line.serviceName || "svc") }}
                  >
                    [{line.serviceName || "svc"}]
                  </span>
                )}
                <span className={`log-text ${line.stream === "stderr" ? "stderr" : ""}`}>
                  {highlightText(line.text, filter)}
                </span>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}

interface ConsoleDockProps {
  t: Translations;
  tabs: ConsoleTab[];
  activeTabId: string;
  logsBySession: Record<string, LogLine[]>;
  fontSize: number;
  theme: "dark" | "light";
  onSelectTab: (id: string) => void;
  onCloseTab: (tab: ConsoleTab) => void;
  onCloseAll: () => void;
  onNewShell: () => void;
  onClearLogs: (sessionId: string) => void;
  onSessionClosed: (sessionId: string, reason: string) => void;
  onHide: () => void;
}

export function ConsoleDock({
  t,
  tabs,
  activeTabId,
  logsBySession,
  fontSize,
  theme,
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
                title={t.closeTab}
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
            className="icon-btn"
            title={t.newShellTab}
            onClick={onNewShell}
          >
            <PlusIcon size={13} />
          </button>
        </div>

        <div className="console-actions">
          {tabs.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={onCloseAll}>
              {t.closeAllTabs}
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
                  t={t}
                  tab={tab}
                  lines={logsBySession[tab.sessionId] || []}
                  fontSize={fontSize}
                  onClear={onClearLogs}
                />
              ) : (
                <TerminalPane
                  tab={tab}
                  active={isActive}
                  fontSize={fontSize}
                  theme={theme}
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
