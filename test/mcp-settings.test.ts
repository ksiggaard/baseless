import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const guideAi = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const guideWorkspace = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");

test("MCP has an app-wide off-by-default switch in Settings and a workspace toggle in Workspace", () => {
  assert.match(app, /Enable MCP access for this installation \(off by default\)/);
  assert.match(app, /Allow MCP access to this workspace/);
  assert.match(app, /workspace_set_mcp/);
  assert.match(app, /mcpEnabled: r\.prefs\?\.mcpEnabled === true/);
  assert.match(app, /allowMcp/);
  const appCard = /function renderApplicationSettingsCard\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(appCard, /MCP access/);
  const wsView = /function renderWorkspaceView\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(wsView, /Allow MCP access to this workspace/);
});

test("bundled guide documents MCP gates, tools, recent workspace switching and workspace policy", () => {
  assert.match(guideAi, /MCP/);
  assert.match(guideAi, /off by default/i);
  assert.match(guideAi, /read-only/i);
  assert.match(guideAi, /list_workspaces/);
  assert.match(guideAi, /switch_workspace/);
  assert.match(guideAi, /allow_mcp|Allow MCP access/);
  assert.match(guideAi, /--mcp/);
  assert.match(guideWorkspace, /MCP/);
  assert.match(commands, /workspace_set_mcp/);
});
