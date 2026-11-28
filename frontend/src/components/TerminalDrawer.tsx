import { useEffect, useRef, useState } from "react";
import { Events } from "@wailsio/runtime";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { hubApi } from "../api/hub";
import { unwrapEventData } from "../hooks/useHub";
import type {
  TerminalClosedEvent,
  TerminalOutputEvent,
  TerminalSession,
} from "../types/models";
import { CloseIcon, ConsoleIcon } from "./Icons";

interface TerminalDrawerProps {
  session: TerminalSession;
  onClose: () => void;
}

export function TerminalDrawer({ session, onClose }: TerminalDrawerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [closedReason, setClosedReason] = useState("");

  useEffect(() => {
    setClosedReason("");
    const mount = mountRef.current;
    if (!mount) {
      return;
    }

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 12.5,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      theme: {
        background: "#090b0f",
        foreground: "#e6eaf2",
        cursor: "#38bdf8",
        selectionBackground: "rgba(59, 130, 246, 0.35)",
        black: "#11141b",
        red: "#ef4444",
        green: "#22c55e",
        yellow: "#f59e0b",
        blue: "#3b82f6",
        magenta: "#a855f7",
        cyan: "#38bdf8",
        white: "#e6eaf2",
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(mount);

    const syncSize = () => {
      try {
        fitAddon.fit();
        void hubApi.resizeTerminal(session.sessionId, term.cols, term.rows);
      } catch {
        return;
      }
    };

    syncSize();
    term.focus();

    const dataDisposable = term.onData((data) => {
      const payload = !session.usePty && data === "\r" ? "\n" : data;
      if (!session.usePty) {
        term.write(data === "\r" ? "\r\n" : data);
      }
      void hubApi.writeTerminal(session.sessionId, payload);
    });

    const offData = Events.On("hub:terminal:data", (ev) => {
      const msg = unwrapEventData<TerminalOutputEvent>(ev);
      if (msg && msg.sessionId === session.sessionId) {
        term.write(msg.data);
      }
    });

    const offClosed = Events.On("hub:terminal:closed", (ev) => {
      const closed = unwrapEventData<TerminalClosedEvent>(ev);
      if (closed && closed.sessionId === session.sessionId) {
        setClosedReason(closed.reason || "closed");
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
    };
  }, [session]);

  return (
    <section className="log-drawer" style={{ height: "320px" }}>
      <div className="log-header">
        <div className="log-title">
          <ConsoleIcon size={14} />
          <span>Terminal · {session.containerName || session.containerId}</span>
          <span className={`tag ${closedReason ? "" : "running"}`}>
            {closedReason ? closedReason : session.usePty ? "pty" : "pipe"}
          </span>
        </div>
        <div className="log-controls">
          <button type="button" className="icon-btn" title="Close terminal" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
      </div>
      <div ref={mountRef} className="xterm-mount" />
    </section>
  );
}
