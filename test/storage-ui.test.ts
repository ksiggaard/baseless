import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const storageCard = readFileSync(new URL("../electron/renderer/features/storage-card.ts", import.meta.url), "utf8");
const imageBlock = readFileSync(new URL("../electron/renderer/features/image-block-view.ts", import.meta.url), "utf8");
const iconPicker = readFileSync(new URL("../electron/renderer/features/icon-picker.ts", import.meta.url), "utf8");
const workspaceView = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0083-s3-workspace-storage.md", import.meta.url), "utf8");
const readme = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("main wires workspace S3 storage IPC, custom asset protocol and on-demand file reads", () => {
  for (const token of [
    "./workspace-storage.js", "./s3-client.js",
    "protocol.registerSchemesAsPrivileged", "baseless-asset",
    "storage:info", "storage:save", "storage:test", "storage:select", "storage:sync",
    "storage:download", "storage:remove-local", "storage:delete-remote",
    "ensureLocalFile", "mimeTypeForPath", "validateStorageConnection",
  ]) {
    assert.ok(main.includes(token) || readFileSync(new URL("../electron/workspace-storage.js", import.meta.url), "utf8").includes(token) || readFileSync(new URL("../electron/s3-client.js", import.meta.url), "utf8").includes(token), `wires ${token}`);
  }
  for (const channel of ["storage:info", "storage:save", "storage:test", "storage:select", "storage:sync", "storage:download", "storage:remove-local", "storage:delete-remote"]) {
    assert.ok(main.includes(`ipcMain.handle("${channel}"`), `main handles ${channel}`);
  }
  assert.match(main, /protocol\.handle\("baseless-asset"/);
  assert.match(main, /ensureLocalFile\(currentRoot/);
});

test("preload exposes renderer-safe storage calls", () => {
  for (const [api, channel] of [
    ["storageInfo", "storage:info"], ["storageSave", "storage:save"], ["storageTest", "storage:test"],
    ["storageSelect", "storage:select"], ["storageSync", "storage:sync"], ["storageDownload", "storage:download"],
    ["storageRemoveLocal", "storage:remove-local"], ["storageDeleteRemote", "storage:delete-remote"],
  ] as const) {
    assert.match(preload, new RegExp(`${api}:`), `preload exposes ${api}`);
    assert.ok(preload.includes(`"${channel}"`), `preload invokes ${channel}`);
  }
});

test("Workspace view renders the S3 storage card with selection, modes, overview and actions", () => {
  for (const token of [
    "drawStorageCard", "storage-hosting-host", "S3 file storage", "Root folder", "Sync selected",
    "Stored in S3", "Select all", "api.storageInfo", "api.storageSave", "api.storageTest",
    "api.storageSelect", "api.storageSync", "api.storageDownload", "api.storageRemoveLocal",
    "api.storageDeleteRemote", "baseless-asset://workspace/",
  ]) {
    assert.ok((app + workspaceView + storageCard + iconPicker).includes(token), `renderer includes ${token}`);
  }
  assert.match(workspaceView, /if \(!docs\) drawStorageCard\(storageHost\)/);
  assert.match(storageCard, /function drawStorageCard\(host: any\)/);
  assert.match(storageCard, /Local first \+ S3 backup|info\.modes/);
  assert.match(storageCard, /storage-download|storage-remove-local|storage-delete-remote/);
  assert.match(app + storageCard + imageBlock, /crossorigin/);
  assert.match(storageCard, /regionPlaceholder \|\| "eu-central-1"/, "custom region example uses a European region");
  assert.doesNotMatch(storageCard, /regionPlaceholder \|\| "us-east-1"/);
  assert.match(css, /\.storage-hosting-card\s*\{/);
  assert.match(css, /\.storage-usage-grid\s*\{/);
  assert.match(css, /\.storage-file-list\s*\{/);
  assert.match(css, /\.storage-status-/);
});

test("guide and ADR document workspace S3 storage, root folders, modes and overview", () => {
  for (const phrase of ["S3 file storage", "S3-compatible", "Root folder", "prefix", "Local first", "backup", "load on demand", "selected", "stored in S3", "workspace.json", ".baseless/"]) {
    assert.match(guide, new RegExp(phrase, "i"), `guide mentions ${phrase}`);
  }
  assert.match(commands, /storage/);
  assert.match(guide, /Baseless 0\.2\.80|workspace/i);
  assert.match(adr, /S3/);
  assert.match(adr, /workspace/i);
  assert.match(readme, /0083-s3-workspace-storage\.md/);
});
