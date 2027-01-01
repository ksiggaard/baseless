// Spawns the Rust core binary and speaks the NDJSON protocol over stdio.
// Also owns the candidate list for locating the binary (dev vs packaged).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

export class CoreClient {
  constructor({ root, index, bin, onLog = null }) {
    this.root = root;
    this.index = index;
    this.bin = bin;
    this.onLog = typeof onLog === "function" ? onLog : null;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buf = "";
    this.failed = null;
  }

  start() {
    const args = ["--root", this.root];
    if (this.index) args.push("--index", this.index);
    let child;
    try {
      child = spawn(this.bin, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    } catch (e) {
      this._failAll(new Error(`core failed to start: ${(e && e.message) || e}`));
      return this;
    }
    this.proc = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => this._onData(chunk));
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d) => {
      process.stderr.write(`[core] ${d}`);
      // Forward actual core warnings/errors (not every stderr line) to the app log.
      for (const line of String(d).split(/\r?\n/)) {
        const t = line.trim();
        if (t && /\b(warn(ing)?|error|panic|fatal)\b/i.test(t) && this.onLog) {
          try { this.onLog({ level: /\b(warn(ing)?)\b/i.test(t) && !/\b(error|panic|fatal)\b/i.test(t) ? "warn" : "error", message: t }); } catch { /* ignore */ }
        }
      }
    });
    child.on("error", (err) => {
      if (this.onLog) { try { this.onLog({ level: "error", message: `core failed to start: ${(err && err.message) || err}` }); } catch { /* ignore */ } }
      this._failAll(new Error(`core failed to start: ${(err && err.message) || err}`));
    });
    child.stdin.on("error", (err) => this._failAll(new Error(`core input failed: ${(err && err.message) || err}`)));
    child.on("exit", (code) => this._failAll(new Error(`core exited (${code})`)));
    return this;
  }

  _failAll(err) {
    if (!this.failed) this.failed = err;
    for (const { reject } of this.pending.values()) reject(err || this.failed);
    this.pending.clear();
  }

  _onData(chunk) {
    this.buf += chunk;
    let idx;
    while ((idx = this.buf.indexOf("\n")) !== -1) {
      const line = this.buf.slice(0, idx).trim();
      this.buf = this.buf.slice(idx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      const entry = this.pending.get(msg.id);
      if (!entry) continue;
      this.pending.delete(msg.id);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new Error(msg.error || "core error"));
    }
  }

  request(cmd, args = {}) {
    if (this.failed) return Promise.reject(this.failed);
    if (!this.proc) return Promise.reject(new Error("core not started"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.proc.stdin.write(JSON.stringify({ id, cmd, args }) + "\n");
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
    });
  }

  stop() {
    try { this.proc?.kill(); } catch { /* ignore */ }
  }
}

/**
 * Ordered list of places to look for the core binary. `BASELESS_CORE` wins;
 * a packaged app ships the binary under `resources/` (extraResources in the
 * electron-builder config); a dev checkout uses core/target/{release,debug}.
 * Deduplicated because packaged `resourcesPath` and `appDir` can overlap.
 */
export function coreBinCandidates({
  appDir,
  env = process.env,
  platform = process.platform,
  resourcesPath = process.resourcesPath,
  packaged = false,
} = {}) {
  const exe = platform === "win32" ? "baseless-core.exe" : "baseless-core";
  const out = [];
  const push = (p) => { if (p && !out.includes(p)) out.push(p); };
  push(env && env.BASELESS_CORE);
  if (packaged && resourcesPath) push(`${resourcesPath}/${exe}`);
  push(`${appDir}/core/target/release/${exe}`);
  push(`${appDir}/core/target/debug/${exe}`);
  return out;
}

export function resolveCoreBin(appDir, packaged = false) {
  const candidates = coreBinCandidates({
    appDir,
    env: process.env,
    platform: process.platform,
    resourcesPath: process.resourcesPath,
    packaged: !!packaged,
  });
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(`baseless-core binary not found (looked in: ${candidates.join(", ")})`);
}
