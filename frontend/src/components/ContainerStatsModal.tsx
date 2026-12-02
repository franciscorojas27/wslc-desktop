import { useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import { samplesToCSV, saveOrDownload } from "../utils/exportData";
import {
  formatBytes,
  formatPerc,
  formatRate,
  pickRange,
  RANGE_MS,
  seriesStats,
  type StatsSample,
} from "../utils/statsHistory";
import { usePausable, useRangeState } from "../utils/useDashboard";
import { LineChart, RangeBar, RingGauge, toSeries } from "./Charts";
import { CloseIcon, CopyIcon, DownloadIcon } from "./Icons";

interface ContainerStatsModalProps {
  t: Translations;
  name: string;
  shortId: string;
  image: string;
  isRunning: boolean;
  live: StatsSample[];
  long: StatsSample[];
  onClose: () => void;
}

export function ContainerStatsModal({
  t,
  name,
  shortId,
  image,
  isRunning,
  live,
  long,
  onClose,
}: ContainerStatsModalProps) {
  const { range, setRange, paused, togglePause } = useRangeState("5m");
  const [copied, setCopied] = useState(false);
  const now = Date.now();
  const view = usePausable({ now, data: pickRange(live, long, range, now) }, paused);
  const history = view.data;
  const from = view.now - RANGE_MS[range];
  const to = view.now;
  const safeName = (name || shortId || "container").replace(/[^a-zA-Z0-9._-]+/g, "-");

  const exportCSV = () =>
    void saveOrDownload(`${safeName}-metrics-${range}.csv`, samplesToCSV(history), "text/csv;charset=utf-8");
  const exportJSON = () =>
    void saveOrDownload(
      `${safeName}-metrics-${range}.json`,
      JSON.stringify({ container: name, id: shortId, range, samples: history }, null, 2),
      "application/json;charset=utf-8"
    );
  const copyJSON = async () => {
    try {
      await hubApi.copyText(JSON.stringify({ container: name, id: shortId, range, samples: history }, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      return;
    }
  };

  const last = live[live.length - 1];
  const cpu = history.map((s) => s.cpu);
  const mem = history.map((s) => s.mem);
  const cpuStats = seriesStats(cpu);
  const memStats = seriesStats(mem);
  const pidsMax = Math.max(4, ...history.map((s) => s.pids));
  const empty = t.rangeNoData;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card stats-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <span className={`status-dot ${isRunning ? "running pulse" : ""}`} />
            <div style={{ minWidth: 0 }}>
              <h2 className="modal-title">
                {name} <span className="muted" style={{ fontWeight: 400 }}>· {t.statsTitle}</span>
              </h2>
              <div className="mono muted ellipsis" style={{ fontSize: "11px" }}>
                {shortId} · {image}
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body stats-modal-body">
          {!isRunning && live.length === 0 && long.length === 0 ? (
            <div className="dash-empty">{t.statsNotRunning}</div>
          ) : (
            <>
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
                <div className="dash-toolbar-right">
                  <button type="button" className="btn btn-sm" onClick={() => void copyJSON()}>
                    <CopyIcon size={11} />
                    {copied ? t.copiedShort : t.copyMetrics}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={exportCSV}>
                    <DownloadIcon size={11} />
                    {t.exportCsv}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={exportJSON}>
                    <DownloadIcon size={11} />
                    {t.exportJson}
                  </button>
                </div>
              </div>
              <div className="stats-hero">
                <RingGauge
                  value={last?.cpu ?? 0}
                  label={formatPerc(last?.cpu ?? 0)}
                  sub={t.statsCpu}
                  color="#22c55e"
                />
                <RingGauge
                  value={last?.memPerc ?? 0}
                  label={formatPerc(last?.memPerc ?? 0)}
                  sub={t.statsMemory}
                  color="#3b82f6"
                />
                <div className="stats-kpis">
                  <Kpi label={`${t.statsCpu} ${t.statsPeak}`} value={formatPerc(cpuStats.peak)} />
                  <Kpi label={`${t.statsCpu} ${t.statsAvg}`} value={formatPerc(cpuStats.avg)} />
                  <Kpi label={t.statsMemory} value={formatBytes(last?.mem ?? 0)} />
                  <Kpi label={t.statsLimit} value={formatBytes(last?.memLimit ?? 0)} />
                  <Kpi label={`${t.statsMemory} ${t.statsPeak}`} value={formatBytes(memStats.peak)} />
                  <Kpi label={t.statsProcesses} value={String(last?.pids ?? 0)} />
                  <Kpi label={t.statsTotalRx} value={formatBytes(last?.netRx ?? 0)} />
                  <Kpi label={t.statsTotalTx} value={formatBytes(last?.netTx ?? 0)} />
                </div>
              </div>

              <div className="dash-grid-2">
                <ChartCard title={t.statsCpu} value={formatPerc(last?.cpu ?? 0)}>
                  <LineChart
                    from={from}
                    to={to}
                    series={[toSeries(t.statsCpu, "#22c55e", history, (s) => s.cpu)]}
                    format={formatPerc}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard title={t.statsMemory} value={formatBytes(last?.mem ?? 0)}>
                  <LineChart
                    from={from}
                    to={to}
                    series={[toSeries(t.statsMemory, "#3b82f6", history, (s) => s.mem)]}
                    format={(v) => formatBytes(v, 0)}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard
                  title={t.statsNetwork}
                  value={`↓ ${formatRate(last?.rxRate ?? 0)}  ↑ ${formatRate(last?.txRate ?? 0)}`}
                >
                  <LineChart
                    from={from}
                    to={to}
                    series={[
                      toSeries(t.statsRx, "#06b6d4", history, (s) => s.rxRate),
                      toSeries(t.statsTx, "#a855f7", history, (s) => s.txRate),
                    ]}
                    format={formatRate}
                    emptyLabel={empty}
                  />
                </ChartCard>
                <ChartCard
                  title={t.statsDisk}
                  value={`R ${formatRate(last?.readRate ?? 0)}  W ${formatRate(last?.writeRate ?? 0)}`}
                >
                  <LineChart
                    from={from}
                    to={to}
                    series={[
                      toSeries(t.statsRead, "#f59e0b", history, (s) => s.readRate),
                      toSeries(t.statsWrite, "#ef4444", history, (s) => s.writeRate),
                    ]}
                    format={formatRate}
                    emptyLabel={empty}
                  />
                </ChartCard>
              </div>
              <ChartCard title={t.statsProcesses} value={String(last?.pids ?? 0)}>
                <LineChart
                  height={120}
                  from={from}
                  to={to}
                  series={[toSeries("PIDs", "#ec4899", history, (s) => s.pids)]}
                  format={(v) => String(Math.round(v))}
                  yMax={Math.ceil(pidsMax * 1.25)}
                  emptyLabel={empty}
                />
              </ChartCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="stats-kpi">
      <span>{label}</span>
      <strong className="mono">{value}</strong>
    </div>
  );
}

export function ChartCard({
  title,
  value,
  children,
}: {
  title: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="chart-card">
      <div className="chart-card-head">
        <span className="chart-card-title">{title}</span>
        {value && <span className="chart-card-value mono">{value}</span>}
      </div>
      {children}
    </div>
  );
}
