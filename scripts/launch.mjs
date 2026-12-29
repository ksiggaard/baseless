#!/usr/bin/env node
// Launcher for `npm start` (dev mode by default):
// - On Linux the Electron browser process must get its ozone backend on the
//   *command line* (app.commandLine is too late). Wayland sessions use native
//   Wayland so OS display scaling (including fractional) applies; KDE Wayland
//   with NVIDIA falls back to X11; other X11 sessions use X11.
// - In dev mode, watch core/src + Cargo.toml and rebuild the release binary;
//   on success the app restarts so it picks up the new core.
//   Renderer/preload changes are watched by electron/main.js and reload the window.
// Pass --prod to skip the watchers.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { watch } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { linuxElectronArgs } from "../electron/launch-args.js";
import { buildRendererFeatures } from "./build-renderer-features.mjs";

const require = createRequire(import.meta.url);
const electronPath = require("electron");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const watchMode = !process.argv.includes("--prod");
const extraArgs = process.argv.slice(2).filter((a) => a !== "--prod");
const nvidia = existsSync("/proc/driver/nvidia/version") || existsSync("/dev/nvidiactl");
const args = [".", ...extraArgs, ...linuxElectronArgs({ nvidia })];

function launch() {
  const child = spawn(electronPath, args, { stdio: "inherit", env: process.env });
  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    process.exit(code ?? 1);
  });
  return child;
}

await buildRendererFeatures({ watch: watchMode });
let current = launch();
if (watchMode) startCoreWatcher();

function startCoreWatcher() {
  const coreSrc = join(root, "core", "src");
  const coreCargo = join(root, "core", "Cargo.toml");
  let rebuilding = false;
  const rebuild = debounce(() => {
    if (rebuilding) return;
    rebuilding = true;
    console.log("\n[launch] core changed — rebuilding release binary…");
    const r = spawnSync("cargo", ["build", "--release", "--manifest-path", coreCargo], { stdio: "inherit" });
    rebuilding = false;
    if (r.status !== 0) { console.log("[launch] core build failed — keeping the running app."); return; }
    console.log("[launch] core rebuilt — restarting the app.");
    const old = current;
    old.removeAllListeners("exit");
    old.on("exit", () => {});
    old.kill();
    current = launch();
  }, 300);
  const opts = { recursive: true };
  for (const [p, o] of [[coreSrc, opts], [coreCargo, {}]]) {
    try {
      watch(p, o, () => rebuild()).on("error", () => {});
    } catch { /* recursive watch unavailable: rebuild manually */ }
  }
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
