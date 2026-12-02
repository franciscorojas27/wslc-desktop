import { hubApi } from "../api/hub";
import type { StatsSample, TotalSample } from "./statsHistory";

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function saveOrDownload(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  try {
    const saved = await hubApi.saveLogFile(filename, content);
    if (saved) return;
  } catch {
    // fallback to browser download
  }
  downloadTextFile(filename, content, mime);
}

export function samplesToCSV(samples: StatsSample[]): string {
  const header =
    "timestamp,iso_time,cpu_perc,mem_bytes,mem_limit_bytes,mem_perc,net_rx_bytes,net_tx_bytes,net_rx_bps,net_tx_bps,blk_read_bytes,blk_write_bytes,blk_read_bps,blk_write_bps,pids";
  const rows = samples.map((s) =>
    [
      s.t,
      new Date(s.t).toISOString(),
      s.cpu.toFixed(2),
      Math.round(s.mem),
      Math.round(s.memLimit),
      s.memPerc.toFixed(2),
      Math.round(s.netRx),
      Math.round(s.netTx),
      Math.round(s.rxRate),
      Math.round(s.txRate),
      Math.round(s.blkR),
      Math.round(s.blkW),
      Math.round(s.readRate),
      Math.round(s.writeRate),
      s.pids,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function totalSamplesToCSV(samples: TotalSample[]): string {
  const header =
    "timestamp,iso_time,cpu_perc,mem_bytes,mem_limit_bytes,net_rx_bps,net_tx_bps,blk_read_bps,blk_write_bps,pids,running";
  const rows = samples.map((s) =>
    [
      s.t,
      new Date(s.t).toISOString(),
      s.cpu.toFixed(2),
      Math.round(s.mem),
      Math.round(s.memLimit),
      Math.round(s.rxRate),
      Math.round(s.txRate),
      Math.round(s.readRate),
      Math.round(s.writeRate),
      s.pids,
      s.running,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}
