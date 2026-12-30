// Opt-in, session-scoped LAN HTTP server for sharing explicit pages/databases.
// Runs in Electron main and routes every workspace read/write through the one
// running core (never opens workspace files or SQLite directly).
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import {
  readWebConfig, writeWebConfig, hashPassword, verifyPassword, isLoopbackOrLanAddress, hostForAddress,
  securityHeaders, checkHost, checkOrigin, JoinRateLimiter, SessionStore, ShareRegistry, EventHub,
  appendAudit, sanitizePage, sanitizeTable, parseCookies, clientFiles,
} from "./core.js";

const MAX_BODY = 256 * 1024;
const CLIENT_DIR = clientFiles().root;

function json(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, { ...securityHeaders(), "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text), ...headers });
  res.end(text);
}

function html(res, status, body) {
  res.writeHead(status, { ...securityHeaders({ html: true }), "content-type": "text/html; charset=utf-8", "content-length": Buffer.byteLength(body) });
  res.end(body);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("payload too large"), { status: 413 });
    chunks.push(chunk);
  }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("invalid JSON"), { status: 400 }); }
}

export function createWebShareServer({ core, getRoot, configFile, onChange = () => {} }) {
  let config = readWebConfig(configFile);
  const shares = new ShareRegistry();
  const sessions = new SessionStore({ maxSessions: config.maxSessions });
  const events = new EventHub({ maxStreams: config.maxEventStreams });
  const limiter = new JoinRateLimiter();
  let server = null;
  let bound = null; // { address, port }
  let idleTimer = null;
  let lastActivity = Date.now();

  const sessionCookie = (id) => `baseless_web=${encodeURIComponent(id)}; Path=/; HttpOnly; SameSite=Strict`;
  const root = () => (typeof getRoot === "function" ? getRoot() : getRoot) || "";
  async function requestCore(cmd, args) {
    try { return { ok: true, result: await core.request(cmd, args) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  }

  function touch() {
    lastActivity = Date.now();
    if (idleTimer) clearTimeout(idleTimer);
    if (!server) return;
    idleTimer = setTimeout(() => { stop("idle timeout"); }, Math.max(1, config.idleStopMinutes) * 60 * 1000);
    idleTimer.unref?.();
  }

  function state() {
    const enabled = bound != null;
    return {
      running: enabled,
      bindAddress: bound?.address || null,
      port: bound?.port || config.port,
      passwordSet: !!config.passwordHash,
      shares: shares.list().map((s) => ({ ...s, url: enabled ? `http://${hostForAddress(bound.address, bound.port)}/s/${s.token}` : "" })),
      sessions: sessions.count(),
      eventStreams: events.count(),
      idleStopMinutes: config.idleStopMinutes,
    };
  }

  function invalidateSessions() { sessions.clear(); events.stopAll(); }

  function stop(reason = "stopped") {
    if (!server) return;
    events.stopAll();
    sessions.clear();
    shares.clear();
    try { server.close(); } catch { /* ignore */ }
    try { server.closeAllConnections?.(); } catch { /* ignore */ }
    server = null;
    bound = null;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    appendAudit(root(), { type: "stop", reason });
    onChange(state());
  }

  async function start({ bindAddress, port = config.port, password = undefined } = {}) {
    if (server) stop("restart");
    if (!isLoopbackOrLanAddress(bindAddress)) throw new Error("Choose an explicit LAN interface address (wildcard binding is not allowed)");
    if (!Number.isInteger(Number(port)) || Number(port) < 1024 || Number(port) > 65535) throw new Error("Port must be 1024–65535");
    if (password !== undefined && password !== null && String(password).length) {
      config = writeWebConfig(configFile, { ...hashPassword(String(password)), bindAddress: String(bindAddress), port: Number(port) });
    } else {
      config = writeWebConfig(configFile, { bindAddress: String(bindAddress), port: Number(port) });
    }
    shares.clear();
    sessions.clear();
    const br = root();
    const srv = createServer(async (req, res) => {
      try { await handle(req, res); }
      catch (e) {
        const status = Number(e && e.status) || 500;
        if (!res.headersSent) json(res, status, { ok: false, error: status >= 500 ? "server error" : String(e.message || "request failed") });
        else { try { res.end(); } catch { /* ignore */ } }
      }
    });
    await new Promise((resolve, reject) => {
      srv.once("error", reject);
      srv.listen(Number(port), String(bindAddress), () => resolve());
    });
    server = srv;
    bound = { address: String(bindAddress), port: Number(port) };
    touch();
    appendAudit(br, { type: "start", address: bound.address, port: bound.port });
    onChange(state());
    return state();
  }

  function shareForReq(req, url) {
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies.baseless_web || "";
    const session = sessions.get(sid);
    if (!session) return { error: "sign in required", status: 401 };
    const share = shares.get(session.shareToken);
    if (!share) return { error: "share no longer available", status: 410 };
    return { session, share, cookies };
  }

  function requireMutation(req, url, ctx) {
    if (!checkOrigin(req.headers.origin, bound.address, bound.port)) return "origin rejected";
    if (String(req.headers["x-csrf-token"] || "") !== ctx.session.csrf) return "csrf rejected";
    return "";
  }

  async function shareData(share) {
    if (share.kind === "page") {
      const r = await requestCore("page", { id: share.targetId, exclude_private: true });
      if (!r || !r.ok) throw Object.assign(new Error("page not found"), { status: 404 });
      const page = sanitizePage(r.result);
      if (page.private) throw Object.assign(new Error("page not found"), { status: 404 });
      return { kind: "page", permission: share.permission, page };
    }
    const r = await requestCore("table", { tableId: share.targetId, raw: true, exclude_private: true });
    if (!r || !r.ok) throw Object.assign(new Error("database not found"), { status: 404 });
    const table = sanitizeTable(r.result);
    return { kind: "database", permission: share.permission, table };
  }

  async function handle(req, res) {
    if (!bound) return json(res, 503, { ok: false, error: "sharing is not running" });
    touch();
    if (!checkHost(req.headers.host, bound.address, bound.port)) return json(res, 403, { ok: false, error: "invalid host" });
    const url = new URL(req.url || "/", `http://${hostForAddress(bound.address, bound.port)}`);
    const p = url.pathname;
    if (req.method === "GET" && p === "/") { res.writeHead(302, { location: "/" }); return res.end(); }
    if (req.method === "GET" && p === "/client.js") {
      const js = readFileSync(new URL("client.js", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/javascript; charset=utf-8", "content-length": Buffer.byteLength(js) });
      return res.end(js);
    }
    if (req.method === "GET" && p === "/style.css") {
      const css = readFileSync(new URL("style.css", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/css; charset=utf-8", "content-length": Buffer.byteLength(css) });
      return res.end(css);
    }
    if (req.method === "GET" && /^\/s\/[A-Za-z0-9_-]+$/.test(p)) {
      const token = p.slice(3);
      if (!shares.get(token)) return html(res, 404, "<h1>Share link not found or expired</h1>");
      const index = readFileSync(new URL("index.html", CLIENT_DIR), "utf8");
      return html(res, 200, index);
    }
    if (p === "/api/join" && req.method === "POST") {
      const ip = req.socket.remoteAddress || "unknown";
      if (limiter.isBlocked(ip)) return json(res, 429, { ok: false, error: "Too many attempts — try again later" });
      const body = await readJson(req);
      const share = shares.get(body.token);
      const name = String(body.name || "").trim().slice(0, 64);
      if (!share) { limiter.fail(ip); return json(res, 404, { ok: false, error: "Share link not found or expired" }); }
      if (!name) { limiter.fail(ip); return json(res, 400, { ok: false, error: "Name is required" }); }
      if (config.passwordHash && !verifyPassword(body.password, config)) {
        limiter.fail(ip);
        appendAudit(root(), { type: "join", ok: false, actor: name, reason: "bad-password" });
        return json(res, 401, { ok: false, error: "Incorrect password" });
      }
      limiter.succeed(ip);
      const session = sessions.create({ shareToken: share.token, actor: name });
      appendAudit(root(), { type: "join", ok: true, actor: name, session: session.id, share: { kind: share.kind, targetId: share.targetId } });
      const data = await shareData(share);
      return json(res, 200, { ok: true, csrf: session.csrf, actor: name, passwordSet: !!config.passwordHash, ...data }, { "set-cookie": sessionCookie(session.id) });
    }
    if (p === "/api/session" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const data = await shareData(ctx.share);
      return json(res, 200, { ok: true, csrf: ctx.session.csrf, actor: ctx.session.actor, passwordSet: !!config.passwordHash, ...data });
    }
    if (p === "/api/share" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const data = await shareData(ctx.share);
      return json(res, 200, { ok: true, ...data });
    }
    if (p === "/api/events" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/event-stream", "connection": "keep-alive", "cache-control": "no-store" });
      if (!events.subscribe(res, ctx.share.token)) return json(res, 503, { ok: false, error: "too many event streams" });
      return;
    }
    if (req.method === "POST" && p === "/api/logout") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      sessions.delete(ctx.session.id);
      appendAudit(root(), { type: "logout", actor: ctx.session.actor, session: ctx.session.id });
      return json(res, 200, { ok: true }, { "set-cookie": "baseless_web=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" });
    }
    if (req.method === "POST" && p === "/api/page/save") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      if (ctx.share.kind !== "page") return json(res, 400, { ok: false, error: "not a page share" });
      if (ctx.share.permission !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      const body = await readJson(req);
      if (typeof body.title !== "string" || typeof body.body !== "string") return json(res, 400, { ok: false, error: "title and body are required" });
      if (!body.base_hash) return json(res, 409, { ok: false, error: "base_hash required", conflict: true });
      const r = await requestCore("save_page", { id: ctx.share.targetId, title: body.title.slice(0, 500), body: body.body.slice(0, 200000), base_hash: String(body.base_hash), exclude_private: true });
      appendAudit(root(), { type: "save_page", actor: ctx.session.actor, session: ctx.session.id, share: ctx.share.targetId, ok: !!r?.ok, error: r?.ok ? "" : r?.error });
      if (!r || !r.ok) {
        const error = String(r?.error || "save failed");
        const status = /conflict|changed|stale/i.test(error) ? 409 : 400;
        return json(res, status, { ok: false, error: status === 409 ? "The page changed. Reload before saving." : error, conflict: status === 409 });
      }
      events.notify(ctx.share.token, { type: "changed", kind: "page", id: ctx.share.targetId });
      return json(res, 200, { ok: true, result: { content_hash: r.result?.content_hash || "", title: r.result?.title || body.title } });
    }
    if (req.method === "POST" && p === "/api/table/cell") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      if (ctx.share.kind !== "database") return json(res, 400, { ok: false, error: "not a database share" });
      if (ctx.share.permission !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      const body = await readJson(req);
      const rowId = String(body.rowId || ""); const key = String(body.key || "");
      if (!rowId || !key || body.value === undefined) return json(res, 400, { ok: false, error: "rowId, key and value are required" });
      const t = await requestCore("table", { tableId: ctx.share.targetId, raw: true, exclude_private: true });
      if (!t || !t.ok) return json(res, 404, { ok: false, error: "database not found" });
      const table = sanitizeTable(t.result);
      const col = table.column_defs.find((c) => (c.label || c.key) === key);
      if (!col) return json(res, 400, { ok: false, error: "unknown property" });
      if (!table.rows.some((r) => String(r.id) === rowId)) return json(res, 404, { ok: false, error: "row not found" });
      let value = body.value;
      if (col.field_type === "set" && Array.isArray(value)) value = value.map(String);
      const r = await requestCore("set_cell", { rowId, key: col.key, value, tableId: ctx.share.targetId, exclude_private: true });
      appendAudit(root(), { type: "set_cell", actor: ctx.session.actor, session: ctx.session.id, share: ctx.share.targetId, row: rowId, key: col.key, ok: !!r?.ok });
      if (!r || !r.ok) return json(res, 400, { ok: false, error: "Could not update cell" });
      events.notify(ctx.share.token, { type: "changed", kind: "database", id: ctx.share.targetId });
      return json(res, 200, { ok: true, result: { rowId, key: col.key, value } });
    }
    return json(res, 404, { ok: false, error: "not found" });
  }

  async function addShare({ kind, targetId, permission, title = "" }) {
    if (!server || !bound) throw new Error("Start sharing before adding shares");
    if (!root()) throw new Error("no workspace open");
    if (permission === "write") {
      const infoRes = await requestCore("workspace_info", {});
      const info = infoRes.ok ? infoRes.result : null;
      if (!info?.allow_web || !info?.allow_web_writes) throw new Error("Enable workspace web writes before creating write shares");
      if (!config.passwordHash) throw new Error("Set a sharing password before creating write shares");
    }
    if (kind === "page") {
      const r = await requestCore("page", { id: targetId, exclude_private: true });
      if (!r || !r.ok) throw new Error("page not found");
      if (r.result?.private || r.result?.properties?.private === true) throw new Error("private pages cannot be shared");
      if (permission === "write" && r.result?.locked) throw new Error("locked pages can only be shared read-only");
    } else if (kind === "database") {
      const r = await requestCore("table", { tableId: targetId, raw: true, exclude_private: true });
      if (!r || !r.ok) throw new Error("database not found");
      if (r.result?.locked && permission === "write") throw new Error("locked databases can only be shared read-only");
    } else throw new Error("invalid share kind");
    const share = shares.add({ kind, targetId, permission, title });
    appendAudit(root(), { type: "share-add", kind, targetId, permission });
    onChange(state());
    return { ...share, url: `http://${hostForAddress(bound.address, bound.port)}/s/${share.token}` };
  }

  function removeShare(token) {
    const ok = shares.remove(token);
    if (ok) { sessions.sessions.forEach((s, id) => { if (s.shareToken === token) sessions.delete(id); }); appendAudit(root(), { type: "share-remove" }); onChange(state()); }
    return ok;
  }

  function setPassword(password) {
    if (password === null || password === undefined || String(password) === "") {
      config = writeWebConfig(configFile, { passwordSalt: null, passwordHash: null });
    } else {
      const h = hashPassword(String(password));
      config = writeWebConfig(configFile, h);
    }
    invalidateSessions();
    onChange(state());
    return state();
  }

  return {
    start, stop, addShare, removeShare, listShares: () => shares.list(), getState: state,
    setPassword, getConfig: () => config, getServer: () => server,
    listAddresses: () => [],
  };
}
