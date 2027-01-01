import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { copyClipboardText } from "../electron/renderer/clipboard.js";

const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const dbRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");

test("copyClipboardText prefers the native bridge and reports success", async () => {
  const calls: string[] = [];
  const bridge = { copyText: async (t: string) => { calls.push(t); return { ok: true }; } };
  assert.equal(await copyClipboardText("baseless://page/p1", { bridge }), true);
  assert.deepEqual(calls, ["baseless://page/p1"]);
  // A bridge failure is reported, not hidden.
  assert.equal(await copyClipboardText("x", { bridge: { copyText: async () => ({ ok: false, error: "denied" }) } }), false);
  assert.equal(await copyClipboardText("x", { bridge: { copyText: async () => { throw new Error("boom"); } } }), false);
});

test("copyClipboardText falls back to navigator.clipboard without a bridge", async () => {
  let written = "";
  const nav = { clipboard: { writeText: async (t: string) => { written = t; } } };
  assert.equal(await copyClipboardText("hello", { bridge: null, navigator: nav }), true);
  assert.equal(written, "hello");
  const failing = { clipboard: { writeText: async () => { throw new Error("denied"); } } };
  assert.equal(await copyClipboardText("hello", { bridge: null, navigator: failing }), false);
  assert.equal(await copyClipboardText("hello", { bridge: null, navigator: {} }), false);
});

test("clipboard writes are available through a main-process IPC bridge", () => {
  // Renderer permissions deny navigator.clipboard in the app window, so a
  // clipboard write must go through Electron's native clipboard (main process).
  assert.match(main, /ipcMain\.handle\(\s*"clipboard:write-text"/);
  assert.match(main, /clipboard\.writeText\(/);
  assert.match(preload, /copyText:\s*\(text\)\s*=>\s*ipcRenderer\.invoke\("clipboard:write-text"/);
});

test("sidebar Copy link only reports success when the clipboard write succeeded", () => {
  const action = /if \(action === "copy-link"\) \{[\s\S]*?\n    \}/.exec(sidebarFeature)?.[0] ?? "";
  assert.ok(action, "found copy-link action");
  assert.match(action, /copyClipboardText\(link\)/);
  assert.match(action, /showToast\(copied \? `Link copied: \$\{link\}` : "Could not copy link"\)/);
  assert.doesNotMatch(action, /navigator\.clipboard/);
});

test("database row Copy link uses the clipboard bridge and reports failures", () => {
  assert.match(dbRowMenus, /copyClipboardText\(link\)/);
  assert.match(dbRowMenus, /Could not copy link/);
  assert.doesNotMatch(dbRowMenus, /navigator\.clipboard\.writeText\(link\)/);
});

test("link block Copy link uses the clipboard bridge and reports failures", () => {
  const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
  assert.match(blockControls, /copyClipboardText\(info\.url\)/);
  assert.match(blockControls, /Link copied/);
  assert.match(blockControls, /Could not copy link/);
  assert.doesNotMatch(blockControls, /navigator\.clipboard\?\.writeText\(info\.url\)/);
});
