import { useEffect, useState } from "react";
import { hubApi } from "./api/hub";
import { CommandPaletteModal } from "./components/CommandPaletteModal";
import { ConsoleDock } from "./components/ConsoleDock";
import { ContainersView } from "./components/ContainersView";
import { CloseIcon, ConsoleIcon, PowerIcon } from "./components/Icons";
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
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  );
  const hub = useHub();
  const t = getTranslations(hub.settings.language);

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
      if (e.key === "Escape" && hub.inspectData) {
        hub.closeInspect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hub]);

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
                Dismiss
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
                  Dismiss
                </button>
              )}
            </div>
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
              onCopy={(text) => void hub.copyAddress(text)}
              onOpenUrl={(url) => void hub.openPortUrl(url)}
            />
          )}

          {activeTab === "stacks" && (
            <StacksView
              t={t}
              stacks={hub.stacks}
              statsByContainer={hub.statsByContainer}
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
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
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
              onSave={(next, msg) => void hub.updateSettings(next, msg)}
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
          <span className="mono muted" style={{ fontSize: "11px" }}>
            {hub.engineSleeping
              ? t.engineStopped
              : `${hub.summary.runningContainers} ${t.running} · ${hub.summary.stacksCount} stacks`}
          </span>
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

      {hub.toast && <div className="toast">{hub.toast}</div>}
    </div>
  );
}

export default App;
