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
  assert.match(prompt, /Markdown/i, "system prompt asks for Markdown replies");
  assert.match(prompt, /rich text/i);
  assert.match(prompt, /untrusted/i, "fetched web content is treated as untrusted");
  assert.match(prompt, /web page|web content|search results/i);
});

test("system prompt tells the assistant to use selected text, blocks and pages", () => {
  const prompt = buildSystemPrompt({
    context: {
      current: { kind: "database", id: "T1", title: "Tasks" },
      selection: {
        text: "Selected words",
        blocks: [{ index: 1, type: "paragraph", text: "Chosen block" }],
        rows: [{ id: "R1", title: "Chosen page" }],
      },
    },
  });
  assert.match(prompt, /Selected words/);
  assert.match(prompt, /Chosen block/);
  assert.match(prompt, /Chosen page/);
  assert.match(prompt, /`selection` field/i);
  assert.match(prompt, /selected text/i);
  assert.match(prompt, /selected blocks/i);
  assert.match(prompt, /selected database pages/i);
});

test("system prompt clips oversized context so a request stays bounded", () => {
  const prompt = buildSystemPrompt({ context: { blob: "x".repeat(200000) } });
  assert.ok(prompt.length < 90000, `prompt too large: ${prompt.length}`);
  assert.match(prompt, /truncated/);
});

test("system prompt tells the assistant the configured model's image capabilities", () => {
  const vision = buildSystemPrompt({ capabilities: { provider: "anthropic", providerLabel: "Anthropic", model: "claude-sonnet-4-5", canViewImages: true } });
  assert.match(vision, /Model capabilities/i);
  assert.match(vision, /Current model: Anthropic \(claude-sonnet-4-5\)/);
  assert.match(vision, /CAN view images/);
  const blind = buildSystemPrompt({ capabilities: { provider: "openai", providerLabel: "OpenAI", model: "gpt-3.5-turbo", canViewImages: false } });
  assert.match(blind, /CANNOT view images/);
  assert.match(blind, /ask them to describe/i);
  assert.match(blind, /cannot see images/i);
  const unknown = buildSystemPrompt({ capabilities: { provider: "openai-compatible", providerLabel: "OpenAI-compatible", model: "m", canViewImages: "unknown" } });
  assert.match(unknown, /unknown/i);
  assert.doesNotMatch(buildSystemPrompt({}), /Model capabilities/, "no capability section without capability info");
});
