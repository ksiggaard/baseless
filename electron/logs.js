// Diagnostics log files: warning/error entries as NDJSON, one file per UTC day
// in `<userData>/baseless/logs/`, with 30-day retention. Only warnings and
// errors are ever recorded. The files are plain NDJSON so an AI agent (or the
// in-app assistant via the read_logs tool) can read them directly.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  LOG_RETENTION_DAYS, MAX_LOG_MESSAGE, MAX_LOG_STACK, MAX_LOG_CONTEXT,
  normalizeLogEntry, logFileName, isExpiredLogFile, parseLogLine, filterLogEntries,
} from "./log-model.js";

const FLUSH_EVERY_MS = 4000;
const MAX_PENDING = 200;

/** Logger state + de-duplication (repeat identical entries within a minute are counted, not repeated). */
export function createLogWriter(dir, { now = () => Date.now(), appVersion = "", platform = "", workspace = () => "", retentionDays = LOG_RETENTION_DAYS } = {}) {
  let prunedDay = "";
  let pending = [];
  let flushTimer = null;
  const recent = new Map(); // key → { at, count }
  let listeners = [];

  function prune(at = now()) {
    const names = (() => { try { return readdirSync(dir); } catch { return []; } })();
    for (const name of names) {
      if (isExpiredLogFile(name, { now: at, days: retentionDays })) {
        try { rmSync(join(dir, name), { force: true }); } catch { /* ignore */ }
      }
    }
    prunedDay = new Date(at).toISOString().slice(0, 10);
  }

  function ensureDir() { try { mkdirSync(dir, { recursive: true }); } catch { /* ignore */ } }

  function flush() {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
    if (!pending.length) return;
    ensureDir();
    const at = now();
    const day = new Date(at).toISOString().slice(0, 10);
    if (prunedDay !== day) prune(at);
    const byDay = new Map();
    for (const entry of pending) {
      const name = logFileName(entry.ts) || logFileName(at);
      if (!byDay.has(name)) byDay.set(name, []);
      byDay.get(name).push(JSON.stringify(entry));
    }
    pending = [];
    for (const [name, lines] of byDay) {
      try { appendFileSync(join(dir, name), lines.join("\n") + "\n", "utf8"); } catch { /* ignore disk errors */ }
    }
    for (const fn of listeners) { try { fn(); } catch { /* ignore */ } }
  }

  function schedule() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => { flushTimer = null; flush(); }, FLUSH_EVERY_MS);
    if (typeof flushTimer.unref === "function") flushTimer.unref();
  }

  /** Record one warning/error entry. Returns the stored entry (or null if dropped as a duplicate). */
  function write(level, source, message, extra = {}) {
    const at = now();
    const entry = normalizeLogEntry({ ...extra, level, source, message, ts: new Date(at).toISOString() }, { now: () => at, appVersion, platform, workspace: workspace() || extra.workspace || "" });
    // De-dupe: identical source+level+message within the same minute is
    // folded into one entry with a repeat count.
    const key = `${entry.source}|${entry.level}|${entry.message}`;
    const prev = recent.get(key);
    if (prev && at - prev.at < 60_000) {
      prev.count += 1;
      return null;
    }
    if (recent.size > 500) recent.clear();
    recent.set(key, { at, count: 1 });
    pending.push(entry);
    if (pending.length >= MAX_PENDING) flush(); else schedule();
    return entry;
  }

  function flushNow() { flush(); }
  function onChange(fn) { listeners.push(fn); return () => { listeners = listeners.filter((x) => x !== fn); }; }

  /** Read log entries (newest first), filtered. Prunes expired files first. */
  function read({ levels = "all", days = retentionDays, limit = 200, query = "" } = {}) {
    try { prune(now()); } catch { /* ignore */ }
    const names = (() => { try { return readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.ndjson$/.test(n)).sort(); } catch { return []; } })();
    const entries = [];
    for (const name of names) {
      let text = "";
      try { text = readFileSync(join(dir, name), "utf8"); } catch { continue; }
      for (const line of text.split(/\r?\n/)) {
        const e = parseLogLine(line);
        if (e) entries.push(e);
      }
    }
    const filtered = filterLogEntries(entries, { levels, days, query, now: now() });
    filtered.sort((a, b) => {
      const ta = Date.parse(a.ts || "") || 0, tb = Date.parse(b.ts || "") || 0;
      return tb - ta;
    });
    const cap = Math.max(1, Math.min(2000, Number(limit) || 200));
    return { entries: filtered.slice(0, cap), total: filtered.length, files: names, dir };
  }

  function clear() {
    try { pending = []; } catch { /* ignore */ }
    try {
      for (const name of readdirSync(dir)) if (/^\d{4}-\d{2}-\d{2}\.ndjson$/.test(name)) rmSync(join(dir, name), { force: true });
    } catch { /* ignore */ }
  }

  function dirInfo() {
    let exists = false, files = 0, bytes = 0;
    try {
      exists = existsSync(dir);
      if (exists) for (const name of readdirSync(dir)) {
        if (!/^\d{4}-\d{2}-\d{2}\.ndjson$/.test(name)) continue;
        files += 1;
        try { bytes += statSync(join(dir, name)).size; } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
    return { dir, exists, files, bytes, retentionDays };
  }

  return { write, flushNow, read, clear, prune, onChange, dirInfo, dir };
}
