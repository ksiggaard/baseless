// Pure helpers for the diagnostics log: entry normalization, retention
// cutoffs, reading/filtering shapes and the GitHub issue text/URL. No node: or
// Electron imports — shared by the main process logger, the renderer logs
// viewer and node tests.

/** Logs older than this many days are deleted. */
export const LOG_RETENTION_DAYS = 30;
/** Levels kept in the log: warnings and errors only (never info/debug). */
export const LOG_LEVELS = Object.freeze(["warn", "error"]);
/** Limits per entry so a single pathological error cannot flood a file. */
export const MAX_LOG_MESSAGE = 2000;
export const MAX_LOG_STACK = 6000;
export const MAX_LOG_CONTEXT = 2000;
/** Cap the entries shown in the viewer / sent in an issue. */
export const MAX_ISSUE_ENTRIES = 60;
export const MAX_ISSUE_BODY_CHARS = 6000;
export const GITHUB_REPO = "ksiggaard/baseless";

export function normalizeLogLevel(level) {
  const l = String(level ?? "").trim().toLowerCase();
  return l === "warn" || l === "warning" ? "warn" : "error";
}

function clip(value, max) {
  const s = typeof value === "string" ? value : String(value ?? "");
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)) + "…";
}

function normalizeContext(context) {
  if (context === undefined || context === null) return undefined;
  let value = context;
  if (typeof value === "string") {
    value = value.trim();
    if (!value) return undefined;
    return clip(value, MAX_LOG_CONTEXT);
  }
  try {
    const text = JSON.stringify(value);
    if (!text || text === "{}") return undefined;
    return clip(text, MAX_LOG_CONTEXT);
  } catch {
    return undefined;
  }
}

/** Normalize one log entry. `ts` is an ISO timestamp string. */
export function normalizeLogEntry(raw, { now = () => Date.now(), appVersion = "", platform = "", workspace = "" } = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  const ts = typeof r.ts === "string" && r.ts.trim() ? r.ts.trim() : new Date(typeof r.ts === "number" ? r.ts : now()).toISOString();
  const level = normalizeLogLevel(r.level);
  const source = clip(String(r.source || "app").trim() || "app", 40);
  const message = clip(String(r.message ?? "").replace(/[\r\n]+/g, " ").trim() || "(no message)", MAX_LOG_MESSAGE);
  const stack = r.stack ? clip(String(r.stack).replace(/\r\n?/g, "\n"), MAX_LOG_STACK) : "";
  const context = normalizeContext(r.context);
  return {
    ts,
    level,
    source,
    message,
    ...(stack ? { stack } : {}),
    ...(context ? { context } : {}),
    appVersion: clip(String(r.appVersion || appVersion || ""), 40),
    platform: clip(String(r.platform || platform || ""), 40),
    ...(r.workspace || workspace ? { workspace: clip(String(r.workspace || workspace), 300) } : {}),
  };
}

/** `YYYY-MM-DD` (UTC) day key for a timestamp / Date. */
export function dayKey(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** File name for a day, e.g. `2027-01-01.ndjson`. */
export function logFileName(value) {
  const key = dayKey(value);
  return key ? `${key}.ndjson` : "";
}

/** Parse `YYYY-MM-DD.ndjson` into its UTC day start (ms), or null. */
export function dayFromFileName(name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})\.ndjson$/.exec(String(name || ""));
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? t : null;
}

/** True when a log file (by name) is older than the retention window. */
export function isExpiredLogFile(name, { now = Date.now(), days = LOG_RETENTION_DAYS } = {}) {
  const day = dayFromFileName(name);
  if (day == null) return false; // never delete files we do not recognise
  return day < now - days * 24 * 60 * 60 * 1000;
}

/** Parse one NDJSON log line; returns null for blank/invalid lines. */
export function parseLogLine(line) {
  const s = String(line ?? "").trim();
  if (!s) return null;
  try {
    const v = JSON.parse(s);
    if (!v || typeof v !== "object") return null;
    return v;
  } catch {
    return null;
  }
}

/** Filter entries by level(s) (`"warn"`, `"error"`, or an array/"all"). */
export function filterLogEntries(entries, { levels = "all", days = 0, query = "", now = Date.now() } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const wanted = levels === "all" || !levels
    ? null
    : new Set((Array.isArray(levels) ? levels : [levels]).map(normalizeLogLevel));
  const cutoff = days > 0 ? now - days * 24 * 60 * 60 * 1000 : 0;
  const q = String(query || "").trim().toLowerCase();
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== "object") continue;
    if (wanted && !wanted.has(normalizeLogLevel(e.level))) continue;
    if (cutoff) {
      const t = Date.parse(e.ts || "");
      if (Number.isFinite(t) && t < cutoff) continue;
    }
    if (q) {
      const hay = `${e.source || ""} ${e.message || ""} ${e.context || ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    out.push(e);
  }
  return out;
}

/** One-line description of an entry for lists and issue bodies. */
export function formatLogLine(entry) {
  const e = entry && typeof entry === "object" ? entry : {};
  const lvl = String(e.level || "error").toUpperCase();
  const ts = String(e.ts || "");
  const src = e.source ? `[${e.source}] ` : "";
  return `${ts} ${lvl} ${src}${String(e.message || "")}`;
}

/** Title for a GitHub issue describing the given entries. */
export function issueTitleFor(entries, { appVersion = "" } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const errors = list.filter((e) => normalizeLogLevel(e.level) === "error").length;
  const warns = list.length - errors;
  const first = list[0];
  const base = first ? String(first.message || "").slice(0, 70) : "App warnings and errors";
  const counts = `${errors} error${errors === 1 ? "" : "s"}${warns ? `, ${warns} warning${warns === 1 ? "" : "s"}` : ""}`;
  return clip(`[log] ${base}${appVersion ? ` — v${appVersion}` : ""} (${counts})`, 120);
}

/**
 * Markdown body for a GitHub issue from log entries. Includes the entry list
 * (most recent first) as a fenced block, app/OS metadata and a hint that the
 * log files can be read directly.
 */
export function buildIssueBody(entries, { appVersion = "", platform = "", workspace = "", logDir = "", maxEntries = MAX_ISSUE_ENTRIES } = {}) {
  const list = (Array.isArray(entries) ? entries : []).slice(0, maxEntries);
  const lines = [];
  lines.push("### Summary");
  lines.push("");
  const first = list[0];
  lines.push(first ? `${normalizeLogLevel(first.level) === "error" ? "Error" : "Warning"} from \`${first.source || "app"}\`: ${String(first.message || "").slice(0, 300)}` : "No log entries selected.");
  lines.push("");
  lines.push("### Environment");
  lines.push("");
  lines.push(`- App version: ${appVersion || "unknown"}`);
  lines.push(`- Platform: ${platform || "unknown"}`);
  if (workspace) lines.push(`- Workspace: \`${workspace}\``);
  lines.push("");
  lines.push("### Log entries (newest first)");
  lines.push("");
  lines.push("```");
  for (const e of list) {
    lines.push(formatLogLine(e).slice(0, 400));
    if (e.stack) {
      for (const st of String(e.stack).split("\n").slice(0, 12)) lines.push(`  ${st}`);
    }
    if (e.context) lines.push(`  context: ${String(e.context).slice(0, 300)}`);
  }
  lines.push("```");
  if (logDir) {
    lines.push("");
    lines.push(`Full logs: \`${logDir}\` (NDJSON, one file per day; kept ${LOG_RETENTION_DAYS} days).`);
  }
  return lines.join("\n");
}

/** GitHub new-issue URL for a title/body. The URL is opened in the browser. */
export function githubIssueUrl({ title = "", body = "", repo = GITHUB_REPO, bodyTooLong = false } = {}) {
  const base = `https://github.com/${repo}/issues/new`;
  const params = new URLSearchParams();
  if (title) params.set("title", String(title));
  if (body && !bodyTooLong) params.set("body", String(body));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Decide how to send an issue to GitHub: a direct prefilled URL when the
 * encoded body fits comfortably; otherwise the title-only URL plus the body to
 * copy to the clipboard (pasting it into the new-issue page).
 * Returns `{ url, copyBody, title, body }`.
 */
export function planGithubIssue({ title = "", body = "", repo = GITHUB_REPO, maxUrl = 7000 } = {}) {
  const t = clip(String(title || ""), 140);
  const b = clip(String(body || ""), 60000);
  const direct = githubIssueUrl({ title: t, body: b, repo });
  if (direct.length <= maxUrl) return { url: direct, copyBody: false, title: t, body: b };
  return { url: githubIssueUrl({ title: t, repo, bodyTooLong: true }), copyBody: true, title: t, body: b };
}
