import assert from "node:assert/strict";
import { test } from "node:test";
import { aiModelCapabilities, aiCanAttemptImages, aiCapabilityPrompt, prepareMessagesForCapability } from "../electron/ai-capabilities.js";

test("model capabilities: vision models, text-only models and unknown endpoints", () => {
  assert.equal(aiModelCapabilities({ provider: "anthropic", model: "claude-sonnet-4-5" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "anthropic", model: "" }).canViewImages, true, "Anthropic's default model is multimodal");
  assert.equal(aiModelCapabilities({ provider: "anthropic", model: "claude-2.1" }).canViewImages, false, "legacy claude-2 cannot see images");
  assert.equal(aiModelCapabilities({ provider: "openai", model: "gpt-4o" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "openai", model: "gpt-4.1-mini" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "openai", model: "gpt-5" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "openai", model: "gpt-3.5-turbo" }).canViewImages, false);
  assert.equal(aiModelCapabilities({ provider: "openai", model: "gpt-4" }).canViewImages, false);
  // DeepSeek's current Flash model (deepseek-flash, the default since deepseek-chat was retired) is vision-capable; V4 Pro is text-only.
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "" }).canViewImages, true, "the DeepSeek default model is deepseek-flash");
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-flash" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-v4-flash" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-v4-pro" }).canViewImages, false);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-chat" }).canViewImages, false);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-reasoner" }).canViewImages, false);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-vl2" }).canViewImages, true);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-custom" }).canViewImages, "unknown", "unknown DeepSeek ids still attempt images");
  assert.equal(aiModelCapabilities({ provider: "claude-cli", model: "" }).canViewImages, false, "the CLI is text-only");
  const compat = aiModelCapabilities({ provider: "openai-compatible", model: "llava:13b", baseUrl: "http://localhost:11434/v1" });
  assert.equal(compat.canViewImages, "unknown");
  assert.equal(compat.known, false);
  assert.equal(aiCanAttemptImages(compat), true, "unknown endpoints still receive images");
  assert.equal(aiCanAttemptImages({ canViewImages: false }), false);
  // Human-readable status for the UI / prompt.
  assert.match(aiModelCapabilities({ provider: "openai", model: "gpt-4o" }).summary, /can view images/i);
  assert.match(aiModelCapabilities({ provider: "openai", model: "gpt-3.5-turbo" }).summary, /cannot view images/i);
  assert.match(aiModelCapabilities({ provider: "openai", model: "gpt-3.5-turbo" }).summary, /ask you to describe/i);
  assert.match(aiModelCapabilities({ provider: "openai-compatible", model: "llava:13b" }).summary, /unknown/i);
  assert.match(aiModelCapabilities({ provider: "claude-cli", model: "" }).summary, /text/i);
});

test("user override: the user can declare their model can or cannot view images", () => {
  // Auto (default) keeps the built-in table.
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-chat", imageSupport: "auto" }).canViewImages, false);
  // User says yes: images are sent even for a model the table calls text-only.
  const forcedYes = aiModelCapabilities({ provider: "deepseek", model: "deepseek-v4-pro", imageSupport: "yes" });
  assert.equal(forcedYes.canViewImages, true);
  assert.equal(forcedYes.source, "user");
  assert.match(forcedYes.summary, /you set/i);
  // User says no: attachments are dropped even for a model the table calls vision-capable.
  const forcedNo = aiModelCapabilities({ provider: "anthropic", model: "claude-sonnet-4-5", imageSupport: "no" });
  assert.equal(forcedNo.canViewImages, false);
  assert.equal(forcedNo.source, "user");
  assert.match(forcedNo.summary, /you set/i);
  assert.equal(aiModelCapabilities({ provider: "openai-compatible", model: "m", imageSupport: "yes" }).canViewImages, true);
  assert.equal(prepareMessagesForCapability([{ role: "user", content: "x", attachments: [{ mime: "image/png", data: "aGk=" }] }], forcedNo).omittedImages, 1);
  assert.equal(prepareMessagesForCapability([{ role: "user", content: "x", attachments: [{ mime: "image/png", data: "aGk=" }] }], forcedYes).omittedImages, 0);
  // Claude CLI cannot carry image bytes regardless of the override.
  const cli = aiModelCapabilities({ provider: "claude-cli", model: "", imageSupport: "yes" });
  assert.equal(cli.canViewImages, false);
  assert.match(cli.summary, /text/i);
  // Unknown values fall back to auto.
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-chat", imageSupport: "bogus" }).canViewImages, false);
  assert.equal(aiModelCapabilities({ provider: "deepseek", model: "deepseek-chat", imageSupport: "bogus" }).source, "model");
});

test("capability prompt tells the assistant whether it can see images and to tell the user", () => {
  const vision = aiCapabilityPrompt(aiModelCapabilities({ provider: "anthropic", model: "claude-sonnet-4-5" }));
  assert.match(vision, /Current model:/);
  assert.match(vision, /CAN view images/);
  const blind = aiCapabilityPrompt(aiModelCapabilities({ provider: "openai", model: "gpt-3.5-turbo" }));
  assert.match(blind, /CANNOT view images/);
  assert.match(blind, /tell them|tell the user/i);
  assert.match(blind, /ask them to describe/i);
  const unknown = aiCapabilityPrompt(aiModelCapabilities({ provider: "openai-compatible", model: "m" }));
  assert.match(unknown, /unknown/i);
  assert.equal(aiCapabilityPrompt(null), "");
});

test("prepareMessagesForCapability drops images for text-only models and notes them for the assistant", () => {
  const msgs = [
    { role: "user", content: "What is this?", attachments: [{ mime: "image/png", data: "aGVsbG8=", name: "a.png" }] },
    { role: "assistant", content: "Hi" },
  ];
  const blind = prepareMessagesForCapability(msgs, aiModelCapabilities({ provider: "openai", model: "gpt-3.5-turbo" }));
  assert.equal(blind.omittedImages, 1);
  assert.equal(blind.messages[0].attachments.length, 0);
  assert.match(blind.messages[0].content, /What is this\?/);
  assert.match(blind.messages[0].content, /image attachment.*omitted/i);
  assert.match(blind.messages[0].content, /cannot view images/i);
  assert.match(blind.messages[0].content, /tell the user|ask them/i);
  assert.deepEqual(blind.messages[1], msgs[1], "non-user messages are untouched");
  // Vision (and unknown) models keep their attachments.
  const vision = prepareMessagesForCapability(msgs, aiModelCapabilities({ provider: "anthropic", model: "claude-sonnet-4-5" }));
  assert.equal(vision.omittedImages, 0);
  assert.deepEqual(vision.messages[0], msgs[0]);
  const unknown = prepareMessagesForCapability(msgs, aiModelCapabilities({ provider: "openai-compatible", model: "llava" }));
  assert.equal(unknown.omittedImages, 0);
  assert.deepEqual(unknown.messages[0], msgs[0]);
});
