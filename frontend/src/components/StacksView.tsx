import { useState } from "react";
import { hubApi } from "../api/hub";
import type { Stack, StackEnvFile } from "../types/models";
import { formatContainerStatus } from "../utils/formatStatus";
import {
  CodeIcon,
  ConsoleIcon,
  CopyIcon,
  FileTextIcon,
  FolderPlusIcon,
  LogLinesIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  TrashIcon,
} from "./Icons";
import { StackEnvModal } from "./StackEnvModal";

interface StacksViewProps {
  stacks: Stack[];
  busyKey: string | null;
  onRefresh: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onOpenLogs: (id: string, name: string) => void;
  onOpenTerminal: (id: string, name: string) => void;
  onCopy: (text: string) => void;
  onOpenUrl: (url: string) => void;
  onError: (msg: string) => void;
}

export function StacksView({
  stacks,
  busyKey,
  onRefresh,
  onRunAction,
  onOpenLogs,
  onOpenTerminal,
  onCopy,
  onOpenUrl,
  onError,
}: StacksViewProps) {
  const [editingEnv, setEditingEnv] = useState<{
    stackName: string;
    envFile: StackEnvFile;
  } | null>(null);

  const openEnvEditor = async (stack: Stack) => {
    try {
      const envFile = await hubApi.readStackEnv(stack.id);
      setEditingEnv({ stackName: stack.name, envFile });
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">Stacks</h1>
          <p className="view-subtitle">
            {stacks.length} compose stack(s) · registered & auto-detected
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            Refresh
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
            Register Stack
          </button>
        </div>
      </div>

      {stacks.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No stacks detected yet</p>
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
            Register compose folder
          </button>
        </div>
      ) : (
        <div className="stack-list">
          {stacks.map((stack) => {
            const stackBusy = busyKey?.startsWith(`s:${stack.id}:`) ?? false;
            return (
              <div key={stack.id} className="stack-card">
                <div className="stack-card-header">
                  <div className="stack-meta">
                    <span
                      className={`status-dot ${
                        stack.status === "running"
                          ? "running"
                          : stack.status === "partial"
                          ? "partial"
                          : ""
                      }`}
                    />
                    <div className="cell-stack">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span className="item-name">{stack.name}</span>
                        <span
                          className={`tag ${
                            stack.status === "running"
                              ? "running"
                              : stack.status === "partial"
                              ? "partial"
                              : ""
                          }`}
                        >
                          {stack.runningCount}/{stack.totalCount} running
                        </span>
                        {stack.discovered && <span className="tag compose">Auto-detected</span>}
                      </div>
                      <span className="stack-path" title={stack.composeFile || stack.projectName}>
                        {stack.directory || "Detected via com.wslc.compose.project label"}
                      </span>
                    </div>
                  </div>

                  <div className="stack-actions">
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
                          Start All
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
                          Stop All
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            onRunAction(
                              "stack:register",
                              () => hubApi.pickAndRegisterStack(),
                              "Linked compose folder"
                            )
                          }
                        >
                          <FolderPlusIcon size={12} />
                          Link Folder
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Open in VS Code"
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:vscode`,
                              () => hubApi.openStackInVSCode(stack.id),
                              `Opened ${stack.name} in VS Code`
                            )
                          }
                        >
                          <CodeIcon size={12} />
                          VS Code
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Edit .env file"
                          onClick={() => void openEnvEditor(stack)}
                        >
                          <FileTextIcon size={12} />
                          .env
                        </button>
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
                              `s:${stack.id}:rebuild`,
                              () => hubApi.stackUp(stack.id, true),
                              `Rebuilt stack ${stack.name}`
                            )
                          }
                        >
                          <RefreshIcon size={12} />
                          Rebuild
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
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Unregister stack"
                          disabled={stackBusy}
                          onClick={() =>
                            onRunAction(
                              `s:${stack.id}:unregister`,
                              () => hubApi.unregisterStack(stack.id),
                              `Unregistered ${stack.name}`
                            )
                          }
                        >
                          <TrashIcon />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <table className="data-table">
                  <colgroup>
                    <col style={{ width: "26%" }} />
                    <col style={{ width: "23%" }} />
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "20%" }} />
                    <col style={{ width: "13%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Image</th>
                      <th>Ports</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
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
                              <button
                                type="button"
                                className="icon-btn accent"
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
                                className="icon-btn accent"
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
            );
          })}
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
    </div>
  );
}
