// AI assistant modes: safety policy, tool allowlists and system-prompt text.
// Pure module shared by the renderer, main process and tests.
import { AI_TOOLS } from "./ai-tools.js";

export const AI_MODES = [
  { id: "chat", label: "Chat", hint: "Read-only: comment, explain and look things up without changing the workspace." },
  { id: "lookup", label: "Lookup", hint: "Read-only research: find things and answer with Markdown tables of links." },
  { id: "edit", label: "Edit", hint: "Minor changes inside the current context only; explains changes first." },
  { id: "build", label: "Build", hint: "Broad authoring: create and restructure pages, databases, columns, rows and views." },
];

export const AI_MODE_IDS = AI_MODES.map((m) => m.id);
export const DEFAULT_AI_MODE = "chat";

const READ_ONLY_TOOLS = new Set([
  "list_workspace", "read_page", "read_database", "search_workspace", "query_sql", "open_item",
]);

const EDIT_MUTATION_TOOLS = new Set([
  "update_page", "set_cell", "add_row", "rename_element",
]);

export function normalizeAiMode(value) {
  const id = String(value || "").trim().toLowerCase();
  return AI_MODE_IDS.includes(id) ? id : DEFAULT_AI_MODE;
}

export function aiModeInfo(mode) {
  const id = normalizeAiMode(mode);
  return AI_MODES.find((m) => m.id === id) || AI_MODES[0];
}

export function isReadOnlyAiTool(name) {
  return READ_ONLY_TOOLS.has(String(name || ""));
}

export function aiModeToolNames(mode) {
  const id = normalizeAiMode(mode);
  if (id === "build") return AI_TOOLS.map((t) => t.name);
  if (id === "edit") return [...READ_ONLY_TOOLS, ...EDIT_MUTATION_TOOLS];
  return [...READ_ONLY_TOOLS];
}

export function aiModeAllowsTool(mode, name) {
  return aiModeToolNames(mode).includes(String(name || ""));
}

export function aiModeTools(mode) {
  const allowed = new Set(aiModeToolNames(mode));
  return AI_TOOLS.filter((t) => allowed.has(t.name));
}

export function aiModePrompt(mode) {
  const id = normalizeAiMode(mode);
  if (id === "chat") {
    return "Current mode: Chat (read-only). Do not change anything in the workspace, database, memories or skills. Use only read-only tools to look things up, then comment on, explain, summarise or discuss them. If the user asks for a change, explain what could be changed and ask them to switch to Edit or Build mode.";
  }
  if (id === "lookup") {
    return "Current mode: Lookup (read-only research). Do not change anything. Search and read the workspace to answer the question. When listing pages, databases, rows or sources, present concise Markdown tables of links. Link to workspace items with [Title](baseless://page/<page-id>) for pages and [Name](baseless://database/<database-id>) for databases; use normal Markdown links for external URLs.";
  }
  if (id === "edit") {
    return "Current mode: Edit (minor changes inside the current context only). Only edit the currently open page, database or selected rows/blocks; do not create new pages or databases, restructure the workspace, change workspace settings, memories or skills, or touch unrelated items. Tell the user the exact changes you want to make before changing anything, unless the user already explicitly instructed you to make those changes. Keep changes small and focused, and ask before anything destructive.";
  }
  return "Current mode: Build (broad workspace authoring). You may create and organise pages and databases, add columns, rows and views, and iteratively build structures across the workspace. Inspect existing structure first, prefer safe additive steps, and still pause for confirmation before destructive actions.";
}
