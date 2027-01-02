import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AI_PROVIDERS,
  AI_PANEL_POSITIONS,
  DEFAULT_AI_PREFS,
  aiProvider,
  normalizeAiPrefs,
  effectiveAiModel,
  mergeAiPrefs,
  validateAiConfig,
  publicAiPrefs,
  readAiPrefs,
  writeAiPrefs,
} from "../electron/ai-prefs.js";

test("AI is off by default with a known provider and no key exposed", () => {
  const def = normalizeAiPrefs(DEFAULT_AI_PREFS);
  assert.equal(def.enabled, false);
  assert.equal(def.provider, "anthropic");
  assert.equal(def.panelPosition, "auto");
  assert.equal(def.apiKey, "");
  assert.equal(aiProvider("anthropic")?.needsKey, true);
  assert.equal(aiProvider("deepseek")?.needsKey, true);
  assert.equal(aiProvider("claude-cli")?.cli, true);
  assert.deepEqual(AI_PROVIDERS.map((p: any) => p.id), ["anthropic", "openai", "deepseek", "openai-compatible", "claude-cli"]);
  const pub = publicAiPrefs({ ...def, apiKey: "sk-secret" });
  assert.equal(pub.hasApiKey, true);
  assert.equal(pub.panelPosition, "auto");
  assert.deepEqual([...AI_PANEL_POSITIONS], ["auto", "right", "bottom"]);
  assert.equal("apiKey" in pub, false);
  assert.doesNotMatch(JSON.stringify(pub), /sk-secret/);
  assert.equal(effectiveAiModel({ provider: "anthropic" }), "claude-sonnet-4-5");
  assert.equal(effectiveAiModel({ provider: "openai" }), "gpt-4.1-mini");
  assert.equal(effectiveAiModel({ provider: "deepseek" }), "deepseek-flash");
  assert.equal(effectiveAiModel({ provider: "anthropic", model: "custom-model" }), "custom-model");
  // imageSupport: "auto" (default) | "yes" | "no".
  assert.equal(def.imageSupport, "auto");
  assert.equal(normalizeAiPrefs({ imageSupport: "yes" }).imageSupport, "yes");
  assert.equal(normalizeAiPrefs({ imageSupport: "no" }).imageSupport, "no");
  assert.equal(normalizeAiPrefs({ imageSupport: "bogus" }).imageSupport, "auto");
  assert.equal(publicAiPrefs({ ...def, imageSupport: "no" }).imageSupport, "no");
});

test("mergeAiPrefs keeps fields, supports clearing and keeps provider valid", () => {
  const base = normalizeAiPrefs({ enabled: true, provider: "openai", model: "m1", apiKey: "key1" });
  const kept = mergeAiPrefs(base, { model: "m2" });
  assert.equal(kept.enabled, true);
  assert.equal(kept.provider, "openai");
  assert.equal(kept.model, "m2");
  assert.equal(kept.apiKey, "key1");
  assert.equal(mergeAiPrefs(kept, { clearApiKey: true }).apiKey, "");
  assert.equal(mergeAiPrefs(kept, { apiKey: "key2" }).apiKey, "key2");
  assert.equal(mergeAiPrefs(kept, { provider: "bogus" }).provider, "openai");
  assert.equal(mergeAiPrefs(kept, { panelPosition: "bottom" }).panelPosition, "bottom");
  assert.equal(mergeAiPrefs(kept, { panelPosition: "right" }).panelPosition, "right");
  assert.equal(mergeAiPrefs(kept, { panelPosition: "bogus" }).panelPosition, "auto");
  assert.equal(normalizeAiPrefs({ panelPosition: "left" }).panelPosition, "auto");
  assert.equal(mergeAiPrefs(kept, { imageSupport: "yes" }).imageSupport, "yes");
  assert.equal(mergeAiPrefs({ ...kept, imageSupport: "no" }, { imageSupport: "auto" }).imageSupport, "auto");
  assert.equal(mergeAiPrefs(kept, { imageSupport: "nope" }).imageSupport, "auto");
});

test("validateAiConfig requires an API key or base URL depending on provider", () => {
  const base = normalizeAiPrefs({ provider: "anthropic" });
  assert.equal(validateAiConfig(base).ok, false);
  assert.match(validateAiConfig(base).error || "", /API key/);
  assert.equal(validateAiConfig({ ...base, apiKey: "k" }).ok, true);
  const openai = normalizeAiPrefs({ provider: "openai" });
  assert.equal(validateAiConfig(openai).ok, false);
  assert.equal(validateAiConfig({ ...openai, apiKey: "k" }).ok, true);
  const deepseek = normalizeAiPrefs({ provider: "deepseek" });
  assert.equal(validateAiConfig(deepseek).ok, false);
  assert.match(validateAiConfig(deepseek).error || "", /API key/);
  assert.equal(validateAiConfig({ ...deepseek, apiKey: "k" }).ok, true);
  const compat = normalizeAiPrefs({ provider: "openai-compatible" });
  assert.equal(validateAiConfig(compat).ok, false);
  assert.match(validateAiConfig(compat).error || "", /base URL/);
  assert.equal(validateAiConfig({ ...compat, baseUrl: "http://localhost:11434/v1" }).ok, true);
  assert.equal(validateAiConfig({ ...compat, baseUrl: "ftp://example.com" }).ok, false);
  assert.equal(validateAiConfig({ provider: "claude-cli", enabled: true }, { claudeCliAvailable: true }).ok, true);
  assert.equal(validateAiConfig({ provider: "claude-cli", enabled: true }, { claudeCliAvailable: false }).ok, false);
});

test("AI prefs round-trip through a protected file without exposing the plaintext key", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-ai-prefs-"));
  const file = join(dir, "ai-prefs.json");
  const protect = (s: string) => "enc:" + Buffer.from(s, "utf8").toString("base64");
  const unprotect = (s: string) => Buffer.from(String(s).replace(/^enc:/, ""), "base64").toString("utf8");
  const saved = writeAiPrefs(file, { enabled: true, provider: "openai", model: "m", apiKey: "sk-secret" }, { protect });
  assert.equal(saved.apiKey, "sk-secret");
  const raw = readFileSync(file, "utf8");
  assert.doesNotMatch(raw, /sk-secret/);
  assert.match(raw, /enc:/);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const loaded = readAiPrefs(file, { unprotect });
  assert.equal(loaded.enabled, true);
  assert.equal(loaded.provider, "openai");
  assert.equal(loaded.apiKey, "sk-secret");
  writeFileSync(file, "not json");
  assert.equal(readAiPrefs(file).enabled, false);
});
