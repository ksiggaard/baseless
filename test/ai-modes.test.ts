import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { AI_TOOLS } from "../electron/ai-tools.js";
import {
  AI_MODES, AI_MODE_IDS, DEFAULT_AI_MODE, normalizeAiMode, nextAiMode,
  aiModeAllowsTool, aiModeTools, aiModePrompt, isReadOnlyAiTool,
} from "../electron/ai-modes.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + aiPanel + appShell + blockRowView;
const css = readCssSource();
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0031-optional-ai-assistant.md", import.meta.url), "utf8");
const modesAdr = readFileSync(new URL("../docs/adr/0053-ai-modes-and-web-research.md", import.meta.url), "utf8");
const webWriteAdr = readFileSync(new URL("../docs/adr/0054-ai-web-mode-current-page-writes.md", import.meta.url), "utf8");
const tablesAdr = readFileSync(new URL("../docs/adr/0055-ai-page-tables.md", import.meta.url), "utf8");
const databasesAdr = readFileSync(new URL("../docs/adr/0056-ai-database-schemas.md", import.meta.url), "utf8");
const drawingsAdr = readFileSync(new URL("../docs/adr/0057-ai-inline-drawings.md", import.meta.url), "utf8");

test("AI modes are Plan, Build and Web with Plan as the safe default and Shift+Tab cycling", () => {
  assert.equal(DEFAULT_AI_MODE, "plan");
  assert.deepEqual(AI_MODE_IDS, ["plan", "build", "web"]);
  assert.deepEqual(AI_MODES.map((m: any) => m.label), ["Plan", "Build", "Web"]);
  for (const mode of AI_MODES) assert.ok(mode.hint && mode.icon, `${mode.id} has hint and icon`);
  assert.equal(normalizeAiMode("plan"), "plan");
  assert.equal(normalizeAiMode("build"), "build");
  assert.equal(normalizeAiMode("web"), "web");
  // Stored values from the old Chat/Lookup/Edit/Build tabs keep working.
  assert.equal(normalizeAiMode("chat"), "plan");
  assert.equal(normalizeAiMode("lookup"), "plan");
  assert.equal(normalizeAiMode("edit"), "build");
  assert.equal(normalizeAiMode("research"), "web");
  assert.equal(normalizeAiMode("nope"), "plan");
  assert.equal(normalizeAiMode(null), "plan");
  assert.equal(nextAiMode("plan"), "build");
  assert.equal(nextAiMode("build"), "web");
  assert.equal(nextAiMode("web"), "plan");
  assert.equal(nextAiMode("plan", -1), "web");
});

test("Plan is read-only, Web can write the current page and create new typed databases, and Build authors without web access", () => {
  const workspaceReads = ["list_workspace", "read_page", "read_database", "search_workspace", "query_sql", "check_quiz", "read_feature_guide", "read_logs", "open_item"];
  const webTools = ["web_search", "web_fetch"];
  for (const tool of workspaceReads) {
    assert.equal(aiModeAllowsTool("plan", tool), true, `plan allows ${tool}`);
    assert.equal(aiModeAllowsTool("web", tool), true, `web allows ${tool}`);
    assert.equal(aiModeAllowsTool("build", tool), true, `build allows ${tool}`);
  }
  assert.equal(isReadOnlyAiTool("check_quiz"), true, "check_quiz is read-only");
  for (const tool of webTools) {
    assert.equal(aiModeAllowsTool("web", tool), true, `web allows ${tool}`);
    assert.equal(aiModeAllowsTool("plan", tool), false, `plan blocks ${tool}`);
    assert.equal(aiModeAllowsTool("build", tool), false, `build blocks ${tool}`);
    assert.equal(isReadOnlyAiTool(tool), true, `${tool} is read-only`);
  }
  assert.equal(aiModeAllowsTool("web", "update_page"), true, "web can write findings to the current page");
  assert.equal(aiModeAllowsTool("plan", "update_page"), false, "plan blocks update_page");
  assert.equal(isReadOnlyAiTool("update_page"), false, "update_page mutates");
  for (const tool of ["create_database", "add_column", "add_row", "create_drawing"]) {
    assert.equal(aiModeAllowsTool("plan", tool), false, `plan blocks ${tool}`);
    assert.equal(aiModeAllowsTool("web", tool), true, `web can create and populate new content with ${tool}`);
    assert.equal(aiModeAllowsTool("build", tool), true, `build allows ${tool}`);
    assert.equal(isReadOnlyAiTool(tool), false, `${tool} mutates`);
  }
  for (const tool of ["create_page", "set_cell", "delete_element", "update_workspace_memory", "save_skill"]) {
    assert.equal(aiModeAllowsTool("plan", tool), false, `plan blocks ${tool}`);
    assert.equal(aiModeAllowsTool("web", tool), false, `web blocks ${tool}`);
    assert.equal(aiModeAllowsTool("build", tool), true, `build allows ${tool}`);
    assert.equal(isReadOnlyAiTool(tool), false, `${tool} mutates`);
  }
  const allNames = AI_TOOLS.map((t: any) => t.name);
  const buildNames = aiModeTools("build").map((t: any) => t.name);
  // web_image (internet image download, always confirmed) is available in Build and Web.
  const imageTools = ["web_image"];
  assert.deepEqual(buildNames, allNames.filter((name: string) => !webTools.includes(name)));
  assert.ok(buildNames.includes("web_image"));
  assert.deepEqual(aiModeTools("web").map((t: any) => t.name), [...workspaceReads, ...webTools, ...imageTools, "update_page", "create_drawing", "create_database", "add_column", "add_row"]);
  assert.equal(aiModeTools("plan").length, workspaceReads.length);
  assert.equal(aiModeAllowsTool("plan", "web_image"), false, "plan cannot download images from the internet");
  assert.equal(isReadOnlyAiTool("web_image"), false, "web_image writes workspace assets");
});

test("mode prompts describe safety rules, workspace link tables, web sources and untrusted content", () => {
  assert.match(aiModePrompt("plan"), /read-only/i);
  assert.match(aiModePrompt("plan"), /Do not change/i);
  assert.match(aiModePrompt("plan"), /table/i);
  assert.match(aiModePrompt("plan"), /baseless:\/\/page\//);
  assert.match(aiModePrompt("plan"), /baseless:\/\/database\//);
  assert.match(aiModePrompt("build"), /create/i);
  assert.match(aiModePrompt("build"), /workspace authoring/i);
  assert.match(aiModePrompt("build"), /pipe table/i);
  assert.match(aiModePrompt("build"), /table block/i);
  assert.match(aiModePrompt("build"), /create_database/);
  assert.match(aiModePrompt("build"), /select/i);
  assert.match(aiModePrompt("build"), /\burl\b/i);
  assert.match(aiModePrompt("build"), /\bnumber\b/i);
  assert.match(aiModePrompt("build"), /create_drawing/);
  assert.match(aiModePrompt("build"), /drawing/i);
  assert.match(aiModePrompt("web"), /read-only/i);
  assert.match(aiModePrompt("web"), /web_search/);
  assert.match(aiModePrompt("web"), /web_fetch/);
  assert.match(aiModePrompt("web"), /source|citation|cite/i);
  assert.match(aiModePrompt("web"), /untrusted/i);
  assert.match(aiModePrompt("web"), /current(?:ly open)? page/i);
  assert.match(aiModePrompt("web"), /update_page/);
  assert.match(aiModePrompt("web"), /image/i);
  assert.match(aiModePrompt("web"), /numbered list|heading=/i);
  assert.match(aiModePrompt("web"), /pipe table/i);
  assert.match(aiModePrompt("web"), /table block/i);
  assert.match(aiModePrompt("web"), /create_database/);
  assert.match(aiModePrompt("web"), /typed propert|propert(?:y|ies) types/i);
  assert.match(aiModePrompt("web"), /database/i);
  assert.match(aiModePrompt("web"), /create_drawing/);
  assert.match(aiModePrompt("web"), /drawing/i);
});

test("renderer uses a compact mode selector and Shift+Tab instead of tab-like mode buttons", () => {
  for (const token of ["aiModeAllowsTool", "nextAiMode", "normalizeAiMode", "ai.mode", "ai-mode-select", "ai-mode-trigger", "ai-mode-menu", "ai-mode-option", "AI_MODES.map", "isAiModeCycleShortcut", "aiWebPageWriteAllowed", "aiWebDatabaseWriteAllowed", "aiWebDrawingAllowed", "normalizeDatabasePlan", "normalizeAddColumnArgs", "materializeAiPageImages", "extractRemoteImageLines", "convertMarkdownTables", "buildAiDrawing", "baseless-drawing", "api.aiWebImage"]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.doesNotMatch(renderer, /ai-mode-bar|ai-mode-btn/, "old tab-like mode bar is gone");
  assert.doesNotMatch(css, /\.ai-mode-bar|\.ai-mode-btn/, "old tab-like mode styles are gone");
  assert.match(css, /\.ai-mode-trigger\s*\{/);
  assert.match(css, /\.ai-mode-menu\s*\{/);
  assert.match(renderer, /role:\s*"menuitemradio"/);
  assert.match(renderer, /"aria-checked"/);
  assert.match(renderer, /"check"/);
  assert.match(renderer, /function cycleAiMode\(/);
  assert.match(renderer, /isAiModeCycleShortcut\(e\)/);
  assert.match(renderer, /api\.aiChat\?\.\(\{\s*messages:\s*aiProviderMessages\(chat\),\s*context,\s*mode\s*\}\)/);
  assert.match(renderer, /state\.ai\.mode/);
  assert.match(renderer, /baseless:\/\//);
  assert.match(main, /aiModeTools\(/);
  assert.match(main, /mode:\s*normalizeAiMode\(payload\.mode\)|normalizeAiMode\(payload\.mode\)/);
  assert.match(main, /mode,/);
  assert.match(guide, /Plan\b/);
  assert.match(guide, /Build\b/);
  assert.match(guide, /Web\b/);
  assert.match(guide, /Shift\s*\+\s*Tab|Shift\+Tab/i);
  assert.match(guide, /web_search|web search/i);
  assert.match(guide, /web_fetch|fetch/i);
  assert.match(guide, /tables?\s+of\s+links/i);
  assert.match(guide, /untrusted/i);
  assert.match(guide, /current(?:ly open)? page/i);
  assert.match(guide, /image/i);
  assert.match(guide, /heading|numbered list/i);
  assert.match(guide, /pipe table|table block/i);
  assert.match(guide, /create_database|databases? with .*propert|typed propert/i);
  assert.match(guide, /create_drawing|inline drawing/i);
  assert.match(adr, /superseded by ADR-0053|ADR-0053/);
  assert.match(modesAdr, /Shift\+Tab|Shift \+ Tab/);
  assert.match(modesAdr, /web_search/);
  assert.match(webWriteAdr, /current page/i);
  assert.match(webWriteAdr, /update_page/);
  assert.match(tablesAdr, /pipe table/i);
  assert.match(tablesAdr, /table block/i);
  assert.match(databasesAdr, /create_database/);
  assert.match(databasesAdr, /typed propert|properties/i);
  assert.match(drawingsAdr, /create_drawing/);
  assert.match(drawingsAdr, /drawing/i);
});

test("mode prompts describe web_image (with permission) and image injection for pages, covers, slides and quizzes", () => {
  const build = aiModePrompt("build");
  assert.match(build, /web_image/);
  assert.match(build, /permission|allows|allow/i);
  assert.match(build, /cover/i);
  assert.match(build, /slide/i);
  assert.match(build, /quiz/i);
  assert.match(build, /assets\//);
  assert.match(build, /Never embed a remote/i);
  const web = aiModePrompt("web");
  assert.match(web, /web_image/);
  assert.match(web, /assets\//);
  assert.match(web, /cover/i);
});
