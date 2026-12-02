import { useCallback, useEffect, useRef, useState } from "react";
import type { Container } from "../types/models";
import type { RangeKey } from "./statsHistory";

/** Returns the latest value, or the value captured when `paused` flipped on. */
export function usePausable<T>(value: T, paused: boolean): T {
  const ref = useRef(value);
  if (!paused) {
    ref.current = value;
  }
  return ref.current;
}

export function useRangeState(initial: RangeKey = "5m") {
  const [range, setRange] = useState<RangeKey>(initial);
  const [paused, setPaused] = useState(false);
  const togglePause = useCallback(() => setPaused((p) => !p), []);
  return { range, setRange, paused, togglePause };
}

const FAV_KEY = "wslc.favorites.v1";

export function useFavorites() {
  const [favs, setFavs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs));
    } catch {
      /* ignore */
    }
  }, [favs]);

  const toggle = useCallback((name: string) => {
    setFavs((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  }, []);

  return { favs, toggle };
}

export type HealthKind = "restarting" | "unhealthy" | "crashed" | "paused";

export interface HealthProblem {
  container: Container;
  kind: HealthKind;
}

export interface HealthSummary {
  running: number;
  stopped: number;
  problems: HealthProblem[];
}

export function computeHealth(containers: Container[]): HealthSummary {
  let running = 0;
  let stopped = 0;
  const problems: HealthProblem[] = [];
  for (const c of containers) {
    const state = (c.state || "").toLowerCase();
    const status = c.status || "";
    if (state === "running") running++;
    else stopped++;

    if (state === "restarting" || /restarting/i.test(status)) {
      problems.push({ container: c, kind: "restarting" });
    } else if (/unhealthy/i.test(status)) {
      problems.push({ container: c, kind: "unhealthy" });
    } else if (state === "paused" || /paused/i.test(status)) {
      problems.push({ container: c, kind: "paused" });
    } else if (state === "dead" || (state === "exited" && /exited \((?!0\))/i.test(status))) {
      problems.push({ container: c, kind: "crashed" });
    }
  }
  return { running, stopped, problems };
}
