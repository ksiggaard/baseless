import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const settingsApp = readFileSync(new URL("../electron/renderer/features/settings-application-card.ts", import.meta.url), "utf8");
const renderer = app + settingsApp;
const workspaceView = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guideAi = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const guideWorkspace = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");

test("MCP has an app-wide off-by-default switch in Settings and a workspace toggle in Workspace", () => {
  assert.match(renderer, /Enable MCP access for this installation \(off by default\)/);
  assert.match(workspaceView, /Allow MCP access to this workspace/);
  assert.match(workspaceView, /workspace_set_mcp/);
  assert.match(renderer, /mcpEnabled: p\.mcpEnabled === true/);
  assert.match(workspaceView, /allowMcp/);
  const appCard = /function renderApplicationSettingsCard\([\s\S]*?\n\}/.exec(settingsApp)?.[0] ?? "";
  assert.match(appCard, /MCP access/);
  const wsView = /function renderWorkspaceView\(\)[^{]*\{[\s\S]*?\n  \}/.exec(workspaceView)?.[0] ?? "";
  assert.match(wsView, /Allow MCP access to this workspace/);
});

test("MCP panel generates a copyable device-specific config from the resolved binary path", () => {
  assert.match(main, /ipcMain\.handle\("mcp:config"/);
  assert.match(main, /resolveCoreBin\(appDir, app\.isPackaged\)/);
  assert.match(preload, /mcpConfig: \(\) => ipcRenderer\.invoke\("mcp:config"\)/);
  assert.match(renderer, /Configuration for this device/);
  assert.match(renderer, /api\.mcpConfig/);
  assert.match(renderer, /Copy configuration/);
  assert.match(renderer, /navigator\.clipboard\.writeText/);
  assert.match(guideAi, /generated[^.]*this device|this device[^.]*generated/i);
  assert.match(guideAi, /Copy configuration/);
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

test("MCP write tools have separate off-by-default global and workspace gates plus destructive confirmations", () => {
  assert.match(renderer, /mcpWritesEnabled: p\.mcpWritesEnabled === true/);
  assert.match(renderer, /Allow MCP write tools for this installation/);
  assert.match(workspaceView, /Allow MCP write tools to this workspace/);
  assert.match(workspaceView, /workspace_set_mcp_writes/);
  assert.match(workspaceView, /allowMcpWrites/);
  assert.match(main, /allow_mcp_writes/);
  assert.match(main, /allowMcpWrites/);
  const guideAi = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
  const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0117-mcp-read-expansion-and-write-tools.md", import.meta.url), "utf8");
  const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  assert.match(guideAi, /list_library/);
  assert.match(guideAi, /create_page/);
  assert.match(guideAi, /allow_mcp_writes/);
  assert.match(guideAi, /confirm/i);
  assert.match(commands, /workspace_set_mcp_writes/);
  assert.match(adr, /mcpWritesEnabled/);
  assert.match(adr, /allow_mcp_writes/);
  assert.match(index, /0117-mcp-read-expansion-and-write-tools\.md/);
});
