import { FormEvent, useMemo, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { Container, Network, NetworkInspect } from "../types/models";
import {
  CloseIcon,
  CopyIcon,
  InspectIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SparkleIcon,
  TrashIcon,
} from "./Icons";

interface NetworksViewProps {
  t: Translations;
  networks: Network[];
  containers: Container[];
  busyKey: string | null;
  onRefresh: () => void;
  onRunAction: (key: string, fn: () => Promise<unknown>, successMsg?: string) => void;
  onCopy: (text: string) => void;
  onError: (msg: string) => void;
}

export function NetworksView({
  t,
  networks,
  containers,
  busyKey,
  onRefresh,
  onRunAction,
  onCopy,
  onError,
}: NetworksViewProps) {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [driver, setDriver] = useState("bridge");
  const [subnet, setSubnet] = useState("");
  const [gateway, setGateway] = useState("");
  const [internal, setInternal] = useState(false);
  const [ipv6, setIpv6] = useState(false);

  const [inspectDetail, setInspectDetail] = useState<NetworkInspect | null>(null);
  const [connectContainerId, setConnectContainerId] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return networks;
    }
    return networks.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.driver.toLowerCase().includes(q) ||
        n.id.toLowerCase().includes(q)
    );
  }, [networks, query]);

  const handleInspect = async (netName: string) => {
    try {
      const detail = await hubApi.inspectNetwork(netName);
      setInspectDetail(detail);
      setConnectContainerId("");
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      return;
    }
    const req = {
      name: name.trim(),
      driver: driver.trim() || "bridge",
      subnet: subnet.trim(),
      gateway: gateway.trim(),
      internal,
      ipv6,
    };
    onRunAction(
      `net:create:${req.name}`,
      async () => {
        await hubApi.createNetwork(req);
        setCreateOpen(false);
        setName("");
        setSubnet("");
        setGateway("");
        setInternal(false);
        setIpv6(false);
      },
      `Created network ${req.name}`
    );
  };

  const handleConnect = () => {
    if (!inspectDetail || !connectContainerId) {
      return;
    }
    const netName = inspectDetail.name;
    const cid = connectContainerId;
    onRunAction(
      `net:connect:${netName}:${cid}`,
      async () => {
        await hubApi.connectNetwork(netName, cid);
        await handleInspect(netName);
      },
      `Connected container to ${netName}`
    );
  };

  const handleDisconnect = (containerNameOrId: string) => {
    if (!inspectDetail) {
      return;
    }
    const netName = inspectDetail.name;
    onRunAction(
      `net:disconnect:${netName}:${containerNameOrId}`,
      async () => {
        await hubApi.disconnectNetwork(netName, containerNameOrId);
        await handleInspect(netName);
      },
      `Disconnected from ${netName}`
    );
  };

  return (
    <div>
      <div className="view-header">
        <div className="view-title-group">
          <h1 className="view-title">{t.navNetworks}</h1>
          <p className="view-subtitle">
            {networks.length} {t.wslNetworksSubtitle}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className="btn"
            disabled={busyKey === "net:prune"}
            onClick={() =>
              onRunAction(
                "net:prune",
                () => hubApi.pruneNetworks(),
                "Pruned unused networks"
              )
            }
          >
            <SparkleIcon size={13} />
            {t.prune}
          </button>
          <button type="button" className="btn" onClick={onRefresh}>
            <RefreshIcon size={13} />
            {t.refresh}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            <PlusIcon size={13} />
            {t.createNetwork}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon />
          </span>
          <input
            className="search-input"
            placeholder={t.filterNetworksPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">{t.noNetworksFound}</p>
          <p className="empty-desc">Create a bridge network or start a compose stack.</p>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <colgroup>
              <col />
              <col style={{ width: "16%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "86px" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t.colNetwork}</th>
                <th>{t.colNetworkId}</th>
                <th>{t.colDriver}</th>
                <th>{t.colScope}</th>
                <th>{t.colMode}</th>
                <th style={{ textAlign: "right" }}>{t.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((net) => {
                const rowBusy = busyKey === `net:rm:${net.name}`;
                return (
                  <tr key={net.id || net.name}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                        <button
                          type="button"
                          className="item-name-btn mono"
                          title={net.name}
                          onClick={() => void handleInspect(net.name)}
                        >
                          {net.name}
                        </button>
                        {net.builtIn && <span className="tag">{t.systemTag}</span>}
                      </div>
                    </td>
                    <td>
                      <span className="mono muted ellipsis">{net.id}</span>
                    </td>
                    <td>
                      <span className="mono secondary">{net.driver}</span>
                    </td>
                    <td>
                      <span className="secondary">{net.scope}</span>
                    </td>
                    <td>
                      <span className="muted">
                        {net.internal ? "Internal" : net.ipv6 ? "IPv6" : "Standard"}
                      </span>
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Inspect network & containers"
                          onClick={() => void handleInspect(net.name)}
                        >
                          <InspectIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title={net.builtIn ? "System network cannot be removed" : "Remove network"}
                          disabled={rowBusy || net.builtIn}
                          onClick={() =>
                            onRunAction(
                              `net:rm:${net.name}`,
                              () => hubApi.removeNetwork(net.name, false),
                              `Removed network ${net.name}`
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

      {createOpen && (
        <div className="modal-backdrop" onClick={() => setCreateOpen(false)}>
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
          >
            <div className="modal-header">
              <h2 className="modal-title">{t.createNetworkTitle}</h2>
              <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)}>
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <div className="field-group">
                <label className="field-label">{t.networkNameLabel}</label>
                <input
                  className="field-input mono"
                  placeholder="e.g. app_internal"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="settings-grid">
                <div className="field-group">
                  <label className="field-label">{t.driverLabel}</label>
                  <select
                    className="field-input"
                    value={driver}
                    onChange={(e) => setDriver(e.target.value)}
                  >
                    <option value="bridge">bridge</option>
                    <option value="null">null</option>
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Subnet CIDR (optional)</label>
                  <input
                    className="field-input mono"
                    placeholder="172.28.0.0/16"
                    value={subnet}
                    onChange={(e) => setSubnet(e.target.value)}
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">{t.gatewayOptionalLabel}</label>
                <input
                  className="field-input mono"
                  placeholder="172.28.0.1"
                  value={gateway}
                  onChange={(e) => setGateway(e.target.value)}
                />
              </div>
              <div className="settings-toggles">
                <label className="toggle-row">
                  <span className="secondary">{t.internalNetworkLabel}</span>
                  <input
                    type="checkbox"
                    checked={internal}
                    onChange={(e) => setInternal(e.target.checked)}
                  />
                </label>
                <label className="toggle-row">
                  <span className="secondary">Enable IPv6</span>
                  <input
                    type="checkbox"
                    checked={ipv6}
                    onChange={(e) => setIpv6(e.target.checked)}
                  />
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {inspectDetail && (
        <div className="inspect-overlay" onClick={() => setInspectDetail(null)}>
          <aside className="inspect-panel" onClick={(e) => e.stopPropagation()}>
            <div className="inspect-header">
              <div className="cell-stack">
                <span className="modal-title mono">{inspectDetail.name}</span>
                <span className="mono muted" style={{ fontSize: "11px" }}>
                  {inspectDetail.driver} · {inspectDetail.scope}
                </span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setInspectDetail(null)}
              >
                <CloseIcon />
              </button>
            </div>

            <div className="inspect-body">
              <div className="inspect-section">
                <span className="inspect-section-title">IPAM & Metadata</span>
                <div className="kv-grid">
                  <span className="kv-key">Network ID</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span className="kv-val mono">{inspectDetail.id}</span>
                    <button
                      type="button"
                      className="port-copy"
                      onClick={() => onCopy(inspectDetail.id)}
                    >
                      <CopyIcon size={11} />
                    </button>
                  </div>
                  <span className="kv-key">{t.subnetLabel}</span>
                  <span className="kv-val mono">{inspectDetail.subnet || "—"}</span>
                  <span className="kv-key">{t.gatewayLabel}</span>
                  <span className="kv-val mono">{inspectDetail.gateway || "—"}</span>
                  <span className="kv-key">{t.internalLabel}</span>
                  <span className="kv-val">{inspectDetail.internal ? "Yes" : "No"}</span>
                </div>
              </div>

              <div className="inspect-section">
                <span className="inspect-section-title">
                  Connected Containers ({inspectDetail.containers.length})
                </span>

                <div style={{ display: "flex", gap: "8px" }}>
                  <select
                    className="field-input"
                    value={connectContainerId}
                    onChange={(e) => setConnectContainerId(e.target.value)}
                  >
                    <option value="">{t.selectContainerConnect}</option>
                    {containers.map((c) => (
                      <option key={c.id} value={c.name || c.id}>
                        {c.name || c.shortId} ({c.state})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!connectContainerId}
                    onClick={handleConnect}
                  >
                    Connect
                  </button>
                </div>

                {inspectDetail.containers.length === 0 ? (
                  <span className="muted">{t.noContainersAttached}</span>
                ) : (
                  <div className="env-list">
                    {inspectDetail.containers.map((c) => (
                      <div key={c.id} className="env-row">
                        <div className="cell-stack">
                          <span className="mono item-name">{c.name || c.id}</span>
                          <span className="mono muted" style={{ fontSize: "11px" }}>
                            {c.ipv4Address || "—"} · {c.macAddress || "—"}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleDisconnect(c.name || c.id)}
                        >
                          Disconnect
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
