#!/usr/bin/env node
// Capture the marketing-site screenshots in `web/img/` from the real app.
//
// Launches Electron against a throwaway copy of the committed
// `dev-workspace/` ("Baseless Dev") showcase with a fresh userData dir, so the
// app uses its built-in default theme (the "Baseless" dark scheme: #12141a
// background, #6f8cff accent). Captures each scene at 1280×800 via CDP and
// converts to WebP.
//
// Usage: node scripts/capture-web-screenshots.mjs [--out web/img]
// Requires: built `baseless-core` (cargo build --release), `node_modules`
// (for Electron) and ImageMagick's `magick`/`convert` with WebP support.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const require = createRequire(join(root, "package.json"));
const electronPath = require("electron");
const { linuxElectronArgs } = await import(join(root, "electron/launch-args.js"));

const WIDTH = 1280;
const HEIGHT = 800;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const outDir = resolve(root, arg("out", "web/img"));

function coreBinary() {
  if (process.env.BASELESS_CORE) return process.env.BASELESS_CORE;
  for (const rel of ["core/target/release/baseless-core", "core/target/debug/baseless-core"]) {
    const p = join(root, rel);
    if (existsSync(p)) return p;
  }
  throw new Error("baseless-core binary not found; run cargo build --release --manifest-path core/Cargo.toml");
}

function toWebp(pngPath, webpPath) {
  const bin = spawnSync("magick", [pngPath, "-quality", "82", webpPath], { stdio: "inherit" });
  if (bin.status === 0) return;
  const fallback = spawnSync("convert", [pngPath, "-quality", "82", webpPath], { stdio: "inherit" });
  if (fallback.status !== 0) throw new Error(`failed to convert ${pngPath} to WebP`);
}

async function main() {
  const workspace = mkdtempSync(join(tmpdir(), "baseless-shots-ws-"));
  const userData = mkdtempSync(join(tmpdir(), "baseless-shots-config-"));
  cpSync(join(root, "dev-workspace"), workspace, { recursive: true });
  const port = 9500 + Math.floor(Math.random() * 400);
  const child = spawn(electronPath, [
    ".",
    `--remote-debugging-port=${port}`,
    "--no-sandbox",
    ...linuxElectronArgs({ nvidia: existsSync("/proc/driver/nvidia/version") || existsSync("/dev/nvidiactl") }),
  ], {
    cwd: root,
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
  child.stdout?.on("data", (d) => { log += d.toString(); });
  child.stderr?.on("data", (d) => { log += d.toString(); });

  let ws;
  let nextId = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolveMsg) => {
    const id = ++nextId;
    pending.set(id, resolveMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    const details = r.result?.exceptionDetails;
    if (details) throw new Error(details.exception?.description || details.text || "page evaluation failed");
    return r.result?.result?.value;
  };
  const waitFor = async (expression, timeoutMs = 15000) => {
    const end = Date.now() + timeoutMs;
    let last;
    while (Date.now() < end) {
      try {
        last = await evaluate(expression);
        if (last) return;
      } catch (e) { last = e; }
      await sleep(100);
    }
    throw new Error(`Timed out waiting for: ${expression}\nLast: ${String(last)}\nLog:\n${log.slice(-3000)}`);
  };
  const clickText = async (text, selector) => {
    const ok = await evaluate(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => (el.textContent || "").replace(/\\s+/g, " ").trim().includes(${JSON.stringify(text)}));
      const el = els[0];
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new MouseEvent("mousedown", init));
      el.dispatchEvent(new MouseEvent("mouseup", init));
      el.dispatchEvent(new MouseEvent("click", init));
      return true;
    })()`);
    if (!ok) throw new Error(`clickText: missing ${text} (${selector})`);
  };
  const capture = async (name) => {
    await sleep(600);
    const pngPath = join(outDir, `${name}.png`);
    const webpPath = join(outDir, `${name}.webp`);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    if (!shot.result?.data) throw new Error(`screenshot failed for ${name}`);
    writeFileSync(pngPath, Buffer.from(shot.result.data, "base64"));
    toWebp(pngPath, webpPath);
    rmSync(pngPath, { force: true });
    console.log(`captured ${webpPath}`);
  };

  try {
    const deadline = Date.now() + 20000;
    let target = null;
    while (Date.now() < deadline) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        target = list.find((x) => x.type === "page" && x.webSocketDebuggerUrl);
        if (target) break;
      } catch { /* still starting */ }
      await sleep(150);
    }
    if (!target) throw new Error(`Electron did not expose CDP on ${port}\n${log}`);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolveOpen, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP websocket open timed out")), 10000);
      ws.addEventListener("open", () => { clearTimeout(timer); resolveOpen(); }, { once: true });
      ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error("CDP websocket error")); }, { once: true });
    });
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    });
    await send("Runtime.enable");
    await send("Page.enable");

    // Exact 1280×800 viewport, DPR 1: matches the web pages' width/height attrs.
    await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await waitFor('!!document.querySelector(".sidebar") && !!document.querySelector(".newpage-item")');
    // Confirm the built-in default theme is active (not a saved theme/preset).
    await waitFor(`getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().toLowerCase() === "#12141a"`);

    mkdirSync(outDir, { recursive: true });

    // 1. Home view (hero).
    await evaluate(`document.querySelector('.sidebar-pinned-btn[data-tool="home"]')?.click()`);
    await waitFor('!!document.querySelector(".home-hero")');
    await waitFor('!document.body.innerText.includes("Loading Home") && document.body.innerText.includes("Pinned")');
    await capture("app-home");

    // 2. Projects database.
    await clickText("Projects", ".sidebar .item");
    await waitFor('document.querySelector(".db-title-input")?.value === "Projects" || document.querySelector(".page-title")?.value === "Projects"');
    await sleep(800);
    await capture("app-board");

    // 3. Chart gallery.
    await clickText("Chart gallery", ".sidebar .item");
    await waitFor('document.querySelector(".page-title")?.value === "Chart gallery"');
    await sleep(1200);
    await capture("app-charts");

    // 4. Formula cookbook.
    await clickText("Formula cookbook", ".sidebar .item");
    await waitFor('document.querySelector(".page-title")?.value === "Formula cookbook"');
    await sleep(800);
    await capture("app-formula");

    // 5. Every block type.
    await clickText("Every block type", ".sidebar .item");
    await waitFor('document.querySelector(".page-title")?.value === "Every block type"');
    await sleep(800);
    await capture("app-blocks");

    // 6. Tasks database.
    await clickText("Tasks", ".sidebar .item");
    await waitFor('document.querySelector(".db-title-input")?.value === "Tasks" || document.querySelector(".page-title")?.value === "Tasks"');
    await sleep(800);
    await capture("app-tasks");
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    try { child.kill("SIGTERM"); } catch { /* ignore */ }
    await Promise.race([new Promise((r) => child.once("exit", r)), sleep(2000)]);
    if (child.exitCode === null) { try { child.kill("SIGKILL"); } catch { /* ignore */ } }
    rmSync(workspace, { recursive: true, force: true });
    rmSync(userData, { recursive: true, force: true });
  }
}

await main();
