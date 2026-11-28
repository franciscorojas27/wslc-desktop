export interface FormattedStatus {
  label: string;
  tone: "running" | "neutral" | "warn";
}

function compactDuration(raw: string): string {
  return raw
    .replace(/less than a second/gi, "<1s")
    .replace(/about an hour/gi, "1h")
    .replace(/about a minute/gi, "1m")
    .replace(/\b(\d+)\s*seconds?\b/gi, "$1s")
    .replace(/\b(\d+)\s*minutes?\b/gi, "$1m")
    .replace(/\b(\d+)\s*hours?\b/gi, "$1h")
    .replace(/\b(\d+)\s*days?\b/gi, "$1d")
    .replace(/\b(\d+)\s*weeks?\b/gi, "$1w")
    .replace(/\b(\d+)\s*months?\b/gi, "$1mo")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatContainerStatus(state: string, status: string): FormattedStatus {
  const s = (status || "").trim();
  const lowerState = (state || "").toLowerCase();

  if (lowerState === "running" || /^up\b/i.test(s)) {
    const rest = compactDuration(s.replace(/^up\s*/i, ""));
    return {
      label: rest ? `Running · ${rest}` : "Running",
      tone: "running",
    };
  }

  const exitMatch = s.match(/^exited\s*\((\d+)\)\s*(.*)$/i);
  if (exitMatch) {
    const code = Number(exitMatch[1]);
    const age = compactDuration(exitMatch[2] || "");
    const label = age ? `Exited (${code}) · ${age}` : `Exited (${code})`;
    return {
      label,
      tone: code === 0 ? "neutral" : "warn",
    };
  }

  if (lowerState === "exited") {
    return { label: "Exited", tone: "neutral" };
  }

  if (s) {
    return { label: compactDuration(s), tone: "neutral" };
  }

  return { label: state || "Unknown", tone: "neutral" };
}
