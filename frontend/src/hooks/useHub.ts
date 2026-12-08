import { useCallback, useEffect, useRef, useState } from "react";
import { Events } from "@wailsio/runtime";
import { hubApi } from "../api/hub";
import type {
  AppSettings,
  BuildImageRequest,
  ConsoleTab,
  Container,
  ContainerInspect,
  ContainerStats,
  DiskUsageSummary,
  EngineStateEvent,
  EnvironmentStatus,
  Image,
  LogClosedEvent,
  LogLine,
  Network,
  OperationEvent,
  PullProgressEvent,
  Stack,
  StatsSnapshotEvent,
  SystemSummary,
  TrayCommandEvent,
  UpdateStatus,
  Volume,
} from "../types/models";
import {
  foldInto,
  loadLongStore,
  saveLongStore,
  S_FIELDS,
  T_FIELDS,
} from "../utils/historyStore";
import {
  HISTORY_LIMIT,
  statKey,
  toSample,
  type StatsSample,
  type TotalSample,
} from "../utils/statsHistory";

const MAX_LOG_LINES = 2500;

export function unwrapEventData<T>(event: unknown): T {
  if (event && typeof event === "object" && "data" in event) {
    const raw = (event as { data: unknown }).data;
    if (Array.isArray(raw) && raw.length === 1) {
      return raw[0] as T;
    }
    return raw as T;
  }
  return event as T;
}

export function useHub() {
  const [settings, setSettings] = useState<AppSettings>({
    id: "",
    language: "en",
    theme: "system",
    refreshIntervalMs: 5000,
    defaultShell: "sh",
    consoleFontSize: 13,
    closeToTray: true,
    startOnLogin: false,
    autoUpdate: true,
    betaChannel: false,
    startTab: "containers",
    alertsEnabled: true,
    alertCpuPercent: 85,
    alertMemPercent: 85,
    alertSeconds: 30,
    autoRestartEnabled: false,
    autoRestartMaxAttempts: 3,
    wslcPath: "",
    composePath: "",
  });
  const [engineSleeping, setEngineSleeping] = useState(false);
  const [summary, setSummary] = useState<SystemSummary>({
    runningContainers: 0,
    totalContainers: 0,
    imagesCount: 0,
    volumesCount: 0,
    networksCount: 0,
    stacksCount: 0,
    wslcReady: true,
    composeReady: true,
    engineSleeping: false,
    error: "",
  });
  const [containers, setContainers] = useState<Container[]>([]);
  const [statsByContainer, setStatsByContainer] = useState<Record<string, ContainerStats>>({});
  const [statsHistory, setStatsHistory] = useState<Record<string, StatsSample[]>>({});
  const [totalHistory, setTotalHistory] = useState<TotalSample[]>([]);
  const historyRef = useRef<Record<string, StatsSample[]>>({});
  const longRef = useRef(loadLongStore());
  const countsRef = useRef(new Map<string, number>());
  const [historyTick, setHistoryTick] = useState(0);
  const [stacks, setStacks] = useState<Stack[]>([]);
  const [images, setImages] = useState<Image[]>([]);
  const [volumes, setVolumes] = useState<Volume[]>([]);
  const [networks, setNetworks] = useState<Network[]>([]);
  const [envStatus, setEnvStatus] = useState<EnvironmentStatus | null>(null);
  const [diskUsage, setDiskUsage] = useState<DiskUsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string>("");
  const [operationBanner, setOperationBanner] = useState<OperationEvent | null>(null);
  const [pullProgress, setPullProgress] = useState<PullProgressEvent | null>(null);
  const [toast, setToast] = useState<string>("");

  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleTabs, setConsoleTabs] = useState<ConsoleTab[]>([]);
  const [activeConsoleTabId, setActiveConsoleTabId] = useState<string>("");
  const [logsBySession, setLogsBySession] = useState<Record<string, LogLine[]>>({});

  const [inspectData, setInspectData] = useState<ContainerInspect | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    currentVersion: "1.3.2",
    state: "idle",
  });

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const save = () => saveLongStore(longRef.current);
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    const timer = window.setInterval(save, 30_000);
    window.addEventListener("beforeunload", save);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeunload", save);
      document.removeEventListener("visibilitychange", onHide);
      save();
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const recheckEnvironment = useCallback(async () => {
    try {
      const status = await hubApi.checkEnvironment();
      setEnvStatus(status);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    void hubApi
      .getSettings()
      .then((loaded) => {
        if (loaded) {
          setSettings(loaded);
        }
      })
      .catch(() => undefined);
    void hubApi
      .isEngineSleeping()
      .then((sleeping) => {
        setEngineSleeping(!!sleeping);
      })
      .catch(() => undefined);
    void recheckEnvironment();
  }, [recheckEnvironment]);

  const updateSettings = useCallback(
    async (next: AppSettings, successMsg?: string) => {
      try {
        const saved = await hubApi.saveSettings(next);
        setSettings(saved);
        if (successMsg) {
          showToast(successMsg);
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : String(err));
      }
    },
    [showToast]
  );

  const engineSleepingRef = useRef(engineSleeping);
  useEffect(() => {
    engineSleepingRef.current = engineSleeping;
  }, [engineSleeping]);

  const refreshAll = useCallback(async () => {
    if (engineSleepingRef.current) {
      setLoading(false);
      return;
    }
    try {
      const [cList, sList, iList, vList, nList, df] = await Promise.all([
        hubApi.listContainers(),
        hubApi.listStacks(),
        hubApi.listImages(),
        hubApi.listVolumes(),
        hubApi.listNetworks(),
        hubApi.getDiskUsage().catch(() => null),
      ]);
      if (engineSleepingRef.current) {
        return;
      }
      const safeContainers = cList ?? [];
      const safeStacks = sList ?? [];
      const safeImages = iList ?? [];
      const safeVolumes = vList ?? [];
      const safeNetworks = nList ?? [];

      setContainers(safeContainers);
      setStacks(safeStacks);
      setImages(safeImages);
      setVolumes(safeVolumes);
      setNetworks(safeNetworks);
      if (df) {
        setDiskUsage(df);
      }
      setErrorBanner("");

      const runningCount = safeContainers.filter((c) => c.state === "running").length;
      setSummary((prev) => ({
        ...prev,
        runningContainers: runningCount,
        totalContainers: safeContainers.length,
        imagesCount: safeImages.length,
        volumesCount: safeVolumes.length,
        networksCount: safeNetworks.length,
        stacksCount: safeStacks.length,
        wslcReady: true,
        engineSleeping: false,
        error: "",
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (engineSleeping) {
      return;
    }
    void refreshAll();
    const intervalMs = settings.refreshIntervalMs >= 2000 ? settings.refreshIntervalMs : 5000;
    const interval = window.setInterval(() => {
      if (!engineSleepingRef.current) {
        void refreshAll();
      }
    }, intervalMs);
    return () => window.clearInterval(interval);
  }, [refreshAll, settings.refreshIntervalMs, engineSleeping]);

  const openLocalShell = useCallback(async () => {
    try {
      const session = await hubApi.startLocalShell(110, 24);
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "shell",
        title: session.title || "Shell",
        sessionId: session.sessionId,
        usePty: session.usePty,
      };
      setConsoleTabs((prev) => [...prev, tab]);
      setActiveConsoleTabId(tab.id);
      setConsoleOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  const openTerminal = useCallback(async (containerId: string, containerName: string) => {
    try {
      const session = await hubApi.startTerminal(containerId, containerName, 110, 24);
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "exec",
        title: `exec: ${containerName || containerId}`,
        sessionId: session.sessionId,
        containerId,
        containerName,
        usePty: session.usePty,
      };
      setConsoleTabs((prev) => [...prev, tab]);
      setActiveConsoleTabId(tab.id);
      setConsoleOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  const openLogs = useCallback(async (containerId: string, containerName: string) => {
    try {
      const session = await hubApi.startLogs(containerId, containerName, "200");
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "logs",
        title: `logs: ${containerName || containerId}`,
        sessionId: session.sessionId,
        containerId,
        containerName,
      };
      setLogsBySession((prev) => ({ ...prev, [session.sessionId]: [] }));
      setConsoleTabs((prev) => [...prev, tab]);
      setActiveConsoleTabId(tab.id);
      setConsoleOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  const startBuildImage = useCallback(async (req: BuildImageRequest) => {
    try {
      const session = await hubApi.buildImage(req);
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "logs",
        title: session.containerName || `build: ${req.tag || "image"}`,
        sessionId: session.sessionId,
        containerId: session.containerId,
        containerName: session.containerName,
      };
      setLogsBySession((prev) => ({ ...prev, [session.sessionId]: [] }));
      setConsoleTabs((prev) => [...prev, tab]);
      setActiveConsoleTabId(tab.id);
      setConsoleOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  const openGroupLogs = useCallback(async (projectName: string) => {
    try {
      const session = await hubApi.startGroupLogs(projectName, "100");
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "logs",
        title: `logs: ${projectName} [group]`,
        sessionId: session.sessionId,
        isGroup: true,
        services: session.services || [],
      };
      setLogsBySession((prev) => ({ ...prev, [session.sessionId]: [] }));
      setConsoleTabs((prev) => [...prev, tab]);
      setActiveConsoleTabId(tab.id);
      setConsoleOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  useEffect(() => {
    const offSummary = Events.On("hub:summary", (ev) => {
      const data = unwrapEventData<SystemSummary>(ev);
      if (data) {
        setSummary(data);
        if (typeof data.engineSleeping === "boolean") {
          setEngineSleeping(data.engineSleeping);
        }
        if (data.error) {
          setErrorBanner(data.error);
        }
      }
    });

    const offEngineSleeping = Events.On("hub:engine:sleeping", (ev) => {
      const data = unwrapEventData<EngineStateEvent>(ev);
      if (!data) {
        return;
      }
      const nextSleeping = !!data.sleeping;
      engineSleepingRef.current = nextSleeping;
      setEngineSleeping(nextSleeping);
      if (nextSleeping) {
        setContainers([]);
        setStacks([]);
        setStatsByContainer({});
        setConsoleTabs([]);
        setLogsBySession({});
        setActiveConsoleTabId("");
        setConsoleOpen(false);
        setInspectData(null);
      } else {
        void refreshAll();
      }
    });

    const offSettings = Events.On("hub:settings", (ev) => {
      const data = unwrapEventData<AppSettings>(ev);
      if (data) {
        setSettings(data);
      }
    });

    const offTrayCmd = Events.On("hub:tray:command", (ev) => {
      const cmd = unwrapEventData<TrayCommandEvent>(ev);
      if (!cmd) {
        return;
      }
      if (cmd.action === "group-logs" && cmd.projectName) {
        void openGroupLogs(cmd.projectName);
      } else if (cmd.action === "terminal" && cmd.targetId) {
        void openTerminal(cmd.targetId, cmd.targetName || cmd.targetId);
      } else if (cmd.action === "logs" && cmd.targetId) {
        void openLogs(cmd.targetId, cmd.targetName || cmd.targetId);
      } else if (cmd.action === "shell") {
        void openLocalShell();
      }
    });

    const offStats = Events.On("hub:stats", (ev) => {
      const snap = unwrapEventData<StatsSnapshotEvent>(ev);
      if (!snap || !Array.isArray(snap.items)) {
        return;
      }
      const next: Record<string, ContainerStats> = {};
      for (const item of snap.items) {
        if (item.shortId) {
          next[item.shortId] = item;
        }
        if (item.id) {
          next[item.id] = item;
        }
        if (item.name) {
          next[item.name] = item;
        }
      }
      setStatsByContainer(next);

      const now = Date.now();
      const prevHist = historyRef.current;
      const nextHist: Record<string, StatsSample[]> = {};
      const total: TotalSample = {
        t: now,
        cpu: 0,
        mem: 0,
        memLimit: 0,
        rxRate: 0,
        txRate: 0,
        readRate: 0,
        writeRate: 0,
        pids: 0,
        running: snap.items.length,
      };
      for (const item of snap.items) {
        const key = statKey(item);
        const old = prevHist[key] || [];
        const sample = toSample(item, now, old[old.length - 1]);
        const arr = old.length >= HISTORY_LIMIT ? old.slice(1) : old.slice();
        arr.push(sample);
        nextHist[key] = arr;
        foldInto(longRef.current.containers[key] ?? (longRef.current.containers[key] = []), sample, countsRef.current, key, S_FIELDS);
        total.cpu += sample.cpu;
        total.mem += sample.mem;
        total.memLimit = Math.max(total.memLimit, sample.memLimit);
        total.rxRate += sample.rxRate;
        total.txRate += sample.txRate;
        total.readRate += sample.readRate;
        total.writeRate += sample.writeRate;
        total.pids += sample.pids;
      }
      foldInto(longRef.current.total, total, countsRef.current, "__total__", T_FIELDS);
      setHistoryTick((n) => n + 1);
      historyRef.current = nextHist;
      setStatsHistory(nextHist);
      setTotalHistory((prev) => {
        const arr = prev.length >= HISTORY_LIMIT ? prev.slice(1) : prev.slice();
        arr.push(total);
        return arr;
      });
    });

    const offRefresh = Events.On("hub:refresh", () => {
      void refreshAll();
    });

    const offOperation = Events.On("hub:operation", (ev) => {
      const op = unwrapEventData<OperationEvent>(ev);
      if (!op) {
        return;
      }
      setOperationBanner(op);
      if (op.status === "done" || op.status === "error") {
        void refreshAll();
        if (op.status === "done") {
          window.setTimeout(() => {
            setOperationBanner((curr) => (curr?.id === op.id ? null : curr));
          }, 3000);
        }
      }
    });

    const offPull = Events.On("hub:pull", (ev) => {
      const progress = unwrapEventData<PullProgressEvent>(ev);
      if (!progress) {
        return;
      }
      setPullProgress(progress);
      if (progress.done) {
        void refreshAll();
        if (!progress.error) {
          const verb = progress.action === "push" ? "Pushed" : "Pulled";
          showToast(`${verb} ${progress.image}`);
        }
      }
    });

    const offLogLine = Events.On("hub:logs:line", (ev) => {
      const line = unwrapEventData<LogLine>(ev);
      if (!line || !line.sessionId) {
        return;
      }
      setLogsBySession((prev) => {
        const existing = prev[line.sessionId] || [];
        const updated =
          existing.length >= MAX_LOG_LINES
            ? [...existing.slice(existing.length - MAX_LOG_LINES + 1), line]
            : [...existing, line];
        return { ...prev, [line.sessionId]: updated };
      });
    });

    const offLogClosed = Events.On("hub:logs:closed", (ev) => {
      const closed = unwrapEventData<LogClosedEvent>(ev);
      if (!closed || !closed.sessionId) {
        return;
      }
      setConsoleTabs((prev) =>
        prev.map((tab) =>
          tab.sessionId === closed.sessionId
            ? { ...tab, closedReason: closed.reason || "stream ended" }
            : tab
        )
      );
    });

    return () => {
      offSummary();
      offEngineSleeping();
      offSettings();
      offTrayCmd();
      offStats();
      offRefresh();
      offOperation();
      offPull();
      offLogLine();
      offLogClosed();
    };
  }, [refreshAll, showToast, openGroupLogs, openTerminal, openLogs, openLocalShell]);

  const runAction = useCallback(
    async (key: string, fn: () => Promise<unknown>, successMsg?: string) => {
      setBusyKey(key);
      try {
        await fn();
        if (successMsg) {
          showToast(successMsg);
        }
        await refreshAll();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorBanner(msg);
      } finally {
        setBusyKey(null);
      }
    },
    [refreshAll, showToast]
  );

  const closeConsoleTab = useCallback((tab: ConsoleTab) => {
    if (tab.kind === "logs") {
      void hubApi.stopLogSession(tab.sessionId);
      setLogsBySession((prev) => {
        const next = { ...prev };
        delete next[tab.sessionId];
        return next;
      });
    } else {
      void hubApi.closeTerminal(tab.sessionId);
    }

    setConsoleTabs((prev) => {
      const remaining = prev.filter((item) => item.id !== tab.id);
      if (remaining.length === 0) {
        setConsoleOpen(false);
        setActiveConsoleTabId("");
      } else {
        setActiveConsoleTabId((curr) =>
          curr === tab.id ? remaining[remaining.length - 1].id : curr
        );
      }
      return remaining;
    });
  }, []);

  const closeAllConsoleTabs = useCallback(() => {
    void hubApi.closeAllTerminals();
    void hubApi.stopLogs();
    setConsoleTabs([]);
    setLogsBySession({});
    setActiveConsoleTabId("");
    setConsoleOpen(false);
  }, []);

  const toggleConsole = useCallback(() => {
    if (consoleOpen) {
      setConsoleOpen(false);
      return;
    }
    if (consoleTabs.length === 0) {
      void openLocalShell();
      return;
    }
    setConsoleOpen(true);
  }, [consoleOpen, consoleTabs.length, openLocalShell]);

  const markConsoleSessionClosed = useCallback((sessionId: string, reason: string) => {
    setConsoleTabs((prev) =>
      prev.map((tab) => (tab.sessionId === sessionId ? { ...tab, closedReason: reason } : tab))
    );
  }, []);

  const clearLogSession = useCallback((sessionId: string) => {
    setLogsBySession((prev) => ({ ...prev, [sessionId]: [] }));
  }, []);

  const openInspect = useCallback(async (containerId: string) => {
    setInspectLoading(true);
    try {
      const detail = await hubApi.inspectContainer(containerId);
      setInspectData(detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    } finally {
      setInspectLoading(false);
    }
  }, []);

  const closeInspect = useCallback(() => {
    setInspectData(null);
  }, []);

  const copyAddress = useCallback(
    async (text: string) => {
      const ok = await hubApi.copyText(text);
      if (ok) {
        showToast(`Copied ${text}`);
      }
    },
    [showToast]
  );

  const openPortUrl = useCallback(async (url: string) => {
    try {
      await hubApi.openUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  const shutdownEngine = useCallback(async () => {
    setBusyKey("engine:shutdown");
    try {
      await hubApi.shutdownWSLEngine();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    } finally {
      setBusyKey(null);
    }
  }, []);

  const wakeEngine = useCallback(async () => {
    setBusyKey("engine:wake");
    try {
      engineSleepingRef.current = false;
      setEngineSleeping(false);
      await hubApi.wakeWSLEngine();
      await refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    } finally {
      setBusyKey(null);
    }
  }, [refreshAll]);

  useEffect(() => {
    void hubApi
      .getUpdateStatus()
      .then((st) => {
        if (st && st.currentVersion) {
          setUpdateStatus(st);
        }
      })
      .catch(() => {});

    const offUpdate = Events.On("hub:update", (ev) => {
      const st = unwrapEventData<UpdateStatus>(ev);
      if (st) {
        setUpdateStatus(st);
      }
    });
    return () => {
      offUpdate();
    };
  }, []);

  const checkForUpdates = useCallback(async () => {
    try {
      const st = await hubApi.checkForUpdates();
      if (st) {
        setUpdateStatus(st);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateStatus((prev) => ({ ...prev, state: "error", error: msg }));
    }
  }, []);

  const downloadUpdate = useCallback(async () => {
    try {
      const st = await hubApi.downloadUpdate();
      if (st) {
        setUpdateStatus(st);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateStatus((prev) => ({ ...prev, state: "error", error: msg }));
    }
  }, []);

  const installUpdateAndRestart = useCallback(async () => {
    try {
      await hubApi.installUpdateAndRestart();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner(msg);
    }
  }, []);

  return {
    settings,
    updateSettings,
    updateStatus,
    checkForUpdates,
    downloadUpdate,
    installUpdateAndRestart,
    engineSleeping,
    shutdownEngine,
    wakeEngine,
    summary,
    containers,
    statsByContainer,
    statsHistory,
    totalHistory,
    longHistory: longRef.current.containers,
    totalLong: longRef.current.total,
    historyTick,
    stacks,
    images,
    volumes,
    networks,
    envStatus,
    recheckEnvironment,
    diskUsage,
    startBuildImage,
    loading,
    busyKey,
    errorBanner,
    setErrorBanner,
    operationBanner,
    setOperationBanner,
    pullProgress,
    setPullProgress,
    toast,
    showToast,
    refreshAll,
    runAction,
    consoleOpen,
    setConsoleOpen,
    consoleTabs,
    activeConsoleTabId,
    setActiveConsoleTabId,
    logsBySession,
    openLocalShell,
    openTerminal,
    openLogs,
    openGroupLogs,
    closeConsoleTab,
    closeAllConsoleTabs,
    toggleConsole,
    markConsoleSessionClosed,
    clearLogSession,
    inspectData,
    inspectLoading,
    openInspect,
    closeInspect,
    copyAddress,
    openPortUrl,
  };
}
