import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const settingsView = readFileSync(new URL("../electron/renderer/features/settings-view.ts", import.meta.url), "utf8");
const libraryView = readFileSync(new URL("../electron/renderer/features/library-view.ts", import.meta.url), "utf8");
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + libraryView + superMenuView + aiPanel + appShell;
const css = readCssSource();
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const aiPrefsSrc = readFileSync(new URL("../electron/ai-prefs.js", import.meta.url), "utf8");

test("main wires AI prefs, chat, workspace files and local chat storage behind IPC", () => {
  for (const token of [
    "./ai-prefs.js", "./ai-workspace.js", "./ai-providers.js", "./ai-prompt.js", "./ai-tools.js", "./ai-web.js", "./ai-assist.js",
    "safeStorage", "protectSecret", "unprotectSecret", "aiPrefsInfo", "persistAiPrefs",
    "readWorkspaceAi", "writeWorkspaceInstructions", "writeWorkspaceMemory", "saveWorkspaceSkill",
    "deleteWorkspaceSkill", "readAiChats", "writeAiChats", "readClientMemory", "writeClientMemory",
    "buildSystemPrompt", "callProvider", "AI_TOOLS", "searchWeb", "fetchWebPage",
  ]) {
    assert.ok(main.includes(token), `main.js should include ${token}`);
  }
  for (const channel of ["ai:prefs", "ai:set-prefs", "ai:test", "ai:chat", "ai:generate", "ai:workspace-read", "ai:workspace-save", "ai:workspace-delete-skill", "ai:chats", "ai:chats-save", "ai:web-search", "ai:web-fetch", "ai:web-image"]) {
    assert.ok(main.includes(`ipcMain.handle("${channel}"`), `missing IPC handler ${channel}`);
  }
  assert.match(aiPrefsSrc, /enabled: false/, "AI defaults off");
  assert.match(main, /if \(!prefs\.enabled\)[\s\S]{0,200}disabled/i, "ai:chat refuses when disabled");
  assert.match(main, /mergeAiPrefs[\s\S]{0,500}validateAiConfig/);
});

test("preload exposes only renderer-safe AI calls", () => {
  for (const api of ["aiPrefs", "setAiPrefs", "aiTest", "aiChat", "aiGenerate", "aiWorkspaceRead", "aiWorkspaceSave", "aiWorkspaceDeleteSkill", "aiChats", "aiChatsSave", "aiWebSearch", "aiWebFetch", "aiWebImage"]) {
    assert.match(preload, new RegExp(`${api}:`), `preload should expose ${api}`);
  }
  for (const channel of ["ai:prefs", "ai:set-prefs", "ai:test", "ai:chat", "ai:generate", "ai:workspace-read", "ai:workspace-save", "ai:workspace-delete-skill", "ai:chats", "ai:chats-save", "ai:web-search", "ai:web-fetch", "ai:web-image"]) {
    assert.ok(preload.includes(`"${channel}"`), `preload should invoke ${channel}`);
  }
});

test("renderer has an opt-in AI panel, Settings AI tab and Library AI workspace editors", () => {
  for (const token of [
    "renderAiPanel", "renderAiSettingsCard", "renderLibraryAiWorkspace", "renderAiToggleButton",
    "sendAiMessage", "runAiAgent", "executeAiTool", "requestAiConfirmation", "resolveAiConfirmation",
    "persistAiChats", "aiContextSnapshot", "ensureActiveAiChat", "renderAiConfirmCard",
    "cycleAiMode", "aiModeCycleFromKeyboard", "materializeAiPageImages", "aiWebPageWriteAllowed",
    "aiWebDatabaseWriteAllowed", "aiWebDrawingAllowed", "normalizeDatabasePlan", "normalizeAddColumnArgs",
    "buildAiDrawing", "baseless-drawing",
  ]) {
    assert.ok(renderer.includes(token), `renderer should include ${token}`);
  }
  assert.match(aiPanel, /import \{[^}]*toolRequiresConfirmation[^}]*\} from "\.\.\/\.\.\/ai-tools\.js"/);
  assert.match(aiPanel, /import \{[^}]*buildAiContext[^}]*\} from "\.\.\/ai-context\.js"/);
  assert.match(renderer, /el\("div", \{ class: "content-body" \},/);
  assert.match(renderer, /el\("div", \{ class: "content-main" \},/);
  assert.match(settingsView, /active === "ai" \? \[renderAiSettingsCard\(\)\]/);
  assert.match(libraryView, /renderLibraryAiWorkspace\(ctx\b/);
  assert.match(renderer, /toolRequiresConfirmation\(tc\.name, tc\.arguments\)[\s\S]{0,120}requestAiConfirmation/);
  assert.match(renderer, /state\.ai\.pendingConfirm/);
  assert.match(renderer, /api\.aiChatsSave/);
  assert.match(renderer, /api\.aiChat\?\.\(/);
  assert.match(renderer, /case "web_search":/);
  assert.match(renderer, /case "web_fetch":/);
  assert.match(renderer, /api\.aiWebSearch\?\.\(/);
  assert.match(renderer, /api\.aiWebFetch\?\.\(/);
  assert.match(renderer, /api\.aiWebImage\?\.\(/);
  assert.match(renderer, /convertMarkdownTables\(/);
  assert.match(renderer, /normalizeDatabasePlan\(/);
  assert.match(renderer, /normalizeAddColumnArgs\(/);
  assert.match(renderer, /rememberAiWebDatabase\(/);
  assert.match(renderer, /aiWebPageWriteAllowed\(tc\.arguments, context\)/);
  assert.match(renderer, /aiWebDatabaseWriteAllowed\(tc\.name, tc\.arguments\)/);
  assert.match(renderer, /aiWebDrawingAllowed\(tc\.arguments, context\)/);
  assert.match(renderer, /case "create_drawing":/);
  assert.match(renderer, /executeAiTool\(tc\.name, tc\.arguments, mode\)/);
  assert.doesNotMatch(renderer, /localStorage[^\n]*apiKey/, "API keys are never kept in localStorage");
  for (const phrase of ["Enable AI assistant", "Provider", "API key", "DeepSeek", "Claude CLI", "Workspace instructions", "Workspace memory", "Personal memory", "Only on this computer", "Syncs with Git"]) {
    assert.ok(renderer.includes(phrase), `UI should mention ${phrase}`);
  }
  assert.match(renderer, /function renderAiToggleButton\(/, "top bar has an assistant toggle button");
  const toggle = /function renderAiToggleButton\(\)[\s\S]{0,900}\n  \}/.exec(aiPanel)?.[0] ?? "";
  assert.ok(toggle, "found assistant toggle button");
  assert.doesNotMatch(toggle, /"AI"/, "top bar button does not show an AI label");
  assert.doesNotMatch(toggle, /AI assistant/, "top bar button avoids AI wording");
  assert.match(toggle, /"aria-label": "Assistant"/);
  assert.match(toggle, /auto_awesome/);
});

test("AI create_database ingests the new database before adding its columns and rows", () => {
  const start = aiPanel.indexOf('case "create_database": {');
  const end = aiPanel.indexOf('case "update_workspace": {', start);
  assert.ok(start > 0 && end > start, "found create_database tool case");
  const body = aiPanel.slice(start, end);
  const ingestAt = body.indexOf('aiRequest("ingest"');
  assert.ok(ingestAt > 0, "create_database ingests the new database");
  assert.ok(ingestAt < body.indexOf('aiRequest("add_column"'), "ingest happens before add_column");
  assert.ok(ingestAt < body.indexOf('aiRequest("add_row"'), "ingest happens before add_row");
});

test("runAiAgent keeps confirmation gating inside the tool loop exactly once", () => {
  const start = aiPanel.indexOf("async function runAiAgent(");
  const end = aiPanel.indexOf("/** Every request made on behalf of the built-in assistant", start);
  assert.ok(start > 0 && end > start, "found runAiAgent body");
  const body = aiPanel.slice(start, end);
  assert.equal((aiPanel.match(/let allowed = true;/g) || []).length, 1, "no orphaned confirmation block outside runAiAgent");
  assert.equal((aiPanel.match(/requestAiConfirmation\(tc\)/g) || []).length, 1, "confirmation request appears once");
  assert.match(body, /let allowed = true;[\s\S]{0,160}toolRequiresConfirmation\(tc\.name, tc\.arguments\)[\s\S]{0,120}requestAiConfirmation\(tc\)/);
});

test("AI panel fills the height below the tabs and pushes the page topbar left", () => {
  const content = /const contentBody = el\("div", \{ class: "content-body" \},[\s\S]{0,500}el\("div", \{ class: "main-row" \}, renderMain\(\)\)/.exec(appShell)?.[0] ?? "";
  assert.ok(content, "found content layout");
  assert.match(renderer, /const contentBody = el\("div", \{ class: "content-body" \},/);
  assert.match(renderer, /renderTopStrip\(\),[\s\S]{0,160}contentBody,[\s\S]{0,160}renderGitProgressDock\(\)/, "content body starts below the tab strip");
  assert.match(content, /class: "content-main"[\s\S]{0,500}renderViewTopbarRow\(\),[\s\S]{0,300}el\("div", \{ class: "main-row" \}, renderMain\(\)\)/, "view topbar is inside the left column, so favorite/menu shift left");
  assert.match(renderer, /syncAiPanel\(contentBody, oldPanel, oldOpen\)/, "AI panel is a sibling of the left column");
  const body = /\.content-body\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(body, /display:\s*flex/);
  assert.match(body, /flex:\s*1/);
  assert.match(body, /min-height:\s*0/);
  assert.match(body, /overflow:\s*clip/, "content body clips the sliding panel without becoming scrollable");
  const composerFocus = /function focusAiComposer\(\)[\s\S]{0,200}\n  \}/.exec(aiPanel)?.[0] ?? "";
  assert.ok(composerFocus, "found assistant composer focus helper");
  assert.match(composerFocus, /\.focus\(\{\s*preventScroll:\s*true\s*\}\)/, "focusing the composer must not scroll the layout sideways");
  const main = /\.content-main\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(main, /display:\s*flex/);
  assert.match(main, /flex-direction:\s*column/);
  assert.match(main, /min-width:\s*0/);
  assert.match(renderer, /const host = document\.querySelector\("\.content-main"\)/, "main rerenders locate the left column");
  assert.match(renderer, /host\?\.querySelector\(":scope > \.view-frame"\)/, "main rerenders refresh the topbar inside the left column");
});

test("AI panel slides in from the right and back out", () => {
  assert.match(aiPanel, /let aiPanelEl(?:: any)? = null;/);
  assert.match(aiPanel, /function syncAiPanel\(/);
  assert.match(renderer, /AI_PANEL_TRANSITION_MS/);
  assert.match(renderer, /classList\.add\("open"\)/);
  assert.match(renderer, /classList\.add\("closing"\)/);
  const panel = /\.ai-panel\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(panel, /--ai-panel-width:/);
  assert.match(panel, /margin-right:\s*calc\(-1 \* var\(--ai-panel-width\)\)/, "closed panel sits off the right edge");
  assert.match(panel, /transition:[^;]*margin-right/, "panel slides via margin transition");
  assert.match(css, /\.ai-panel\.open\s*\{[^}]*margin-right:\s*0/, "open panel sits in the layout");
  assert.match(css, /\.ai-panel\.closing\s*\{[^}]*pointer-events:\s*none/);
});

test("AI panel lives beside the main content and follows the theme, with confirmation styles", () => {
  const panel = /\.ai-panel\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(panel, /display:\s*flex/);
  assert.match(panel, /flex-direction:\s*column/);
  assert.doesNotMatch(panel, /position:\s*fixed/, "AI panel is part of the layout, not a fixed overlay");
  for (const sel of [".ai-messages", ".ai-msg", ".ai-confirm-card", ".ai-workspace-card", ".ai-skill-card", ".ai-toggle-btn", ".ai-composer"]) {
    assert.ok(css.includes(sel), `styles.css should define ${sel}`);
  }
  assert.match(css, /\.ai-confirm-card[\s\S]{0,400}var\(--line\)/);
});

test("assistant has shortcuts to open chat and start a new chat", () => {
  assert.match(renderer, /isAiChatShortcut/);
  assert.match(renderer, /isNewAiChatShortcut/);
  assert.match(renderer, /function openAiChat\(/);
  assert.match(renderer, /function toggleAiChat\(/);
  assert.match(renderer, /function startNewAiChat\(/);
  assert.match(renderer, /if \(isAiChatShortcut\(e\)\)[\s\S]{0,160}toggleAiChat\(\)/);
  assert.match(renderer, /if \(isNewAiChatShortcut\(e\)\)[\s\S]{0,160}startNewAiChat\(\)/);
  assert.match(renderer, /title: `New chat \(\$\{formatShortcut\("Shift\+N", platform\)\}\)`/);
  assert.match(renderer, /formatShortcut\("Shift\+A", platform\)/, "assistant toggle mentions its shortcut");
  const guideShortcuts = /Ctrl\/Cmd \+ Shift \+ A[\s\S]{0,1600}Ctrl\/Cmd \+ Shift \+ N/.test(guide);
  assert.ok(guideShortcuts, "guide documents both assistant shortcuts");
  assert.match(guide, /Shift\+Tab|Shift \+ Tab/i, "guide documents mode cycling");
  assert.match(renderer, /isAiModeCycleShortcut\(e\)[\s\S]{0,160}cycleAiMode\(\)/, "renderer cycles modes on Shift+Tab");
  assert.match(preload, /aiWebSearch:\s*\(/, "preload exposes web search");
  assert.match(preload, /aiWebFetch:\s*\(/, "preload exposes web fetch");
  assert.match(preload, /aiWebImage:\s*\(/, "preload exposes web image fetch");
});

test("assistant context captures selected text, blocks and database pages", () => {
  assert.match(renderer, /function captureAiSelection\(/);
  assert.match(renderer, /userSelection: captureAiSelection\(\)/);
  assert.match(renderer, /state\.selectedBlocks/);
  assert.match(renderer, /state\.rowSelection/);
  assert.match(renderer, /window\.getSelection/);
  assert.match(renderer, /selectionchange/);
  assert.match(guide, /selected text/i);
  assert.match(guide, /selected blocks/i);
  assert.match(guide, /selected pages/i);
});

test("bundled guide explains optional AI, local chats, synced workspace files, client memory and Claude CLI", () => {
  for (const phrase of ["off by default", "Settings", "DeepSeek", "Claude CLI", "API key", "Library", "ai/", "Git", "never synced", "confirmation", "Personal memory", "this computer"]) {
    assert.ok(new RegExp(phrase, "i").test(guide), `guide should mention ${phrase}`);
  }
});

test("AI workspace is a Library tab and the Library hides all AI UI while AI is off", () => {
  assert.match(libraryView, /export function renderLibraryView\(ctx\b/);
  assert.match(libraryView, /libraryTabs\(state\.ai\.prefs\.enabled\)/);
  assert.match(libraryView, /state\.ai\.prefs\.enabled && lib\.tab === "ai"/);
  assert.match(libraryView, /if \(!state\.ai\.prefs\.enabled && state\.library\.tab === "ai"\) state\.library\.tab = "pages"/);
  assert.match(renderer, /state\.ai\.open = false;[\s\S]{0,120}state\.library\.tab = "ai";[\s\S]{0,160}openLibrary\(\)/);
});

test("assistant chat history lives in a composer popover with per-chat and clear-all deletion", () => {
  assert.doesNotMatch(renderer, /class: "ai-chat-bar"/, "old full-width chat select row is gone");
  assert.doesNotMatch(css, /\.ai-chat-bar\s*\{/, "old chat bar styles are gone");
  assert.match(renderer, /chatsMenuOpen:\s*false/);
  assert.match(renderer, /function renderAiChatHistoryControl\(/);
  assert.match(renderer, /class: "ai-chats-select"/);
  assert.match(renderer, /class: "ai-chats-trigger/);
  assert.match(renderer, /class: "ai-chats-menu ai-fixed-menu"/);
  assert.match(renderer, /class: `ai-chats-option/);
  assert.match(renderer, /class: "ai-chat-delete/);
  assert.match(renderer, /class: "ai-chats-clear/);
  assert.match(renderer, /async function deleteAiChat\(/);
  assert.match(renderer, /async function clearAllAiChats\(/);
  assert.match(renderer, /Delete all chats\?/);
  assert.match(renderer, /state\.ai\.chats = \[\]/);
  assert.match(renderer, /renderAiModeControl\(modeInfo\),\s*renderAiChatHistoryControl\(\)/, "chat button sits in the composer actions");
  assert.match(renderer, /e\.target\.closest\?\.\("\.ai-chats-select"\)/, "outside click closes the chat list");
  // The popover is fixed-positioned and placed by JS above the trigger, clamped
  // to the viewport, so the panel's overflow cannot clip it.
  assert.doesNotMatch(css, /\.ai-chats-menu\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.ai-chats-menu\s*\{[^}]*max-height:/);
  const aiCss = readFileSync(new URL("../electron/renderer/styles/media-ai.css", import.meta.url), "utf8");
  assert.match(aiCss, /\.ai-chats-menu\.ai-fixed-menu[^{]*\{[^}]*right:\s*auto/);
  assert.match(renderer, /positionAiPopoverMenu\(trigger, menu/);
});

test("assistant copy distinguishes local chat storage from sending messages to the provider", () => {
  assert.doesNotMatch(renderer, /Chats stay on this computer/, "UI does not imply chats never leave the computer");
  assert.doesNotMatch(renderer, /Chats are stored only on this computer/, "deletion dialogs do not imply chats are never sent");
  assert.match(renderer, /Chats are saved on this computer and never synced to Git;\s*messages are sent to your selected AI provider/);
  assert.doesNotMatch(guide, /Chats are stored only on this computer/);
  assert.doesNotMatch(guide, /Chats stay on this computer/);
  assert.match(guide, /Chats are saved on this computer and never synced to Git;\s*messages are sent to your selected AI provider/);
  assert.match(guide, /messages? (?:are )?sent to (?:that|your selected AI) provider/i);
  const welcome = readFileSync(new URL("../docs/guide/docs/00-welcome.md", import.meta.url), "utf8");
  assert.doesNotMatch(welcome, /Chats stay on this computer/);
  assert.match(welcome, /messages are sent to your chosen AI provider/i);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.doesNotMatch(readme, /Chats stay on/);
  assert.match(readme, /messages go to the provider you choose/i);
});

test("assistant supports image attachments, model capability hints and permission-gated internet images", () => {
  const mainSrc = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  // Attachments in the panel: attach button, paste, drop, chips, message thumbnails; page images.
  for (const token of [
    "aiPendingAttachments", "attachAiFiles", "attachAiImageFromPicker", "attachAiPageImages", "aiPageImageAttachments",
    "ai-composer-attach-row", "ai-composer-attachments", "ai-attachment-chip", "ai-msg-attachments", "ai-msg-attachment",
    "ai-drop-target", "pendingAttachments", "ai-composer-attach-row",
  ]) {
    assert.ok(aiPanel.includes(token), `ai panel includes ${token}`);
  }
  assert.match(aiPanel, /input\.addEventListener\("paste"/);
  assert.match(aiPanel, /addEventListener\("drop"/);
  // Messages sent to the provider carry the attachments.
  assert.match(aiPanel, /normalizeAttachments\(m\.attachments\)[\s\S]{0,80}attachments: atts/);
  // Settings shows the model capability summary; the assistant panel carries no
  // image-capability warnings — the model itself says when it cannot see images.
  assert.match(aiPanel, /ai-settings-capability/);
  assert.doesNotMatch(aiPanel, /renderAiCapabilityLine/);
  assert.doesNotMatch(aiPanel, /ai-attach-blind-note/);
  assert.doesNotMatch(aiPanel, /This model cannot view images/);
  assert.doesNotMatch(aiPanel, /ai-capability-line/);
  // The image button lives compactly in the composer actions row (one row with mode/chats/send).
  const actionsStart = aiPanel.indexOf('class: "ai-composer-actions"');
  assert.ok(actionsStart > 0);
  const actionsBlock = aiPanel.slice(actionsStart, actionsStart + 1800);
  assert.match(actionsBlock, /attachRow/);
  assert.match(aiPanel, /class: "ai-composer-attach-row"/);
  assert.match(aiPanel, /class: "ai-attach-btn"/);
  // The user can say whether their model sees images (Auto / Yes / No).
  assert.match(aiPanel, /imageSupportSel/);
  assert.match(aiPanel, /imageSupport:/);
  assert.match(aiPanel, /Can this model view images\?/);
  assert.match(mainSrc, /buildSystemPrompt\(\{[\s\S]{0,900}capabilities/);
  assert.match(mainSrc, /prepareMessagesForCapability\(/);
  assert.match(mainSrc, /aiModelCapabilities\(/);
  assert.match(mainSrc, /capabilities: aiModelCapabilities\(prefs\)/);
  // web_image tool + per-image confirmation + allow-this-site shortcut + execute case.
  assert.match(aiPanel, /case "web_image":/);
  assert.match(aiPanel, /case "set_cover":/);
  assert.match(aiPanel, /confirmAiImageDownload/);
  assert.match(aiPanel, /aiImageHostAllowedForCall/);
  assert.match(aiPanel, /rememberAiImageHost/);
  assert.match(aiPanel, /Allow downloading this image from the internet\?/);
  assert.match(aiPanel, /Allow this site/);
  assert.match(aiPanel, /ai-confirm-image-preview/);
  // Inline remote images in update_page also ask permission before downloading.
  assert.match(aiPanel, /confirmAiImageDownload\(chat, image\.url, alt\)/);
  // Styles exist.
  assert.match(css, /\.ai-composer-attachments\s*\{/);
  assert.match(css, /\.ai-attachment-chip\s*\{/);
  assert.match(css, /\.ai-confirm-image-preview\s*\{/);
  // Popovers opened from the composer (mode, chats) are fixed-positioned and
  // lifted above the panel so they are never clipped by the panel/viewport.
  assert.match(css, /\.ai-fixed-menu\s*\{[^}]*position:\s*fixed/);
  assert.match(aiPanel, /ai-fixed-menu/);
  assert.match(aiPanel, /positionAiPopoverMenu|placeAiPopoverMenu/);
  // Guide documents the new capabilities.
  assert.match(guide, /attach(?:ed)? (?:an )?image|image attachment/i);
  assert.match(guide, /cannot view images|can view images|capabilit/i);
  assert.match(guide, /web_image/);
  assert.match(guide, /permission|confirmation|allow/i);
});
