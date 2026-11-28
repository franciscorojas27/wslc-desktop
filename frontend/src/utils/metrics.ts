import type { ContainerStats } from "../types/models";

function parseMemBytes(raw: string): number {
  const part = (raw || "").split("/")[0].trim();
  const match = part.match(/^([\d.]+)\s*([a-zA-Z]+)?$/);
  if (!match) {
    return 0;
  }
  const val = Number(match[1]);
  if (Number.isNaN(val)) {
    return 0;
  }
  const unit = (match[2] || "").toLowerCase();
  if (unit === "kb" || unit === "kib") {
    return val * 1024;
  }
  if (unit === "mb" || unit === "mib") {
    return val * 1024 * 1024;
  }
  if (unit === "gb" || unit === "gib") {
    return val * 1024 * 1024 * 1024;
  }
  return val;
}

export function aggregateGroupMetrics(
  containerKeys: string[],
  statsByContainer: Record<string, ContainerStats>
): { cpuLabel: string; memLabel: string } {
  let cpuSum = 0;
  let memBytes = 0;
  const seen = new Set<string>();

  for (const key of containerKeys) {
    const stat = statsByContainer[key];
    if (!stat || seen.has(stat.id || stat.name)) {
      continue;
    }
    seen.add(stat.id || stat.name);
    const cpuVal = Number((stat.cpuPerc || "").replace("%", "").trim());
    if (!Number.isNaN(cpuVal)) {
      cpuSum += cpuVal;
    }
    memBytes += parseMemBytes(stat.memUsage);
  }

  const cpuLabel = `${cpuSum.toFixed(1)}% CPU`;
  if (memBytes <= 0) {
    return { cpuLabel, memLabel: "0 MB RAM" };
  }
  const mb = memBytes / (1024 * 1024);
  const memLabel = mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB RAM` : `${Math.round(mb)} MB RAM`;
  return { cpuLabel, memLabel };
}
