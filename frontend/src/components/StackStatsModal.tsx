import type { Translations } from "../i18n/translations";
import type { Stack } from "../types/models";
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
import { usePausable, useRangeState } from "../utils/useDashboard";
import { LineChart, RangeBar, toSeries } from "./Charts";
import { ChartCard, Kpi } from "./ContainerStatsModal";
import { CloseIcon, DownloadIcon } from "./Icons";

interface StackStatsModalProps {
  t: Translations;
  stack: Stack;
  statsHistory: Record<string, StatsSample[]>;
  longHistory: Record<string, StatsSample[]>;
  onClose: () => void;
}

function aggregateSeries(seriesList: StatsSample[][]): TotalSample[] {
  const buckets = new Map<number, TotalSample>();
  for (const arr of seriesList) {
    for (const s of arr) {
      // bucket to nearest 3s so concurrent container samples align
      const bt = Math.round(s.t / 3000) * 3000;
      const cur = buckets.get(bt) ?? {
        t: bt,
        cpu: 0,
        mem: 0,
        memLimit: 0,
        rxRate: 0,
        txRate: 0,
        readRate: 0,
        writeRate: 0,
        pids: 0,
        running: 0,
      };
      cur.cpu += s.cpu;
      cur.mem += s.mem;
      cur.memLimit = Math.max(cur.memLimit, s.memLimit);
      cur.rxRate += s.rxRate;
      cur.txRate += s.txRate;
      cur.readRate += s.readRate;
      cur.writeRate += s.writeRate;
      cur.pids += s.pids;
      cur.running += 1;
      buckets.set(bt, cur);
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.t - b.t);
}

export function StackStatsModal({
  t,
  stack,
  statsHistory,
  longHistory,
  onClose,
}: StackStatsModalProps) {
  const { range, setRange, paused, togglePause } = useRangeState("5m");

  const services = stack.services.map((svc, idx) => {
    const key = {
      id: svc.containerId,
      shortId: svc.containerId ? svc.containerId.slice(0, 12) : "",
      name: svc.containerName || svc.name,
    };
    return {
      svc,
      color: SERIES_COLORS[idx % SERIES_COLORS.length],
      live: findHistory(statsHistory, key),
      long: findHistory(longHistory, key),
    };
  });

  const now = Date.now();
  const view = usePausable(
    {
      now,
      per: services.map((s) => ({
        ...s,
        data: pickRange(s.live, s.long, range, now),
      })),
    },
    paused
  );
  const aggregated = aggregateSeries(view.per.map((p) => p.data));
  const last = aggregated[aggregated.length - 1];
  const from = view.now - RANGE_MS[range];
  const to = view.now;
  const empty = t.rangeNoData;
  const safeName = stack.name.replace(/[^a-zA-Z0-9._-]+/g, "-");

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card stats-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <span className={`status-dot ${stack.runningCount > 0 ? "running" : ""}`} />
            <div style={{ minWidth: 0 }}>
              <h2 className="modal-title">
                {stack.name}{" "}
                <span className="muted" style={{ fontWeight: 400 }}>
                  · {t.stackMetricsTitle}
                </span>
              </h2>
              <div className="mono muted" style={{ fontSize: "11px" }}>
                {stack.runningCount}/{stack.totalCount} {t.running} · {stack.projectName}
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body stats-modal-body">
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
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  void saveOrDownload(
                    `stack-${safeName}-${range}.csv`,
                    totalSamplesToCSV(aggregated),
                    "text/csv;charset=utf-8"
                  )
                }
              >
                <DownloadIcon size={11} />
                {t.exportCsv}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  void saveOrDownload(
                    `stack-${safeName}-${range}.json`,
                    JSON.stringify({ stack: stack.name, range, aggregated }, null, 2),
                    "application/json;charset=utf-8"
                  )
                }
              >
                <DownloadIcon size={11} />
                {t.exportJson}
              </button>
            </div>
          </div>

          <div className="stats-kpis">
            <Kpi label={t.dashCpuTotal} value={formatPerc(last?.cpu ?? 0)} />
            <Kpi label={t.dashMemTotal} value={formatBytes(last?.mem ?? 0)} />
            <Kpi label={t.dashNetRate} value={`↓ ${formatRate(last?.rxRate ?? 0)}`} />
            <Kpi label={t.statsTx} value={`↑ ${formatRate(last?.txRate ?? 0)}`} />
            <Kpi label={t.dashDiskRate} value={`R ${formatRate(last?.readRate ?? 0)}`} />
            <Kpi label={t.dashPids} value={String(last?.pids ?? 0)} />
          </div>

          <div className="dash-grid-2">
            <ChartCard title={`${t.statsCpu} (${t.stackByService})`} value={formatPerc(last?.cpu ?? 0)}>
              <LineChart
                from={from}
                to={to}
                series={view.per.map((p) =>
                  toSeries(p.svc.name, p.color, p.data, (s) => s.cpu)
                )}
                format={formatPerc}
                emptyLabel={empty}
              />
            </ChartCard>
            <ChartCard title={`${t.statsMemory} (${t.stackByService})`} value={formatBytes(last?.mem ?? 0)}>
              <LineChart
                from={from}
                to={to}
                series={view.per.map((p) =>
                  toSeries(p.svc.name, p.color, p.data, (s) => s.mem)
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
                  toSeries(t.statsRx, "#06b6d4", aggregated, (s) => s.rxRate),
                  toSeries(t.statsTx, "#a855f7", aggregated, (s) => s.txRate),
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
                  toSeries(t.statsRead, "#f59e0b", aggregated, (s) => s.readRate),
                  toSeries(t.statsWrite, "#ef4444", aggregated, (s) => s.writeRate),
                ]}
                format={formatRate}
                emptyLabel={empty}
              />
            </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
}
