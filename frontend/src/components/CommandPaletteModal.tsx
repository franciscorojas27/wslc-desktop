import { useEffect, useMemo, useState } from "react";
import type { Translations } from "../i18n/translations";
import type { Container, Image, NavTab, Stack } from "../types/models";
import {
  ActivityIcon,
  BoxIcon,
  ChartIcon,
  ConsoleIcon,
  GlobeIcon,
  LayersIcon,
  LogLinesIcon,
  PlayIcon,
  PowerIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  SparkleIcon,
} from "./Icons";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  shortcut?: string;
  icon: JSX.Element;
  run: () => void;
}

interface CommandPaletteModalProps {
  t: Translations;
  containers: Container[];
  images: Image[];
  stacks: Stack[];
  engineSleeping: boolean;
  onRequestShutdown: () => void;
  onWakeEngine: () => void;
  onNavigate: (tab: NavTab) => void;
  onToggleLanguage: () => void;
  onStartAll: () => void;
  onStopAll: () => void;
  onOpenPrune: () => void;
  onOpenShell: () => void;
  onToggleConsole: () => void;
  onRefresh: () => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenGroupLogs: (projectName: string) => void;
  onStartStack: (stack: Stack) => void;
  onRestartStack: (stack: Stack) => void;
  onStartContainer: (id: string, name: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onOpenInspect: (id: string) => void;
  onOpenStats: (id: string) => void;
  onClose: () => void;
}

export function CommandPaletteModal({
  t,
  containers,
  images,
  stacks,
  engineSleeping,
  onRequestShutdown,
  onWakeEngine,
  onNavigate,
  onToggleLanguage,
  onStartAll,
  onStopAll,
  onOpenPrune,
  onOpenShell,
  onToggleConsole,
  onRefresh,
  onOpenLogs,
  onOpenGroupLogs,
  onStartStack,
  onRestartStack,
  onStartContainer,
  onOpenTerminal,
  onOpenInspect,
  onOpenStats,
  onClose,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    for (const st of stacks) {
      list.push({
        id: `stack-up-${st.id}`,
        group: t.paletteComposeStacks,
        label: `${t.startUp} · ${st.name}`,
        subtitle: `${st.runningCount}/${st.totalCount} ${t.running} · ${st.directory || t.autoDetected}`,
        icon: <PlayIcon size={14} />,
        run: () => onStartStack(st),
      });
      list.push({
        id: `stack-logs-${st.id}`,
        group: t.paletteComposeStacks,
        label: `${t.groupLogs} · ${st.name}`,
        subtitle: `${st.runningCount}/${st.totalCount} ${t.running} · ${st.directory || t.autoDetected}`,
        icon: <LogLinesIcon size={14} />,
        run: () => onOpenGroupLogs(st.projectName),
      });
      list.push({
        id: `stack-restart-${st.id}`,
        group: t.paletteComposeStacks,
        label: `${t.restartGroup} · ${st.name}`,
        subtitle: `${st.totalCount} ${t.paletteServices}`,
        icon: <RefreshIcon size={14} />,
        run: () => onRestartStack(st),
      });
    }

    for (const c of containers) {
      const portsSummary =
        c.ports && c.ports.length > 0 ? ` · ${c.ports.map((p) => p.address).join(", ")}` : "";
      if (c.state !== "running") {
        list.push({
          id: `c-start-${c.id}`,
          group: t.paletteContainers,
          label: `${t.startContainer} · ${c.name || c.shortId}`,
          subtitle: `${c.image} · ${c.state}${portsSummary}`,
          icon: <PlayIcon size={14} />,
          run: () => onStartContainer(c.id, c.name || c.shortId),
        });
      }
      list.push({
        id: `c-stats-${c.id}`,
        group: t.paletteContainers,
        label: `${t.statsTitle} · ${c.name || c.shortId}`,
        subtitle: `${t.statsOpen} · ${c.image}`,
        icon: <ChartIcon size={14} />,
        run: () => onOpenStats(c.id),
      });
      list.push({
        id: `c-inspect-${c.id}`,
        group: t.paletteContainers,
        label: `${t.inspectAction} · ${c.name || c.shortId}`,
        subtitle: `${c.image} · ${c.state}${portsSummary}`,
        icon: <BoxIcon size={14} />,
        run: () => onOpenInspect(c.id),
      });
      list.push({
        id: `c-logs-${c.id}`,
        group: t.paletteContainers,
        label: `Logs · ${c.name || c.shortId}`,
        subtitle: `${c.image}${c.composeProject ? ` · ${c.composeProject}` : ""}`,
        icon: <LogLinesIcon size={14} />,
        run: () => onOpenLogs(c.id, c.name || c.shortId),
      });
      if (c.state === "running") {
        list.push({
          id: `c-term-${c.id}`,
          group: t.paletteContainers,
          label: `Terminal · ${c.name || c.shortId}`,
          subtitle: `${t.paletteExecShell} · ${c.image}`,
          icon: <ConsoleIcon size={14} />,
          run: () => onOpenTerminal(c.id, c.name || c.shortId),
        });
      }
    }

    list.push(
      {
        id: "act-shell",
        group: t.paletteQuickActions,
        label: t.openShell,
        subtitle: t.paletteOpenShellDesc,
        shortcut: "Ctrl+`",
        icon: <ConsoleIcon size={14} />,
        run: onOpenShell,
      },
      {
        id: "act-toggle-console",
        group: t.paletteQuickActions,
        label: t.toggleConsole,
        subtitle: t.paletteToggleConsoleDesc,
        shortcut: "Ctrl+`",
        icon: <ConsoleIcon size={14} />,
        run: onToggleConsole,
      },
      {
        id: "act-start-all",
        group: t.paletteQuickActions,
        label: t.startAllContainers,
        subtitle: `${containers.filter((c) => c.state !== "running").length} ${t.paletteStoppedCount}`,
        icon: <BoxIcon size={14} />,
        run: onStartAll,
      },
      {
        id: "act-stop-all",
        group: t.paletteQuickActions,
        label: t.stopAllContainers,
        subtitle: `${containers.filter((c) => c.state === "running").length} ${t.running}`,
        icon: <BoxIcon size={14} />,
        run: onStopAll,
      },
      {
        id: "act-prune",
        group: t.paletteQuickActions,
        label: t.pruneUnused,
        subtitle: t.palettePruneDesc,
        icon: <SparkleIcon size={14} />,
        run: onOpenPrune,
      },
      {
        id: "act-refresh",
        group: t.paletteQuickActions,
        label: t.refresh,
        subtitle: t.paletteRefreshDesc,
        icon: <RefreshIcon size={14} />,
        run: onRefresh,
      },
      engineSleeping
        ? {
            id: "act-wake-engine",
            group: t.paletteQuickActions,
            label: t.wakeEngine,
            subtitle: t.wakeEngineDesc,
            icon: <PowerIcon size={14} />,
            run: onWakeEngine,
          }
        : {
            id: "act-shutdown-engine",
            group: t.paletteQuickActions,
            label: t.shutdownEngine,
            subtitle: t.shutdownEngineDesc,
            icon: <PowerIcon size={14} />,
            run: onRequestShutdown,
          }
    );

    list.push(
      {
        id: "nav-dashboard",
        group: t.paletteNavigation,
        label: t.navDashboard,
        subtitle: t.dashSubtitle,
        shortcut: "Alt+1",
        icon: <ActivityIcon size={14} />,
        run: () => onNavigate("dashboard"),
      },
      {
        id: "nav-containers",
        group: t.paletteNavigation,
        label: t.navContainers,
        subtitle: `${containers.length} ${t.total}`,
        icon: <BoxIcon size={14} />,
        run: () => onNavigate("containers"),
      },
      {
        id: "nav-stacks",
        group: t.paletteNavigation,
        label: t.navStacks,
        subtitle: `${stacks.length} stacks`,
        icon: <LayersIcon size={14} />,
        run: () => onNavigate("stacks"),
      },
      {
        id: "nav-images",
        group: t.paletteNavigation,
        label: t.navImages,
        subtitle: `${images.length} ${t.paletteImagesCount}`,
        icon: <BoxIcon size={14} />,
        run: () => onNavigate("images"),
      },
      {
        id: "nav-volumes",
        group: t.paletteNavigation,
        label: t.navVolumes,
        subtitle: t.paletteVolumesDesc,
        icon: <BoxIcon size={14} />,
        run: () => onNavigate("volumes"),
      },
      {
        id: "nav-networks",
        group: t.paletteNavigation,
        label: t.navNetworks,
        subtitle: t.paletteNetworksDesc,
        icon: <GlobeIcon size={14} />,
        run: () => onNavigate("networks"),
      },
      {
        id: "nav-registry",
        group: t.paletteNavigation,
        label: t.navRegistry,
        subtitle: t.paletteRegistryDesc,
        icon: <GlobeIcon size={14} />,
        run: () => onNavigate("registry"),
      }
    );

    list.push(
      {
        id: "set-open",
        group: t.paletteSettingsLang,
        label: t.navSettings,
        subtitle: t.settingsSubtitle,
        icon: <SettingsIcon size={14} />,
        run: () => onNavigate("settings"),
      },
      {
        id: "set-lang",
        group: t.paletteSettingsLang,
        label: t.switchLanguage,
        subtitle: "English / Español",
        icon: <GlobeIcon size={14} />,
        run: onToggleLanguage,
      }
    );

    return list;
  }, [
    t,
    containers,
    images,
    stacks,
    engineSleeping,
    onRequestShutdown,
    onWakeEngine,
    onNavigate,
    onToggleLanguage,
    onStartAll,
    onStopAll,
    onOpenPrune,
    onOpenShell,
    onToggleConsole,
    onRefresh,
    onOpenLogs,
    onOpenGroupLogs,
    onStartStack,
    onRestartStack,
    onStartContainer,
    onOpenTerminal,
    onOpenInspect,
    onOpenStats,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.slice(0, 24);
    }
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [items, query]);

  const grouped = useMemo(() => {
    const groups: { title: string; entries: { item: PaletteItem; flatIdx: number }[] }[] = [];
    const byName = new Map<string, { title: string; entries: { item: PaletteItem; flatIdx: number }[] }>();
    filtered.forEach((item, flatIdx) => {
      let bucket = byName.get(item.group);
      if (!bucket) {
        bucket = { title: item.group, entries: [] };
        byName.set(item.group, bucket);
        groups.push(bucket);
      }
      bucket.entries.push({ item, flatIdx });
    });
    return groups;
  }, [filtered]);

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
          <SearchIcon size={16} />
          <input
            className="palette-input"
            placeholder={t.palettePlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        <div className="palette-list">
          {filtered.length === 0 ? (
            <div className="muted" style={{ padding: "28px", textAlign: "center" }}>
              {t.paletteNoResults}
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.title} className="palette-group">
                <div className="palette-group-title">{g.title}</div>
                {g.entries.map(({ item, flatIdx }) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`palette-item ${flatIdx === selectedIdx ? "selected" : ""}`}
                    onMouseEnter={() => setSelectedIdx(flatIdx)}
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                  >
                    <div className="palette-item-left">
                      <span className="muted" style={{ display: "flex" }}>
                        {item.icon}
                      </span>
                      <div className="cell-stack">
                        <span className="item-name">{item.label}</span>
                        <span className="muted ellipsis" style={{ fontSize: "11.5px" }}>
                          {item.subtitle}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      {item.shortcut && <kbd className="kbd">{item.shortcut}</kbd>}
                      {flatIdx === selectedIdx && <kbd className="kbd">↵</kbd>}
                    </div>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="palette-footer">
          <span className="muted">
            <kbd className="kbd">↑↓</kbd> {t.paletteFooterNavigate} · <kbd className="kbd">↵</kbd>{" "}
            {t.paletteFooterRun} · <kbd className="kbd">Ctrl+K</kbd> {t.paletteFooterPalette} ·{" "}
            <kbd className="kbd">Ctrl+`</kbd> {t.paletteFooterConsole}
          </span>
        </div>
      </div>
    </div>
  );
}
