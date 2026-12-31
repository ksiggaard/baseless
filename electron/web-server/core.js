// Pure helpers for the opt-in LAN web sharing server (no Electron imports).
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const DEFAULT_WEB_CONFIG = Object.freeze({
  v: 1,
  port: 47860,
  bindAddress: null,
  idleStopMinutes: 15,
  maxSessions: 32,
  maxEventStreams: 64,
  passwordAlgo: "scrypt",
  passwordSalt: null,
  passwordHash: null,
});

export function normalizeWebConfig(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const port = Number.isInteger(o.port) && o.port >= 1024 && o.port <= 65535 ? o.port : DEFAULT_WEB_CONFIG.port;
  const idle = Number.isFinite(Number(o.idleStopMinutes)) && Number(o.idleStopMinutes) >= 1 ? Math.min(240, Math.round(Number(o.idleStopMinutes))) : 15;
  return {
    v: 1,
    port,
    bindAddress: typeof o.bindAddress === "string" && o.bindAddress.trim() ? o.bindAddress.trim() : null,
    idleStopMinutes: idle,
    maxSessions: Math.max(1, Math.min(256, Number(o.maxSessions) || 32)),
    maxEventStreams: Math.max(1, Math.min(256, Number(o.maxEventStreams) || 64)),
    passwordAlgo: "scrypt",
    passwordSalt: typeof o.passwordSalt === "string" && /^[0-9a-f]+$/i.test(o.passwordSalt) ? o.passwordSalt : null,
    passwordHash: typeof o.passwordHash === "string" && /^[0-9a-f]+$/i.test(o.passwordHash) ? o.passwordHash : null,
  };
}

export function readWebConfig(file) {
  try { return normalizeWebConfig(JSON.parse(readFileSync(file, "utf8"))); }
  catch { return normalizeWebConfig(DEFAULT_WEB_CONFIG); }
}

export function writeWebConfig(file, patch = {}) {
  const next = normalizeWebConfig({ ...readWebConfig(file), ...(patch && typeof patch === "object" ? patch : {}) });
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
  if (existsSync(file)) { try { renameSync(tmp, file); } catch { writeFileSync(file, JSON.stringify(next, null, 2) + "\n"); } }
  else renameSync(tmp, file);
  return next;
}

export function hashPassword(password, saltHex = randomBytes(16).toString("hex")) {
  const hash = scryptSync(String(password), Buffer.from(saltHex, "hex"), 32).toString("hex");
  return { passwordSalt: saltHex, passwordHash: hash, passwordAlgo: "scrypt" };
}

export function verifyPassword(password, config) {
  if (!config || !config.passwordHash || !config.passwordSalt) return true;
  try {
    const actual = scryptSync(String(password ?? ""), Buffer.from(config.passwordSalt, "hex"), 32);
    const expected = Buffer.from(config.passwordHash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

export function newToken(bytes = 16) { return randomBytes(bytes).toString("base64url"); }
export function tokenHash(token) { return createHash("sha256").update(String(token || "")).digest("hex"); }

export function isLoopbackOrLanAddress(addr) {
  return typeof addr === "string" && addr.length > 0 && addr !== "0.0.0.0" && addr !== "::" && !/\s/.test(addr);
}
export function hostForAddress(address, port) {
  const a = String(address || "");
  return a.includes(":") ? `[${a}]:${port}` : `${a}:${port}`;
}

export function securityHeaders({ html = false, csp = null } = {}) {
  const h = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "cache-control": "no-store",
  };
  if (html) h["content-security-policy"] = csp || "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
  return h;
}

export function checkHost(hostHeader, bindAddress, port) {
  return String(hostHeader || "").toLowerCase() === hostForAddress(bindAddress, port).toLowerCase();
}
export function checkOrigin(originHeader, bindAddress, port) {
  if (!originHeader) return false;
  return String(originHeader).toLowerCase() === `http://${hostForAddress(bindAddress, port)}`.toLowerCase();
}

export class JoinRateLimiter {
  constructor({ maxFailures = 8, windowMs = 60000, lockoutMs = 5 * 60000 } = {}) {
    this.maxFailures = maxFailures; this.windowMs = windowMs; this.lockoutMs = lockoutMs;
    this.entries = new Map();
  }
  prune(now = Date.now()) {
    for (const [ip, e] of this.entries) if (e.lockedUntil <= now && now - e.first > this.windowMs) this.entries.delete(ip);
  }
  isBlocked(ip, now = Date.now()) {
    const e = this.entries.get(ip);
    if (!e) return false;
    if (e.lockedUntil > now) return true;
    if (now - e.first > this.windowMs) this.entries.delete(ip);
    return false;
  }
  fail(ip, now = Date.now()) {
    this.prune(now);
    let e = this.entries.get(ip);
    if (!e || now - e.first > this.windowMs) e = { first: now, count: 0, lockedUntil: 0 };
    e.count += 1;
    if (e.count >= this.maxFailures) e.lockedUntil = now + this.lockoutMs;
    this.entries.set(ip, e);
    return e.count >= this.maxFailures;
  }
  succeed(ip) { this.entries.delete(ip); }
}

export class SessionStore {
  constructor({ ttlMs = 12 * 3600 * 1000, maxSessions = 32 } = {}) {
    this.ttlMs = ttlMs; this.maxSessions = maxSessions; this.sessions = new Map();
  }
  prune(now = Date.now()) {
    for (const [id, s] of this.sessions) if (s.expiresAt <= now) this.sessions.delete(id);
  }
  create({ shareToken, actor }) {
    this.prune();
    while (this.sessions.size >= this.maxSessions) {
      const oldest = [...this.sessions.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen)[0];
      if (oldest) this.sessions.delete(oldest[0]); else break;
    }
    const id = newToken(24);
    const now = Date.now();
    const session = { id, shareToken, actor, csrf: newToken(18), createdAt: now, lastSeen: now, expiresAt: now + this.ttlMs };
    this.sessions.set(id, session);
    return session;
  }
  get(id) {
    const s = this.sessions.get(String(id || ""));
    if (!s) return null;
    if (s.expiresAt <= Date.now()) { this.sessions.delete(s.id); return null; }
    s.lastSeen = Date.now();
    return s;
  }
  delete(id) { return this.sessions.delete(String(id || "")); }
  clear() { this.sessions.clear(); }
  count() { this.prune(); return this.sessions.size; }
}

export class ShareRegistry {
  constructor() { this.byToken = new Map(); }
  add({ kind, targetId, permission, title = "" }) {
    if (!["page", "database", "quiz", "workspace"].includes(kind)) throw new Error("invalid share kind");
    if (!["read", "write"].includes(permission)) throw new Error("invalid share permission");
    const token = newToken(16);
    const share = {
      token, kind, targetId: kind === "workspace" ? "workspace" : String(targetId),
      permission: kind === "workspace" ? "read" : permission, title: String(title || ""), createdAt: Date.now(),
      ...(kind === "workspace" ? { workspace: false, workspacePermission: "read", items: {} } : {}),
    };
    this.byToken.set(token, share);
    return share;
  }
  get(token) { return this.byToken.get(String(token || "")) || null; }
  remove(token) { return this.byToken.delete(String(token || "")); }
  setWorkspaceShare(token, patch = {}) {
    const share = this.get(token);
    if (!share || share.kind !== "workspace") return null;
    if (patch.workspace !== undefined) share.workspace = patch.workspace === true;
    if (patch.workspacePermission !== undefined) {
      const wp = String(patch.workspacePermission ?? "").trim().toLowerCase();
      share.workspacePermission = wp === "write" ? "write" : "read";
    }
    if (patch.items !== undefined && patch.items && typeof patch.items === "object") {
      const items = {};
      for (const [id, perm] of Object.entries(patch.items)) {
        const p = String(perm || "").toLowerCase();
        if (id && (p === "read" || p === "write")) items[String(id)] = p;
      }
      share.items = items;
    }
    return this.snapshot(share);
  }
  setItemPermission(token, id, permission) {
    const share = this.get(token);
    if (!share || share.kind !== "workspace") return null;
    const key = String(id || "");
    if (!key) return this.snapshot(share);
    const p = String(permission ?? "").trim().toLowerCase();
    if (p === "read" || p === "write") share.items = { ...share.items, [key]: p };
    else if (p === "none") share.items = { ...share.items, [key]: "none" };
    else { const next = { ...share.items }; delete next[key]; share.items = next; }
    return this.snapshot(share);
  }
  snapshot(s) {
    const out = { token: s.token, kind: s.kind, targetId: s.targetId, permission: s.permission, title: s.title, createdAt: s.createdAt };
    if (s.kind === "workspace") { out.workspace = s.workspace === true; out.workspacePermission = s.workspacePermission === "write" ? "write" : "read"; out.items = { ...(s.items || {}) }; }
    return out;
  }
  list() { return [...this.byToken.values()].map((s) => this.snapshot(s)); }
  clear() { this.byToken.clear(); }
}

export class EventHub {
  constructor({ maxStreams = 64 } = {}) { this.maxStreams = maxStreams; this.clients = new Set(); this.heartbeat = null; }
  subscribe(res, shareToken, { heartbeatMs = 20000 } = {}) {
    if (this.clients.size >= this.maxStreams) return false;
    const client = { res, shareToken, heartbeat: null };
    this.clients.add(client);
    const write = (text) => { try { res.write(text); } catch { this.remove(client); } };
    write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    client.heartbeat = setInterval(() => write(": heartbeat\n\n"), heartbeatMs);
    client.heartbeat.unref?.();
    res.on?.("close", () => this.remove(client));
    res.on?.("error", () => this.remove(client));
    return true;
  }
  remove(client) {
    if (!this.clients.has(client)) return;
    this.clients.delete(client);
    if (client.heartbeat) clearInterval(client.heartbeat);
    try { client.res.end?.(); } catch { /* ignore */ }
  }
  notify(shareToken, event) {
    const payload = `event: changed\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of [...this.clients]) {
      if (client.shareToken !== shareToken) continue;
      try { client.res.write(payload); } catch { this.remove(client); }
    }
  }
  stopAll() {
    for (const c of [...this.clients]) {
      try { c.res.write(`event: server-stopping\ndata: {}\n\n`); } catch { /* ignore */ }
      this.remove(c);
    }
    this.clients.clear();
  }
  count() { return this.clients.size; }
}

export function appendAudit(root, entry) {
  try {
    const dir = `${root}/.baseless`;
    mkdirSync(dir, { recursive: true });
    const file = `${dir}/web-audit.ndjson`;
    try { if (statSync(file).size > 1024 * 1024) renameSync(file, `${file}.1`); } catch { /* new */ }
    writeFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n", { flag: "a" });
  } catch { /* best effort */ }
}

export function sanitizePage(result) {
  const d = result || {};
  return {
    id: d.id || "",
    title: d.title || "",
    body: typeof d.body === "string" ? d.body : "",
    blocks: Array.isArray(d.blocks) ? d.blocks : [],
    content_hash: d.content_hash || "",
    locked: !!d.locked,
    private: !!d.private,
  };
}

function webColumnReadOnly(c) {
  const propType = c.config && typeof c.config === "object" ? c.config.prop_type : undefined;
  return c.read_only === true
    || c.field_type === "formula" || c.field_type === "rollup"
    || propType === "formula" || propType === "rollup" || propType === "id" || propType === "button";
}

export function sanitizeTable(result) {
  const d = result || {};
  const defs = Array.isArray(d.column_defs) ? d.column_defs : [];
  const safeDefs = defs.map((c) => ({
    id: c.id, key: c.key, label: c.label || c.key, field_type: c.field_type,
    config: c.config && typeof c.config === "object" ? {
      prop_type: c.config.prop_type,
      options: Array.isArray(c.config.options) ? c.config.options.map((o) => ({ name: o.name, color: o.color })) : undefined,
      date: c.config.date,
      number: c.config.number,
    } : null,
    sort_order: c.sort_order, read_only: webColumnReadOnly(c),
  }));
  const rows = (Array.isArray(d.rows) ? d.rows : []).slice(0, 1000).map((r) => {
    const out = {};
    for (const def of safeDefs) {
      const label = def.label || def.key;
      if (Object.prototype.hasOwnProperty.call(r, label)) out[label] = r[label];
    }
    if (r.id != null) out.id = r.id;
    if (r.page != null) out.page = String(r.page);
    return out;
  });
  return { id: d.id || "", name: d.name || "Database", column_defs: safeDefs, rows, locked: !!d.locked, layout: d.layout || "table" };
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function clientFiles() {
  return { root: new URL("../web-client/", import.meta.url) };
}
