import { useEffect, useMemo, useState } from "react";
import type { Container, Image, NavTab, Stack } from "../types/models";
import { SearchIcon } from "./Icons";

export interface PaletteCommand {
  id: string;
  label: string;
  subtitle: string;
  category: string;
  run: () => void;
}

interface CommandPaletteModalProps {
  containers: Container[];
  images: Image[];
  stacks: Stack[];
  onNavigate: (tab: NavTab) => void;
  onStartAll: () => void;
  onStopAll: () => void;
  onOpenPrune: () => void;
  onOpenShell: () => void;
  onToggleConsole: () => void;
  onRefresh: () => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onOpenInspect: (id: string) => void;
  onClose: () => void;
}

export function CommandPaletteModal({
  containers,
  images,
  stacks,
  onNavigate,
  onStartAll,
  onStopAll,
  onOpenPrune,
  onOpenShell,
  onToggleConsole,
  onRefresh,
  onOpenLogs,
  onOpenTerminal,
  onOpenInspect,
  onClose,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const commands = useMemo<PaletteCommand[]>(() => {
    const base: PaletteCommand[] = [
      {
        id: "action-shell",
        label: "Open WSLC Shell",
        subtitle: "New interactive local terminal tab",
        category: "Action",
        run: onOpenShell,
      },
      {
        id: "action-toggle-console",
        label: "Toggle Integrated Console",
        subtitle: "Show or hide bottom dock (Ctrl + `)",
        category: "Action",
        run: onToggleConsole,
      },
      {
        id: "action-start-all",
        label: "Start All Stopped Containers",
        subtitle: "Boot every stopped WSL container",
        category: "Action",
        run: onStartAll,
      },
      {
        id: "action-stop-all",
        label: "Stop All Running Containers",
        subtitle: "Gracefully stop active containers",
        category: "Action",
        run: onStopAll,
      },
      {
        id: "action-prune",
        label: "Prune Unused Resources",
        subtitle: "Remove stopped containers, unused images and orphan volumes",
        category: "Action",
        run: onOpenPrune,
      },
      {
        id: "action-refresh",
        label: "Refresh Workspace",
        subtitle: "Reload containers, stacks, images and volumes",
        category: "Action",
        run: onRefresh,
      },
      {
        id: "nav-containers",
        label: "Go to Containers",
        subtitle: `${containers.length} total`,
        category: "View",
        run: () => onNavigate("containers"),
      },
      {
        id: "nav-stacks",
        label: "Go to Stacks",
        subtitle: `${stacks.length} stacks`,
        category: "View",
        run: () => onNavigate("stacks"),
      },
      {
        id: "nav-images",
        label: "Go to Images",
        subtitle: `${images.length} images`,
        category: "View",
        run: () => onNavigate("images"),
      },
      {
        id: "nav-volumes",
        label: "Go to Volumes",
        subtitle: "Persistent WSL volumes",
        category: "View",
        run: () => onNavigate("volumes"),
      },
      {
        id: "nav-registry",
        label: "Go to Registry",
        subtitle: "Search Docker Hub, login, pull and push",
        category: "View",
        run: () => onNavigate("registry"),
      },
    ];

    for (const c of containers) {
      base.push({
        id: `c-inspect-${c.id}`,
        label: `Inspect ${c.name || c.shortId}`,
        subtitle: `${c.image} · ${c.state}`,
        category: "Container",
        run: () => onOpenInspect(c.id),
      });
      base.push({
        id: `c-logs-${c.id}`,
        label: `Logs · ${c.name || c.shortId}`,
        subtitle: "Open live log stream tab",
        category: "Logs",
        run: () => onOpenLogs(c.id, c.name || c.shortId),
      });
      if (c.state === "running") {
        base.push({
          id: `c-term-${c.id}`,
          label: `Terminal · ${c.name || c.shortId}`,
          subtitle: "Open interactive shell tab",
          category: "Terminal",
          run: () => onOpenTerminal(c.id, c.name || c.shortId),
        });
      }
    }

    for (const img of images) {
      base.push({
        id: `img-${img.id}-${img.reference}`,
        label: img.reference,
        subtitle: `${img.size} · ${img.id}`,
        category: "Image",
        run: () => onNavigate("images"),
      });
    }

    return base;
  }, [
    containers,
    images,
    stacks,
    onNavigate,
    onStartAll,
    onStopAll,
    onOpenPrune,
    onOpenShell,
    onToggleConsole,
    onRefresh,
    onOpenLogs,
    onOpenTerminal,
    onOpenInspect,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return commands.slice(0, 14);
    }
    return commands
      .filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(q) ||
          cmd.subtitle.toLowerCase().includes(q) ||
          cmd.category.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        onClose();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filtered, selectedIdx, onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card palette-card" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input-wrap">
          <SearchIcon size={15} />
          <input
            className="palette-input"
            placeholder="Search containers, images, or run a command..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        <div className="palette-list">
          {filtered.length === 0 ? (
            <div className="muted" style={{ padding: "20px", textAlign: "center" }}>
              No matching commands
            </div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                className={`palette-item ${idx === selectedIdx ? "selected" : ""}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
              >
                <div className="cell-stack">
                  <span className="item-name">{cmd.label}</span>
                  <span className="muted" style={{ fontSize: "11.5px" }}>
                    {cmd.subtitle}
                  </span>
                </div>
                <span className="tag">{cmd.category}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
