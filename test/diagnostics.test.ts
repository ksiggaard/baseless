import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const mainSrc = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preloadSrc = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const diagnosticsSrc = readFileSync(new URL("../electron/renderer/features/diagnostics.ts", import.meta.url), "utf8");
const settingsSrc = readFileSync(new URL("../electron/renderer/features/settings-application-card.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles/media-ai.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const guideWorkspace = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const coreClientSrc = readFileSync(new URL("../electron/core-client.js", import.meta.url), "utf8");

test("main process writes diagnostics logs for warnings/errors with 30-day retention", () => {
  assert.match(mainSrc, /import \{ createLogWriter \} from "\.\/logs\.js"/);
  assert.match(mainSrc, /import \{ planGithubIssue \} from "\.\/log-model\.js"/);
  assert.match(mainSrc, /createLogWriter\(logsDirPath\(\), \{[\s\S]{0,120}appVersion[\s\S]{0,120}workspace: \(\) => currentRoot/);
  assert.match(mainSrc, /process\.on\("uncaughtException"[\s\S]{0,120}logFromError\("main"/);
  assert.match(mainSrc, /process\.on\("unhandledRejection"[\s\S]{0,160}logFromError\("main"/);
  // Core stderr warnings/errors are forwarded.
  assert.match(coreClientSrc, /this\.onLog\(\{ level: \/\\b\(warn\(ing\)\?\)\\b\/i/);
  assert.match(mainSrc, /onLog: \(line\) => \{ logWarn\("core", line\.message\); \}/);
  // AI provider failures are logged.
  assert.match(mainSrc, /logFromError\("ai", e, \{ context: "ai:chat" \}\)/);
  assert.match(mainSrc, /render-process-gone[\s\S]{0,120}logError\("renderer"/);
  assert.match(mainSrc, /webContents\.on\("unresponsive"[\s\S]{0,60}logWarn\("renderer"/);
  // Logs are flushed on quit.
  assert.match(mainSrc, /before-quit[\s\S]{0,80}appLogs\?\.flushNow\(\)/);
  // IPC surface.
  for (const ch of ["logs:write", "logs:read", "logs:clear", "logs:reveal", "logs:open-issue"]) {
    assert.ok(mainSrc.includes(`ipcMain.handle("${ch}"`), `main handles ${ch}`);
  }
  assert.match(mainSrc, /ipcMain\.handle\("logs:write"[\s\S]{0,600}file:\/\/[\s\S]{0,400}rate limited/);
  assert.match(mainSrc, /logs:open-issue[\s\S]{0,300}planGithubIssue[\s\S]{0,200}clipboard\.writeText\(plan\.body\)[\s\S]{0,120}shell\.openExternal\(plan\.url\)/);
  for (const key of ["logsWrite", "logsRead", "logsClear", "logsReveal", "logsOpenIssue"]) {
    assert.ok(preloadSrc.includes(`  ${key}:`), `preload exposes ${key}`);
  }
});

test("renderer captures warnings/errors and shows the hidden logs viewer in Settings → Application", () => {
  // Capture: window error, unhandled rejection, console.warn/error.
  assert.match(diagnosticsSrc, /addEventListener\("error"/);
  assert.match(diagnosticsSrc, /addEventListener\("unhandledrejection"/);
  assert.match(diagnosticsSrc, /console\.error = /);
  assert.match(diagnosticsSrc, /console\.warn = /);
  assert.match(diagnosticsSrc, /api\.logsWrite\(/);
  // Only warnings and errors; 30-day retention text.
  assert.match(diagnosticsSrc, /LOG_RETENTION_DAYS/);
  assert.match(diagnosticsSrc, /Only warnings and errors are logged/);
  // Viewer actions: filters, copy, issue dialog (prefilled GitHub), reveal, clear.
  for (const token of ["openLogs", "closeLogs", "renderLogsModal", "Create GitHub issue", "Copy logs", "Reveal folder", "Clear logs", "logsOpenIssue", "planGithubIssue", "Open GitHub issue", "Copy body"]) {
    assert.ok(diagnosticsSrc.includes(token), `diagnostics includes ${token}`);
  }
  assert.match(diagnosticsSrc, /Log details copied — paste them into the issue body/);
  // Hidden in Settings → Application as a Diagnostics & logs section opening a modal.
  assert.match(settingsSrc, /Diagnostics & logs/);
  assert.match(settingsSrc, /openLogs\?\.\(\)/);
  assert.match(settingsSrc, /View logs/);
  assert.doesNotMatch(settingsSrc, /settingsTabs[\s\S]{0,200}logs/);
  assert.match(readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8"), /createDiagnosticsFeature[\s\S]{0,200}diagnosticsFeature\.install\(\)/);
  // Styles.
  for (const sel of [".logs-panel", ".log-entry-error", ".log-issue-dialog", ".settings-diagnostics-actions"]) {
    assert.ok(css.includes(`${sel} `), `css has ${sel}`);
  }
  // AI can pick up the log files: read_logs tool routed to logsRead.
  const panelSrc = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
  const toolsSrc = readFileSync(new URL("../electron/ai-tools.js", import.meta.url), "utf8");
  assert.match(toolsSrc, /name: "read_logs"/);
  assert.match(panelSrc, /case "read_logs": \{[\s\S]{0,400}api\.logsRead\?\.\(/);
  // Docs mention the logs and the read_logs tool.
  assert.match(guide, /read_logs/);
  assert.match(guide, /30 days|cannot view images|images/i);
  assert.match(guideWorkspace, /Diagnostics & logs[\s\S]{0,300}30 days/);
  assert.match(guideWorkspace, /github\.com\/ksiggaard\/baseless\/issues|GitHub issue/i);
});
