import { useEffect, useState } from "react";
import { hubApi } from "./api/hub";
import { CommandPaletteModal } from "./components/CommandPaletteModal";
import { ConsoleDock } from "./components/ConsoleDock";
import { ContainersView } from "./components/ContainersView";
import { ConsoleIcon } from "./components/Icons";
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
  const hub = useHub();
  const t = getTranslations(hub.settings.language);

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

  const handleConfirmPrune = async () => {
    setPruneBusy(true);
    try {
      const res = await hubApi.pruneAll();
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

  return (
    <div className="app-shell">
      <Sidebar
        t={t}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenPalette={() => setPaletteOpen(true)}
        summary={hub.summary}
      />

      <main className="workspace">
        <div className="main-scroll">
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
              statsByContainer={hub.statsByContainer}
              loading={hub.loading}
              busyKey={hub.busyKey}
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
              images={hub.images}
              pullProgress={hub.pullProgress}
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
              onClearPull={() => hub.setPullProgress(null)}
              onRunAction={hub.runAction}
              onCopy={(text) => void hub.copyAddress(text)}
              onError={(msg) => hub.setErrorBanner(msg)}
            />
          )}

          {activeTab === "volumes" && (
            <VolumesView
              volumes={hub.volumes}
              busyKey={hub.busyKey}
              onRefresh={() => void hub.refreshAll()}
              onRunAction={hub.runAction}
              onCopy={(text) => void hub.copyAddress(text)}
            />
          )}

          {activeTab === "networks" && (
            <NetworksView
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
              t={t}
              onSave={(next, msg) => void hub.updateSettings(next, msg)}
            />
          )}
        </div>

        {hub.consoleOpen && (
          <ConsoleDock
            tabs={hub.consoleTabs}
            activeTabId={hub.activeConsoleTabId}
            logsBySession={hub.logsBySession}
            fontSize={hub.settings.consoleFontSize}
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
            {hub.summary.runningContainers} {t.running} · {hub.summary.stacksCount} stacks
          </span>
        </footer>
      </main>

      {hub.inspectData && (
        <InspectDrawer
          detail={hub.inspectData}
          stats={
            hub.statsByContainer[hub.inspectData.shortId] ||
            hub.statsByContainer[hub.inspectData.id] ||
            hub.statsByContainer[hub.inspectData.name]
          }
          onClose={hub.closeInspect}
          onCopy={(text) => void hub.copyAddress(text)}
          onOpenUrl={(url) => void hub.openPortUrl(url)}
        />
      )}

      {paletteOpen && (
        <CommandPaletteModal
          t={t}
          containers={hub.containers}
          images={hub.images}
          stacks={hub.stacks}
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
          onOpenTerminal={(id, name) => void hub.openTerminal(id, name)}
          onOpenInspect={(id) => void hub.openInspect(id)}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {pruneOpen && (
        <PruneModal
          busy={pruneBusy}
          result={pruneResult}
          onConfirm={() => void handleConfirmPrune()}
          onClose={closePruneModal}
        />
      )}

      {hub.toast && <div className="toast">{hub.toast}</div>}
    </div>
  );
}

export default App;
