import type { ContainerStats } from "../types/models";

export const HISTORY_LIMIT = 120;

export interface StatsSample {
  t: number;
  cpu: number;
  mem: number;
  memLimit: number;
  memPerc: number;
  netRx: number;
  netTx: number;
  blkR: number;
  blkW: number;
  rxRate: number;
  txRate: number;
  readRate: number;
  writeRate: number;
  pids: number;
}

export interface TotalSample {
  t: number;
  cpu: number;
  mem: number;
  memLimit: number;
  rxRate: number;
  txRate: number;
  readRate: number;
  writeRate: number;
  pids: number;
  running: number;
}

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  k: 1e3,
  mb: 1e6,
  m: 1e6,
  gb: 1e9,
  g: 1e9,
  tb: 1e12,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
};

export function parseSize(raw: string): number {
  const m = (raw || "").trim().match(/^([\d.]+)\s*([a-zA-Z]*)$/);
  if (!m) return 0;
  const val = Number(m[1]);
  if (Number.isNaN(val)) return 0;
  return val * (UNITS[m[2].toLowerCase()] ?? 1);
}

function parsePair(raw: string): [number, number] {
  const [a, b] = (raw || "").split("/");
  return [parseSize(a || ""), parseSize(b || "")];
}

function parsePerc(raw: string): number {
  const v = Number((raw || "").replace("%", "").trim());
  return Number.isNaN(v) ? 0 : v;
}

export function statKey(s: ContainerStats): string {
  return s.id || s.name || s.shortId;
}

export function findHistory(
  history: Record<string, StatsSample[]>,
  c: { id: string; shortId: string; name: string }
): StatsSample[] {
  const direct = history[c.id] || history[c.shortId] || history[c.name];
  if (direct) return direct;
  for (const key of Object.keys(history)) {
    if ((c.id && c.id.startsWith(key)) || (c.shortId && key.startsWith(c.shortId))) {
      return history[key];
    }
  }
  return [];
}

export function toSample(s: ContainerStats, t: number, prev?: StatsSample): StatsSample {
  const [mem, memLimit] = parsePair(s.memUsage);
  const [netRx, netTx] = parsePair(s.netIO);
  const [blkR, blkW] = parsePair(s.blockIO);
  const dt = prev ? (t - prev.t) / 1000 : 0;
  const rate = (cur: number, old: number | undefined) =>
    dt > 0 && old !== undefined ? Math.max(0, (cur - old) / dt) : 0;
  return {
    t,
    cpu: parsePerc(s.cpuPerc),
    mem,
    memLimit,
    memPerc: parsePerc(s.memPerc),
    netRx,
    netTx,
    blkR,
    blkW,
    rxRate: rate(netRx, prev?.netRx),
    txRate: rate(netTx, prev?.netTx),
    readRate: rate(blkR, prev?.blkR),
    writeRate: rate(blkW, prev?.blkW),
    pids: s.pids || 0,
  };
}

export function formatBytes(v: number, digits = 1): string {
  if (!Number.isFinite(v) || v <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = v;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function formatRate(v: number): string {
  return `${formatBytes(v)}/s`;
}

export function formatPerc(v: number): string {
  return `${v.toFixed(v >= 100 ? 0 : 1)}%`;
}

export function seriesStats(values: number[]): { peak: number; avg: number } {
  if (values.length === 0) return { peak: 0, avg: 0 };
  let peak = 0;
  let sum = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    sum += v;
  }
  return { peak, avg: sum / values.length };
}

export const SERIES_COLORS = [
  "#3291ff",
  "#50e3c2",
  "#a78bfa",
  "#f5a623",
  "#ff4d8d",
  "#3ecf8e",
  "#38bdf8",
  "#fb7185",
];

export type RangeKey = "1m" | "5m" | "1h" | "24h";
export const RANGES: RangeKey[] = ["1m", "5m", "1h", "24h"];
export const RANGE_MS: Record<RangeKey, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "1h": 3_600_000,
  "24h": 86_400_000,
};

/** Short ranges read the live (3s) buffer, long ranges read the per-minute history. */
export function pickRange<T extends { t: number }>(
  live: T[],
  long: T[],
  range: RangeKey,
  now: number
): T[] {
  const src = range === "1m" || range === "5m" ? live : long;
  const from = now - RANGE_MS[range];
  return src.filter((s) => s.t >= from);
}
