import { useCallback, useEffect, useRef, useState } from "react";
import { Events } from "@wailsio/runtime";
import { hubApi } from "../api/hub";
import type {
  ConsoleTab,
  Container,
  ContainerInspect,
  ContainerStats,
  Image,
  LogClosedEvent,
  LogLine,
  OperationEvent,
  PullProgressEvent,
  Stack,
  StatsSnapshotEvent,
  SystemSummary,
  Volume,
} from "../types/models";

const MAX_LOG_LINES = 2000;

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
  const [summary, setSummary] = useState<SystemSummary>({
    runningContainers: 0,
    totalContainers: 0,
    imagesCount: 0,
    volumesCount: 0,
    stacksCount: 0,
    wslcReady: true,
    composeReady: true,
    error: "",
  });
  const [containers, setContainers] = useState<Container[]>([]);
  const [statsByContainer, setStatsByContainer] = useState<Record<string, ContainerStats>>({});
  const [stacks, setStacks] = useState<Stack[]>([]);
  const [images, setImages] = useState<Image[]>([]);
  const [volumes, setVolumes] = useState<Volume[]>([]);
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

  const toastTimerRef = useRef<number | null>(null);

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

  const refreshAll = useCallback(async () => {
    try {
      const [cList, sList, iList, vList] = await Promise.all([
        hubApi.listContainers(),
        hubApi.listStacks(),
        hubApi.listImages(),
        hubApi.listVolumes(),
      ]);
      const safeContainers = cList ?? [];
      const safeStacks = sList ?? [];
      const safeImages = iList ?? [];
      const safeVolumes = vList ?? [];

      setContainers(safeContainers);
      setStacks(safeStacks);
      setImages(safeImages);
      setVolumes(safeVolumes);
      setErrorBanner("");

      const runningCount = safeContainers.filter((c) => c.state === "running").length;
      setSummary((prev) => ({
        ...prev,
        runningContainers: runningCount,
        totalContainers: safeContainers.length,
        imagesCount: safeImages.length,
        volumesCount: safeVolumes.length,
        stacksCount: safeStacks.length,
        wslcReady: true,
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
    void refreshAll();
    const interval = window.setInterval(() => {
      void refreshAll();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [refreshAll]);

  useEffect(() => {
    const offSummary = Events.On("hub:summary", (ev) => {
      const data = unwrapEventData<SystemSummary>(ev);
      if (data) {
        setSummary(data);
        if (data.error) {
          setErrorBanner(data.error);
        }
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
      offStats();
      offRefresh();
      offOperation();
      offPull();
      offLogLine();
      offLogClosed();
    };
  }, [refreshAll, showToast]);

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

  const openLocalShell = useCallback(async () => {
    try {
      const session = await hubApi.startLocalShell(110, 24);
      const tab: ConsoleTab = {
        id: session.sessionId,
        kind: "shell",
        title: session.title || "WSLC Shell",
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

  return {
    summary,
    containers,
    statsByContainer,
    stacks,
    images,
    volumes,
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
