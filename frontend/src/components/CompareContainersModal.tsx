import { useState } from "react";
import type { Translations } from "../i18n/translations";
import type { Container } from "../types/models";
import { saveOrDownload } from "../utils/exportData";
import {
  findHistory,
  formatBytes,
  formatPerc,
  formatRate,
  pickRange,
  RANGE_MS,
  SERIES_COLORS,
  seriesStats,
  type StatsSample,
} from "../utils/statsHistory";
import { usePausable, useRangeState } from "../utils/useDashboard";
import { LineChart, RangeBar, toSeries } from "./Charts";
import { ChartCard } from "./ContainerStatsModal";
import { CloseIcon, DownloadIcon } from "./Icons";

interface CompareContainersModalProps {
  t: Translations;
  containers: Container[];
  statsHistory: Record<string, StatsSample[]>;
  longHistory: Record<string, StatsSample[]>;
  onClose: () => void;
}

export function CompareContainersModal({
  t,
  containers,
  statsHistory,
  longHistory,
  onClose,
}: CompareContainersModalProps) {
  const running = containers.filter((c) => c.state === "running");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    running.slice(0, 2).map((c) => c.id)
  );
  const { range, setRange, paused, togglePause } = useRangeState("5m");

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const selected = running
    .filter((c) => selectedIds.includes(c.id))
    .map((c, idx) => ({
      c,
      color: SERIES_COLORS[idx % SERIES_COLORS.length],
      live: findHistory(statsHistory, c),
      long: findHistory(longHistory, c),
    }));

  const now = Date.now();
  const view = usePausable(
    {
      now,
      per: Object.fromEntries(
        selected.map((s) => [s.c.id, pickRange(s.live, s.long, range, now)])
      ) as Record<string, StatsSample[]>,
    },
    paused
  );
  const from = view.now - RANGE_MS[range];
  const to = view.now;
  const empty = t.rangeNoData;

  const handleExportJSON = async () => {
    const payload = selected.map((s) => ({
      name: s.c.name || s.c.shortId,
      id: s.c.shortId,
      range,
      samples: view.per[s.c.id] ?? [],
    }));
    await saveOrDownload(
      `compare-metrics-${range}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card stats-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{t.compareTitle}</h2>
            <div className="muted" style={{ fontSize: "11.5px" }}>
              {t.compareSubtitle}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body stats-modal-body">
          <div className="compare-picker">
            {running.map((c) => {
              const selIdx = selectedIds.indexOf(c.id);
              const active = selIdx >= 0;
              const color = active ? SERIES_COLORS[selIdx % SERIES_COLORS.length] : undefined;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`compare-chip ${active ? "active" : ""}`}
                  style={active ? { borderColor: color } : undefined}
                  onClick={() => toggleId(c.id)}
                >
                  <span
                    className="chart-swatch"
                    style={{ background: color ?? "var(--border-strong)" }}
                  />
                  <span>{c.name || c.shortId}</span>
                </button>
              );
            })}
          </div>

          <div className="dash-toolbar">
            <RangeBar
              range={range}
              onRange={setRange}
              paused={paused}
              onTogglePause={togglePause}
              pauseLabel={t.rangePause}
              resumeLabel={t.rangeResume}
              pausedLabel={t.rangeFrozen}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={selected.length === 0}
              onClick={() => void handleExportJSON()}
            >
              <DownloadIcon size={11} />
              {t.exportJson}
            </button>
          </div>

          {selected.length < 2 ? (
            <div className="dash-empty">{t.comparePickHint}</div>
          ) : (
            <>
              <div className="table-card">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.navContainers}</th>
                      <th>{t.statsCpu}</th>
                      <th>{t.statsCpu} {t.statsPeak}</th>
                      <th>{t.statsMemory}</th>
                      <th>{t.statsNetwork}</th>
                      <th>{t.statsDisk}</th>
                      <th>PIDs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.map((s) => {
                      const arr = view.per[s.c.id] ?? [];
                      const last = arr[arr.length - 1] ?? s.live[s.live.length - 1];
                      const cpuPeak = seriesStats(arr.map((x) => x.cpu)).peak;
                      return (
                        <tr key={s.c.id}>
                          <td>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                              <span className="chart-swatch" style={{ background: s.color }} />
                              <strong>{s.c.name || s.c.shortId}</strong>
                            </span>
                          </td>
                          <td className="mono">{formatPerc(last?.cpu ?? 0)}</td>
                          <td className="mono muted">{formatPerc(cpuPeak)}</td>
                          <td className="mono">{formatBytes(last?.mem ?? 0)}</td>
                          <td className="mono">
                            {formatRate((last?.rxRate ?? 0) + (last?.txRate ?? 0))}
                          </td>
                          <td className="mono">
                            {formatRate((last?.readRate ?? 0) + (last?.writeRate ?? 0))}
                          </td>
                          <td className="mono">{last?.pids ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="dash-grid-2">
                <ChartCard title={t.statsCpu}>
                  <LineChart
                    from={from}
                    to={to}
                    series={selected.map((s) =>
                      toSeries(s.c.name || s.c.shortId, s.color, view.per[s.c.id] ?? [], (x) => x.cpu)
                    )}
                    format={formatPerc}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard title={t.statsMemory}>
                  <LineChart
                    from={from}
                    to={to}
                    series={selected.map((s) =>
                      toSeries(s.c.name || s.c.shortId, s.color, view.per[s.c.id] ?? [], (x) => x.mem)
                    )}
                    format={(v) => formatBytes(v, 0)}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard title={t.statsNetwork}>
                  <LineChart
                    from={from}
                    to={to}
                    series={selected.map((s) =>
                      toSeries(
                        s.c.name || s.c.shortId,
                        s.color,
                        view.per[s.c.id] ?? [],
                        (x) => x.rxRate + x.txRate
                      )
                    )}
                    format={formatRate}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard title={t.statsDisk}>
                  <LineChart
                    from={from}
                    to={to}
                    series={selected.map((s) =>
                      toSeries(
                        s.c.name || s.c.shortId,
                        s.color,
                        view.per[s.c.id] ?? [],
                        (x) => x.readRate + x.writeRate
                      )
                    )}
                    format={formatRate}
                    emptyLabel={empty}
                  />
                </ChartCard>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
