import { FormEvent, useEffect, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { AppSettings, DiskUsageSummary, EnvironmentStatus, ThemeMode } from "../types/models";
import { FolderOpenIcon, MonitorIcon, MoonIcon, RefreshIcon, SparkleIcon, SunIcon } from "./Icons";

interface SettingsViewProps {
  settings: AppSettings;
  envStatus: EnvironmentStatus | null;
  diskUsage: DiskUsageSummary | null;
  resolvedTheme: "dark" | "light";
  systemPrefersDark: boolean;
  t: Translations;
  onSave: (next: AppSettings, msg?: string) => void;
  onRecheckEnv: () => void;
  onOpenPrune: () => void;
}

export function SettingsView({
  settings,
  envStatus,
  diskUsage,
  resolvedTheme,
  systemPrefersDark,
  t,
  onSave,
  onRecheckEnv,
  onOpenPrune,
}: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings>(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(form, t.settingsSaved);
  };

  const applyTheme = (theme: ThemeMode) => {
    const next = { ...form, theme };
    setForm(next);
    onSave(next);
  };

  const isSystemTheme = form.theme === "system";
  const isDarkActive = resolvedTheme === "dark";
  const systemToneLabel = systemPrefersDark ? t.themeDark : t.themeLight;

  const handleBrowseBinary = async (field: "wslcPath" | "composePath", title: string) => {
    try {
      const picked = await hubApi.pickBinaryFile(title);
      if (picked) {
        const next = { ...form, [field]: picked };
        setForm(next);
        onSave(next, t.settingsSaved);
        onRecheckEnv();
      }
    } catch {
      return;
    }
  };

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.settingsTitle}</h1>
          <p className="view-subtitle">{t.settingsSubtitle}</p>
        </div>
      </div>

      <form className="settings-layout" onSubmit={handleSubmit}>
        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsAppearance}</h2>
          <div className="settings-toggles">
            <div className="theme-switch-row">
              <div className="cell-stack">
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <MonitorIcon size={14} />
                  <span className="item-name">{t.settingsThemeSystem}</span>
                  <span className="tag">
                    {t.themeSystemActive} · {systemToneLabel}
                  </span>
                </div>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsThemeSystemDesc}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isSystemTheme}
                className={`switch-btn ${isSystemTheme ? "checked" : ""}`}
                onClick={() => applyTheme(isSystemTheme ? resolvedTheme : "system")}
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div className="theme-switch-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsThemeManual}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsThemeManualDesc}
                </span>
              </div>
              <div className="theme-switch-controls">
                <span
                  className={isDarkActive ? "muted" : ""}
                  style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px" }}
                >
                  <SunIcon size={13} />
                  {t.themeLight}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkActive}
                  className={`switch-btn ${isDarkActive ? "checked" : ""}`}
                  onClick={() => applyTheme(isDarkActive ? "light" : "dark")}
                >
                  <span className="switch-knob" />
                </button>
                <span
                  className={isDarkActive ? "" : "muted"}
                  style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px" }}
                >
                  <MoonIcon size={13} />
                  {t.themeDark}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsGeneral}</h2>
          <div className="settings-grid">
            <div className="field-group">
              <label className="field-label">{t.settingsLanguage}</label>
              <select
                className="field-input"
                value={form.language}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    language: e.target.value === "es" ? "es" : "en",
                  }))
                }
              >
                <option value="en">English (Default)</option>
                <option value="es">Español</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">{t.settingsRefreshInterval}</label>
              <select
                className="field-input"
                value={form.refreshIntervalMs}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    refreshIntervalMs: Number(e.target.value),
                  }))
                }
              >
                <option value={2000}>2 {t.secondsUnit}</option>
                <option value={3000}>3 {t.secondsUnit}</option>
                <option value={5000}>5 {t.secondsUnit}</option>
                <option value={10000}>10 {t.secondsUnit}</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">{t.settingsStartTab}</label>
              <select
                className="field-input"
                value={form.startTab}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, startTab: e.target.value as AppSettings["startTab"] }))
                }
              >
                <option value="dashboard">{t.navDashboard}</option>
                <option value="containers">{t.navContainers}</option>
                <option value="stacks">{t.navStacks}</option>
                <option value="images">{t.navImages}</option>
                <option value="volumes">{t.navVolumes}</option>
                <option value="networks">{t.navNetworks}</option>
                <option value="registry">{t.navRegistry}</option>
              </select>
              <span className="muted" style={{ fontSize: "11.5px" }}>{t.settingsStartTabDesc}</span>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsConsole}</h2>
          <div className="settings-grid">
            <div className="field-group">
              <label className="field-label">{t.settingsDefaultShell}</label>
              <select
                className="field-input"
                value={form.defaultShell}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultShell: e.target.value === "bash" ? "bash" : "sh",
                  }))
                }
              >
                <option value="sh">sh</option>
                <option value="bash">bash (fallback sh)</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">{t.settingsConsoleFontSize}</label>
              <select
                className="field-input"
                value={form.consoleFontSize}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    consoleFontSize: Number(e.target.value),
                  }))
                }
              >
                {[12, 13, 14, 15, 16].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} px
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsSystem}</h2>
          <div className="settings-toggles">
            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsCloseToTray}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsCloseToTrayDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.closeToTray}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, closeToTray: e.target.checked }))
                }
              />
            </label>

            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsStartOnLogin}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsStartOnLoginDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.startOnLogin}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, startOnLogin: e.target.checked }))
                }
              />
            </label>

            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsAutoUpdate}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsAutoUpdateDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.autoUpdate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, autoUpdate: e.target.checked }))
                }
              />
            </label>

            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsBetaChannel}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsBetaChannelDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.betaChannel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, betaChannel: e.target.checked }))
                }
              />
            </label>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsAlertsTitle}</h2>
          <div className="settings-toggles">
            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsAlertsEnabled}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsAlertsEnabledDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.alertsEnabled}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, alertsEnabled: e.target.checked }))
                }
              />
            </label>
          </div>
          <div className="settings-grid" style={{ marginTop: "10px", opacity: form.alertsEnabled ? 1 : 0.5 }}>
            <div className="field-group">
              <label className="field-label">{t.settingsAlertCpu}</label>
              <input
                className="field-input"
                type="number"
                min={10}
                max={100}
                disabled={!form.alertsEnabled}
                value={form.alertCpuPercent}
                onChange={(e) => setForm((prev) => ({ ...prev, alertCpuPercent: Number(e.target.value) }))}
              />
            </div>
            <div className="field-group">
              <label className="field-label">{t.settingsAlertMem}</label>
              <input
                className="field-input"
                type="number"
                min={10}
                max={100}
                disabled={!form.alertsEnabled}
                value={form.alertMemPercent}
                onChange={(e) => setForm((prev) => ({ ...prev, alertMemPercent: Number(e.target.value) }))}
              />
            </div>
            <div className="field-group">
              <label className="field-label">{t.settingsAlertSeconds}</label>
              <input
                className="field-input"
                type="number"
                min={5}
                max={600}
                disabled={!form.alertsEnabled}
                value={form.alertSeconds}
                onChange={(e) => setForm((prev) => ({ ...prev, alertSeconds: Number(e.target.value) }))}
              />
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsAutoRestartTitle}</h2>
          <div className="settings-toggles">
            <label className="toggle-row">
              <div className="cell-stack">
                <span className="item-name">{t.settingsAutoRestartEnabled}</span>
                <span className="muted" style={{ fontSize: "11.5px" }}>
                  {t.settingsAutoRestartDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={form.autoRestartEnabled}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, autoRestartEnabled: e.target.checked }))
                }
              />
            </label>
          </div>
          <div className="settings-grid" style={{ marginTop: "10px", opacity: form.autoRestartEnabled ? 1 : 0.5 }}>
            <div className="field-group">
              <label className="field-label">{t.settingsAutoRestartMax}</label>
              <input
                className="field-input"
                type="number"
                min={1}
                max={20}
                disabled={!form.autoRestartEnabled}
                value={form.autoRestartMaxAttempts}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, autoRestartMaxAttempts: Number(e.target.value) }))
                }
              />
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <h2 className="settings-section-title">{t.envDiagTitle}</h2>
            <button type="button" className="btn btn-sm" onClick={onRecheckEnv}>
              <RefreshIcon size={12} />
              {t.envRecheck}
            </button>
          </div>
          {envStatus && (
            <div className="settings-toggles">
              {[envStatus.wsl, envStatus.wslc, envStatus.compose].map((tool) => (
                <div key={tool.name} className="theme-switch-row">
                  <div className="cell-stack" style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className={`status-dot ${tool.available ? "running" : "error"}`} />
                      <span className="item-name mono">{tool.name}</span>
                      <span className={`tag ${tool.available ? "running" : ""}`}>
                        {tool.available ? t.envReady : t.envMissing}
                      </span>
                    </div>
                    <span className="mono muted ellipsis" style={{ fontSize: "11px" }}>
                      {tool.available ? `${tool.version} · ${tool.path}` : tool.error}
                    </span>
                  </div>
                  {tool.name === "wslc" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleBrowseBinary("wslcPath", "Select wslc.exe")}
                    >
                      <FolderOpenIcon size={12} />
                      {t.envBrowse}
                    </button>
                  )}
                  {tool.name === "wslc-compose" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleBrowseBinary("composePath", "Select wslc-compose.exe")}
                    >
                      <FolderOpenIcon size={12} />
                      {t.envBrowse}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="settings-grid">
            <div className="field-group">
              <label className="field-label">{t.settingsWslcPath}</label>
              <div style={{ display: "flex", gap: "6px" }}>
                <input
                  className="field-input mono"
                  placeholder={t.settingsPathPlaceholder}
                  value={form.wslcPath}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, wslcPath: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleBrowseBinary("wslcPath", "Select wslc.exe")}
                >
                  {t.envBrowse}
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.settingsComposePath}</label>
              <div style={{ display: "flex", gap: "6px" }}>
                <input
                  className="field-input mono"
                  placeholder={t.settingsPathPlaceholder}
                  value={form.composePath}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, composePath: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleBrowseBinary("composePath", "Select wslc-compose.exe")}
                >
                  {t.envBrowse}
                </button>
              </div>
            </div>
          </div>
        </section>

        {diskUsage && (
          <section className="settings-section">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <h2 className="settings-section-title">
                {t.diskUsageTitle} · {diskUsage.totalLabel}
              </h2>
              <button type="button" className="btn btn-sm btn-danger" onClick={onOpenPrune}>
                <SparkleIcon size={12} />
                {t.systemPrune}
              </button>
            </div>
            <div className="kv-grid">
              <span className="kv-key">{t.navImages}</span>
              <span className="kv-val mono">
                {diskUsage.images.totalCount} ({diskUsage.images.activeCount} active) · {diskUsage.images.sizeLabel}
              </span>
              <span className="kv-key">{t.navContainers}</span>
              <span className="kv-val mono">
                {diskUsage.containers.activeCount}/{diskUsage.containers.totalCount} {t.running}
              </span>
              <span className="kv-key">{t.navVolumes}</span>
              <span className="kv-val mono">
                {diskUsage.volumes.totalCount} · {diskUsage.volumes.sizeLabel}
              </span>
            </div>
          </section>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn-primary">
            {t.settingsSave}
          </button>
        </div>
      </form>
    </div>
  );
}
