import { useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { Container, ContainerStats, Image, Network, RunContainerRequest } from "../types/models";
import { formatContainerStatus } from "../utils/formatStatus";
import { aggregateGroupMetrics } from "../utils/metrics";
import { findHistory, type StatsSample } from "../utils/statsHistory";
import { Sparkline } from "./Charts";
import {
  ChartIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloneIcon,
  ConsoleIcon,
  CopyIcon,
  InspectIcon,
  LogLinesIcon,
  MoreVerticalIcon,
  PlayIcon,
  PlusIcon,
  PowerIcon,
  RefreshIcon,
  SearchIcon,
  SparkleIcon,
  StopIcon,
  TrashIcon,
} from "./Icons";
import { RunImageModal } from "./RunImageModal";

interface ContainersViewProps {
  t: Translations;
  containers: Container[];
  images: Image[];
  networks: Network[];
  statsByContainer: Record<string, ContainerStats>;
  loading: boolean;
  busyKey: string | null;
  engineSleeping: boolean;
  onWakeEngine: () => void;
  onRefresh: () => void;
  onOpenPrune: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenGroupLogs: (projectName: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onOpenInspect: (id: string) => void;
  onOpenStats: (id: string) => void;
  statsHistory: Record<string, StatsSample[]>;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
}

type StateFilter = "all" | "running" | "exited";

export function ContainersView({
  t,
  containers,
  images,
  networks,
  statsByContainer,
  loading,
  busyKey,
  engineSleeping,
  onWakeEngine,
  onRefresh,
  onOpenPrune,
  onRunAction,
  onOpenLogs,
  onOpenGroupLogs,
  onOpenTerminal,
  onOpenInspect,
  onOpenStats,
  statsHistory,
  onCopy,
  onOpenUrl,
}: ContainersViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StateFilter>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [cloneSeed, setCloneSeed] = useState<Partial<RunContainerRequest> | undefined>(undefined);
  const [openMenu, setOpenMenu] = useState<{
    container: Container;
    x: number;
    y: number;
  } | null>(null);

  const openCloneModal = async (c: Container) => {
    try {
      const detail = await hubApi.inspectContainer(c.id);
      const ports = (detail.ports ?? []).map((p) =>
        p.hostIp ? `${p.hostIp}:${p.hostPort}:${p.containerPort}` : `${p.hostPort}:${p.containerPort}`
      );
      const volumes = (detail.mounts ?? [])
        .map((m) => {
          const src = m.name || m.source;
          if (!src || !m.destination) {
            return "";
          }
          return m.readWrite ? `${src}:${m.destination}` : `${src}:${m.destination}:ro`;
        })
        .filter(Boolean);
      const env = (detail.env ?? []).map((e) => `${e.key}=${e.value}`);
      const labels = Object.entries(detail.labels ?? {})
        .filter(([k]) => !k.startsWith("com.wslc."))
        .map(([k, v]) => `${k}=${v}`);
      const netName = detail.networks && detail.networks.length > 0 ? detail.networks[0].name : "default";
      const baseName = (detail.name || c.name || "").replace(/^\//, "");
      setCloneSeed({
        image: detail.image || c.image,
        name: baseName ? `${baseName}-copy` : "",
        network: netName || "default",
        ports,
        volumes,
        env,
        command: (detail.command ?? []).join(" "),
        entrypoint: (detail.entrypoint ?? []).join(" "),
        workdir: detail.workingDir || "",
        labels,
        restart: "no",
      });
      setRunModalOpen(true);
    } catch {
      setCloneSeed({
        image: c.image,
        name: c.name ? `${c.name}-copy` : "",
      });
      setRunModalOpen(true);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return containers.filter((c) => {
      if (filter === "running" && c.state !== "running") {
        return false;
      }
      if (filter === "exited" && c.state === "running") {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        c.name.toLowerCase().includes(q) ||
        c.image.toLowerCase().includes(q) ||
        c.shortId.toLowerCase().includes(q) ||
        c.composeProject.toLowerCase().includes(q)
      );
    });
  }, [containers, query, filter]);

  const { composeGroups, standalone } = useMemo(() => {
    const map = new Map<string, Container[]>();
    const loose: Container[] = [];
    for (const c of filtered) {
      if (c.composeProject) {
        const arr = map.get(c.composeProject) || [];
        arr.push(c);
        map.set(c.composeProject, arr);
      } else {
        loose.push(c);
      }
    }
    const groups = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([projectName, items]) => ({ projectName, items }));
    return { composeGroups: groups, standalone: loose };
  }, [filtered]);

  const runningCount = containers.filter((c) => c.state === "running").length;

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderRows = (list: Container[]) => (
    <div className="table-scroll">
      <table className="data-table">
      <colgroup>
        <col style={{ width: "28%" }} />
        <col style={{ width: "19%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "15%" }} />
        <col style={{ width: "13%" }} />
        <col style={{ width: "126px" }} />
      </colgroup>
      <thead>
        <tr>
          <th>{t.colContainer}</th>
          <th>{t.colImage}</th>
          <th>{t.colCpuRam}</th>
          <th>{t.colPorts}</th>
          <th>{t.colStatus}</th>
          <th style={{ textAlign: "right" }}>{t.colActions}</th>
        </tr>
      </thead>
      <tbody>
        {list.map((c) => {
          const isRunning = c.state === "running";
          const rowBusy = busyKey?.startsWith(`c:${c.id}:`) ?? false;
          const stat =
            statsByContainer[c.shortId] ||
            statsByContainer[c.id] ||
            statsByContainer[c.name];
          const formatted = formatContainerStatus(c.state, c.status);

          return (
            <tr key={c.id}>
              <td>
                <div className="cell-primary">
                  <span className={`status-dot ${isRunning ? "running" : ""}`} />
                  <div className="cell-stack">
                    <button
                      type="button"
                      className="item-name-btn"
                      title={c.name || c.shortId}
                      onClick={() => onOpenInspect(c.id)}
                    >
                      {c.name || c.shortId}
                    </button>
                    <div className="meta-inline">
                      <span className="mono muted" style={{ fontSize: "11px" }}>
                        {c.shortId}
                        {c.composeService ? ` · ${c.composeService}` : ""}
                      </span>
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <span className="mono secondary ellipsis" title={c.image}>
                  {c.image}
                </span>
              </td>
              <td>
                {isRunning && stat ? (
                  <button
                    type="button"
                    className="metric-cell-btn"
                    title={t.statsOpen}
                    onClick={() => onOpenStats(c.id)}
                  >
                    <div className="metric-pair">
                      <span>{stat.cpuPerc}</span>
                      <span className="muted">{stat.memUsage}</span>
                    </div>
                    <Sparkline
                      values={findHistory(statsHistory, c).map((s) => s.cpu)}
                      color="#22c55e"
                      width={56}
                      height={20}
                    />
                  </button>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>
              <td>
                {c.ports && c.ports.length > 0 ? (
                  <div className="ports-list">
                    {c.ports.slice(0, 2).map((p) => (
                      <span key={`${p.address}:${p.containerPort}`} className="port-item">
                        <button
                          type="button"
                          className="port-link"
                          title={`Open ${p.url}`}
                          onClick={() => onOpenUrl(p.url)}
                        >
                          :{p.hostPort}
                        </button>
                        <span className="muted">→{p.containerPort}</span>
                        <button
                          type="button"
                          className="port-copy"
                          title={`Copy ${p.address}`}
                          onClick={() => onCopy(p.address)}
                        >
                          <CopyIcon size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>
              <td>
                <span
                  className={`status-text ${
                    formatted.tone === "running"
                      ? "running"
                      : formatted.tone === "warn"
                      ? "warn"
                      : ""
                  }`}
                  title={c.status || c.state}
                >
                  {formatted.label}
                </span>
              </td>
              <td>
                <div className="actions-row">
                  {isRunning ? (
                    <button
                      type="button"
                      className="icon-btn"
                      title={t.stopAction}
                      disabled={rowBusy}
                      onClick={() =>
                        onRunAction(
                          `c:${c.id}:stop`,
                          () => hubApi.stopContainer(c.id),
                          `Stopped ${c.name}`
                        )
                      }
                    >
                      <StopIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="icon-btn"
                      title={t.startAction}
                      disabled={rowBusy}
                      onClick={() =>
                        onRunAction(
                          `c:${c.id}:start`,
                          () => hubApi.startContainer(c.id),
                          `Started ${c.name}`
                        )
                      }
                    >
                      <PlayIcon />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.liveLogsTitle}
                    onClick={() => onOpenLogs(c.id, c.name || c.shortId)}
                  >
                    <LogLinesIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={
                      isRunning
                        ? "Interactive terminal (exec)"
                        : "Start container to open terminal"
                    }
                    disabled={!isRunning}
                    onClick={() => onOpenTerminal(c.id, c.name || c.shortId)}
                  >
                    <ConsoleIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.moreActions}
                    disabled={rowBusy}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const menuWidth = 176;
                      const menuHeight = 200;
                      const x = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
                      const y =
                        rect.bottom + menuHeight > window.innerHeight
                          ? Math.max(8, rect.top - menuHeight - 4)
                          : rect.bottom + 4;
                      setOpenMenu({ container: c, x, y });
                    }}
                  >
                    <MoreVerticalIcon />
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navContainers}</h1>
          <p className="view-subtitle">
            {runningCount} {t.running} · {containers.length} {t.total}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busyKey === "c:run"}
            onClick={() => {
              setCloneSeed(undefined);
              setRunModalOpen(true);
            }}
          >
            <PlusIcon size={13} />
            {t.runContainer}
          </button>
          <button type="button" className="btn" onClick={onOpenPrune}>
            <SparkleIcon size={13} />
            {t.prune}
          </button>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            {t.refresh}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder={t.filterContainersPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="segmented">
          {(["all", "running", "exited"] as StateFilter[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`segmented-btn ${filter === mode ? "active" : ""}`}
              onClick={() => setFilter(mode)}
            >
              {mode === "all" ? t.all : mode === "running" ? t.running : t.stopped}
            </button>
          ))}
        </div>
      </div>

      {engineSleeping ? (
        <div className="empty-state">
          <div className="sleep-icon-wrap">
            <PowerIcon size={18} />
          </div>
          <p className="empty-title">{t.sleepCardTitle}</p>
          <p className="empty-desc">{t.sleepCardDesc}</p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: "8px" }}
            disabled={busyKey === "engine:wake"}
            onClick={onWakeEngine}
          >
            <PowerIcon size={13} />
            {t.wakeEngine}
          </button>
        </div>
      ) : loading && containers.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{t.loadingContainers}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{t.noContainers}</p>
          <p className="empty-desc">
            Start a stack from the Stacks tab, launch an image, or adjust your active filter.
          </p>
        </div>
      ) : (
        <div className="stack-list">
          {composeGroups.map((group) => {
            const isCollapsed = !!collapsed[group.projectName];
            const groupRunning = group.items.filter((c) => c.state === "running").length;
            const keys = group.items.flatMap((c) => [c.shortId, c.id, c.name]);
            const metrics = aggregateGroupMetrics(keys, statsByContainer);
            const groupBusy = busyKey?.startsWith(`grp:${group.projectName}:`) ?? false;

            return (
              <div key={group.projectName} className="stack-card">
                <div className={`group-header ${isCollapsed ? "collapsed" : ""}`}>
                  <button
                    type="button"
                    className="group-toggle"
                    onClick={() => toggleGroup(group.projectName)}
                  >
                    {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
                    <span className={`status-dot ${groupRunning > 0 ? "running" : ""}`} />
                    <span className="item-name">{group.projectName}</span>
                    <span className="muted" style={{ fontSize: "11.5px" }}>
                      {groupRunning}/{group.items.length} {t.running}
                    </span>
                    {groupRunning > 0 && (
                      <span className="mono muted" style={{ fontSize: "11px" }}>
                        · {metrics.cpuLabel} · {metrics.memLabel}
                      </span>
                    )}
                  </button>

                  <div className="stack-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenGroupLogs(group.projectName)}
                    >
                      <LogLinesIcon size={12} />
                      {t.groupLogs}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={groupBusy}
                      onClick={() =>
                        onRunAction(
                          `grp:${group.projectName}:start`,
                          () => hubApi.startStackByProject(group.projectName),
                          `Started ${group.projectName}`
                        )
                      }
                    >
                      <PlayIcon size={12} />
                      {t.startAll}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={groupBusy}
                      onClick={() =>
                        onRunAction(
                          `grp:${group.projectName}:restart`,
                          () => hubApi.restartStackByProject(group.projectName),
                          `Restarted ${group.projectName}`
                        )
                      }
                    >
                      <RefreshIcon size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={groupBusy}
                      onClick={() =>
                        onRunAction(
                          `grp:${group.projectName}:stop`,
                          () => hubApi.stopStackByProject(group.projectName),
                          `Stopped ${group.projectName}`
                        )
                      }
                    >
                      <StopIcon size={12} />
                      {t.stopAll}
                    </button>
                  </div>
                </div>
                {!isCollapsed && renderRows(group.items)}
              </div>
            );
          })}

          {standalone.length > 0 && (
            <div className="table-card">
              {composeGroups.length > 0 && (
                <div className={`group-header ${collapsed["__standalone__"] ? "collapsed" : ""}`}>
                  <button
                    type="button"
                    className="group-toggle"
                    onClick={() => toggleGroup("__standalone__")}
                  >
                    {collapsed["__standalone__"] ? <ChevronRightIcon /> : <ChevronDownIcon />}
                    <span className="item-name muted" style={{ fontSize: "12px" }}>
                      {t.standaloneContainers} ({standalone.length})
                    </span>
                  </button>
                </div>
              )}
              {!collapsed["__standalone__"] && renderRows(standalone)}
            </div>
          )}
        </div>
      )}

      {openMenu && (
        <div className="row-menu-backdrop" onClick={() => setOpenMenu(null)}>
          <div
            className="row-menu"
            style={{ left: `${openMenu.x}px`, top: `${openMenu.y}px` }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="row-menu-item"
              onClick={() => {
                const c = openMenu.container;
                setOpenMenu(null);
                onOpenStats(c.id);
              }}
            >
              <ChartIcon size={13} />
              <span>{t.statsOpen}</span>
            </button>
            <button
              type="button"
              className="row-menu-item"
              onClick={() => {
                const c = openMenu.container;
                setOpenMenu(null);
                onRunAction(
                  `c:${c.id}:restart`,
                  () => hubApi.restartContainer(c.id),
                  `Restarted ${c.name}`
                );
              }}
            >
              <RefreshIcon size={13} />
              <span>{t.restartAction}</span>
            </button>
            <button
              type="button"
              className="row-menu-item"
              onClick={() => {
                const c = openMenu.container;
                setOpenMenu(null);
                onOpenInspect(c.id);
              }}
            >
              <InspectIcon size={13} />
              <span>{t.inspectAction}</span>
            </button>
            <button
              type="button"
              className="row-menu-item"
              onClick={() => {
                const c = openMenu.container;
                setOpenMenu(null);
                void openCloneModal(c);
              }}
            >
              <CloneIcon size={13} />
              <span>{t.cloneContainer}</span>
            </button>
            <div className="row-menu-sep" />
            <button
              type="button"
              className="row-menu-item danger"
              onClick={() => {
                const c = openMenu.container;
                const isRunning = c.state === "running";
                setOpenMenu(null);
                onRunAction(
                  `c:${c.id}:rm`,
                  () => hubApi.removeContainer(c.id, isRunning),
                  `Removed ${c.name}`
                );
              }}
            >
              <TrashIcon size={13} />
              <span>{t.removeAction}</span>
            </button>
          </div>
        </div>
      )}

      {runModalOpen && (
        <RunImageModal
          t={t}
          imageRef=""
          initialRequest={cloneSeed}
          allowEditImage
          images={images}
          networks={networks}
          onClose={() => {
            setRunModalOpen(false);
            setCloneSeed(undefined);
          }}
          onSubmit={async (req) => {
            await hubApi.runContainer(req);
            setRunModalOpen(false);
            setCloneSeed(undefined);
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
