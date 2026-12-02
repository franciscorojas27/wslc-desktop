export interface YamlDiagnostic {
  line: number; // 1-based
  severity: "error" | "warn";
  message: string;
}

export interface HighlightToken {
  type: "plain" | "comment" | "key" | "string" | "number" | "bool" | "var" | "punct" | "dash";
  text: string;
}

const TOP_LEVEL_COMPOSE_KEYS = new Set([
  "name",
  "version",
  "services",
  "networks",
  "volumes",
  "configs",
  "secrets",
  "include",
]);

function splitValueAndComment(raw: string): { value: string; comment: string } {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && raw[i - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(raw[i - 1]))) {
      return { value: raw.slice(0, i), comment: raw.slice(i) };
    }
  }
  return { value: raw, comment: "" };
}

function tokenizeValue(raw: string): HighlightToken[] {
  if (!raw) return [];
  const out: HighlightToken[] = [];
  const trimmed = raw.trim();
  const leadLen = raw.indexOf(trimmed);
  const lead = raw.slice(0, Math.max(0, leadLen));
  const trail = raw.slice(Math.max(0, leadLen) + trimmed.length);

  if (lead) out.push({ type: "plain", text: lead });

  if (!trimmed) {
    if (trail) out.push({ type: "plain", text: trail });
    return out;
  }

  // Quoted string
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    // Highlight ${VAR} inside double quotes
    if (trimmed.startsWith('"') && trimmed.includes("${")) {
      const parts = trimmed.split(/(\$\{[^}]+\})/g);
      for (const p of parts) {
        if (!p) continue;
        out.push({ type: p.startsWith("${") ? "var" : "string", text: p });
      }
    } else {
      out.push({ type: "string", text: trimmed });
    }
  } else if (/^(true|false|yes|no|null|~)$/i.test(trimmed)) {
    out.push({ type: "bool", text: trimmed });
  } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    out.push({ type: "number", text: trimmed });
  } else if (trimmed.includes("${")) {
    const parts = trimmed.split(/(\$\{[^}]+\})/g);
    for (const p of parts) {
      if (!p) continue;
      out.push({ type: p.startsWith("${") ? "var" : "string", text: p });
    }
  } else {
    out.push({ type: "string", text: trimmed });
  }

  if (trail) out.push({ type: "plain", text: trail });
  return out;
}

export function highlightYamlLine(line: string): HighlightToken[] {
  if (!line) return [{ type: "plain", text: "" }];

  const { value: body, comment } = splitValueAndComment(line);
  const tokens: HighlightToken[] = [];

  if (!body.trim()) {
    if (body) tokens.push({ type: "plain", text: body });
    if (comment) tokens.push({ type: "comment", text: comment });
    return tokens;
  }

  // Leading whitespace + optional list dash
  const dashMatch = body.match(/^(\s*)(-)(\s+)(.*)$/);
  let rest = body;
  if (dashMatch) {
    if (dashMatch[1]) tokens.push({ type: "plain", text: dashMatch[1] });
    tokens.push({ type: "dash", text: dashMatch[2] });
    tokens.push({ type: "plain", text: dashMatch[3] });
    rest = dashMatch[4];
  } else {
    const wsMatch = body.match(/^(\s*)(.*)$/);
    if (wsMatch) {
      if (wsMatch[1]) tokens.push({ type: "plain", text: wsMatch[1] });
      rest = wsMatch[2];
    }
  }

  // Key: value
  const kvMatch = rest.match(/^([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')(\s*:)(.*)$/);
  if (kvMatch && (!kvMatch[3] || /^\s/.test(kvMatch[3]))) {
    tokens.push({ type: "key", text: kvMatch[1] });
    tokens.push({ type: "punct", text: kvMatch[2] });
    tokens.push(...tokenizeValue(kvMatch[3]));
  } else {
    tokens.push(...tokenizeValue(rest));
  }

  if (comment) tokens.push({ type: "comment", text: comment });
  return tokens;
}

function hasUnclosedQuote(s: string): boolean {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && s[i - 1] !== "\\") {
      inDouble = !inDouble;
    }
  }
  return inSingle || inDouble;
}

export function lintComposeYaml(source: string, es: boolean): YamlDiagnostic[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const diags: YamlDiagnostic[] = [];

  let hasServices = false;
  let inServices = false;
  let servicesIndent = -1;
  let serviceIndent = -1;
  let currentService: { name: string; line: number; hasImageOrBuild: boolean } | null = null;

  // Track sibling keys per indent stack
  const scopeStack: { indent: number; keys: Set<string> }[] = [{ indent: -1, keys: new Set() }];

  const finishService = () => {
    if (currentService && !currentService.hasImageOrBuild) {
      diags.push({
        line: currentService.line,
        severity: "warn",
        message: es
          ? `El servicio "${currentService.name}" no define 'image' ni 'build'.`
          : `Service "${currentService.name}" defines neither 'image' nor 'build'.`,
      });
    }
    currentService = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];

    // Check tab indentation
    if (/^\s*\t/.test(raw)) {
      diags.push({
        line: lineNum,
        severity: "error",
        message: es
          ? "YAML no permite tabulaciones para indentar; usa espacios (o pulsa Formatear)."
          : "YAML forbids tabs for indentation; use spaces (or click Format).",
      });
    }

    const { value: body } = splitValueAndComment(raw);
    if (!body.trim()) continue;

    if (hasUnclosedQuote(body)) {
      diags.push({
        line: lineNum,
        severity: "error",
        message: es ? "Comilla sin cerrar en esta línea." : "Unclosed quote on this line.",
      });
    }

    const indent = raw.search(/\S/);
    if (indent > 0 && indent % 2 !== 0 && !raw.includes("\t")) {
      diags.push({
        line: lineNum,
        severity: "warn",
        message: es
          ? `Indentación impar (${indent} espacios); se recomienda múltiplos de 2.`
          : `Odd indentation (${indent} spaces); multiples of 2 are recommended.`,
      });
    }

    const trimmed = body.trim();

    // Missing space after colon in key:value (excluding URLs, ports, quoted strings, list items)
    if (
      !trimmed.startsWith("-") &&
      !trimmed.startsWith('"') &&
      !trimmed.startsWith("'") &&
      /^[A-Za-z0-9_.-]+:[^\s/0-9]/.test(trimmed) &&
      !/^https?:\/\//i.test(trimmed)
    ) {
      diags.push({
        line: lineNum,
        severity: "error",
        message: es
          ? "Falta un espacio después de ':' en la clave."
          : "Missing space after ':' in key-value pair.",
      });
    }

    // Track keys
    const keyMatch = !trimmed.startsWith("-") ? trimmed.match(/^([A-Za-z0-9_.-]+)\s*:(?:\s|$)/) : null;
    if (keyMatch) {
      const key = keyMatch[1];

      // Pop deeper scopes
      while (scopeStack.length > 1 && scopeStack[scopeStack.length - 1].indent >= indent) {
        scopeStack.pop();
      }
      if (scopeStack[scopeStack.length - 1].indent < indent) {
        scopeStack.push({ indent, keys: new Set() });
      }
      const curScope = scopeStack[scopeStack.length - 1];
      if (curScope.keys.has(key)) {
        diags.push({
          line: lineNum,
          severity: "error",
          message: es
            ? `Clave duplicada "${key}" en el mismo bloque.`
            : `Duplicate key "${key}" in the same block.`,
        });
      } else {
        curScope.keys.add(key);
      }

      if (indent === 0) {
        finishService();
        inServices = key === "services";
        servicesIndent = inServices ? 0 : -1;
        serviceIndent = -1;
        if (key === "services") hasServices = true;
        if (key === "version") {
          diags.push({
            line: lineNum,
            severity: "warn",
            message: es
              ? "El campo 'version' está obsoleto en Compose moderno y puede omitirse."
              : "The 'version' field is obsolete in modern Compose and can be omitted.",
          });
        } else if (!TOP_LEVEL_COMPOSE_KEYS.has(key) && !key.startsWith("x-")) {
          diags.push({
            line: lineNum,
            severity: "warn",
            message: es
              ? `Clave raíz desconocida "${key}" en docker-compose.`
              : `Unknown top-level Compose key "${key}".`,
          });
        }
      } else if (inServices && indent > servicesIndent) {
        if (serviceIndent === -1 || indent === serviceIndent) {
          finishService();
          serviceIndent = indent;
          currentService = { name: key, line: lineNum, hasImageOrBuild: false };
        } else if (currentService && indent > serviceIndent) {
          if (key === "image" || key === "build" || key === "extends") {
            currentService.hasImageOrBuild = true;
          }
        }
      }
    }
  }

  finishService();

  if (source.trim() && !hasServices) {
    diags.push({
      line: 1,
      severity: "warn",
      message: es
        ? "No se encontró el bloque raíz 'services:'."
        : "Missing top-level 'services:' block.",
    });
  }

  return diags;
}

export function formatComposeYaml(source: string): string {
  const rawLines = source.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let blankRun = 0;

  for (const raw of rawLines) {
    // Expand tabs to 2 spaces and strip trailing whitespace
    let line = raw.replace(/\t/g, "  ").replace(/[ \t]+$/, "");

    if (!line.trim()) {
      blankRun++;
      if (blankRun <= 1 && out.length > 0) {
        out.push("");
      }
      continue;
    }
    blankRun = 0;

    const { value: body, comment } = splitValueAndComment(line);
    const wsMatch = body.match(/^(\s*)(.*)$/);
    const ws = wsMatch ? wsMatch[1] : "";
    let rest = wsMatch ? wsMatch[2] : body;

    // Fix "-item" -> "- item" (not "--flag" or "---")
    if (/^-[^\s-]/.test(rest)) {
      rest = `- ${rest.slice(1)}`;
    }

    // Fix "key:value" -> "key: value" (not URLs or quoted values or list items)
    if (
      !rest.startsWith("-") &&
      !rest.startsWith('"') &&
      !rest.startsWith("'") &&
      /^[A-Za-z0-9_.-]+:[^\s/0-9]/.test(rest) &&
      !/^https?:\/\//i.test(rest)
    ) {
      rest = rest.replace(/^([A-Za-z0-9_.-]+):/, "$1: ");
    }

    line = ws + rest + comment;
    out.push(line);
  }

  while (out.length > 0 && out[out.length - 1] === "") {
    out.pop();
  }
  return out.length > 0 ? out.join("\n") + "\n" : "";
}
