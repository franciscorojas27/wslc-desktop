import { useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { ContainerStats, Stack, StackEnvFile } from "../types/models";
import { formatContainerStatus } from "../utils/formatStatus";
import { aggregateGroupMetrics } from "../utils/metrics";
import type { StatsSample } from "../utils/statsHistory";
import {
  ChartIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeIcon,
  ConsoleIcon,
  CopyIcon,
  FileTextIcon,
  FolderPlusIcon,
  LogLinesIcon,
  MoreVerticalIcon,
  PlayIcon,
  PowerIcon,
  RefreshIcon,
  StopIcon,
  TrashIcon,
} from "./Icons";
import { ComposeEditorModal } from "./ComposeEditorModal";
import { StackEnvModal } from "./StackEnvModal";
import { StackStatsModal } from "./StackStatsModal";

interface StacksViewProps {
  t: Translations;
  stacks: Stack[];
  statsByContainer: Record<string, ContainerStats>;
  statsHistory: Record<string, StatsSample[]>;
  longHistory: Record<string, StatsSample[]>;
  busyKey: string | null;
  engineSleeping: boolean;
  onWakeEngine: () => void;
  onRefresh: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenGroupLogs: (projectName: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
  onError: (msg: string) => void;
}

export function StacksView({
  t,
  stacks,
  statsByContainer,
  statsHistory,
  longHistory,
  busyKey,
  engineSleeping,
  onWakeEngine,
  onRefresh,
  onRunAction,
  onOpenLogs,
  onOpenGroupLogs,
  onOpenTerminal,
  onCopy,
  onOpenUrl,
  onError,
}: StacksViewProps) {
  const [editingEnv, setEditingEnv] = useState<{
    stackName: string;
    envFile: StackEnvFile;
  } | null>(null);
  const [editingCompose, setEditingCompose] = useState<{
    stackName: string;
    file: StackEnvFile;
  } | null>(null);
  const [statsStack, setStatsStack] = useState<Stack | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [openMenu, setOpenMenu] = useState<{
    stack: Stack;
    x: number;
    y: number;
  } | null>(null);

  const toggleStack = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openEnvEditor = async (stack: Stack) => {
    try {
      const envFile = await hubApi.readStackEnv(stack.id);
      setEditingEnv({ stackName: stack.name, envFile });
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const openComposeEditor = async (stack: Stack) => {
    try {
      const file = await hubApi.readStackCompose(stack.id);
      setEditingCompose({ stackName: stack.name, file });
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navStacks}</h1>
          <p className="view-subtitle">
            {stacks.length} {t.composeStacksSubtitle}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            {t.refresh}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busyKey === "stack:register"}
            onClick={() =>
              onRunAction(
                "stack:register",
                () => hubApi.pickAndRegisterStack(),
                "Stack registered"
              )
            }
          >
            <FolderPlusIcon size={14} />
            {t.registerStack}
          </button>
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
      ) : stacks.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{t.noStacks}</p>
          <p className="empty-desc">
            Select a project folder containing a compose.yaml or compose.yml file to manage its full lifecycle from here.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: "8px" }}
            onClick={() =>
              onRunAction(
                "stack:register",
                () => hubApi.pickAndRegisterStack(),
                "Stack registered"
              )
            }
          >
            <FolderPlusIcon size={14} />
            {t.registerStack}
          </button>
        </div>
      ) : (
        <div className="stack-list">
          {stacks.map((stack) => {
            const isCollapsed = !!collapsed[stack.id];
            const stackBusy = busyKey?.startsWith(`s:${stack.id}:`) ?? false;
            const keys = stack.services.flatMap((s) =>
              [s.containerId, s.containerName].filter(Boolean)
            );
            const metrics = aggregateGroupMetrics(keys, statsByContainer);

            return (
              <div key={stack.id} className="stack-card">
                <div className={`stack-card-header ${isCollapsed ? "collapsed" : ""}`}>
                  <button
                    type="button"
                    className="group-toggle stack-meta"
                    onClick={() => toggleStack(stack.id)}
                  >
                    {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
                    <span
                      className={`status-dot ${
                        stack.status === "running"
                          ? "running"
                          : stack.status === "partial"
                          ? "partial"
                          : ""
                      }`}
                    />
                    <div className="cell-stack" style={{ textAlign: "left" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span className="item-name">{stack.name}</span>
                        <span className={`status-text ${stack.runningCount > 0 ? "running" : ""}`}>
                          {stack.runningCount}/{stack.totalCount} {t.running}
                        </span>
                        {stack.runningCount > 0 && (
                          <span className="mono muted" style={{ fontSize: "11px" }}>
                            · {metrics.cpuLabel} · {metrics.memLabel}
                          </span>
                        )}
                        {stack.discovered && <span className="tag">{t.autoDetected}</span>}
                      </div>
                      <span className="stack-path" title={stack.composeFile || stack.projectName}>
                        {stack.directory || "com.wslc.compose.project"}
                      </span>
                    </div>
                  </button>

                  <div className="stack-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      title={t.stackMetricsTitle}
                      onClick={() => setStatsStack(stack)}
                    >
                      <ChartIcon size={12} />
                      {t.statsTitle}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      title={t.groupLogs}
                      onClick={() => onOpenGroupLogs(stack.projectName)}
                    >
                      <LogLinesIcon size={12} />
                      {t.groupLogs}
                    </button>

                    {stack.discovered ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={stackBusy}
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:start`,
                              () => hubApi.startStackByProject(stack.projectName),
                              `Started ${stack.name}`
                            )
                          }
                        >
                          <PlayIcon size={12} />
                          {t.startAll}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={stackBusy}
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:stop`,
                              () => hubApi.stopStackByProject(stack.projectName),
                              `Stopped ${stack.name}`
                            )
                          }
                        >
                          <StopIcon size={12} />
                          {t.stopAll}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={stackBusy}
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:up`,
                              () => hubApi.stackUp(stack.id, false),
                              `Stack ${stack.name} is up`
                            )
                          }
                        >
                          <PlayIcon size={12} />
                          Up
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={stackBusy}
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:down`,
                              () => hubApi.stackDown(stack.id),
                              `Stopped stack ${stack.name}`
                            )
                          }
                        >
                          <StopIcon size={12} />
                          Down
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="icon-btn"
                      title="More stack actions"
                      disabled={stackBusy}
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const menuWidth = 180;
                        const menuHeight = stack.discovered ? 100 : 210;
                        const x = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
                        const y =
                          rect.bottom + menuHeight > window.innerHeight
                            ? Math.max(8, rect.top - menuHeight - 4)
                            : rect.bottom + 4;
                        setOpenMenu({ stack, x, y });
                      }}
                    >
                      <MoreVerticalIcon />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="table-scroll">
                    <table className="data-table">
                      <colgroup>
                        <col style={{ width: "26%" }} />
                        <col style={{ width: "24%" }} />
                        <col style={{ width: "16%" }} />
                        <col style={{ width: "16%" }} />
                        <col style={{ width: "152px" }} />
                      </colgroup>
                  <thead>
                    <tr>
                      <th>{t.colService}</th>
                      <th>{t.colImage}</th>
                      <th>{t.colPorts}</th>
                      <th>{t.colStatus}</th>
                      <th style={{ textAlign: "right" }}>{t.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stack.services.map((svc) => {
                      const running = svc.state === "running";
                      const formatted = formatContainerStatus(svc.state, svc.status);
                      return (
                        <tr key={svc.name}>
                          <td>
                            <div className="cell-primary">
                              <span className={`status-dot ${running ? "running" : ""}`} />
                              <div className="cell-stack">
                                <span className="item-name">{svc.name}</span>
                                <span className="mono muted ellipsis" style={{ fontSize: "11px" }}>
                                  {svc.containerName}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="mono secondary ellipsis" title={svc.image || "build"}>
                              {svc.image || "build"}
                            </span>
                          </td>
                          <td>
                            {svc.ports && svc.ports.length > 0 ? (
                              <div className="ports-list">
                                {svc.ports.slice(0, 2).map((p) => (
                                  <span key={`${p.address}:${p.containerPort}`} className="port-item">
                                    <button
                                      type="button"
                                      className="port-link"
                                      onClick={() => onOpenUrl(p.url)}
                                    >
                                      :{p.hostPort}
                                    </button>
                                    <button
                                      type="button"
                                      className="port-copy"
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
                            >
                              {formatted.label}
                            </span>
                          </td>
                          <td>
                            <div className="actions-row">
                              {running ? (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Stop service"
                                  disabled={!svc.containerId || stackBusy}
                                  onClick={() =>
                                    onRunAction(
                                      `s:${stack.id}:svc:${svc.name}:stop`,
                                      () => hubApi.stopContainer(svc.containerId),
                                      `Stopped ${svc.name}`
                                    )
                                  }
                                >
                                  <StopIcon />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Start service"
                                  disabled={stackBusy || (!svc.containerId && stack.discovered)}
                                  onClick={() =>
                                    onRunAction(
                                      `s:${stack.id}:svc:${svc.name}:start`,
                                      () =>
                                        svc.containerId
                                          ? hubApi.startContainer(svc.containerId)
                                          : hubApi.stackUp(stack.id, false),
                                      `Started ${svc.name}`
                                    )
                                  }
                                >
                                  <PlayIcon />
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn"
                                title="Restart service"
                                disabled={!svc.containerId || stackBusy}
                                onClick={() =>
                                  onRunAction(
                                    `s:${stack.id}:svc:${svc.name}:restart`,
                                    () => hubApi.restartContainer(svc.containerId),
                                    `Restarted ${svc.name}`
                                  )
                                }
                              >
                                <RefreshIcon />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Live logs"
                                disabled={!svc.containerId}
                                onClick={() =>
                                  onOpenLogs(svc.containerId, svc.containerName || svc.name)
                                }
                              >
                                <LogLinesIcon />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title={
                                  running
                                    ? "Interactive terminal"
                                    : "Start container to open terminal"
                                }
                                disabled={!running || !svc.containerId}
                                onClick={() =>
                                  onOpenTerminal(svc.containerId, svc.containerName || svc.name)
                                }
                              >
                                <ConsoleIcon />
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
          })}
        </div>
      )}

      {openMenu && (
        <div className="row-menu-backdrop" onClick={() => setOpenMenu(null)}>
          <div
            className="row-menu"
            style={{ left: `${openMenu.x}px`, top: `${openMenu.y}px` }}
            onClick={(e) => e.stopPropagation()}
          >
            {openMenu.stack.discovered ? (
              <>
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    onRunAction(
                      `s:${st.id}:restart`,
                      () => hubApi.restartStackByProject(st.projectName),
                      `Restarted ${st.name}`
                    );
                  }}
                >
                  <RefreshIcon size={13} />
                  <span>{t.restartGroup}</span>
                </button>
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onRunAction(
                      "stack:register",
                      () => hubApi.pickAndRegisterStack(),
                      "Linked compose folder"
                    );
                  }}
                >
                  <FolderPlusIcon size={13} />
                  <span>{t.linkFolder}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    onRunAction(
                      `s:${st.id}:restart`,
                      () => hubApi.stackRestart(st.id),
                      `Restarted ${st.name}`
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
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    onRunAction(
                      `s:${st.id}:rebuild`,
                      () => hubApi.stackUp(st.id, true),
                      `Rebuilt stack ${st.name}`
                    );
                  }}
                >
                  <PlayIcon size={13} />
                  <span>Rebuild</span>
                </button>
                <div className="row-menu-sep" />
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    onRunAction(
                      `s:${st.id}:vscode`,
                      () => hubApi.openStackInVSCode(st.id),
                      `Opened ${st.name} in VS Code`
                    );
                  }}
                >
                  <CodeIcon size={13} />
                  <span>{t.openInVSCode}</span>
                </button>
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    void openComposeEditor(st);
                  }}
                >
                  <FileTextIcon size={13} />
                  <span>{t.editCompose}</span>
                </button>
                <button
                  type="button"
                  className="row-menu-item"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    void openEnvEditor(st);
                  }}
                >
                  <FileTextIcon size={13} />
                  <span>{t.editEnv}</span>
                </button>
                <div className="row-menu-sep" />
                <button
                  type="button"
                  className="row-menu-item danger"
                  onClick={() => {
                    const st = openMenu.stack;
                    setOpenMenu(null);
                    onRunAction(
                      `s:${st.id}:unregister`,
                      () => hubApi.unregisterStack(st.id),
                      `Unregistered ${st.name}`
                    );
                  }}
                >
                  <TrashIcon size={13} />
                  <span>{t.unregisterAction}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {editingEnv && (
        <StackEnvModal
          stackName={editingEnv.stackName}
          envFile={editingEnv.envFile}
          busy={busyKey === `s:${editingEnv.envFile.stackId}:env`}
          onClose={() => setEditingEnv(null)}
          onSave={(content, recreate) => {
            const stackId = editingEnv.envFile.stackId;
            onRunAction(
              `s:${stackId}:env`,
              async () => {
                await hubApi.saveStackEnv(stackId, content, recreate);
                setEditingEnv(null);
              },
              recreate ? "Saved .env and recreated stack" : "Saved .env file"
            );
          }}
        />
      )}
      {editingCompose && (
        <ComposeEditorModal
          t={t}
          stackName={editingCompose.stackName}
          file={editingCompose.file}
          busy={busyKey === `s:${editingCompose.file.stackId}:compose`}
          onClose={() => setEditingCompose(null)}
          onSave={(content, applyUp) => {
            const stackId = editingCompose.file.stackId;
            onRunAction(
              `s:${stackId}:compose`,
              async () => {
                await hubApi.saveStackCompose(stackId, content, applyUp);
                setEditingCompose(null);
              },
              applyUp ? "Saved compose file and ran Up" : "Saved compose file"
            );
          }}
        />
      )}

      {statsStack && (
        <StackStatsModal
          t={t}
          stack={statsStack}
          statsHistory={statsHistory}
          longHistory={longHistory}
          onClose={() => setStatsStack(null)}
        />
      )}
    </div>
  );
}
