import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { linuxElectronArgs } from "../../electron/launch-args.js";

const require = createRequire(import.meta.url);
const electronPath = require("electron") as string;
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export interface AppSession {
  workspace: string;
  userData: string;
  errors: string[];
  eval<T = any>(expression: string): Promise<T>;
  evaluate<T = any>(expression: string): Promise<T>;
  waitFor(expression: string, timeoutMs?: number): Promise<void>;
  click(selector: string): Promise<void>;
  clickText(text: string, opts?: { selector?: string; exact?: boolean; index?: number }): Promise<void>;
  clickTitle(title: string, opts?: { exact?: boolean }): Promise<void>;
  waitForText(text: string, timeoutMs?: number): Promise<void>;
  key(key: string, opts?: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean }): Promise<void>;
  setInput(selector: string, value: string): Promise<void>;
  blur(selector: string): Promise<void>;
  bodyText(): Promise<string>;
  close(): Promise<void>;
}

function coreBinary(): string {
  if (process.env.BASELESS_CORE) return process.env.BASELESS_CORE;
  for (const rel of ["core/target/release/baseless-core", "core/target/debug/baseless-core"]) {
    const p = join(repoRoot, rel);
    if (existsSync(p)) return p;
  }
  throw new Error("baseless-core binary not found; run cargo build --release --manifest-path core/Cargo.toml");
}

export function freshWorkspace(name = "E2E Workspace"): string {
  const dir = mkdtempSync(join(tmpdir(), "baseless-e2e-ws-"));
  mkdirSync(join(dir, "docs"), { recursive: true });
  mkdirSync(join(dir, "log"), { recursive: true });
  writeFileSync(join(dir, "workspace.json"), JSON.stringify({ name, readonly: false, schema_version: 1 }, null, 2) + "\n");
  return dir;
}

/** Copy the committed `dev-workspace/` showcase into a temp dir for a test run. */
export function sampleWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "baseless-e2e-sample-"));
  cpSync(join(repoRoot, "dev-workspace"), dir, { recursive: true });
  return dir;
}

export async function launchApp(opts: { workspace?: string; port?: number } = {}): Promise<AppSession> {
  const workspace = opts.workspace ?? freshWorkspace();
  const userData = mkdtempSync(join(tmpdir(), "baseless-e2e-config-"));
  const port = opts.port ?? 9300 + Math.floor(Math.random() * 500);
  const args = [
    ".",
    `--remote-debugging-port=${port}`,
    "--no-sandbox",
    ...linuxElectronArgs({ nvidia: existsSync("/proc/driver/nvidia/version") || existsSync("/dev/nvidiactl") }),
  ];
  const child: ChildProcess = spawn(electronPath, args, {
    cwd: repoRoot,
    env: {
      ...process.env,
      BASELESS_ROOT: workspace,
      XDG_CONFIG_HOME: userData,
      BASELESS_CORE: coreBinary(),
      ELECTRON_DISABLE_SECURITY_WARNINGS: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout?.on("data", (d: Buffer) => { log += d.toString(); });
  child.stderr?.on("data", (d: Buffer) => { log += d.toString(); });
  const errors: string[] = [];
  let ws: WebSocket | null = null;
  let nextId = 0;
  const pending = new Map<number, (msg: any) => void>();
  let closed = false;

  const deadline = Date.now() + 20000;
  let target: any = null;
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as any[];
      target = list.find((x) => x.type === "page" && x.webSocketDebuggerUrl);
      if (target) break;
    } catch { /* app still starting */ }
    await sleep(150);
  }
  if (!target) {
    child.kill();
    throw new Error(`Electron did not expose CDP on ${port}\n${log}`);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("CDP websocket open timed out")), 10000);
    ws!.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    ws!.addEventListener("error", () => { clearTimeout(timer); reject(new Error("CDP websocket error")); }, { once: true });
  });
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const resolve = pending.get(msg.id)!;
      pending.delete(msg.id);
      resolve(msg);
      return;
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "exception";
      errors.push(String(desc));
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      errors.push((msg.params.args || []).map((a: any) => a.value ?? a.description ?? "").join(" "));
    }
    if (msg.method === "Log.entryAdded" && msg.params?.entry?.level === "error") {
      errors.push(String(msg.params.entry.text || ""));
    }
  });
  const send = (method: string, params: Record<string, unknown> = {}): Promise<any> => new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws!.send(JSON.stringify({ id, method, params }));
  });
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
  await send("Page.bringToFront").catch(() => {});

  const evaluate = async <T = any>(expression: string): Promise<T> => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    const details = r.result?.exceptionDetails;
    if (details) throw new Error(details.exception?.description || details.text || "page evaluation failed");
    return r.result?.result?.value as T;
  };
  const waitFor = async (expression: string, timeoutMs = 12000): Promise<void> => {
    const end = Date.now() + timeoutMs;
    let last: unknown;
    while (Date.now() < end) {
      try {
        last = await evaluate(expression);
        if (last) return;
      } catch (e) { last = e; }
      await sleep(100);
    }
    const text = await evaluate<string>("document.body?.innerText?.slice(0, 1200) || ''").catch(() => "");
    throw new Error(`Timed out waiting for: ${expression}\nLast: ${String(last)}\nBody: ${text}\nLog:\n${log.slice(-3000)}`);
  };
  const session: AppSession = {
    workspace,
    userData,
    errors,
    eval: evaluate,
    evaluate,
    waitFor,
    async click(selector) {
      const ok = await evaluate<boolean>(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
        el.dispatchEvent(new MouseEvent("mousedown", init));
        el.dispatchEvent(new MouseEvent("mouseup", init));
        el.dispatchEvent(new MouseEvent("click", init));
        return true;
      })()`);
      assert.ok(ok, `click: missing ${selector}`);
    },
    async clickText(text, opts = {}) {
      const selector = opts.selector ?? "button, [role=button], [role=menuitem], .menu-row, .sidebar .item, .item";
      const ok = await evaluate<boolean>(`(() => {
        const sel = ${JSON.stringify(selector)};
        const wanted = ${JSON.stringify(text)};
        const exact = ${opts.exact === true};
        const idx = ${opts.index ?? 0};
        const els = [...document.querySelectorAll(sel)].filter((el) => {
          const t = (el.textContent || "").replace(/\\s+/g, " ").trim();
          return exact ? t === wanted : t.includes(wanted);
        });
        const el = els[idx];
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
        el.dispatchEvent(new MouseEvent("mousedown", init));
        el.dispatchEvent(new MouseEvent("mouseup", init));
        el.dispatchEvent(new MouseEvent("click", init));
        return true;
      })()`);
      assert.ok(ok, `clickText: missing ${text}`);
    },
    async clickTitle(title, opts = {}) {
      const ok = await evaluate<boolean>(`(() => {
        const wanted = ${JSON.stringify(title)};
        const exact = ${opts.exact === true};
        const els = [...document.querySelectorAll("[title]")].filter((el) => {
          const t = el.getAttribute("title") || "";
          return exact ? t === wanted : t.includes(wanted);
        });
        const el = els[0];
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
        el.dispatchEvent(new MouseEvent("mousedown", init));
        el.dispatchEvent(new MouseEvent("mouseup", init));
        el.dispatchEvent(new MouseEvent("click", init));
        return true;
      })()`);
      assert.ok(ok, `clickTitle: missing ${title}`);
    },
    async waitForText(text, timeoutMs = 10000) {
      await waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`, timeoutMs);
    },
    async key(key, opts = {}) {
      await evaluate(`(() => {
        const target = document.activeElement || document.body;
        const init = {
          key: ${JSON.stringify(key)},
          bubbles: true,
          cancelable: true,
          ctrlKey: ${opts.ctrl === true},
          metaKey: ${opts.meta === true},
          shiftKey: ${opts.shift === true},
          altKey: ${opts.alt === true},
        };
        target.dispatchEvent(new KeyboardEvent("keydown", init));
        target.dispatchEvent(new KeyboardEvent("keyup", init));
      })()`);
    },
    async setInput(selector, value) {
      const ok = await evaluate<boolean>(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        el.focus?.();
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
        setter ? setter.call(el, ${JSON.stringify(value)}) : (el.value = ${JSON.stringify(value)});
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      })()`);
      assert.ok(ok, `setInput: missing ${selector}`);
    },
    async blur(selector) {
      const ok = await evaluate<boolean>(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        let fired = false;
        const mark = () => { fired = true; };
        el.addEventListener("blur", mark, { once: true });
        el.blur();
        el.removeEventListener("blur", mark);
        if (!fired) el.dispatchEvent(new FocusEvent("blur"));
        return true;
      })()`);
      assert.ok(ok, `blur: missing ${selector}`);
    },
    async bodyText() {
      return evaluate<string>("document.body.innerText");
    },
    async close() {
      if (closed) return;
      closed = true;
      try { ws?.close(); } catch { /* ignore */ }
      try { child.kill("SIGTERM"); } catch { /* ignore */ }
      await Promise.race([
        new Promise<void>((resolve) => child.once("exit", () => resolve())),
        sleep(2000),
      ]);
      if (child.exitCode === null) { try { child.kill("SIGKILL"); } catch { /* ignore */ } }
      rmSync(workspace, { recursive: true, force: true });
      rmSync(userData, { recursive: true, force: true });
    },
  };
  try {
    await waitFor('!!document.querySelector(".sidebar") && !!document.querySelector(".newpage-item")', 15000);
  } catch (e) {
    await session.close();
    throw e;
  }
  return session;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
