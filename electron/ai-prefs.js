// Per-install AI assistant preferences in userData (ai-prefs.json).
// The assistant is off by default. Provider/model/base URL are public to the
// renderer; the API key stays in the main process and is protected with the
// caller's codec (Electron safeStorage when available).
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const AI_PROVIDERS = Object.freeze([
  { id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-4-5", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4.1-mini", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "deepseek", label: "DeepSeek", defaultModel: "deepseek-flash", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "openai-compatible", label: "OpenAI-compatible", defaultModel: "", needsKey: false, needsBaseUrl: true, cli: false },
  { id: "claude-cli", label: "Claude CLI", defaultModel: "", needsKey: false, needsBaseUrl: false, cli: true },
]);

const PROVIDER_IDS = new Set(AI_PROVIDERS.map((p) => p.id));
export const AI_PANEL_POSITIONS = Object.freeze(["auto", "right", "bottom"]);
const PANEL_POSITION_IDS = new Set(AI_PANEL_POSITIONS);
/** User override for "can the model see images?": auto = use the built-in table. */
export const AI_IMAGE_SUPPORT = Object.freeze(["auto", "yes", "no"]);
const IMAGE_SUPPORT_IDS = new Set(AI_IMAGE_SUPPORT);
export const DEFAULT_AI_PREFS = Object.freeze({ enabled: false, provider: "anthropic", model: "", baseUrl: "", apiKey: "", panelPosition: "auto", imageSupport: "auto" });

export function aiProvider(id) {
  return AI_PROVIDERS.find((p) => p.id === id) || null;
}

export function normalizeAiPrefs(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: o.enabled === true,
    provider: PROVIDER_IDS.has(o.provider) ? o.provider : "anthropic",
    model: typeof o.model === "string" ? o.model.trim() : "",
    baseUrl: typeof o.baseUrl === "string" ? o.baseUrl.trim().replace(/\/+$/, "") : "",
    apiKey: typeof o.apiKey === "string" ? o.apiKey.trim() : "",
    panelPosition: PANEL_POSITION_IDS.has(o.panelPosition) ? o.panelPosition : "auto",
    imageSupport: IMAGE_SUPPORT_IDS.has(o.imageSupport) ? o.imageSupport : "auto",
  };
}

export function effectiveAiModel(prefs) {
  const p = normalizeAiPrefs(prefs);
  return p.model || (aiProvider(p.provider)?.defaultModel || "");
}

export function mergeAiPrefs(current, patch) {
  const base = normalizeAiPrefs(current);
  const p = patch && typeof patch === "object" ? patch : {};
  const next = { ...base };
  if ("enabled" in p) next.enabled = p.enabled === true;
  if ("provider" in p && PROVIDER_IDS.has(p.provider)) next.provider = p.provider;
  if ("model" in p) next.model = typeof p.model === "string" ? p.model.trim() : "";
  if ("baseUrl" in p) next.baseUrl = typeof p.baseUrl === "string" ? p.baseUrl.trim() : "";
  if ("panelPosition" in p && PANEL_POSITION_IDS.has(p.panelPosition)) next.panelPosition = p.panelPosition;
  if ("imageSupport" in p) next.imageSupport = p.imageSupport;
  if (p.clearApiKey === true) next.apiKey = "";
  else if ("apiKey" in p && typeof p.apiKey === "string") next.apiKey = p.apiKey.trim();
  return normalizeAiPrefs(next);
}

export function validateAiConfig(prefs, { claudeCliAvailable = true } = {}) {
  const p = normalizeAiPrefs(prefs);
  const def = aiProvider(p.provider);
  if (!def) return { ok: false, error: "Choose an AI provider." };
  if (def.needsKey && !p.apiKey) return { ok: false, error: `${def.label} needs an API key.` };
  if (def.needsBaseUrl && !p.baseUrl) return { ok: false, error: `${def.label} needs a base URL (for example http://localhost:11434/v1).` };
  if (def.cli) {
    if (!claudeCliAvailable) return { ok: false, error: "Claude CLI was not found on PATH. Install Claude Code or choose another provider." };
    return { ok: true };
  }
  if (p.baseUrl && !/^https?:\/\//i.test(p.baseUrl)) return { ok: false, error: "Base URL must start with http:// or https://." };
  return { ok: true };
}

/** Renderer-safe preferences: never includes the API key itself. */
export function publicAiPrefs(prefs) {
  const p = normalizeAiPrefs(prefs);
  const def = aiProvider(p.provider);
  return {
    enabled: p.enabled,
    provider: p.provider,
    model: p.model,
    effectiveModel: effectiveAiModel(p),
    baseUrl: p.baseUrl,
    hasApiKey: !!p.apiKey,
    needsKey: !!def?.needsKey,
    needsBaseUrl: !!def?.needsBaseUrl,
    isCli: !!def?.cli,
    panelPosition: p.panelPosition,
    imageSupport: p.imageSupport,
  };
}

export function readAiPrefs(file, { unprotect = (s) => s } = {}) {
  let stored = {};
  try { stored = JSON.parse(readFileSync(file, "utf8")); } catch { stored = {}; }
  const p = normalizeAiPrefs(stored);
  let apiKey = "";
  if (p.apiKey) {
    try { apiKey = unprotect(p.apiKey) || ""; } catch { apiKey = ""; }
  }
  return normalizeAiPrefs({ ...p, apiKey });
}

export function writeAiPrefs(file, prefs, { protect = (s) => s } = {}) {
  const p = normalizeAiPrefs(prefs);
  const stored = { ...p, apiKey: p.apiKey ? protect(p.apiKey) : "" };
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(stored, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, file);
  return p;
}
