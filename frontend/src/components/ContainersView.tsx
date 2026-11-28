import { useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Container, ContainerStats } from "../types/models";
import { formatContainerStatus } from "../utils/formatStatus";
import {
  ConsoleIcon,
  CopyIcon,
  InspectIcon,
  LogLinesIcon,
  PlayIcon,
  RefreshIcon,
  SearchIcon,
  SparkleIcon,
  StopIcon,
  TrashIcon,
} from "./Icons";

interface ContainersViewProps {
  containers: Container[];
  statsByContainer: Record<string, ContainerStats>;
  loading: boolean;
  busyKey: string | null;
  onRefresh: () => void;
  onOpenPrune: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onOpenInspect: (id: string) => void;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
}

type StateFilter = "all" | "running" | "exited";

export function ContainersView({
  containers,
  statsByContainer,
  loading,
  busyKey,
  onRefresh,
  onOpenPrune,
  onRunAction,
  onOpenLogs,
  onOpenTerminal,
  onOpenInspect,
  onCopy,
  onOpenUrl,
}: ContainersViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StateFilter>("all");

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

  const runningCount = containers.filter((c) => c.state === "running").length;

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">Containers</h1>
          <p className="view-subtitle">
            {runningCount} running · {containers.length} total
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="btn" onClick={onOpenPrune}>
            <SparkleIcon size={13} />
            Prune
          </button>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            Refresh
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
            placeholder="Filter by name, image, stack or ID..."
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
              {mode === "all" ? "All" : mode === "running" ? "Running" : "Stopped"}
            </button>
          ))}
        </div>
      </div>

      {loading && containers.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">Loading containers...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No containers found</p>
          <p className="empty-desc">
            Start a stack from the Stacks tab, launch an image, or adjust your active filter.
          </p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col style={{ width: "26%" }} />
              <col style={{ width: "19%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "15%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Container</th>
                <th>Image</th>
                <th>CPU / RAM</th>
                <th>Ports</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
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
                              {c.composeProject ? ` · ${c.composeProject}` : ""}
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
                        <div className="metric-pair">
                          <span>{stat.cpuPerc}</span>
                          <span className="muted">{stat.memUsage}</span>
                        </div>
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
                            title="Stop"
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
                            className="icon-btn accent"
                            title="Start"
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
                          title="Restart"
                          disabled={rowBusy}
                          onClick={() =>
                            onRunAction(
                              `c:${c.id}:restart`,
                              () => hubApi.restartContainer(c.id),
                              `Restarted ${c.name}`
                            )
                          }
                        >
                          <RefreshIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn accent"
                          title="Live logs"
                          onClick={() => onOpenLogs(c.id, c.name || c.shortId)}
                        >
                          <LogLinesIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn accent"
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
                          title="Inspect container"
                          onClick={() => onOpenInspect(c.id)}
                        >
                          <InspectIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Remove container"
                          disabled={rowBusy}
                          onClick={() =>
                            onRunAction(
                              `c:${c.id}:rm`,
                              () => hubApi.removeContainer(c.id, isRunning),
                              `Removed ${c.name}`
                            )
                          }
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
