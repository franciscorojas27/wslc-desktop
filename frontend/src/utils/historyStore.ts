import type { StatsSample, TotalSample } from "./statsHistory";

const KEY = "wslc.history.v1";
export const LONG_MS = 24 * 60 * 60 * 1000;

export const S_FIELDS = [
  "t",
  "cpu",
  "mem",
  "memLimit",
  "memPerc",
  "netRx",
  "netTx",
  "blkR",
  "blkW",
  "rxRate",
  "txRate",
  "readRate",
  "writeRate",
  "pids",
] as const satisfies readonly (keyof StatsSample)[];

export const T_FIELDS = [
  "t",
  "cpu",
  "mem",
  "memLimit",
  "rxRate",
  "txRate",
  "readRate",
  "writeRate",
  "pids",
  "running",
] as const satisfies readonly (keyof TotalSample)[];

export interface LongStore {
  containers: Record<string, StatsSample[]>;
  total: TotalSample[];
}

type Row = number[];

function encode<T>(arr: T[], fields: readonly (keyof T)[]): Row[] {
  return arr.map((s) =>
    fields.map((f) => {
      const v = s[f] as unknown as number;
      return f === "t" ? v : Math.round(v * 100) / 100;
    })
  );
}

function decode<T>(rows: Row[] | undefined, fields: readonly (keyof T)[]): T[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Array.isArray(r) && r.length === fields.length)
    .map((r) => {
      const o: Record<string, number> = {};
      fields.forEach((f, i) => {
        o[f as string] = Number(r[i]) || 0;
      });
      return o as unknown as T;
    });
}

export function emptyStore(): LongStore {
  return { containers: {}, total: [] };
}

export function loadLongStore(): LongStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as { v: number; c: Record<string, Row[]>; t: Row[] };
    if (parsed.v !== 1) return emptyStore();
    const store = emptyStore();
    for (const [id, rows] of Object.entries(parsed.c || {})) {
      const arr = decode<StatsSample>(rows, S_FIELDS);
      if (arr.length > 0) store.containers[id] = arr;
    }
    store.total = decode<TotalSample>(parsed.t, T_FIELDS);
    pruneStore(store, Date.now());
    return store;
  } catch {
    return emptyStore();
  }
}

export function pruneStore(store: LongStore, now: number) {
  const min = now - LONG_MS;
  for (const id of Object.keys(store.containers)) {
    const arr = store.containers[id];
    while (arr.length > 0 && arr[0].t < min) arr.shift();
    if (arr.length === 0) delete store.containers[id];
  }
  while (store.total.length > 0 && store.total[0].t < min) store.total.shift();
}

export function saveLongStore(store: LongStore) {
  try {
    pruneStore(store, Date.now());
    const c: Record<string, Row[]> = {};
    for (const [id, arr] of Object.entries(store.containers)) {
      c[id] = encode(arr, S_FIELDS);
    }
    localStorage.setItem(KEY, JSON.stringify({ v: 1, c, t: encode(store.total, T_FIELDS) }));
  } catch {
    // quota or storage disabled: history simply stays in memory
  }
}

export function clearLongStore(store: LongStore) {
  store.containers = {};
  store.total = [];
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Folds a live sample into the per-minute history (running average inside a minute bucket). */
export function foldInto<T extends { t: number }>(
  arr: T[],
  sample: T,
  counts: Map<string, number>,
  key: string,
  fields: readonly (keyof T)[]
) {
  const last = arr[arr.length - 1];
  const bucket = Math.floor(sample.t / 60_000);
  if (last && Math.floor(last.t / 60_000) === bucket) {
    const n = counts.get(key) ?? 1;
    const l = last as Record<string, number>;
    const s = sample as unknown as Record<string, number>;
    for (const f of fields) {
      if (f === "t") continue;
      l[f as string] = (l[f as string] * n + s[f as string]) / (n + 1);
    }
    counts.set(key, n + 1);
  } else {
    arr.push({ ...sample });
    counts.set(key, 1);
  }
  const min = sample.t - LONG_MS;
  while (arr.length > 0 && arr[0].t < min) arr.shift();
}
