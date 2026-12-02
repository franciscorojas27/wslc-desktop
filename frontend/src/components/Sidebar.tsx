import type { Translations } from "../i18n/translations";
import type { NavTab, SystemSummary } from "../types/models";
import {
  ActivityIcon,
  BoxIcon,
  CloudIcon,
  DatabaseIcon,
  DiscIcon,
  LayersIcon,
  NetworkIcon,
  PowerIcon,
  SearchIcon,
  SettingsIcon,
} from "./Icons";

interface SidebarProps {
  t: Translations;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenPalette: () => void;
  summary: SystemSummary;
  engineSleeping: boolean;
  onRequestShutdown: () => void;
  onWakeEngine: () => void;
}

export function Sidebar({
  t,
  activeTab,
  onSelectTab,
  onOpenPalette,
  summary,
  engineSleeping,
  onRequestShutdown,
  onWakeEngine,
}: SidebarProps) {
  const navItems: {
    id: NavTab;
    label: string;
    icon: JSX.Element;
    count?: string;
    highlight?: boolean;
  }[] = [
    {
      id: "dashboard",
      label: t.navDashboard,
      icon: <ActivityIcon />,
    },
    {
      id: "containers",
      label: t.navContainers,
      icon: <BoxIcon />,
      count: `${summary.runningContainers}/${summary.totalContainers}`,
      highlight: summary.runningContainers > 0,
    },
    {
      id: "stacks",
      label: t.navStacks,
      icon: <LayersIcon />,
      count: String(summary.stacksCount),
      highlight: summary.stacksCount > 0 && summary.runningContainers > 0,
    },
    {
      id: "images",
      label: t.navImages,
      icon: <DiscIcon />,
      count: String(summary.imagesCount),
    },
    {
      id: "volumes",
      label: t.navVolumes,
      icon: <DatabaseIcon />,
      count: String(summary.volumesCount),
    },
    {
      id: "networks",
      label: t.navNetworks,
      icon: <NetworkIcon />,
      count: String(summary.networksCount),
    },
    {
      id: "registry",
      label: t.navRegistry,
      icon: <CloudIcon />,
    },
    {
      id: "settings",
      label: t.navSettings,
      icon: <SettingsIcon />,
    },
  ];

  const engineHealthy = summary.wslcReady && !summary.error;

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <BoxIcon size={14} />
        </div>
        <div className="brand-text">
          <span className="brand-name">WSLC Desktop</span>
        </div>
      </div>

      <button type="button" className="cmd-trigger" onClick={onOpenPalette}>
        <span className="cmd-trigger-left">
          <SearchIcon size={13} />
          <span>{t.searchPlaceholder}</span>
        </span>
        <kbd className="kbd">Ctrl K</kbd>
      </button>

      <div className="nav-section">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? "active" : ""}`}
            onClick={() => onSelectTab(item.id)}
          >
            <span className="nav-item-left">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.count !== undefined && (
              <span className={`nav-count ${item.highlight ? "running" : ""}`}>
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="sidebar-footer">
        <div className="engine-status">
          {engineSleeping ? (
            <>
              <span className="engine-status-left">
                <span className="status-dot" />
                <span>{t.engineStopped}</span>
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={onWakeEngine}
              >
                {t.wake}
              </button>
            </>
          ) : (
            <>
              <span className="engine-status-left">
                <span className={`status-dot ${engineHealthy ? "running" : "error"}`} />
                <span>wslc</span>
              </span>
              <div className="engine-status-right">
                <span className="mono muted">
                  {summary.runningContainers} {t.running}
                </span>
                <button
                  type="button"
                  className="engine-power-btn"
                  title={t.shutdownEngine}
                  onClick={onRequestShutdown}
                >
                  <PowerIcon size={12} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
