import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { hubApi } from "../api/hub";
import type { Translations } from "../i18n/translations";
import type { Image, Network, RunContainerRequest } from "../types/models";
import { ChevronDownIcon, ChevronRightIcon, CloseIcon, PlayIcon, PlusIcon, TrashIcon } from "./Icons";

interface RunTemplate {
  id: string;
  label: string;
  req: RunContainerRequest;
}

const TEMPLATES_KEY = "wslc.runTemplates.v1";

function loadTemplates(): RunTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTemplates(list: RunTemplate[]) {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

interface RunImageModalProps {
  t: Translations;
  imageRef: string;
  initialRequest?: Partial<RunContainerRequest>;
  allowEditImage?: boolean;
  images: Image[];
  networks: Network[];
  busy?: boolean;
  onSubmit: (req: RunContainerRequest) => Promise<void>;
  onClose: () => void;
}

function parseExposedPortNumber(raw: string): string {
  const trimmed = raw.trim();
  const slashIdx = trimmed.indexOf("/");
  return slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed;
}

export function RunImageModal({
  t,
  imageRef,
  initialRequest,
  allowEditImage = false,
  images,
  networks,
  busy,
  onSubmit,
  onClose,
}: RunImageModalProps) {
  const [image, setImage] = useState(initialRequest?.image ?? imageRef);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [exposedPorts, setExposedPorts] = useState<string[]>([]);
  const [name, setName] = useState(initialRequest?.name ?? "");
  const [network, setNetwork] = useState(initialRequest?.network || "default");
  const [portsText, setPortsText] = useState((initialRequest?.ports ?? []).join("\n"));
  const [volumesText, setVolumesText] = useState((initialRequest?.volumes ?? []).join("\n"));
  const [envText, setEnvText] = useState((initialRequest?.env ?? []).join("\n"));
  const [command, setCommand] = useState(initialRequest?.command ?? "");
  const [restart, setRestart] = useState(initialRequest?.restart || "no");
  const [autoRemove, setAutoRemove] = useState(Boolean(initialRequest?.autoRemove));
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(
      initialRequest?.entrypoint ||
        initialRequest?.workdir ||
        (initialRequest?.labels && initialRequest.labels.length > 0) ||
        initialRequest?.memory ||
        initialRequest?.cpus
    )
  );
  const [entrypoint, setEntrypoint] = useState(initialRequest?.entrypoint ?? "");
  const [workdir, setWorkdir] = useState(initialRequest?.workdir ?? "");
  const [labelsText, setLabelsText] = useState((initialRequest?.labels ?? []).join("\n"));
  const [memory, setMemory] = useState(initialRequest?.memory ?? "");
  const [cpus, setCpus] = useState(initialRequest?.cpus ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [templates, setTemplates] = useState<RunTemplate[]>(loadTemplates);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const advancedRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (advancedOpen && advancedRef.current) {
      advancedRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [advancedOpen]);

  const networkOptions = useMemo(() => {
    const seen = new Set<string>(["default"]);
    const list: string[] = [];
    for (const net of networks) {
      const n = net.name.trim();
      if (n && !seen.has(n)) {
        seen.add(n);
        list.push(n);
      }
    }
    for (const builtin of ["bridge", "host", "none"]) {
      if (!seen.has(builtin)) {
        seen.add(builtin);
        list.push(builtin);
      }
    }
    return list;
  }, [networks]);

  const filteredImages = useMemo(() => {
    const q = image.trim().toLowerCase();
    const valid = images.filter((img) => img.reference && img.reference !== "<none>:<none>");
    if (!q) {
      return valid.slice(0, 10);
    }
    return valid
      .filter(
        (img) =>
          img.reference.toLowerCase().includes(q) ||
          img.repository.toLowerCase().includes(q) ||
          img.tag.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [images, image]);

  const matchedLocalImage = useMemo(() => {
    const trimmed = image.trim().toLowerCase();
    if (!trimmed) {
      return null;
    }
    return (
      images.find(
        (img) =>
          img.reference.toLowerCase() === trimmed ||
          img.id.toLowerCase() === trimmed
      ) ?? null
    );
  }, [images, image]);

  useEffect(() => {
    let cancelled = false;
    if (!matchedLocalImage) {
      setExposedPorts([]);
      return;
    }
    void hubApi
      .inspectImage(matchedLocalImage.reference || matchedLocalImage.id)
      .then((detail) => {
        if (!cancelled) {
          setExposedPorts(detail.exposedPorts ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setExposedPorts([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [matchedLocalImage]);

  const splitLines = (raw: string) =>
    raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

  const appendPortMapping = (rawExposed: string) => {
    const portNum = parseExposedPortNumber(rawExposed);
    if (!portNum) {
      return;
    }
    const mapping = `127.0.0.1:${portNum}:${portNum}`;
    const existing = splitLines(portsText);
    if (existing.includes(mapping)) {
      return;
    }
    setPortsText([...existing, mapping].join("\n"));
  };

  const appendAllExposedPorts = () => {
    const existing = splitLines(portsText);
    const next = [...existing];
    for (const rawExposed of exposedPorts) {
      const portNum = parseExposedPortNumber(rawExposed);
      if (!portNum) {
        continue;
      }
      const mapping = `127.0.0.1:${portNum}:${portNum}`;
      if (!next.includes(mapping)) {
        next.push(mapping);
      }
    }
    setPortsText(next.join("\n"));
  };

  const buildCurrentRequest = (): RunContainerRequest => ({
    image: image.trim(),
    name: name.trim(),
    network,
    ports: splitLines(portsText),
    volumes: splitLines(volumesText),
    env: splitLines(envText),
    command: command.trim(),
    restart: autoRemove ? "no" : restart,
    autoRemove,
    entrypoint: entrypoint.trim(),
    workdir: workdir.trim(),
    labels: splitLines(labelsText),
    memory: memory.trim(),
    cpus: cpus.trim(),
  });

  const applyTemplate = (tpl: RunTemplate) => {
    const r = tpl.req;
    if (allowEditImage && r.image) setImage(r.image);
    setName(r.name || "");
    setNetwork(r.network || "default");
    setPortsText((r.ports || []).join("\n"));
    setVolumesText((r.volumes || []).join("\n"));
    setEnvText((r.env || []).join("\n"));
    setCommand(r.command || "");
    setRestart(r.restart || "no");
    setAutoRemove(Boolean(r.autoRemove));
    setEntrypoint(r.entrypoint || "");
    setWorkdir(r.workdir || "");
    setLabelsText((r.labels || []).join("\n"));
    setMemory(r.memory || "");
    setCpus(r.cpus || "");
    if (r.entrypoint || r.workdir || (r.labels && r.labels.length > 0) || r.memory || r.cpus) {
      setAdvancedOpen(true);
    }
  };

  const handleSaveTemplate = () => {
    const label = templateName.trim() || name.trim() || image.trim();
    if (!label) return;
    const next: RunTemplate[] = [
      { id: `${Date.now()}`, label, req: buildCurrentRequest() },
      ...templates.filter((x) => x.label.toLowerCase() !== label.toLowerCase()),
    ].slice(0, 20);
    setTemplates(next);
    saveTemplates(next);
    setTemplateName("");
    setSavingTemplate(false);
  };

  const handleDeleteTemplate = (id: string) => {
    const next = templates.filter((x) => x.id !== id);
    setTemplates(next);
    saveTemplates(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetImage = image.trim();
    if (!targetImage) {
      return;
    }
    setModalError("");
    setSubmitting(true);
    try {
      await onSubmit(buildCurrentRequest());
    } catch (err) {
      setModalError(err instanceof Error ? err.message : String(err));
      if (bodyRef.current) {
        bodyRef.current.scrollTop = 0;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = Boolean(busy) || submitting;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-header">
          <h2 className="modal-title">{t.runModalTitle}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <div ref={bodyRef} className="modal-body">
          <div className="run-templates-bar">
            <div className="run-templates-head">
              <span className="field-label" style={{ margin: 0 }}>{t.templatesTitle}</span>
              {!savingTemplate ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setTemplateName(name.trim() || image.trim().split(":")[0] || "");
                    setSavingTemplate(true);
                  }}
                >
                  <PlusIcon size={11} />
                  {t.templatesSaveBtn}
                </button>
              ) : (
                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <input
                    className="field-input"
                    style={{ height: "26px", fontSize: "12px", width: "160px" }}
                    placeholder={t.templatesNamePlaceholder}
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveTemplate();
                      }
                    }}
                  />
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveTemplate}>
                    {t.composeSaveOnly}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSavingTemplate(false)}
                  >
                    {t.cancel}
                  </button>
                </div>
              )}
            </div>
            {templates.length > 0 ? (
              <div className="run-templates-list">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="template-chip">
                    <button
                      type="button"
                      className="template-chip-apply"
                      title={tpl.req.image}
                      onClick={() => applyTemplate(tpl)}
                    >
                      {tpl.label}
                    </button>
                    <button
                      type="button"
                      className="template-chip-del"
                      title={t.templatesDelete}
                      onClick={() => handleDeleteTemplate(tpl.id)}
                    >
                      <TrashIcon size={10} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: "11px" }}>
                {t.templatesEmpty}
              </div>
            )}
          </div>

          {modalError && (
            <div className="banner error" style={{ marginBottom: 0 }}>
              <span style={{ wordBreak: "break-word" }}>{modalError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setModalError("")}
              >
                <CloseIcon size={11} />
              </button>
            </div>
          )}
          <div className="field-group autocomplete-wrap">
            <label className="field-label">{t.runImageLabel}</label>
            <input
              className="field-input mono"
              placeholder={t.runImagePlaceholder}
              value={image}
              disabled={!allowEditImage}
              autoFocus={allowEditImage}
              onFocus={() => {
                if (allowEditImage) {
                  setSuggestionsOpen(true);
                }
              }}
              onBlur={() => {
                window.setTimeout(() => setSuggestionsOpen(false), 150);
              }}
              onChange={(e) => {
                setImage(e.target.value);
                setSuggestionsOpen(true);
              }}
            />
            {allowEditImage && suggestionsOpen && filteredImages.length > 0 && (
              <div className="autocomplete-menu">
                {filteredImages.map((img) => (
                  <button
                    key={`${img.id}-${img.reference}`}
                    type="button"
                    className="autocomplete-item"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setImage(img.reference);
                      setSuggestionsOpen(false);
                    }}
                  >
                    <span className="mono ellipsis">{img.reference}</span>
                    <span className="mono muted" style={{ fontSize: "11px", flexShrink: 0 }}>
                      {img.size}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 180px", gap: "10px" }}>
            <div className="field-group">
              <label className="field-label">{t.runNameLabel}</label>
              <input
                className="field-input mono"
                placeholder={t.runNamePlaceholder}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">{t.runNetworkLabel}</label>
              <select
                className="field-input mono"
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
              >
                <option value="default">{t.runNetworkDefault}</option>
                {networkOptions.map((netName) => (
                  <option key={netName} value={netName}>
                    {netName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t.runPortsLabel}</label>
            <textarea
              className="field-textarea"
              rows={2}
              placeholder="127.0.0.1:8080:80"
              value={portsText}
              onChange={(e) => setPortsText(e.target.value)}
            />
            {exposedPorts.length > 0 && (
              <div className="exposed-ports-bar">
                <span className="muted" style={{ fontSize: "11px" }}>
                  {t.runExposedPorts}:
                </span>
                {exposedPorts.map((ep) => {
                  const num = parseExposedPortNumber(ep);
                  return (
                    <button
                      key={ep}
                      type="button"
                      className="exposed-port-btn"
                      onClick={() => appendPortMapping(ep)}
                    >
                      + {num}→{num}
                    </button>
                  );
                })}
                {exposedPorts.length > 1 && (
                  <button
                    type="button"
                    className="exposed-port-btn"
                    onClick={appendAllExposedPorts}
                  >
                    {t.runAddAllPorts}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="field-group">
            <label className="field-label">{t.runVolumesLabel}</label>
            <textarea
              className="field-textarea"
              rows={2}
              placeholder="my_data:/var/lib/data"
              value={volumesText}
              onChange={(e) => setVolumesText(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">{t.runEnvLabel}</label>
            <textarea
              className="field-textarea"
              rows={2}
              placeholder="POSTGRES_PASSWORD=dev"
              value={envText}
              onChange={(e) => setEnvText(e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: "10px" }}>
            <div className="field-group">
              <label className="field-label">{t.runCommandLabel}</label>
              <input
                className="field-input mono"
                placeholder="sh -c ..."
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">{t.runRestartLabel}</label>
              <select
                className="field-input"
                value={autoRemove ? "no" : restart}
                disabled={autoRemove}
                onChange={(e) => setRestart(e.target.value)}
              >
                <option value="no">no</option>
                <option value="unless-stopped">unless-stopped</option>
                <option value="always">always</option>
                <option value="on-failure">on-failure</option>
              </select>
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={autoRemove}
              onChange={(e) => setAutoRemove(e.target.checked)}
            />
            <span>{t.runAutoRemove}</span>
          </label>

          <div ref={advancedRef} className="accordion-box">
            <button
              type="button"
              className="accordion-toggle"
              onClick={() => setAdvancedOpen((open) => !open)}
            >
              {advancedOpen ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
              <span>{t.runAdvancedOptions}</span>
            </button>
            {advancedOpen && (
              <div className="accordion-body">
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div className="field-group">
                    <label className="field-label">{t.runEntrypointLabel}</label>
                    <input
                      className="field-input mono"
                      placeholder="/bin/sh"
                      value={entrypoint}
                      onChange={(e) => setEntrypoint(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">{t.runWorkdirLabel}</label>
                    <input
                      className="field-input mono"
                      placeholder="/app"
                      value={workdir}
                      onChange={(e) => setWorkdir(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label">{t.runLabelsLabel}</label>
                  <textarea
                    className="field-textarea"
                    rows={2}
                    placeholder="com.example.env=dev"
                    value={labelsText}
                    onChange={(e) => setLabelsText(e.target.value)}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div className="field-group">
                    <label className="field-label">{t.runMemoryLabel}</label>
                    <input
                      className="field-input mono"
                      placeholder="512m, 2g"
                      value={memory}
                      onChange={(e) => setMemory(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">{t.runCpusLabel}</label>
                    <input
                      className="field-input mono"
                      placeholder="1.5"
                      value={cpus}
                      onChange={(e) => setCpus(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={isBusy || !image.trim()}>
            <PlayIcon size={12} />
            {isBusy ? t.runStarting : t.runSubmit}
          </button>
        </div>
      </form>
    </div>
  );
}
