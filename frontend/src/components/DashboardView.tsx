import { useState } from "react";
import type { Translations } from "../i18n/translations";
import type { Container } from "../types/models";
import { saveOrDownload, totalSamplesToCSV } from "../utils/exportData";
import {
  findHistory,
  formatBytes,
  formatPerc,
  formatRate,
  pickRange,
  RANGE_MS,
  SERIES_COLORS,
  type StatsSample,
  type TotalSample,
} from "../utils/statsHistory";
import {
  computeHealth,
  usePausable,
  useFavorites,
  useRangeState,
  type HealthKind,
} from "../utils/useDashboard";
import { LineChart, RangeBar, RingGauge, Sparkline, toSeries } from "./Charts";
import { ChartCard } from "./ContainerStatsModal";
import { CompareContainersModal } from "./CompareContainersModal";
import { DownloadIcon, LayersIcon, SearchIcon } from "./Icons";

type SortKey = "cpu" | "mem" | "net";

interface DashboardViewProps {
  t: Translations;
  containers: Container[];
  statsHistory: Record<string, StatsSample[]>;
  totalHistory: TotalSample[];
  longHistory: Record<string, StatsSample[]>;
  totalLong: TotalSample[];
  engineSleeping: boolean;
  onWakeEngine: () => void;
  onOpenStats: (id: string) => void;
  onOpenLogs: (id: string, name: string) => void;
}

interface Row {
  c: Container;
  hist: StatsSample[];
  last?: StatsSample;
  color: string;
  fav: boolean;
}

const sortValue = (r: Row, key: SortKey) =>
  key === "cpu"
    ? r.last?.cpu ?? 0
    : key === "mem"
    ? r.last?.mem ?? 0
    : (r.last?.rxRate ?? 0) + (r.last?.txRate ?? 0);

export function DashboardView({
  t,
  containers,
  statsHistory,
  totalHistory,
  longHistory,
  totalLong,
  engineSleeping,
  onWakeEngine,
  onOpenStats,
  onOpenLogs,
}: DashboardViewProps) {
  const { range, setRange, paused, togglePause } = useRangeState("5m");
  const { favs, toggle } = useFavorites();
  const [sort, setSort] = useState<SortKey>("cpu");
  const [query, setQuery] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);

  const running = containers.filter((c) => c.state === "running");
  const health = computeHealth(containers);

  const q = query.trim().toLowerCase();
  const rows: Row[] = running
    .filter((c) => !q || `${c.name} ${c.image} ${c.shortId}`.toLowerCase().includes(q))
    .map((c) => {
      const hist = findHistory(statsHistory, c);
      return { c, hist, last: hist[hist.length - 1], color: "", fav: favs.includes(c.name) };
    })
    .sort((a, b) => Number(b.fav) - Number(a.fav) || sortValue(b, sort) - sortValue(a, sort));
  rows.forEach((r, i) => (r.color = SERIES_COLORS[i % SERIES_COLORS.length]));

  const now = Date.now();
  const top = rows.slice(0, 6);
  const view = usePausable(
    {
      now,
      total: pickRange(totalHistory, totalLong, range, now),
      per: Object.fromEntries(
        top.map((r) => [
          r.c.id,
          pickRange(r.hist, findHistory(longHistory, r.c), range, now),
        ])
      ) as Record<string, StatsSample[]>,
    },
    paused
  );
  const from = view.now - RANGE_MS[range];
  const to = view.now;

  const last = totalHistory[totalHistory.length - 1];
  const memHostPerc = last && last.memLimit > 0 ? (last.mem / last.memLimit) * 100 : 0;
  const memTotal = rows.reduce((acc, r) => acc + (r.last?.mem ?? 0), 0);
  const empty = t.rangeNoData;

  const kindLabel: Record<HealthKind, string> = {
    restarting: t.healthRestarting,
    unhealthy: t.healthUnhealthy,
    crashed: t.healthCrashed,
    paused: t.healthPaused,
  };

  return (
    <div className="dashboard">
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title dash-title">{t.navDashboard}</h1>
          <p className="view-subtitle">{t.dashSubtitle}</p>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          {running.length >= 2 && (
            <button type="button" className="btn" onClick={() => setCompareOpen(true)}>
              <LayersIcon size={13} />
              {t.compareContainers}
            </button>
          )}
          {running.length > 0 && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void saveOrDownload(
                    `dashboard-metrics-${range}.csv`,
                    totalSamplesToCSV(view.total),
                    "text/csv;charset=utf-8"
                  )
                }
              >
                <DownloadIcon size={13} />
                {t.exportCsv}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void saveOrDownload(
                    `dashboard-metrics-${range}.json`,
                    JSON.stringify({ range, total: view.total }, null, 2),
                    "application/json;charset=utf-8"
                  )
                }
              >
                <DownloadIcon size={13} />
                {t.exportJson}
              </button>
            </>
          )}
          {engineSleeping && (
            <button type="button" className="btn btn-primary" onClick={onWakeEngine}>
              {t.wake}
            </button>
          )}
        </div>
      </div>

      <div className={`health-card ${health.problems.length > 0 ? "has-issues" : "all-good"}`}>
        <div className="health-summary">
          <span className="health-icon" aria-hidden="true" />
          <div className="health-text">
            <strong>{t.healthTitle}</strong>
            <span>
              {health.problems.length === 0
                ? t.healthAllGood
                : `${health.problems.length} ${t.healthTitle.toLowerCase()}`}
              {" · "}
              {health.running} {t.running} · {health.stopped} {t.healthStopped}
            </span>
          </div>
        </div>
        {health.problems.length > 0 && (
          <div className="health-chips">
            {health.problems.map((p) => (
              <button
                key={p.container.id}
                type="button"
                className={`health-chip kind-${p.kind}`}
                title={t.statsOpen}
                onClick={() =>
                  onOpenLogs(p.container.id, p.container.name || p.container.shortId)
                }
              >
                <span className="health-chip-dot" />
                <span className="ellipsis">{p.container.name || p.container.shortId}</span>
                <em>{kindLabel[p.kind]}</em>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="dash-kpis">
        <div className="dash-kpi accent-green">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">
              <span className="dash-kpi-dot" />
              {t.dashCpuTotal}
            </span>
            <Sparkline values={totalHistory.map((s) => s.cpu)} color="#3ecf8e" width={72} height={22} />
          </div>
          <strong className="mono">{formatPerc(last?.cpu ?? 0)}</strong>
          <span className="dash-kpi-sub">
            {running.length} {t.running} · {containers.length} {t.total}
          </span>
        </div>
        <div className="dash-kpi accent-blue">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">
              <span className="dash-kpi-dot" />
              {t.dashMemTotal}
            </span>
            <Sparkline values={totalHistory.map((s) => s.mem)} color="#3291ff" width={72} height={22} />
          </div>
          <strong className="mono">{formatBytes(last?.mem ?? 0)}</strong>
          <span className="dash-kpi-sub">
            {formatPerc(memHostPerc)} {t.dashHost} · {formatBytes(last?.memLimit ?? 0)}
          </span>
        </div>
        <div className="dash-kpi accent-cyan">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">
              <span className="dash-kpi-dot" />
              {t.dashNetRate}
            </span>
            <Sparkline values={totalHistory.map((s) => s.rxRate + s.txRate)} color="#50e3c2" width={72} height={22} />
          </div>
          <strong className="mono">↓ {formatRate(last?.rxRate ?? 0)}</strong>
          <span className="dash-kpi-sub mono">↑ {formatRate(last?.txRate ?? 0)}</span>
        </div>
        <div className="dash-kpi accent-amber">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">
              <span className="dash-kpi-dot" />
              {t.dashDiskRate}
            </span>
            <Sparkline values={totalHistory.map((s) => s.readRate + s.writeRate)} color="#f5a623" width={72} height={22} />
          </div>
          <strong className="mono">R {formatRate(last?.readRate ?? 0)}</strong>
          <span className="dash-kpi-sub mono">W {formatRate(last?.writeRate ?? 0)}</span>
        </div>
        <div className="dash-kpi accent-pink">
          <div className="dash-kpi-head">
            <span className="dash-kpi-label">
              <span className="dash-kpi-dot" />
              {t.dashPids}
            </span>
            <Sparkline values={totalHistory.map((s) => s.pids)} color="#a78bfa" width={72} height={22} />
          </div>
          <strong className="mono">{last?.pids ?? 0}</strong>
          <span className="dash-kpi-sub">PIDs</span>
        </div>
      </div>

      {running.length === 0 ? (
        <div className="dash-empty">{t.dashNoRunning}</div>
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
              <div className="dash-search">
                <SearchIcon size={12} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.dashFilter}
                />
              </div>
              <label className="dash-sort">
                <span>{t.dashSortBy}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  <option value="cpu">{t.dashSortCpu}</option>
                  <option value="mem">{t.dashSortMem}</option>
                  <option value="net">{t.dashSortNet}</option>
                </select>
              </label>
            </div>
          </div>

          <div className="dash-grid-2">
            <ChartCard title={t.dashCpuHistory} value={formatPerc(last?.cpu ?? 0)}>
              <LineChart
                from={from}
                to={to}
                series={top.map((r) =>
                  toSeries(r.c.name || r.c.shortId, r.color, view.per[r.c.id] ?? [], (s) => s.cpu)
                )}
                format={formatPerc}
                emptyLabel={empty}
              />
            </ChartCard>
            <ChartCard title={t.dashMemHistory} value={formatBytes(last?.mem ?? 0)}>
              <LineChart
                from={from}
                to={to}
                series={top.map((r) =>
                  toSeries(r.c.name || r.c.shortId, r.color, view.per[r.c.id] ?? [], (s) => s.mem)
                )}
                format={(v) => formatBytes(v, 0)}
                emptyLabel={empty}
              />
            </ChartCard>
            <ChartCard title={t.dashNetHistory}>
              <LineChart
                from={from}
                to={to}
                series={[
                  toSeries(t.statsRx, "#50e3c2", view.total, (s) => s.rxRate),
                  toSeries(t.statsTx, "#a78bfa", view.total, (s) => s.txRate),
                ]}
                format={formatRate}
                emptyLabel={empty}
              />
            </ChartCard>
            <ChartCard title={t.dashDiskHistory}>
              <LineChart
                from={from}
                to={to}
                series={[
                  toSeries(t.statsRead, "#f5a623", view.total, (s) => s.readRate),
                  toSeries(t.statsWrite, "#ff4d8d", view.total, (s) => s.writeRate),
                ]}
                format={formatRate}
                emptyLabel={empty}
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
                  <div key={r.c.id} className="top-row-wrap">
                    <button
                      type="button"
                      className={`pin-btn ${r.fav ? "on" : ""}`}
                      title={r.fav ? t.dashUnpin : t.dashPin}
                      onClick={() => toggle(r.c.name)}
                    >
                      {r.fav ? "★" : "☆"}
                    </button>
                    <button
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
                          }}
                        />
                      </span>
                      <span className="mono top-val">{formatPerc(r.last?.cpu ?? 0)}</span>
                      <span className="mono top-val muted">{formatBytes(r.last?.mem ?? 0)}</span>
                      <Sparkline values={r.hist.map((s) => s.cpu)} color={r.color} width={80} height={22} />
                    </button>
                  </div>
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
                  color="#3291ff"
                  size={116}
                />
                <div className="mem-share-bar">
                  {rows.map((r) => (
                    <span
                      key={r.c.id}
                      style={{ flexGrow: r.last?.mem ?? 0, background: r.color }}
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

      {compareOpen && (
        <CompareContainersModal
          t={t}
          containers={containers}
          statsHistory={statsHistory}
          longHistory={longHistory}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </div>
  );
}
