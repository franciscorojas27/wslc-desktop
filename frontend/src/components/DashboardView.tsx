import { useMemo } from "react";
import type { Translations } from "../i18n/translations";
import type { Container } from "../types/models";
import {
  findHistory,
  formatBytes,
  formatPerc,
  formatRate,
  SERIES_COLORS,
  type StatsSample,
  type TotalSample,
} from "../utils/statsHistory";
import { LineChart, RingGauge, Sparkline } from "./Charts";
import { ChartCard } from "./ContainerStatsModal";

interface DashboardViewProps {
  t: Translations;
  containers: Container[];
  statsHistory: Record<string, StatsSample[]>;
  totalHistory: TotalSample[];
  engineSleeping: boolean;
  onWakeEngine: () => void;
  onOpenStats: (id: string) => void;
}

interface Row {
  c: Container;
  hist: StatsSample[];
  last?: StatsSample;
  color: string;
}

export function DashboardView({
  t,
  containers,
  statsHistory,
  totalHistory,
  engineSleeping,
  onWakeEngine,
  onOpenStats,
}: DashboardViewProps) {
  const running = containers.filter((c) => c.state === "running");

  const rows: Row[] = useMemo(() => {
    const list = running
      .map((c) => {
        const hist = findHistory(statsHistory, c);
        return { c, hist, last: hist[hist.length - 1], color: "" };
      })
      .sort((a, b) => (b.last?.cpu ?? 0) - (a.last?.cpu ?? 0) || (b.last?.mem ?? 0) - (a.last?.mem ?? 0));
    list.forEach((r, i) => (r.color = SERIES_COLORS[i % SERIES_COLORS.length]));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containers, statsHistory]);

  const times = totalHistory.map((s) => s.t);
  const last = totalHistory[totalHistory.length - 1];
  const memHostPerc = last && last.memLimit > 0 ? (last.mem / last.memLimit) * 100 : 0;
  const top = rows.slice(0, 6);
  const memTotal = rows.reduce((acc, r) => acc + (r.last?.mem ?? 0), 0);

  const alignSeries = (hist: StatsSample[], pick: (s: StatsSample) => number) => {
    const byT = new Map(hist.map((s) => [s.t, pick(s)]));
    const firstIdx = times.findIndex((tm) => byT.has(tm));
    if (firstIdx < 0) return [];
    return times.slice(firstIdx).map((tm) => byT.get(tm) ?? 0);
  };

  return (
    <div className="dashboard">
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title dash-title">
            {t.navDashboard}
            {!engineSleeping && running.length > 0 && <span className="live-badge">{t.dashLive}</span>}
          </h1>
          <p className="view-subtitle">{t.dashSubtitle}</p>
        </div>
        {engineSleeping && (
          <button type="button" className="btn btn-primary" onClick={onWakeEngine}>
            {t.wake}
          </button>
        )}
      </div>

      <div className="dash-kpis">
        <div className="dash-kpi accent-green">
          <div className="dash-kpi-head">
            <span>{t.dashCpuTotal}</span>
            <Sparkline values={totalHistory.map((s) => s.cpu)} color="#22c55e" />
          </div>
          <strong className="mono">{formatPerc(last?.cpu ?? 0)}</strong>
          <span className="dash-kpi-sub">
            {running.length} {t.running} · {containers.length} {t.total}
          </span>
        </div>
        <div className="dash-kpi accent-blue">
          <div className="dash-kpi-head">
            <span>{t.dashMemTotal}</span>
            <Sparkline values={totalHistory.map((s) => s.mem)} color="#3b82f6" />
          </div>
          <strong className="mono">{formatBytes(last?.mem ?? 0)}</strong>
          <span className="dash-kpi-sub">
            {formatPerc(memHostPerc)} {t.dashHost} · {formatBytes(last?.memLimit ?? 0)}
          </span>
        </div>
        <div className="dash-kpi accent-cyan">
          <div className="dash-kpi-head">
            <span>{t.dashNetRate}</span>
            <Sparkline values={totalHistory.map((s) => s.rxRate + s.txRate)} color="#06b6d4" />
          </div>
          <strong className="mono">↓ {formatRate(last?.rxRate ?? 0)}</strong>
          <span className="dash-kpi-sub mono">↑ {formatRate(last?.txRate ?? 0)}</span>
        </div>
        <div className="dash-kpi accent-amber">
          <div className="dash-kpi-head">
            <span>{t.dashDiskRate}</span>
            <Sparkline values={totalHistory.map((s) => s.readRate + s.writeRate)} color="#f59e0b" />
          </div>
          <strong className="mono">R {formatRate(last?.readRate ?? 0)}</strong>
          <span className="dash-kpi-sub mono">W {formatRate(last?.writeRate ?? 0)}</span>
        </div>
        <div className="dash-kpi accent-pink">
          <div className="dash-kpi-head">
            <span>{t.dashPids}</span>
            <Sparkline values={totalHistory.map((s) => s.pids)} color="#ec4899" />
          </div>
          <strong className="mono">{last?.pids ?? 0}</strong>
          <span className="dash-kpi-sub">PIDs</span>
        </div>
      </div>

      {running.length === 0 ? (
        <div className="dash-empty">{t.dashNoRunning}</div>
      ) : (
        <>
          <div className="dash-grid-2">
            <ChartCard title={t.dashCpuHistory} value={formatPerc(last?.cpu ?? 0)}>
              <LineChart
                times={times}
                series={top.map((r) => ({
                  label: r.c.name || r.c.shortId,
                  color: r.color,
                  values: alignSeries(r.hist, (s) => s.cpu),
                }))}
                format={formatPerc}
                emptyLabel={t.dashWaiting}
              />
            </ChartCard>
            <ChartCard title={t.dashMemHistory} value={formatBytes(last?.mem ?? 0)}>
              <LineChart
                times={times}
                series={top.map((r) => ({
                  label: r.c.name || r.c.shortId,
                  color: r.color,
                  values: alignSeries(r.hist, (s) => s.mem),
                }))}
                format={(v) => formatBytes(v, 0)}
                emptyLabel={t.dashWaiting}
              />
            </ChartCard>
            <ChartCard title={t.dashNetHistory}>
              <LineChart
                times={times}
                series={[
                  { label: t.statsRx, color: "#06b6d4", values: totalHistory.map((s) => s.rxRate) },
                  { label: t.statsTx, color: "#a855f7", values: totalHistory.map((s) => s.txRate) },
                ]}
                format={formatRate}
                emptyLabel={t.dashWaiting}
              />
            </ChartCard>
            <ChartCard title={t.dashDiskHistory}>
              <LineChart
                times={times}
                series={[
                  { label: t.statsRead, color: "#f59e0b", values: totalHistory.map((s) => s.readRate) },
                  { label: t.statsWrite, color: "#ef4444", values: totalHistory.map((s) => s.writeRate) },
                ]}
                format={formatRate}
                emptyLabel={t.dashWaiting}
              />
            </ChartCard>
          </div>

          <div className="dash-bottom">
            <div className="chart-card">
              <div className="chart-card-head">
                <span className="chart-card-title">{t.dashTopConsumers}</span>
              </div>
              <div className="top-list">
                {rows.map((r) => (
                  <button
                    key={r.c.id}
                    type="button"
                    className="top-row"
                    title={t.statsOpen}
                    onClick={() => onOpenStats(r.c.id)}
                  >
                    <span className="chart-swatch" style={{ background: r.color }} />
                    <span className="top-name ellipsis">{r.c.name || r.c.shortId}</span>
                    <span className="top-bar">
                      <span
                        className="top-bar-fill"
                        style={{
                          width: `${Math.min(100, r.last?.cpu ?? 0)}%`,
                          background: r.color,
                          boxShadow: `0 0 8px ${r.color}`,
                        }}
                      />
                    </span>
                    <span className="mono top-val">{formatPerc(r.last?.cpu ?? 0)}</span>
                    <span className="mono top-val muted">{formatBytes(r.last?.mem ?? 0)}</span>
                    <Sparkline values={r.hist.map((s) => s.cpu)} color={r.color} width={80} height={22} />
                  </button>
                ))}
              </div>
            </div>

            <div className="chart-card">
              <div className="chart-card-head">
                <span className="chart-card-title">{t.dashMemShare}</span>
                <span className="chart-card-value mono">{formatBytes(memTotal)}</span>
              </div>
              <div className="mem-share">
                <RingGauge
                  value={memHostPerc}
                  label={formatPerc(memHostPerc)}
                  sub={t.dashHost}
                  color="#3b82f6"
                  size={120}
                />
                <div className="mem-share-bar">
                  {rows.map((r) => (
                    <span
                      key={r.c.id}
                      style={{
                        flexGrow: r.last?.mem ?? 0,
                        background: r.color,
                      }}
                      title={`${r.c.name}: ${formatBytes(r.last?.mem ?? 0)}`}
                    />
                  ))}
                </div>
                <div className="mem-legend">
                  {rows.map((r) => (
                    <div key={r.c.id} className="mem-legend-row">
                      <span className="chart-swatch" style={{ background: r.color }} />
                      <span className="ellipsis">{r.c.name || r.c.shortId}</span>
                      <span className="mono muted">
                        {memTotal > 0 ? formatPerc(((r.last?.mem ?? 0) / memTotal) * 100) : "0%"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
