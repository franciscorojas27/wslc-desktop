import type { NavTab, SystemSummary } from "../types/models";
import {
  BoxIcon,
  CloudIcon,
  DatabaseIcon,
  DiscIcon,
  LayersIcon,
  SearchIcon,
} from "./Icons";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenPalette: () => void;
  summary: SystemSummary;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  onOpenPalette,
  summary,
}: SidebarProps) {
  const navItems: {
    id: NavTab;
    label: string;
    icon: JSX.Element;
    count?: string;
    highlight?: boolean;
  }[] = [
    {
      id: "containers",
      label: "Containers",
      icon: <BoxIcon />,
      count: `${summary.runningContainers}/${summary.totalContainers}`,
      highlight: summary.runningContainers > 0,
    },
    {
      id: "stacks",
      label: "Stacks",
      icon: <LayersIcon />,
      count: String(summary.stacksCount),
      highlight: summary.stacksCount > 0 && summary.runningContainers > 0,
    },
    {
      id: "images",
      label: "Images",
      icon: <DiscIcon />,
      count: String(summary.imagesCount),
    },
    {
      id: "volumes",
      label: "Volumes",
      icon: <DatabaseIcon />,
      count: String(summary.volumesCount),
    },
    {
      id: "registry",
      label: "Registry",
      icon: <CloudIcon />,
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
          <span className="brand-name">wslc-hub</span>
          <span className="brand-sub">WSL Containers</span>
        </div>
      </div>

      <button type="button" className="cmd-trigger" onClick={onOpenPalette}>
        <span className="cmd-trigger-left">
          <SearchIcon size={13} />
          <span>Search...</span>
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
          <span className="engine-status-left">
            <span className={`status-dot ${engineHealthy ? "running" : "error"}`} />
            <span>wslc</span>
          </span>
          <span className="mono muted">{summary.runningContainers} running</span>
        </div>
      </div>
    </aside>
  );
}
