import { useEffect, useId, useRef, useState } from "react";
import type { RangeKey } from "../utils/statsHistory";
import { RANGES } from "../utils/statsHistory";

export interface ChartSeries {
  label: string;
  color: string;
  t: number[];
  v: number[];
}

interface LineChartProps {
  series: ChartSeries[];
  from: number;
  to: number;
  height?: number;
  format: (v: number) => string;
  yMax?: number;
  emptyLabel?: string;
}

export function toSeries<T extends { t: number }>(
  label: string,
  color: string,
  samples: T[],
  pick: (s: T) => number
): ChartSeries {
  return { label, color, t: samples.map((s) => s.t), v: samples.map(pick) };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setWidth(Math.floor(entries[0].contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * exp;
}

function nearestIndex(ts: number[], target: number): number {
  let lo = 0;
  let hi = ts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(ts[lo - 1] - target) <= Math.abs(ts[lo] - target)) return lo - 1;
  return lo;
}

export function LineChart({
  series,
  from,
  to,
  height = 180,
  format,
  yMax,
  emptyLabel = "—",
}: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hoverT, setHoverT] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");
  const padL = 54;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const w = Math.max(0, width - padL - padR);
  const h = height - padT - padB;
  const span = Math.max(1, to - from);
  const gapMs = Math.max(span / 40, 15_000);
  const hasData = series.some((s) => s.t.length >= 2);
  const dataMax = Math.max(0, ...series.flatMap((s) => s.v));
  const max = yMax ?? niceMax(dataMax * 1.15);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const xOf = (t: number) => ((t - from) / span) * w;
  const yOf = (v: number) => h - (Math.min(Math.max(v, 0), max) / max) * h;

  const fmtTime = (t: number) =>
    new Date(t).toLocaleTimeString(
      [],
      span > 3_600_000
        ? { hour: "2-digit", minute: "2-digit" }
        : { hour: "2-digit", minute: "2-digit", second: "2-digit" }
    );

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(w, e.clientX - rect.left - padL));
    setHoverT(from + (x / (w || 1)) * span);
  };

  const buildPath = (s: ChartSeries) => {
    let d = "";
    let prev = -Infinity;
    for (let i = 0; i < s.t.length; i++) {
      const t = s.t[i];
      if (t < from || t > to) continue;
      d += `${t - prev > gapMs ? "M" : "L"}${xOf(t).toFixed(1)},${yOf(s.v[i]).toFixed(1)}`;
      prev = t;
    }
    return d;
  };

  const tolerance = Math.max(span * 0.05, 6_000);
  const hoverRows =
    hoverT === null
      ? []
      : series
          .map((s) => {
            if (s.t.length === 0) return null;
            const idx = nearestIndex(s.t, hoverT);
            if (Math.abs(s.t[idx] - hoverT) > tolerance) return null;
            return { s, t: s.t[idx], v: s.v[idx] };
          })
          .filter((r): r is { s: ChartSeries; t: number; v: number } => r !== null);
  const snapT = hoverRows.length > 0 ? hoverRows[0].t : null;

  return (
    <div className="chart-wrap" ref={ref} style={{ height }}>
      {!hasData ? (
        <div className="chart-empty">
          <span className="live-dot" />
          {emptyLabel}
        </div>
      ) : (
        width > 0 && (
          <svg
            width={width}
            height={height}
            onMouseMove={onMove}
            onMouseLeave={() => setHoverT(null)}
          >
            <defs>
              {series.map((s, i) => (
                <linearGradient key={i} id={`g-${uid}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
              <clipPath id={`clip-${uid}`}>
                <rect x={-2} y={-4} width={w + 4} height={h + 8} />
              </clipPath>
            </defs>
            <g transform={`translate(${padL},${padT})`}>
              {ticks.map((tk) => (
                <g key={tk}>
                  <line x1={0} x2={w} y1={h - tk * h} y2={h - tk * h} className="chart-grid" />
                  <text x={-8} y={h - tk * h + 3} className="chart-axis" textAnchor="end">
                    {format(max * tk)}
                  </text>
                </g>
              ))}
              <text x={0} y={h + 16} className="chart-axis">
                {fmtTime(from)}
              </text>
              <text x={w / 2} y={h + 16} className="chart-axis" textAnchor="middle">
                {fmtTime(from + span / 2)}
              </text>
              <text x={w} y={h + 16} className="chart-axis" textAnchor="end">
                {fmtTime(to)}
              </text>
              <g clipPath={`url(#clip-${uid})`}>
                {series.map((s, i) => {
                  const line = buildPath(s);
                  if (!line) return null;
                  return (
                    <g key={i}>
                      {series.length <= 2 && (
                        <path
                          d={`${line}L${xOf(Math.min(to, s.t[s.t.length - 1])).toFixed(1)},${h}L${xOf(Math.max(from, s.t[0])).toFixed(1)},${h}Z`}
                          fill={`url(#g-${uid}-${i})`}
                          stroke="none"
                        />
                      )}
                      <path
                        d={line}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={1.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}
              </g>
              {snapT !== null && (
                <g>
                  <line x1={xOf(snapT)} x2={xOf(snapT)} y1={0} y2={h} className="chart-cursor" />
                  {hoverRows.map((r, i) => (
                    <circle
                      key={i}
                      cx={xOf(r.t)}
                      cy={yOf(r.v)}
                      r={3.5}
                      fill={r.s.color}
                      stroke="var(--v-surface, var(--bg-canvas))"
                      strokeWidth={2}
                    />
                  ))}
                </g>
              )}
            </g>
          </svg>
        )
      )}
      {snapT !== null && hoverRows.length > 0 && (
        <div
          className="chart-tooltip"
          style={{
            left:
              padL + xOf(snapT) + 180 > width
                ? Math.max(8, padL + xOf(snapT) - 178)
                : padL + xOf(snapT) + 12,
            top: 8,
          }}
        >
          <div className="chart-tooltip-time">{fmtTime(snapT)}</div>
          <div className="chart-tooltip-list">
            {hoverRows.map((r, i) => (
              <div key={i} className="chart-tooltip-row">
                <span className="chart-swatch" style={{ background: r.s.color }} />
                <span className="chart-tooltip-label">{r.s.label}</span>
                <strong>{format(r.v)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RangeBar({
  range,
  onRange,
  paused,
  onTogglePause,
  pauseLabel,
  resumeLabel,
  pausedLabel,
}: {
  range: RangeKey;
  onRange: (r: RangeKey) => void;
  paused: boolean;
  onTogglePause: () => void;
  pauseLabel: string;
  resumeLabel: string;
  pausedLabel: string;
}) {
  return (
    <div className="range-bar">
      <div className="range-seg">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            className={`range-seg-btn ${range === r ? "active" : ""}`}
            onClick={() => onRange(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`btn btn-sm range-pause ${paused ? "is-paused" : "is-live"}`}
        onClick={onTogglePause}
      >
        {paused ? (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            <path d="M3 2.2v7.6L10 6 3 2.2z" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            <rect x="2.5" y="2" width="2.5" height="8" rx="0.6" />
            <rect x="7" y="2" width="2.5" height="8" rx="0.6" />
          </svg>
        )}
        <span>{paused ? resumeLabel : pauseLabel}</span>
      </button>
      {paused && <span className="range-paused-tag">{pausedLabel}</span>}
    </div>
  );
}

function sparkPath(values: number[], w: number, h: number, max: number): string {
  const step = values.length > 1 ? w / (values.length - 1) : w;
  return values
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(h - (Math.min(v, max) / max) * h).toFixed(1)}`
    )
    .join("");
}

export function Sparkline({
  values,
  color,
  width = 90,
  height = 26,
  max,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
  max?: number;
}) {
  const uid = useId().replace(/:/g, "");
  if (values.length < 2) {
    return <svg width={width} height={height} />;
  }
  const m = max ?? Math.max(...values, 0.0001) * 1.1;
  const line = sparkPath(values, width, height - 2, m);
  return (
    <svg width={width} height={height} className="sparkline">
      <defs>
        <linearGradient id={`sp-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line}L${width},${height}L0,${height}Z`} fill={`url(#sp-${uid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RingGauge({
  value,
  label,
  sub,
  color,
  size = 112,
}: {
  value: number;
  label: string;
  sub?: string;
  color: string;
  size?: number;
}) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const tone = pct >= 85 ? "var(--red)" : pct >= 65 ? "var(--amber)" : color;
  return (
    <div className="ring-gauge" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-value"
        />
      </svg>
      <div className="ring-center">
        <strong>{label}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
