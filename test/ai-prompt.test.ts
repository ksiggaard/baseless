import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSystemPrompt } from "../electron/ai-prompt.js";
import { AI_TOOLS } from "../electron/ai-tools.js";

test("system prompt includes current context, workspace AI files, client memory and safety rules", () => {
  const prompt = buildSystemPrompt({
    workspaceName: "Acme",
    platform: "linux",
    context: { workspaceName: "Acme", current: { kind: "page", id: "P1", title: "Home" }, sidebar: [] },
    instructions: "Use British spelling.",
    memory: "The main client is Acme.",
    skills: [{ name: "Research", content: "Always cite sources." }],
    clientMemory: "Prefers concise answers.",
    tools: AI_TOOLS,
    includeToolSchemas: true,
  });
  assert.match(prompt, /Baseless AI assistant/);
  assert.match(prompt, /Use British spelling/);
  assert.match(prompt, /The main client is Acme/);
  assert.match(prompt, /Always cite sources/);
  assert.match(prompt, /Prefers concise answers/);
  assert.match(prompt, /"title": "Home"/);
  assert.match(prompt, /destructive/i);
  assert.match(prompt, /confirmation/i);
  assert.match(prompt, /Tool schemas/);
  assert.match(prompt, /read_page/);
  assert.match(prompt, /"type": "object"/);
});

test("system prompt clips oversized context so a request stays bounded", () => {
  const prompt = buildSystemPrompt({ context: { blob: "x".repeat(200000) } });
  assert.ok(prompt.length < 90000, `prompt too large: ${prompt.length}`);
  assert.match(prompt, /truncated/);
});
