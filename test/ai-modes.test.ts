import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { AI_TOOLS } from "../electron/ai-tools.js";
import {
  AI_MODES, AI_MODE_IDS, DEFAULT_AI_MODE, normalizeAiMode,
  aiModeAllowsTool, aiModeTools, aiModePrompt, isReadOnlyAiTool,
} from "../electron/ai-modes.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0031-optional-ai-assistant.md", import.meta.url), "utf8");

test("AI modes include chat, lookup, edit and build with chat as the safe default", () => {
  assert.equal(DEFAULT_AI_MODE, "chat");
  assert.deepEqual(AI_MODE_IDS, ["chat", "lookup", "edit", "build"]);
  assert.deepEqual(AI_MODES.map((m: any) => m.label), ["Chat", "Lookup", "Edit", "Build"]);
  assert.equal(normalizeAiMode("lookup"), "lookup");
  assert.equal(normalizeAiMode("edit"), "edit");
  assert.equal(normalizeAiMode("build"), "build");
  assert.equal(normalizeAiMode("nope"), "chat");
  assert.equal(normalizeAiMode(null), "chat");
});

test("chat and lookup modes are strictly read-only", () => {
  for (const mode of ["chat", "lookup"]) {
    for (const tool of ["list_workspace", "read_page", "read_database", "search_workspace", "query_sql", "open_item"]) {
      assert.equal(aiModeAllowsTool(mode, tool), true, `${mode} allows ${tool}`);
      assert.equal(isReadOnlyAiTool(tool), true);
    }
    for (const tool of ["create_page", "update_page", "create_database", "add_column", "set_cell", "add_row", "delete_element", "update_workspace_memory", "save_skill"]) {
      assert.equal(aiModeAllowsTool(mode, tool), false, `${mode} blocks ${tool}`);
      assert.equal(isReadOnlyAiTool(tool), false);
    }
    const names = aiModeTools(mode).map((t: any) => t.name);
    assert.ok(!names.includes("create_page") && !names.includes("set_cell"));
  }
});

test("edit mode only allows minor edits inside context; build allows the full toolkit", () => {
  for (const tool of ["update_page", "set_cell", "add_row", "rename_element", "read_page", "read_database"]) {
    assert.equal(aiModeAllowsTool("edit", tool), true, `edit allows ${tool}`);
  }
  for (const tool of ["create_page", "create_database", "add_column", "delete_element", "delete_row", "delete_column", "delete_view", "upsert_view", "add_section", "update_workspace", "update_workspace_memory", "update_client_memory", "save_skill", "delete_skill", "clean_orphaned_assets"]) {
    assert.equal(aiModeAllowsTool("edit", tool), false, `edit blocks ${tool}`);
  }
  const all = AI_TOOLS.map((t: any) => t.name);
  assert.deepEqual(aiModeTools("build").map((t: any) => t.name), all);
  assert.equal(aiModeTools("edit").length, 10);
});

test("mode prompts describe the safety rules and lookup link tables", () => {
  assert.match(aiModePrompt("chat"), /read-only/i);
  assert.match(aiModePrompt("chat"), /Do not change/i);
  assert.match(aiModePrompt("lookup"), /read-only/i);
  assert.match(aiModePrompt("lookup"), /table/i);
  assert.match(aiModePrompt("lookup"), /baseless:\/\/page\//);
  assert.match(aiModePrompt("lookup"), /baseless:\/\/database\//);
  assert.match(aiModePrompt("edit"), /current context/i);
  assert.match(aiModePrompt("edit"), /Tell the user|tell the user/i);
  assert.match(aiModePrompt("edit"), /before changing/i);
  assert.match(aiModePrompt("build"), /create/i);
  assert.match(aiModePrompt("build"), /broad/i);
});

test("renderer and main wire modes into the panel, chat requests and tool gating", () => {
  for (const token of ["aiModeAllowsTool", "normalizeAiMode", "ai.mode", "ai-mode-bar", "AI_MODES.map"]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  assert.match(app, /api\.aiChat\?\.\(\{\s*messages:\s*aiProviderMessages\(chat\),\s*context,\s*mode\s*\}\)/);
  assert.match(app, /function aiEditToolAllowed\(/);
  assert.match(app, /state\.ai\.mode/);
  assert.match(app, /baseless:\/\//);
  assert.match(main, /aiModeTools\(/);
  assert.match(main, /mode:\s*normalizeAiMode\(payload\.mode\)|normalizeAiMode\(payload\.mode\)/);
  assert.match(main, /mode,/);
  assert.match(guide, /Chat mode|Chat\b/);
  assert.match(guide, /Lookup\b/);
  assert.match(guide, /Edit\b/);
  assert.match(guide, /Build\b/);
  assert.match(guide, /tables?\s+of\s+links/i);
  assert.match(adr, /Chat mode|modes/i);
});
