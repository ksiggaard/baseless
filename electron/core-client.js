// Spawns the Rust core binary and speaks the NDJSON protocol over stdio.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

export class CoreClient {
  constructor({ root, index, bin }) {
    this.root = root;
    this.index = index;
    this.bin = bin;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buf = "";
  }

  start() {
    const args = ["--root", this.root];
    if (this.index) args.push("--index", this.index);
    this.proc = spawn(this.bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (chunk) => this._onData(chunk));
    this.proc.stderr.on("data", (d) => process.stderr.write(`[core] ${d}`));
    this.proc.on("exit", (code) => {
      for (const { reject } of this.pending.values()) reject(new Error(`core exited (${code})`));
      this.pending.clear();
    });
    return this;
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
    if (!this.proc) throw new Error("core not started");
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ id, cmd, args }) + "\n");
    });
  }

  stop() {
    this.proc?.kill();
  }
}

export function resolveCoreBin(appDir) {
  const candidates = [
    process.env.BASELESS_CORE,
    `${appDir}/core/target/release/baseless-core`,
    `${appDir}/core/target/debug/baseless-core`,
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(`baseless-core binary not found (looked in: ${candidates.join(", ")})`);
}
