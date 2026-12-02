import type { Translations } from "../i18n/translations";
import {
  formatBytes,
  formatPerc,
  formatRate,
  seriesStats,
  type StatsSample,
} from "../utils/statsHistory";
import { LineChart, RingGauge } from "./Charts";
import { CloseIcon } from "./Icons";

interface ContainerStatsModalProps {
  t: Translations;
  name: string;
  shortId: string;
  image: string;
  isRunning: boolean;
  history: StatsSample[];
  onClose: () => void;
}

export function ContainerStatsModal({
  t,
  name,
  shortId,
  image,
  isRunning,
  history,
  onClose,
}: ContainerStatsModalProps) {
  const last = history[history.length - 1];
  const times = history.map((s) => s.t);
  const cpu = history.map((s) => s.cpu);
  const mem = history.map((s) => s.mem);
  const cpuStats = seriesStats(cpu);
  const memStats = seriesStats(mem);
  const pidsMax = Math.max(4, ...history.map((s) => s.pids));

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
            {isRunning && <span className="live-badge">{t.dashLive}</span>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body stats-modal-body">
          {!isRunning && history.length === 0 ? (
            <div className="dash-empty">{t.statsNotRunning}</div>
          ) : (
            <>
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
                    times={times}
                    series={[{ label: t.statsCpu, color: "#22c55e", values: cpu }]}
                    format={formatPerc}
                    emptyLabel={t.dashWaiting}
                  />
                </ChartCard>
                <ChartCard title={t.statsMemory} value={formatBytes(last?.mem ?? 0)}>
                  <LineChart
                    times={times}
                    series={[{ label: t.statsMemory, color: "#3b82f6", values: mem }]}
                    format={(v) => formatBytes(v, 0)}
                    emptyLabel={t.dashWaiting}
                  />
                </ChartCard>
                <ChartCard
                  title={t.statsNetwork}
                  value={`↓ ${formatRate(last?.rxRate ?? 0)}  ↑ ${formatRate(last?.txRate ?? 0)}`}
                >
                  <LineChart
                    times={times}
                    series={[
                      { label: t.statsRx, color: "#06b6d4", values: history.map((s) => s.rxRate) },
                      { label: t.statsTx, color: "#a855f7", values: history.map((s) => s.txRate) },
                    ]}
                    format={(v) => formatRate(v)}
                    emptyLabel={t.dashWaiting}
                  />
                </ChartCard>
                <ChartCard
                  title={t.statsDisk}
                  value={`R ${formatRate(last?.readRate ?? 0)}  W ${formatRate(last?.writeRate ?? 0)}`}
                >
                  <LineChart
                    times={times}
                    series={[
                      { label: t.statsRead, color: "#f59e0b", values: history.map((s) => s.readRate) },
                      { label: t.statsWrite, color: "#ef4444", values: history.map((s) => s.writeRate) },
                    ]}
                    format={(v) => formatRate(v)}
                    emptyLabel={t.dashWaiting}
                  />
                </ChartCard>
              </div>
              <ChartCard title={t.statsProcesses} value={String(last?.pids ?? 0)}>
                <LineChart
                  height={120}
                  times={times}
                  series={[{ label: "PIDs", color: "#ec4899", values: history.map((s) => s.pids) }]}
                  format={(v) => String(Math.round(v))}
                  yMax={Math.ceil(pidsMax * 1.25)}
                  emptyLabel={t.dashWaiting}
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
