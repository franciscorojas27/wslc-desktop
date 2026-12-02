import { useEffect, useId, useRef, useState } from "react";

export interface ChartSeries {
  label: string;
  color: string;
  values: number[];
}

interface LineChartProps {
  series: ChartSeries[];
  times: number[];
  height?: number;
  format: (v: number) => string;
  yMax?: number;
  emptyLabel?: string;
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

function buildPath(values: number[], n: number, w: number, h: number, max: number): string {
  if (values.length === 0) return "";
  const offset = n - values.length;
  const step = n > 1 ? w / (n - 1) : w;
  let d = "";
  values.forEach((v, i) => {
    const x = (i + offset) * step;
    const y = h - (Math.min(v, max) / max) * h;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return d;
}

export function LineChart({
  series,
  times,
  height = 180,
  format,
  yMax,
  emptyLabel = "—",
}: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const uid = useId().replace(/:/g, "");
  const padL = 56;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const w = Math.max(0, width - padL - padR);
  const h = height - padT - padB;
  const n = times.length;
  const dataMax = Math.max(0, ...series.flatMap((s) => s.values));
  const max = yMax ?? niceMax(dataMax * 1.15);
  const step = n > 1 ? w / (n - 1) : w;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - padL;
    const idx = Math.round(x / (step || 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  };

  const fmtTime = (t: number) =>
    new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="chart-wrap" ref={ref} style={{ height }}>
      {n < 2 ? (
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
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              {series.map((s, i) => (
                <linearGradient key={i} id={`g-${uid}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
              <filter id={`glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g transform={`translate(${padL},${padT})`}>
              {ticks.map((tk) => (
                <g key={tk}>
                  <line
                    x1={0}
                    x2={w}
                    y1={h - tk * h}
                    y2={h - tk * h}
                    className="chart-grid"
                  />
                  <text x={-8} y={h - tk * h + 3} className="chart-axis" textAnchor="end">
                    {format(max * tk)}
                  </text>
                </g>
              ))}
              <text x={0} y={h + 15} className="chart-axis">
                {fmtTime(times[0])}
              </text>
              <text x={w} y={h + 15} className="chart-axis" textAnchor="end">
                {fmtTime(times[n - 1])}
              </text>
              {series.map((s, i) => {
                const line = buildPath(s.values, n, w, h, max);
                if (!line) return null;
                const startX = (n - s.values.length) * step;
                const area = `${line}L${w},${h}L${startX},${h}Z`;
                return (
                  <g key={i}>
                    <path d={area} fill={`url(#g-${uid}-${i})`} />
                    <path
                      d={line}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={1.8}
                      strokeLinejoin="round"
                      filter={`url(#glow-${uid})`}
                    />
                    {s.values.length > 0 && (
                      <circle
                        cx={w}
                        cy={h - (Math.min(s.values[s.values.length - 1], max) / max) * h}
                        r={3}
                        fill={s.color}
                        className="chart-head"
                      />
                    )}
                  </g>
                );
              })}
              {hover !== null && (
                <g>
                  <line x1={hover * step} x2={hover * step} y1={0} y2={h} className="chart-cursor" />
                  {series.map((s, i) => {
                    const vi = hover - (n - s.values.length);
                    if (vi < 0) return null;
                    const v = s.values[vi];
                    return (
                      <circle
                        key={i}
                        cx={hover * step}
                        cy={h - (Math.min(v, max) / max) * h}
                        r={3.5}
                        fill="var(--bg-canvas)"
                        stroke={s.color}
                        strokeWidth={2}
                      />
                    );
                  })}
                </g>
              )}
            </g>
          </svg>
        )
      )}
      {hover !== null && n >= 2 && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(padL + hover * step + 12, Math.max(0, width - 170)),
            top: 8,
          }}
        >
          <div className="chart-tooltip-time">{fmtTime(times[hover])}</div>
          {series.map((s, i) => {
            const vi = hover - (n - s.values.length);
            if (vi < 0) return null;
            return (
              <div key={i} className="chart-tooltip-row">
                <span className="chart-swatch" style={{ background: s.color }} />
                <span className="chart-tooltip-label">{s.label}</span>
                <strong>{format(s.values[vi])}</strong>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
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
  const line = buildPath(values, values.length, width, height - 2, m);
  return (
    <svg width={width} height={height} className="sparkline">
      <defs>
        <linearGradient id={`sp-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.4} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line}L${width},${height}L0,${height}Z`} fill={`url(#sp-${uid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} />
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
  const stroke = 9;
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
          style={{ filter: `drop-shadow(0 0 6px ${tone})` }}
        />
      </svg>
      <div className="ring-center">
        <strong>{label}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
