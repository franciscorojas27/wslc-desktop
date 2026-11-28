import { FormEvent, useEffect, useState } from "react";
import type { Translations } from "../i18n/translations";
import type { AppSettings } from "../types/models";

interface SettingsViewProps {
  settings: AppSettings;
  t: Translations;
  onSave: (next: AppSettings, msg: string) => void;
}

export function SettingsView({ settings, t, onSave }: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings>(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(form, t.settingsSaved);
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
                <option value={2000}>2 seconds</option>
                <option value={3000}>3 seconds</option>
                <option value={5000}>5 seconds</option>
                <option value={10000}>10 seconds</option>
              </select>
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
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsPaths}</h2>
          <div className="settings-grid">
            <div className="field-group">
              <label className="field-label">{t.settingsWslcPath}</label>
              <input
                className="field-input mono"
                placeholder={t.settingsPathPlaceholder}
                value={form.wslcPath}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, wslcPath: e.target.value }))
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label">{t.settingsComposePath}</label>
              <input
                className="field-input mono"
                placeholder={t.settingsPathPlaceholder}
                value={form.composePath}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, composePath: e.target.value }))
                }
              />
            </div>
          </div>
        </section>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn-primary">
            {t.settingsSave}
          </button>
        </div>
      </form>
    </div>
  );
}
