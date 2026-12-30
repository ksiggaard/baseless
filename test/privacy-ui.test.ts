import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const libraryView = readFileSync(new URL("../electron/renderer/features/library-view.ts", import.meta.url), "utf8");
const workspaceView = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
const viewCoverChrome = readFileSync(new URL("../electron/renderer/features/view-cover-chrome.ts", import.meta.url), "utf8");
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const renderer = app + viewCoverChrome + sidebarFeature;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const guideAi = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0036-private-items.md", import.meta.url), "utf8");

test("UI exposes Private as a separate visible state from Lock and wires set_private", () => {
  assert.match(app, /import \{[^}]*isElementPrivate/);
  assert.match(app, /set_private/);
  assert.match(renderer, /Keep private from AI & MCP/);
  assert.match(renderer, /Allow AI & MCP access/);
  assert.match(renderer, /Private \(inherited from parent\)/);
  assert.match(renderer, /renderPrivateBadge/);
  assert.match(renderer, /private-badge/);
  assert.match(renderer, /private-mark/);
  assert.match(libraryView, /library-tag-private/);
  assert.match(css, /\.private-badge/);
  assert.match(css, /\.private-mark/);
  assert.match(css, /\.ai-private-note/);
  assert.match(app, /Hidden from AI and MCP|hidden from AI and MCP/);
});

test("built-in AI client requests all use exclude_private and block private context/tools", () => {
  assert.match(aiPanel, /function aiRequest\(/);
  assert.match(aiPanel, /exclude_private: true/);
  assert.match(aiPanel, /every request made on behalf of the built-in assistant excludes private items/i);
  const region = aiPanel.slice(aiPanel.indexOf("function aiCoreMutate("), aiPanel.indexOf("function renderAiSettingsCard()"));
  assert.ok(region.length > 1000);
  assert.ok(!/api\.request\(/.test(region), "AI tool execution must not bypass aiRequest");
  assert.match(aiPanel, /Private item — hidden from the assistant and not included in context/);
  assert.match(aiPanel, /aiContextLabel\(aiContextSnapshot\(\)\)/);
});

test("workspace UI explains Private vs Lock and Git caveat", () => {
  assert.match(workspaceView, /Lock only blocks edits/);
  assert.match(workspaceView, /marked Private/);
  assert.match(workspaceView, /syncs with Git/);
});

test("bundled guide and ADR document private items and hard AI/MCP blocks", () => {
  assert.match(guideAi, /Private/);
  assert.match(guideAi, /hidden from AI/i);
  assert.match(guideAi, /query_sql|SQL/);
  assert.match(guidePages, /Private/);
  assert.match(commands, /set_private/);
  assert.match(adr, /Private/);
  assert.match(adr, /exclude_private/);
});
