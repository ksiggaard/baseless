import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const workspaceView = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("Workspace view is split into switch, current and remote-hosting tabs", () => {
  assert.match(app, /workspaceTab:\s*"workspaces"/);
  const view = /function renderWorkspaceView\(\)[^{]*\{[\s\S]*?\n  \}/.exec(workspaceView)?.[0] ?? "";
  assert.ok(view, "found renderWorkspaceView");
  assert.match(view, /role: "tablist"/);
  assert.match(view, /class: "settings-tabs workspace-tabs"/);
  for (const label of ["Workspaces", "This workspace", "Remote hosting"]) {
    assert.ok(view.includes(`"${label}"`), `workspace tabs include ${label}`);
  }
  assert.match(view, /state\.workspaceTab = id/);
  assert.match(view, /class: "workspace-tab-panel/);
  assert.match(view, /activeTab === "workspaces"/);
  assert.match(view, /activeTab === "current"/);
  assert.match(view, /activeTab === "remote"/);
  assert.match(css, /\.workspace-tab-panel\s*\{/);
});

test("remote hosting tab explains sharing and control in plain language", () => {
  const view = /function renderWorkspaceView\(\)[^{]*\{[\s\S]*?\n  \}/.exec(workspaceView)?.[0] ?? "";
  assert.match(view, /Remote hosting/);
  assert.match(view, /share (?:a|this) workspace/i);
  assert.match(view, /more control|control over/i);
  assert.match(view, /Git hosting syncs pages and databases/i);
  assert.match(view, /S3 file storage/);
  assert.match(view, /optional/i);
});

test("workspace tabs keep switching, current settings and hosting in separate panels", () => {
  const view = /function renderWorkspaceView\(\)[^{]*\{[\s\S]*?\n  \}/.exec(workspaceView)?.[0] ?? "";
  const workspacePanel = /activeTab === "workspaces"[\s\S]*?activeTab === "current"/.exec(view)?.[0] ?? "";
  assert.ok(workspacePanel, "found workspaces tab branch");
  assert.match(workspacePanel, /otherCard/);
  const currentPanel = /activeTab === "current"[\s\S]*?activeTab === "remote"/.exec(view)?.[0] ?? "";
  assert.ok(currentPanel, "found current tab branch");
  assert.match(currentPanel, /currentCard/);
  assert.match(currentPanel, /contentCard/);
  assert.doesNotMatch(currentPanel, /otherCard|hostingHost|storageHost/);
  const remotePanel = /activeTab === "remote"[\s\S]*?\n\s*\}/.exec(view)?.[0] ?? "";
  assert.ok(remotePanel, "found remote tab branch");
  assert.match(remotePanel, /hostingHost/);
  assert.match(remotePanel, /storageHost/);
  assert.doesNotMatch(remotePanel, /currentCard|contentCard|otherCard/);
  assert.match(view, /if \(!docs\) drawStorageCard\(storageHost\);/);
});

test("guide documents the three Workspace view tabs and the remote hosting explanation", () => {
  assert.match(guide, /\*\*Workspaces\*\*/);
  assert.match(guide, /\*\*This workspace\*\*/);
  assert.match(guide, /\*\*Remote hosting\*\*/);
  assert.match(guide, /share (?:a|the) workspace/i);
  assert.match(guide, /control over/i);
});

test("workspace menu popup has enough contrast against the sidebar", () => {
  const menu = /\.workspace-menu\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(menu, "found workspace menu style");
  assert.match(menu, /background:\s*var\(--bg-deep\)/, "uses a distinct elevated surface");
  assert.match(menu, /border-color:\s*var\(--line-strong\)/, "uses a stronger border");
  assert.match(menu, /box-shadow:/, "lifts the popup off the sidebar");
});
