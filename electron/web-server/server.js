// Opt-in, session-scoped LAN HTTP server for sharing explicit pages/databases.
// Runs in Electron main and routes every workspace read/write through the one
// running core (never opens workspace files or SQLite directly).
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, join } from "node:path";
import qrcode from "qrcode-generator";
import {
  readWebConfig, writeWebConfig, hashPassword, verifyPassword, isLoopbackOrLanAddress, hostForAddress,
  securityHeaders, checkHost, checkOrigin, JoinRateLimiter, SessionStore, ShareRegistry, EventHub,
  appendAudit, sanitizePage, sanitizeTable, parseCookies, clientFiles, newToken,
} from "./core.js";
import { createQuizRoom, INTRO_DEFAULT_MS } from "./quiz-room.js";
import { parseQuizPage, enrichQuizMedia, QUIZ_PAGE_TYPE } from "../renderer/quiz-model.js";
import { resolveSlideshowTheme } from "../renderer/themes.js";
import { parseRangeHeader } from "../asset-response.js";
import { effectivePermission, visibleTree, normalizeWorkspaceShare } from "../renderer/share-model.js";

const MAX_BODY = 256 * 1024;
const CLIENT_DIR = clientFiles().root;
const SOUND_FILES = new Set(["correct.wav", "wrong.wav", "start.wav", "submit.wav", "timeup.wav", "results.wav"]);
const MEDIA_TYPES = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/mp4", ".ogv": "video/ogg",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".opus": "audio/ogg", ".weba": "audio/webm",
};
const QUIZ_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: http: https:; media-src 'self' http: https:; frame-src https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

function newJoinPasscode() {
  return randomBytes(4).toString("hex").toUpperCase().slice(0, 6);
}

/** SVG QR code for a share/quiz join link (empty string on encode failure). */
export function qrSvgFor(url) {
  try {
    const qr = qrcode(0, "L");
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 4 });
  } catch {
    return "";
  }
}

const networkInfoCache = new Map();
export function networkInfoForAddress(address) {
  const addr = String(address || "");
  if (networkInfoCache.has(addr)) return networkInfoCache.get(addr);
  let interfaceName = "";
  try {
    for (const [name, list] of Object.entries(networkInterfaces())) {
      if ((list || []).some((a) => a && a.address === addr)) { interfaceName = name; break; }
    }
  } catch { /* ignore */ }
  let ssid = "";
  const wireless = !!interfaceName && interfaceName !== "lo" && process.platform === "linux"
    && (existsSync(`/sys/class/net/${interfaceName}/wireless`) || existsSync(`/sys/class/net/${interfaceName}/phy80211`));
  if (wireless) {
    try {
      const out = execFileSync("iw", ["dev", interfaceName, "link"], { encoding: "utf8", timeout: 500, stdio: ["ignore", "pipe", "ignore"] });
      const m = /^\s*SSID:\s*(.+)$/m.exec(out);
      if (m && m[1]) ssid = m[1].trim();
    } catch { /* iw unavailable */ }
    if (!ssid) {
      try {
        const out = execFileSync("nmcli", ["-t", "-f", "active,ssid", "dev", "wifi"], { encoding: "utf8", timeout: 500, stdio: ["ignore", "pipe", "ignore"] });
        const line = out.split("\n").find((l) => l.startsWith("yes:"));
        if (line) ssid = line.slice(4).trim();
      } catch { /* nmcli unavailable */ }
    }
  }
  const info = { interfaceName, networkName: ssid || interfaceName || addr };
  networkInfoCache.set(addr, info);
  return info;
}

function json(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, { ...securityHeaders(), "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text), ...headers });
  res.end(text);
}

function html(res, status, body, csp = null) {
  res.writeHead(status, { ...securityHeaders({ html: true, csp }), "content-type": "text/html; charset=utf-8", "content-length": Buffer.byteLength(body) });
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
  const rooms = new Map(); // quiz share token -> QuizRoom (memory only, per run)
  const quizQrCache = new Map(); // token -> cached QR SVG (static per room address)
  const sessions = new SessionStore({ maxSessions: config.maxSessions });
  const events = new EventHub({ maxStreams: config.maxEventStreams });
  const limiter = new JoinRateLimiter();
  let server = null;
  let bound = null; // { address, port }
  let idleTimer = null;
  let quizTimer = null;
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
      shares: shares.list().map((s) => {
        const url = enabled ? `http://${hostForAddress(bound.address, bound.port)}${s.kind === "quiz" ? "/join/" : "/s/"}${s.token}` : "";
        const qrSvg = url ? qrSvgFor(url) : "";
        return { ...s, url, qrSvg };
      }),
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
    for (const room of rooms.values()) room.dispose();
    rooms.clear();
    quizQrCache.clear();
    if (quizTimer) { clearInterval(quizTimer); quizTimer = null; }
    try { server.close(); } catch { /* ignore */ }
    try { server.closeAllConnections?.(); } catch { /* ignore */ }
    server = null;
    bound = null;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    appendAudit(root(), { type: "stop", reason });
    onChange(state());
  }

  function notifyRoom(token, event = { type: "quiz-changed" }) {
    events.notify(token, event);
  }

  function tickQuizRooms() {
    for (const [token, room] of rooms) {
      if (room.tick(Date.now())) notifyRoom(token);
    }
  }

  function quizShareData(share, session, profile = {}) {
    const room = rooms.get(share.token);
    if (!room) return null;
    const isNew = !room.playerState(session.id);
    if (isNew || profile.color !== undefined || profile.emoji !== undefined) {
      room.addPlayer(session.id, session.actor, profile.color, profile.emoji);
    }
    return { kind: "quiz", permission: "read", quiz: room.playerState(session.id) };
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
    if (quizTimer) clearInterval(quizTimer);
    quizTimer = setInterval(tickQuizRooms, 150);
    quizTimer.unref?.();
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

  function workspaceShareView(share) {
    return normalizeWorkspaceShare({ workspace: share.workspace, workspacePermission: share.workspacePermission, items: share.items });
  }

  async function workspaceElements() {
    const r = await requestCore("sidebar", {});
    if (!r || !r.ok) return [];
    const els = Array.isArray(r.result?.elements) ? r.result.elements : [];
    return els.map((e) => ({
      id: e.id, kind: e.kind, title: e.title || e.name || "Untitled", parent_id: e.parent_id || null,
      source_table_id: e.source_table_id || null, page_type: e.page_type || null,
      icon: e.icon ?? null, icon_color: e.icon_color ?? null, icon_image: e.icon_image ?? null,
    }));
  }

  async function workspaceTreeFor(share) {
    const els = await workspaceElements();
    const view = workspaceShareView(share);
    return visibleTree(els, view.items, { workspace: view.workspace, defaultPermission: view.workspacePermission });
  }

  function workspaceAccess(share, elements, targetId) {
    const view = workspaceShareView(share);
    return effectivePermission(targetId, elements, view.items, { workspace: view.workspace, defaultPermission: view.workspacePermission });
  }

  async function pagePrivate(id) {
    const r = await requestCore("page", { id, exclude_private: true });
    if (!r || !r.ok) return null;
    const p = r.result || {};
    if (p.private || p.properties?.private === true) return null;
    return p;
  }

  async function workspacePageFor(share, id) {
    const els = await workspaceElements();
    const perm = workspaceAccess(share, els, id);
    if (perm === "none") throw Object.assign(new Error("page not found"), { status: 404 });
    const page = await pagePrivate(id);
    if (!page) throw Object.assign(new Error("page not found"), { status: 404 });
    return { permission: perm, page };
  }

  async function workspaceTableFor(share, tableId) {
    const els = await workspaceElements();
    const perm = workspaceAccess(share, els, tableId);
    if (perm === "none") throw Object.assign(new Error("database not found"), { status: 404 });
    const r = await requestCore("table", { tableId, raw: true, exclude_private: true });
    if (!r || !r.ok) throw Object.assign(new Error("database not found"), { status: 404 });
    return { permission: perm, table: r.result };
  }

  async function shareData(share) {
    if (share.kind === "workspace") {
      const tree = await workspaceTreeFor(share);
      return { kind: "workspace", permission: "read", tree, workspace: share.workspace === true, workspacePermission: share.workspacePermission === "write" ? "write" : "read", items: { ...(share.items || {}) } };
    }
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
    if (req.method === "GET" && p === "/page-render.js") {
      const js = readFileSync(new URL("page-render.js", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/javascript; charset=utf-8", "content-length": Buffer.byteLength(js) });
      return res.end(js);
    }
    if (req.method === "GET" && p === "/style.css") {
      const css = readFileSync(new URL("style.css", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/css; charset=utf-8", "content-length": Buffer.byteLength(css) });
      return res.end(css);
    }
    if (req.method === "GET" && p === "/quiz.js") {
      const js = readFileSync(new URL("quiz.js", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/javascript; charset=utf-8", "content-length": Buffer.byteLength(js) });
      return res.end(js);
    }
    if (req.method === "GET" && p === "/quiz.css") {
      const css = readFileSync(new URL("quiz.css", CLIENT_DIR), "utf8");
      res.writeHead(200, { ...securityHeaders(), "content-type": "text/css; charset=utf-8", "content-length": Buffer.byteLength(css) });
      return res.end(css);
    }
    if (req.method === "GET" && p === "/quiz-emojis.json") {
      // Same emoji keyword data the desktop page-icon picker uses, so phones
      // can offer every emoji with keyword search.
      const md = readFileSync(new URL("../renderer/emoji-data.js", import.meta.url), "utf8");
      const m = /export const EMOJI_KEYWORDS = (\{[\s\S]*\});?\s*$/.exec(md);
      const body = m ? m[1] : "{}";
      res.writeHead(200, { ...securityHeaders(), "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) });
      return res.end(body);
    }
    if (req.method === "GET" && /^\/sounds\/[a-z]+\.wav$/.test(p)) {
      const file = p.slice("/sounds/".length);
      if (!SOUND_FILES.has(file)) return json(res, 404, { ok: false, error: "not found" });
      const wav = readFileSync(new URL(`../assets/sounds/${file}`, import.meta.url));
      res.writeHead(200, { ...securityHeaders(), "content-type": "audio/wav", "content-length": wav.length });
      return res.end(wav);
    }
    if (req.method === "GET" && /^\/join\/[A-Za-z0-9_-]+$/.test(p)) {
      const token = p.slice("/join/".length);
      const share = shares.get(token);
      if (!share || share.kind !== "quiz" || !rooms.get(token)) return html(res, 404, "<h1>Quiz room not found or expired</h1>");
      const index = readFileSync(new URL("quiz.html", CLIENT_DIR), "utf8");
      return html(res, 200, index, QUIZ_CSP);
    }
    if (req.method === "GET" && /^\/s\/[A-Za-z0-9_-]+$/.test(p)) {
      const token = p.slice(3);
      if (!shares.get(token)) return html(res, 404, "<h1>Share link not found or expired</h1>");
      const index = readFileSync(new URL("index.html", CLIENT_DIR), "utf8");
      const SHARE_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: http: https:; media-src 'self' http: https:; frame-src https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
      return html(res, 200, index, SHARE_CSP);
    }
    if (p === "/api/join" && req.method === "POST") {
      const ip = req.socket.remoteAddress || "unknown";
      if (limiter.isBlocked(ip)) return json(res, 429, { ok: false, error: "Too many attempts — try again later" });
      const body = await readJson(req);
      const share = shares.get(body.token);
      const name = String(body.name || "").trim().slice(0, 64);
      if (!share) { limiter.fail(ip); return json(res, 404, { ok: false, error: "Share link not found or expired" }); }
      if (!name) { limiter.fail(ip); return json(res, 400, { ok: false, error: "Name is required" }); }
      // Quiz rooms are gated by their own per-room join passcode; the workspace
      // sharing password is a workspace-page gate and must not be asked again.
      if (share.kind !== "quiz" && config.passwordHash && !verifyPassword(body.password, config)) {
        limiter.fail(ip);
        if (share.kind !== "quiz") appendAudit(root(), { type: "join", ok: false, actor: name, reason: "bad-password" });
        return json(res, 401, { ok: false, error: "Incorrect password" });
      }
      if (share.kind === "quiz") {
        const room = rooms.get(share.token);
        if (!room) return json(res, 404, { ok: false, error: "Quiz room not found or expired" });
        if (!room.verifyPasscode(body.passcode)) {
          limiter.fail(ip);
          return json(res, 401, { ok: false, error: "Incorrect passcode" });
        }
      }
      limiter.succeed(ip);
      const session = sessions.create({ shareToken: share.token, actor: name });
      if (share.kind === "quiz") {
        const qdata = quizShareData(share, session, { color: body.color, emoji: body.emoji });
        if (!qdata) return json(res, 404, { ok: false, error: "Quiz room not found or expired" });
        return json(res, 200, { ok: true, csrf: session.csrf, actor: name, ...qdata, serverNow: Date.now() }, { "set-cookie": sessionCookie(session.id) });
      }
      appendAudit(root(), { type: "join", ok: true, actor: name, session: session.id, share: { kind: share.kind, targetId: share.targetId } });
      const data = await shareData(share);
      return json(res, 200, { ok: true, csrf: session.csrf, actor: name, passwordSet: !!config.passwordHash, ...data }, { "set-cookie": sessionCookie(session.id) });
    }
    if (p === "/api/session" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind === "quiz") {
        const qdata = quizShareData(ctx.share, ctx.session);
        if (!qdata) return json(res, 410, { ok: false, error: "share no longer available" });
        return json(res, 200, { ok: true, csrf: ctx.session.csrf, actor: ctx.session.actor, ...qdata, serverNow: Date.now() });
      }
      const data = await shareData(ctx.share);
      return json(res, 200, { ok: true, csrf: ctx.session.csrf, actor: ctx.session.actor, passwordSet: !!config.passwordHash, ...data });
    }
    if (p === "/api/share" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind === "quiz") {
        const qdata = quizShareData(ctx.share, ctx.session);
        if (!qdata) return json(res, 410, { ok: false, error: "share no longer available" });
        return json(res, 200, { ok: true, ...qdata });
      }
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
    if (p === "/api/quiz/state" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "quiz") return json(res, 400, { ok: false, error: "not a quiz room" });
      const room = rooms.get(ctx.share.token);
      if (!room) return json(res, 410, { ok: false, error: "quiz room is no longer available" });
      if (!room.playerState(ctx.session.id)) room.addPlayer(ctx.session.id, ctx.session.actor);
      return json(res, 200, { ok: true, quiz: room.playerState(ctx.session.id), revision: room.revision, serverNow: Date.now() });
    }
    if (p === "/api/quiz/join-info" && req.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      const share = shares.get(token);
      if (!share || share.kind !== "quiz" || !rooms.get(token)) return json(res, 404, { ok: false, error: "Quiz room not found or expired" });
      const room = rooms.get(token);
      return json(res, 200, { ok: true, title: share.title || "Baseless quiz", backgroundImage: room?.settings?.backgroundImage || "", passcodeRequired: true });
    }
    if (p === "/api/quiz/media" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "quiz") return json(res, 400, { ok: false, error: "not a quiz room" });
      const room = rooms.get(ctx.share.token);
      const rel = String(url.searchParams.get("path") || "");
      if (!room || !/^assets\/[A-Za-z0-9._/-]+$/.test(rel) || rel.includes("..") || rel.includes("\\")) {
        return json(res, 400, { ok: false, error: "invalid media path" });
      }
      if (!room.hasMediaPath(rel)) return json(res, 404, { ok: false, error: "media not found" });
      const type = MEDIA_TYPES[extname(rel).toLowerCase()];
      if (!type) return json(res, 403, { ok: false, error: "unsupported media type" });
      try {
        const data = readFileSync(join(root(), rel));
        const range = parseRangeHeader(req.headers.range, data.length);
        if (range && range.invalid) {
          res.writeHead(416, { ...securityHeaders(), "content-range": `bytes */${data.length}` });
          return res.end();
        }
        if (range) {
          const chunk = data.subarray(range.start, range.end + 1);
          res.writeHead(206, {
            ...securityHeaders(), "content-type": type, "content-length": chunk.length, "accept-ranges": "bytes",
            "content-range": `bytes ${range.start}-${range.end}/${data.length}`,
          });
          return res.end(chunk);
        }
        res.writeHead(200, { ...securityHeaders(), "content-type": type, "content-length": data.length, "accept-ranges": "bytes" });
        return res.end(data);
      } catch {
        return json(res, 404, { ok: false, error: "media not found" });
      }
    }
    if (req.method === "POST" && p === "/api/quiz/answer") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      if (ctx.share.kind !== "quiz") return json(res, 400, { ok: false, error: "not a quiz room" });
      const room = rooms.get(ctx.share.token);
      if (!room) return json(res, 410, { ok: false, error: "quiz room is no longer available" });
      const body = await readJson(req);
      const payload = body.value !== undefined ? [body.value] : body.optionIds;
      const result = room.submitAnswer(ctx.session.id, body.questionId, payload, Date.now());
      if (!result.ok) {
        const error = String(result.error || "could not submit answer");
        const status = /already answered|time is up|not open|mismatch/i.test(error) ? 409 : 400;
        return json(res, status, { ok: false, error });
      }
      if (!result.duplicate) notifyRoom(ctx.share.token);
      return json(res, 200, { ok: true, accepted: true, duplicate: !!result.duplicate, revision: room.revision });
    }
    if (req.method === "POST" && p === "/api/quiz/vote-round") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      if (ctx.share.kind !== "quiz") return json(res, 400, { ok: false, error: "not a quiz room" });
      const room = rooms.get(ctx.share.token);
      if (!room) return json(res, 410, { ok: false, error: "quiz room is no longer available" });
      const result = room.voteRound(ctx.session.id, Date.now());
      if (!result.ok) return json(res, /disabled|no round/i.test(String(result.error || "")) ? 409 : 400, { ok: false, error: result.error || "could not vote" });
      if (!result.duplicate) notifyRoom(ctx.share.token);
      return json(res, 200, { ok: true, duplicate: !!result.duplicate, continued: !!result.continued, revision: room.revision });
    }
    if (p === "/api/tree" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "workspace") return json(res, 400, { ok: false, error: "not a workspace share" });
      const tree = await workspaceTreeFor(ctx.share);
      const view = workspaceShareView(ctx.share);
      return json(res, 200, { ok: true, tree, workspace: view.workspace, workspacePermission: view.workspacePermission, canEdit: (view.workspace && view.workspacePermission === "write") || Object.values(view.items).some((p) => p === "write") });
    }
    if (req.method === "GET" && /^\/api\/page\/[A-Za-z0-9_-]+$/.test(p)) {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "workspace") return json(res, 400, { ok: false, error: "not a workspace share" });
      const id = p.slice("/api/page/".length);
      let access;
      try { access = await workspacePageFor(ctx.share, id); }
      catch (e) { return json(res, Number(e.status) || 404, { ok: false, error: String(e.message || "page not found") }); }
      return json(res, 200, { ok: true, kind: "page", permission: access.permission, page: sanitizePage(access.page) });
    }
    if (req.method === "GET" && /^\/api\/table\/[A-Za-z0-9_-]+$/.test(p)) {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "workspace") return json(res, 400, { ok: false, error: "not a workspace share" });
      const tableId = p.slice("/api/table/".length);
      let access;
      try { access = await workspaceTableFor(ctx.share, tableId); }
      catch (e) { return json(res, Number(e.status) || 404, { ok: false, error: String(e.message || "database not found") }); }
      const view = workspaceShareView(ctx.share);
      // Include child pages that inherit access to this database (row pages).
      const els = await workspaceElements();
      const tree = visibleTree(els, view.items, { workspace: view.workspace, defaultPermission: view.workspacePermission });
      const dbItem = tree.find((t) => t.id === tableId);
      const childPages = tree.filter((t) => t.kind === "page" && (t.parent_id === tableId || t.depth > (dbItem?.depth ?? 0)) && els.find((e) => e.id === t.id && e.parent_id === tableId));
      return json(res, 200, { ok: true, kind: "database", permission: access.permission, table: sanitizeTable(access.table), tree });
    }
    if (p === "/api/media" && req.method === "GET") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      if (ctx.share.kind !== "workspace") return json(res, 400, { ok: false, error: "not a workspace share" });
      const rel = String(url.searchParams.get("path") || "");
      if (!/^assets\/[A-Za-z0-9._/-]+$/.test(rel) || rel.includes("..") || rel.includes("\\")) {
        return json(res, 400, { ok: false, error: "invalid media path" });
      }
      const type = MEDIA_TYPES[extname(rel).toLowerCase()];
      if (!type) return json(res, 403, { ok: false, error: "unsupported media type" });
      try {
        const data = readFileSync(join(root(), rel));
        const range = parseRangeHeader(req.headers.range, data.length);
        if (range && range.invalid) {
          res.writeHead(416, { ...securityHeaders(), "content-range": `bytes */${data.length}` });
          return res.end();
        }
        if (range) {
          const chunk = data.subarray(range.start, range.end + 1);
          res.writeHead(206, { ...securityHeaders(), "content-type": type, "content-length": chunk.length, "accept-ranges": "bytes", "content-range": `bytes ${range.start}-${range.end}/${data.length}` });
          return res.end(chunk);
        }
        res.writeHead(200, { ...securityHeaders(), "content-type": type, "content-length": data.length, "accept-ranges": "bytes" });
        return res.end(data);
      } catch { return json(res, 404, { ok: false, error: "media not found" }); }
    }
    if (req.method === "POST" && p === "/api/logout") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      sessions.delete(ctx.session.id);
      if (ctx.share.kind === "quiz") {
        const room = rooms.get(ctx.share.token);
        if (room) { room.removePlayer(ctx.session.id); notifyRoom(ctx.share.token); }
      } else {
        appendAudit(root(), { type: "logout", actor: ctx.session.actor, session: ctx.session.id });
      }
      return json(res, 200, { ok: true }, { "set-cookie": "baseless_web=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" });
    }
    if (req.method === "POST" && p === "/api/page/save") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      const body = await readJson(req);
      const targetPageId = ctx.share.kind === "workspace" ? String(body.id || "") : ctx.share.targetId;
      if (ctx.share.kind === "workspace") {
        if (!targetPageId) return json(res, 400, { ok: false, error: "id is required" });
        const els = await workspaceElements();
        if (workspaceAccess(ctx.share, els, targetPageId) !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      } else {
        if (ctx.share.kind !== "page") return json(res, 400, { ok: false, error: "not a page share" });
        if (ctx.share.permission !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      }
      if (typeof body.title !== "string" || typeof body.body !== "string") return json(res, 400, { ok: false, error: "title and body are required" });
      if (!body.base_hash) return json(res, 409, { ok: false, error: "base_hash required", conflict: true });
      const r = await requestCore("save_page", { id: targetPageId, title: body.title.slice(0, 500), body: body.body.slice(0, 200000), base_hash: String(body.base_hash), exclude_private: true });
      const conflict = !!r?.ok && r?.result?.conflict === true;
      const rawError = conflict ? String(r?.result?.error || "page changed") : (r?.ok ? "" : String(r?.error || "save failed"));
      appendAudit(root(), { type: "save_page", actor: ctx.session.actor, session: ctx.session.id, share: targetPageId, ok: !!r?.ok && !conflict, error: rawError });
      if (!r || !r.ok || conflict) {
        const status = /conflict|changed|stale/i.test(rawError) ? 409 : 400;
        return json(res, status, { ok: false, error: status === 409 ? "The page changed. Reload before saving." : rawError, conflict: status === 409 });
      }
      events.notify(ctx.share.token, { type: "changed", kind: "page", id: targetPageId });
      return json(res, 200, { ok: true, result: { content_hash: r.result?.content_hash || "", title: r.result?.title || body.title } });
    }
    if (req.method === "POST" && p === "/api/table/cell") {
      const ctx = shareForReq(req);
      if (ctx.error) return json(res, ctx.status, { ok: false, error: ctx.error });
      const bad = requireMutation(req, url, ctx);
      if (bad) return json(res, 403, { ok: false, error: bad });
      const body = await readJson(req);
      const targetTableId = ctx.share.kind === "workspace" ? String(body.tableId || "") : ctx.share.targetId;
      if (ctx.share.kind === "workspace") {
        if (!targetTableId) return json(res, 400, { ok: false, error: "tableId is required" });
        const els = await workspaceElements();
        if (workspaceAccess(ctx.share, els, targetTableId) !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      } else {
        if (ctx.share.kind !== "database") return json(res, 400, { ok: false, error: "not a database share" });
        if (ctx.share.permission !== "write") return json(res, 403, { ok: false, error: "read-only share" });
      }
      const rowId = String(body.rowId || ""); const key = String(body.key || "");
      if (!rowId || !key || body.value === undefined) return json(res, 400, { ok: false, error: "rowId, key and value are required" });
      const t = await requestCore("table", { tableId: targetTableId, raw: true, exclude_private: true });
      if (!t || !t.ok) return json(res, 404, { ok: false, error: "database not found" });
      const table = sanitizeTable(t.result);
      const col = table.column_defs.find((c) => (c.label || c.key) === key);
      if (!col) return json(res, 400, { ok: false, error: "unknown property" });
      if (col.read_only === true) return json(res, 400, { ok: false, error: "property is read-only" });
      if (!table.rows.some((r) => String(r.id) === rowId)) return json(res, 404, { ok: false, error: "row not found" });
      let value = body.value;
      if (col.field_type === "set" && Array.isArray(value)) value = value.map(String);
      const r = await requestCore("set_cell", { rowId, key: col.key, value, tableId: targetTableId, exclude_private: true });
      appendAudit(root(), { type: "set_cell", actor: ctx.session.actor, session: ctx.session.id, share: targetTableId, row: rowId, key: col.key, ok: !!r?.ok });
      if (!r || !r.ok) return json(res, 400, { ok: false, error: "Could not update cell" });
      events.notify(ctx.share.token, { type: "changed", kind: "database", id: targetTableId });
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
    } else if (kind === "quiz") {
      const r = await requestCore("page", { id: targetId, exclude_private: true });
      if (!r || !r.ok) throw new Error("quiz page not found");
      const page = r.result || {};
      if (page.private || page.properties?.private === true) throw new Error("private pages cannot be shared");
      if (page.properties?.page_type !== QUIZ_PAGE_TYPE) throw new Error("page is not a quiz page");
      const parsed = parseQuizPage(page);
      if (!parsed.questions.some((q) => q.valid)) throw new Error("quiz has no valid questions");
    } else if (kind === "workspace") {
      const infoRes = await requestCore("workspace_info", {});
      const info = infoRes.ok ? infoRes.result : null;
      if (!info?.allow_web) throw new Error("Enable Allow LAN web sharing in workspace settings first");
      const share = shares.add({ kind, targetId: "workspace", permission: "read", title: title || "Workspace" });
      appendAudit(root(), { type: "share-add", kind, targetId: "workspace", permission: "read" });
      onChange(state());
      const base = `http://${hostForAddress(bound.address, bound.port)}`;
      return { ...shares.get(share.token), url: `${base}/s/${share.token}` };
    } else throw new Error("invalid share kind");
    const share = shares.add({ kind, targetId, permission: kind === "quiz" ? "read" : permission, title });
    if (kind === "quiz") {
      const r = await requestCore("page", { id: targetId, exclude_private: true });
      const quiz = parseQuizPage(r.result || {});
      await enrichQuizMedia(quiz, async (tableId) => {
        const res = await requestCore("table", { tableId, raw: true, exclude_private: true });
        if (!res.ok) throw new Error(res.error || "table not found");
        return res.result;
      });
      quiz.settings.themeVars = resolveSlideshowTheme(quiz.settings.theme).vars;
      rooms.set(share.token, createQuizRoom({ quiz, code: share.token, hostToken: newToken(18), passcode: newJoinPasscode(), introMs: quiz.settings.intro === false ? 0 : INTRO_DEFAULT_MS }));
    }
    appendAudit(root(), { type: "share-add", kind, targetId, permission: kind === "quiz" ? "read" : permission });
    onChange(state());
    const base = `http://${hostForAddress(bound.address, bound.port)}`;
    return { ...shares.get(share.token), url: `${base}${kind === "quiz" ? "/join/" : "/s/"}${share.token}` };
  }

  function removeShare(token) {
    const share = shares.get(token);
    const ok = shares.remove(token);
    if (ok) {
      sessions.sessions.forEach((s, id) => { if (s.shareToken === token) sessions.delete(id); });
      const room = rooms.get(token);
      if (room) { notifyRoom(token, { type: "server-stopping" }); room.dispose(); rooms.delete(token); }
      quizQrCache.delete(token);
      appendAudit(root(), { type: "share-remove", kind: share?.kind || "page" });
      onChange(state());
    }
    return ok;
  }

  function quizState(token, host = false) {
    const room = rooms.get(String(token || ""));
    if (!room) return null;
    if (!host) return room.playerState("__none__");
    const st = room.hostState();
    const base = `http://${hostForAddress(bound.address, bound.port)}`;
    const joinUrl = `${base}/join/${token}`;
    const qrUrl = `${joinUrl}?passcode=${encodeURIComponent(room.joinPasscode)}`;
    let qrSvg = quizQrCache.get(token);
    if (!qrSvg) { qrSvg = qrSvgFor(qrUrl); quizQrCache.set(token, qrSvg); }
    const net = networkInfoForAddress(bound.address);
    return { ...st, joinUrl, qrUrl, qrSvg, bindAddress: bound.address, interfaceName: net.interfaceName, networkName: net.networkName };
  }

  function quizCommand(token, command, opts = {}) {
    const room = rooms.get(String(token || ""));
    if (!room) return { ok: false, error: "quiz room not found" };
    const result = room.hostCommand(command, Date.now(), opts || {});
    if (result.ok) notifyRoom(token);
    return result;
  }

  function quizTick(token, nowMs = Date.now()) {
    const room = rooms.get(String(token || ""));
    if (!room) return false;
    const changed = room.tick(nowMs);
    if (changed) notifyRoom(token);
    return changed;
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

  async function setWorkspaceShare(token, patch) {
    const share = shares.get(token);
    if (!share || share.kind !== "workspace") return null;
    const p = { ...(patch || {}) };
    if (p.workspacePermission === "write") {
      const infoRes = await requestCore("workspace_info", {});
      const info = infoRes.ok ? infoRes.result : null;
      if (!info?.allow_web || !info?.allow_web_writes) throw new Error("Enable workspace web writes before allowing editing");
      if (!config.passwordHash) throw new Error("Set a sharing password before allowing editing");
    }
    const out = shares.setWorkspaceShare(token, p);
    if (!out) return null;
    events.notify(token, { type: "changed", kind: "workspace" });
    onChange(state());
    return out;
  }

  function setItemPermission(token, id, permission) {
    const out = shares.setItemPermission(token, id, permission);
    if (!out) return null;
    events.notify(token, { type: "changed", kind: "workspace", id: String(id || "") });
    onChange(state());
    return out;
  }

  return {
    start, stop, addShare, removeShare, listShares: () => shares.list(), getState: state,
    setPassword, getConfig: () => config, getServer: () => server,
    quizState, quizCommand, quizTick, setWorkspaceShare, setItemPermission,
    listAddresses: () => [],
  };
}
