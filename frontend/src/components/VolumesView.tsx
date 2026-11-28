import { useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Volume } from "../types/models";
import { CopyIcon, RefreshIcon, SearchIcon, TrashIcon } from "./Icons";

interface VolumesViewProps {
  volumes: Volume[];
  busyKey: string | null;
  onRefresh: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onCopy: (text: string) => void;
}

export function VolumesView({
  volumes,
  busyKey,
  onRefresh,
  onRunAction,
  onCopy,
}: VolumesViewProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return volumes;
    }
    return volumes.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.driver.toLowerCase().includes(q) ||
        v.mountpoint.toLowerCase().includes(q)
    );
  }, [volumes, query]);

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">Volumes</h1>
          <p className="view-subtitle">{volumes.length} persistent volumes</p>
        </div>
        <button type="button" className="btn" onClick={onRefresh}>
          <RefreshIcon size={13} />
          Refresh
        </button>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder="Filter by volume name or mountpoint..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No volumes found</p>
          <p className="empty-desc">Persistent WSL container volumes will appear here.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col style={{ width: "26%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "42%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "10%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Volume Name</th>
                <th>Driver</th>
                <th>Mountpoint</th>
                <th>Size</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((vol) => {
                const rowBusy = busyKey === `vol:${vol.name}`;
                return (
                  <tr key={vol.name}>
                    <td>
                      <span className="item-name mono ellipsis" title={vol.name}>
                        {vol.name}
                      </span>
                    </td>
                    <td>
                      <span className="tag">{vol.driver}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                        <span className="mono muted ellipsis" title={vol.mountpoint || "—"}>
                          {vol.mountpoint || "—"}
                        </span>
                        {vol.mountpoint && (
                          <button
                            type="button"
                            className="port-copy"
                            title="Copy mountpoint"
                            onClick={() => onCopy(vol.mountpoint)}
                          >
                            <CopyIcon size={11} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="mono secondary">{vol.size}</span>
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Remove volume"
                          disabled={rowBusy}
                          onClick={() =>
                            onRunAction(
                              `vol:${vol.name}`,
                              () => hubApi.removeVolume(vol.name, false),
                              `Removed volume ${vol.name}`
                            )
                          }
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
