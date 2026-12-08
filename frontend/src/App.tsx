import { useEffect, useRef, useState } from "react";
import { hubApi } from "./api/hub";
import { CommandPaletteModal } from "./components/CommandPaletteModal";
import { ConsoleDock } from "./components/ConsoleDock";
import { ContainersView } from "./components/ContainersView";
import { ContainerStatsModal } from "./components/ContainerStatsModal";
import { DashboardView } from "./components/DashboardView";
import { Markdown } from "./components/Markdown";
import { findHistory, formatBytes } from "./utils/statsHistory";
import { CloseIcon, ConsoleIcon, DownloadIcon, PowerIcon, RefreshIcon } from "./components/Icons";
import { ImagesView } from "./components/ImagesView";
import { InspectDrawer } from "./components/InspectDrawer";
import { NetworksView } from "./components/NetworksView";
import { PruneModal } from "./components/PruneModal";
import { RegistryView } from "./components/RegistryView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { StacksView } from "./components/StacksView";
import { VolumesView } from "./components/VolumesView";
import { useHub } from "./hooks/useHub";
import { getTranslations } from "./i18n/translations";
import type { NavTab, PruneSummary } from "./types/models";

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("containers");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pruneOpen, setPruneOpen] = useState(false);
  const [pruneBusy, setPruneBusy] = useState(false);
  const [pruneResult, setPruneResult] = useState<PruneSummary | null>(null);
  const [shutdownConfirmOpen, setShutdownConfirmOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [statsContainerId, setStatsContainerId] = useState<string | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  );
  const hub = useHub();
  const startTabApplied = useRef(false);
  const t = getTranslations(hub.settings.language);

  useEffect(() => {
    if (!startTabApplied.current && hub.settings.id) {
      startTabApplied.current = true;
      setActiveTab(hub.settings.startTab || "containers");
    }
  }, [hub.settings.id, hub.settings.startTab]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (ev: MediaQueryListEvent) => setSystemPrefersDark(ev.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolvedTheme: "dark" | "light" =
    hub.settings.theme === "dark"
      ? "dark"
      : hub.settings.theme === "light"
      ? "light"
      : systemPrefersDark
      ? "dark"
      : "light";

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.ctrlKey && (e.key === "`" || e.code === "Backquote")) {
        e.preventDefault();
        hub.toggleConsole();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const navMap: Record<string, NavTab> = {
          "1": "dashboard",
          "2": "containers",
          "3": "stacks",
          "4": "images",
          "5": "volumes",
          "6": "networks",
          "7": "registry",
          ",": "settings",
        };
        const target = navMap[e.key];
        if (target) {
          e.preventDefault();
          setActiveTab(target);
          return;
        }
      }
      if (e.key === "Escape") {
        if (statsContainerId) {
          setStatsContainerId(null);
          return;
        }
        if (hub.inspectData) {
          hub.closeInspect();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hub, statsContainerId]);

  const handleConfirmPrune = async (includeVolumes: boolean) => {
    setPruneBusy(true);
    try {
      const res = await hubApi.pruneAllWithOptions(includeVolumes);
      setPruneResult(res);
      await hub.refreshAll();
    } catch (err) {
      hub.setErrorBanner(err instanceof Error ? err.message : String(err));
      setPruneOpen(false);
    } finally {
      setPruneBusy(false);
    }
  };

  const closePruneModal = () => {
    setPruneOpen(false);
    setPruneResult(null);
  };

  const handleToggleLanguage = () => {
    const nextLang = hub.settings.language === "es" ? "en" : "es";
    void hub.updateSettings(
      { ...hub.settings, language: nextLang },
      nextLang === "es" ? "Idioma: Español" : "Language: English"
    );
  };

  const handleConfirmShutdown = async () => {
    setShutdownConfirmOpen(false);
    await hub.shutdownEngine();
    hub.showToast(t.engineStopped);
  };

  return (
    <div className="app-shell">
      <Sidebar
        t={t}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenPalette={() => setPaletteOpen(true)}
        summary={hub.summary}
        engineSleeping={hub.engineSleeping}
        onRequestShutdown={() => setShutdownConfirmOpen(true)}
        onWakeEngine={() => void hub.wakeEngine()}
      />

      <main className="workspace">
        <div className="main-scroll">
          {hub.envStatus && !hub.envStatus.allReady && (
            <div className="banner error">
              <span>
                {t.envMissingBanner}{" "}
                <strong className="mono">
                  {[
                    !hub.envStatus.wsl.available ? "wsl.exe" : "",
                    !hub.envStatus.wslc.available ? "wslc" : "",
                    !hub.envStatus.compose.available ? "wslc-compose" : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </strong>
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setActiveTab("settings")}
                >
                  {t.navSettings}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void hub.recheckEnvironment()}
                >
                  {t.envRecheck}
                </button>
              </div>
            </div>
          )}

          {hub.errorBanner && (
            <div className="banner error">
              <span>{hub.errorBanner}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => hub.setErrorBanner("")}
              >
                {t.dismiss}
              </button>
            </div>
          )}

          {hub.operationBanner && (
            <div
              className={`banner ${
                hub.operationBanner.status === "error" ? "error" : "info"
              }`}
            >
              <span className="mono">
                [{hub.operationBanner.target} · {hub.operationBanner.action}]{" "}
                {hub.operationBanner.message}
              </span>
              {hub.operationBanner.status !== "running" && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => hub.setOperationBanner(null)}
                >
                  {t.dismiss}
                </button>
              )}
            </div>
          )}

          {activeTab === "dashboard" && (
            <DashboardView
              t={t}
              containers={hub.containers}
              statsHistory={hub.statsHistory}
              totalHistory={hub.totalHistory}
              longHistory={hub.longHistory}
              totalLong={hub.totalLong}
              onOpenLogs={(id, name) => void hub.openLogs(id, name)}
              engineSleeping={hub.engineSleeping}
              onWakeEngine={() => void hub.wakeEngine()}
              onOpenStats={setStatsContainerId}
            />
          )}

          {activeTab === "containers" && (
            <ContainersView
              t={t}
              containers={hub.containers}
              images={hub.images}
              networks={hub.networks}
              statsByContainer={hub.statsByContainer}
              loading={hub.loading}
              busyKey={hub.busyKey}
              engineSleeping={hub.engineSleeping}
              onWakeEngine={() => void hub.wakeEngine()}
              onRefresh={() => void hub.refreshAll()}
              onOpenPrune={() => setPruneOpen(true)}
              onRunAction={hub.runAction}
              onOpenLogs={(id, name) => void hub.openLogs(id, name)}
              onOpenGroupLogs={(proj) => void hub.openGroupLogs(proj)}
              onOpenTerminal={(id, name) => void hub.openTerminal(id, name)}
              onOpenInspect={(id) => void hub.openInspect(id)}
              onOpenStats={setStatsContainerId}
              statsHistory={hub.statsHistory}
              onCopy={(text) => void hub.copyAddress(text)}
              onOpenUrl={(url) => void hub.openPortUrl(url)}
            />
          )}

          {activeTab === "stacks" && (
            <StacksView
              t={t}
              stacks={hub.stacks}
              statsByContainer={hub.statsByContainer}
              statsHistory={hub.statsHistory}
              longHistory={hub.longHistory}
              busyKey={hub.busyKey}
              engineSleeping={hub.engineSleeping}
              onWakeEngine={() => void hub.wakeEngine()}
              onRefresh={() => void hub.refreshAll()}
              onRunAction={hub.runAction}
              onOpenLogs={(id, name) => void hub.openLogs(id, name)}
              onOpenGroupLogs={(proj) => void hub.openGroupLogs(proj)}
              onOpenTerminal={(id, name) => void hub.openTerminal(id, name)}
              onCopy={(text) => void hub.copyAddress(text)}
              onOpenUrl={(url) => void hub.openPortUrl(url)}
              onError={(msg) => hub.setErrorBanner(msg)}
            />
          )}

          {activeTab === "images" && (
            <ImagesView
              t={t}
              images={hub.images}
              networks={hub.networks}
              diskUsage={hub.diskUsage}
              pullProgress={hub.pullProgress}
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
              onClearPull={() => hub.setPullProgress(null)}
              onBuildImage={(req) => void hub.startBuildImage(req)}
              onOpenPrune={() => setPruneOpen(true)}
              onRunAction={hub.runAction}
              onCopy={(text) => void hub.copyAddress(text)}
              onError={(msg) => hub.setErrorBanner(msg)}
            />
          )}

          {activeTab === "volumes" && (
            <VolumesView
              t={t}
              volumes={hub.volumes}
              images={hub.images}
              diskUsage={hub.diskUsage}
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
              onOpenPrune={() => setPruneOpen(true)}
              onRunAction={hub.runAction}
              onCopy={(text) => void hub.copyAddress(text)}
              onError={(msg) => hub.setErrorBanner(msg)}
            />
          )}

          {activeTab === "networks" && (
            <NetworksView
              t={t}
              networks={hub.networks}
              containers={hub.containers}
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
              onRunAction={hub.runAction}
              onCopy={(text) => void hub.copyAddress(text)}
              onError={(msg) => hub.setErrorBanner(msg)}
            />
          )}

          {activeTab === "registry" && (
            <RegistryView
              t={t}
              pullProgress={hub.pullProgress}
              onClearPull={() => hub.setPullProgress(null)}
              onCopy={(text) => void hub.copyAddress(text)}
              onError={(msg) => hub.setErrorBanner(msg)}
              onToast={(msg) => hub.showToast(msg)}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              settings={hub.settings}
              envStatus={hub.envStatus}
              diskUsage={hub.diskUsage}
              resolvedTheme={resolvedTheme}
              systemPrefersDark={systemPrefersDark}
              t={t}
              onSave={(next, msg) => {
                const betaChanged = next.betaChannel !== hub.settings.betaChannel;
                void hub.updateSettings(next, msg).then(() => {
                  if (betaChanged) void hub.checkForUpdates();
                });
              }}
              onRecheckEnv={() => void hub.recheckEnvironment()}
              onOpenPrune={() => setPruneOpen(true)}
            />
          )}
        </div>

        {hub.consoleOpen && (
          <ConsoleDock
            t={t}
            tabs={hub.consoleTabs}
            activeTabId={hub.activeConsoleTabId}
            logsBySession={hub.logsBySession}
            fontSize={hub.settings.consoleFontSize}
            theme={resolvedTheme}
            onSelectTab={hub.setActiveConsoleTabId}
            onCloseTab={hub.closeConsoleTab}
            onCloseAll={hub.closeAllConsoleTabs}
            onNewShell={() => void hub.openLocalShell()}
            onClearLogs={hub.clearLogSession}
            onSessionClosed={hub.markConsoleSessionClosed}
            onHide={() => hub.setConsoleOpen(false)}
          />
        )}

        <footer className="status-bar">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              className={`status-bar-btn ${hub.consoleOpen ? "active" : ""}`}
              onClick={hub.toggleConsole}
            >
              <ConsoleIcon size={12} />
              <span>
                {t.console}
                {hub.consoleTabs.length > 0 ? ` (${hub.consoleTabs.length})` : ""}
              </span>
              <kbd className="kbd">Ctrl `</kbd>
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="mono muted" style={{ fontSize: "11px" }}>
              {hub.engineSleeping
                ? t.engineStopped
                : `${hub.summary.runningContainers} ${t.running} · ${hub.summary.stacksCount} stacks`}
            </span>
            <button
              type="button"
              className={`status-version-btn ${
                hub.updateStatus.state === "available" ||
                hub.updateStatus.state === "ready" ||
                hub.updateStatus.state === "downloading"
                  ? "has-update"
                  : ""
              }`}
              title={
                hub.updateStatus.state === "ready"
                  ? t.updateReady
                  : hub.updateStatus.state === "available"
                  ? `${t.updateAvailable}: v${hub.updateStatus.availableVersion}`
                  : t.checkForUpdates
              }
              onClick={() => setUpdateModalOpen(true)}
            >
              <span className="mono">v{hub.updateStatus.currentVersion || "1.3.2"}</span>
              {(hub.updateStatus.state === "available" ||
                hub.updateStatus.state === "downloading" ||
                hub.updateStatus.state === "ready") && (
                <span className="update-bubble">
                  <span className="update-bubble-dot" />
                  {hub.updateStatus.state === "ready"
                    ? t.installAndRestart
                    : hub.updateStatus.state === "downloading"
                    ? "..."
                    : `v${hub.updateStatus.availableVersion}`}
                </span>
              )}
            </button>
          </div>
        </footer>
      </main>

      {hub.inspectData && (
        <InspectDrawer
          t={t}
          detail={hub.inspectData}
          stats={
            hub.statsByContainer[hub.inspectData.shortId] ||
            hub.statsByContainer[hub.inspectData.id] ||
            hub.statsByContainer[hub.inspectData.name]
          }
          onClose={hub.closeInspect}
          onCopy={(text) => void hub.copyAddress(text)}
          onOpenUrl={(url) => void hub.openPortUrl(url)}
          onToast={(msg) => hub.showToast(msg)}
          onError={(msg) => hub.setErrorBanner(msg)}
        />
      )}

      {paletteOpen && (
        <CommandPaletteModal
          t={t}
          containers={hub.containers}
          images={hub.images}
          stacks={hub.stacks}
          engineSleeping={hub.engineSleeping}
          onRequestShutdown={() => setShutdownConfirmOpen(true)}
          onWakeEngine={() => void hub.wakeEngine()}
          onNavigate={setActiveTab}
          onToggleLanguage={handleToggleLanguage}
          onStartAll={() =>
            hub.runAction(
              "palette:start-all",
              () => hubApi.startAllStoppedContainers(),
              "Started all stopped containers"
            )
          }
          onStopAll={() =>
            hub.runAction(
              "palette:stop-all",
              () => hubApi.stopAllRunningContainers(),
              "Stopped all running containers"
            )
          }
          onOpenPrune={() => setPruneOpen(true)}
          onOpenShell={() => void hub.openLocalShell()}
          onToggleConsole={hub.toggleConsole}
          onRefresh={() => void hub.refreshAll()}
          onOpenLogs={(id, name) => void hub.openLogs(id, name)}
          onOpenGroupLogs={(proj) => void hub.openGroupLogs(proj)}
          onStartStack={(st) =>
            hub.runAction(
              `palette:up:${st.id}`,
              () =>
                st.discovered
                  ? hubApi.startStackByProject(st.projectName)
                  : hubApi.stackUp(st.id, false),
              `Started ${st.name}`
            )
          }
          onRestartStack={(st) =>
            hub.runAction(
              `palette:restart:${st.id}`,
              () =>
                st.discovered
                  ? hubApi.restartStackByProject(st.projectName)
                  : hubApi.stackRestart(st.id),
              `Restarted ${st.name}`
            )
          }
          onStartContainer={(id, name) =>
            hub.runAction(
              `palette:start:${id}`,
              () => hubApi.startContainer(id),
              `Started ${name}`
            )
          }
          onOpenTerminal={(id, name) => void hub.openTerminal(id, name)}
          onOpenInspect={(id) => void hub.openInspect(id)}
          onOpenStats={(id) => setStatsContainerId(id)}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {pruneOpen && (
        <PruneModal
          t={t}
          busy={pruneBusy}
          result={pruneResult}
          onConfirm={(includeVolumes) => void handleConfirmPrune(includeVolumes)}
          onClose={closePruneModal}
        />
      )}

      {shutdownConfirmOpen && (
        <div className="modal-backdrop" onClick={() => setShutdownConfirmOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <PowerIcon size={15} />
                <h2 className="modal-title">{t.shutdownEngineConfirmTitle}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShutdownConfirmOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <p className="secondary" style={{ margin: 0, lineHeight: 1.55 }}>
                {t.shutdownEngineConfirmMsg}
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setShutdownConfirmOpen(false)}
              >
                {t.cancel}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleConfirmShutdown()}
              >
                <PowerIcon size={13} />
                {t.shutdownConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {updateModalOpen && (
        <div className="modal-backdrop" onClick={() => setUpdateModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <DownloadIcon size={15} />
                <h2 className="modal-title">{t.updateModalTitle}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setUpdateModalOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span className="tag mono">v{hub.updateStatus.currentVersion || "1.3.2"}</span>
                {hub.updateStatus.availableVersion && (
                  <>
                    <span className="muted">→</span>
                    <span className="tag running mono">v{hub.updateStatus.availableVersion}</span>
                    {hub.updateStatus.prerelease && (
                      <span className="tag partial">{t.updatePrerelease}</span>
                    )}
                  </>
                )}
              </div>

              <p className="secondary" style={{ margin: 0, lineHeight: 1.5 }}>
                {hub.updateStatus.state === "checking" && t.checkingUpdates}
                {hub.updateStatus.state === "up-to-date" && t.updateUpToDate}
                {hub.updateStatus.state === "idle" && t.updateUpToDate}
                {hub.updateStatus.state === "available" && t.updateAvailable}
                {(hub.updateStatus.state === "downloading" ||
                  hub.updateStatus.state === "verifying" ||
                  hub.updateStatus.state === "installing") &&
                  t.updateDownloading}
                {hub.updateStatus.state === "ready" && t.updateReady}
                {hub.updateStatus.state === "error" && (hub.updateStatus.error || "Update failed")}
              </p>

              {(hub.updateStatus.state === "downloading" ||
                hub.updateStatus.state === "verifying" ||
                hub.updateStatus.state === "installing") && (
                <div className="update-progress">
                  <div className="update-progress-track">
                    <div
                      className={`update-progress-fill ${
                        hub.updateStatus.state !== "downloading" || !hub.updateStatus.total ? "indeterminate" : ""
                      }`}
                      style={{
                        width: `${
                          hub.updateStatus.state === "downloading" && hub.updateStatus.total
                            ? hub.updateStatus.progress ?? 0
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                  <div className="update-progress-meta mono">
                    <span>{t.updateProgressLabel}</span>
                    <span>
                      {hub.updateStatus.total
                        ? `${hub.updateStatus.progress ?? 0}% · ${formatBytes(hub.updateStatus.downloaded ?? 0)} / ${formatBytes(hub.updateStatus.total)}`
                        : "…"}
                    </span>
                  </div>
                </div>
              )}

              {hub.updateStatus.releaseNotes && (
                <div className="update-notes-box">
                  <div className="muted" style={{ fontSize: "11px", marginBottom: "6px" }}>
                    {t.releaseNotes}
                  </div>
                  <Markdown
                    source={hub.updateStatus.releaseNotes}
                    onOpenUrl={(url) => void hub.openPortUrl(url)}
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setUpdateModalOpen(false)}
              >
                {t.cancel}
              </button>

              {(hub.updateStatus.state === "idle" ||
                hub.updateStatus.state === "up-to-date" ||
                hub.updateStatus.state === "error") && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void hub.checkForUpdates()}
                >
                  <RefreshIcon size={13} />
                  {hub.updateStatus.state === "error" ? t.retry : t.checkForUpdates}
                </button>
              )}

              {hub.updateStatus.state === "available" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void hub.downloadUpdate()}
                >
                  <DownloadIcon size={13} />
                  {t.downloadUpdate}
                </button>
              )}

              {hub.updateStatus.state === "ready" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void hub.installUpdateAndRestart()}
                >
                  <RefreshIcon size={13} />
                  {t.installAndRestart}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {statsContainerId &&
        (() => {
          const c = hub.containers.find((x) => x.id === statsContainerId);
          if (!c) return null;
          return (
            <ContainerStatsModal
              t={t}
              name={c.name || c.shortId}
              shortId={c.shortId}
              image={c.image}
              isRunning={c.state === "running"}
              live={findHistory(hub.statsHistory, c)}
              long={findHistory(hub.longHistory, c)}
              onClose={() => setStatsContainerId(null)}
            />
          );
        })()}

      {hub.toast && <div className="toast">{hub.toast}</div>}
    </div>
  );
}

export default App;
