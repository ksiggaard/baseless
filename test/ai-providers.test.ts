import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import {
  resolveProviderConfig,
  toAnthropicMessages,
  buildAnthropicRequest,
  parseAnthropicResponse,
  toOpenAiMessages,
  buildOpenAiRequest,
  parseOpenAiResponse,
  buildClaudeCliArgs,
  buildClaudeCliPrompt,
  extractClaudeCliResult,
  parseClaudeCliResponse,
  callProvider,
} from "../electron/ai-providers.js";

const messages = [
  { role: "user", content: "Create a task" },
  { role: "assistant", content: "Sure", toolCalls: [{ id: "tc1", name: "read_page", arguments: { id: "P1" } }, { id: "tc2", name: "list_workspace", arguments: {} }] },
  { role: "tool", toolCallId: "tc1", name: "read_page", content: '{"ok":true}' },
  { role: "tool", toolCallId: "tc2", name: "list_workspace", content: '{"ok":true}' },
];
const tools = [{ name: "read_page", description: "Read a page", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } }];

test("provider config resolves defaults and validates required settings", () => {
  const anthropic = resolveProviderConfig({ enabled: true, provider: "anthropic", apiKey: "k" });
  assert.equal(anthropic.model, "claude-sonnet-4-5");
  assert.equal(anthropic.baseUrl, "https://api.anthropic.com");
  const openai = resolveProviderConfig({ enabled: true, provider: "openai", apiKey: "k" });
  assert.equal(openai.model, "gpt-4.1-mini");
  assert.equal(openai.baseUrl, "https://api.openai.com/v1");
  const deepseek = resolveProviderConfig({ enabled: true, provider: "deepseek", apiKey: "sk-ds" });
  assert.equal(deepseek.model, "deepseek-chat");
  assert.equal(deepseek.baseUrl, "https://api.deepseek.com");
  assert.equal(deepseek.label, "DeepSeek");
  const compat = resolveProviderConfig({ enabled: true, provider: "openai-compatible", baseUrl: "http://localhost:11434/v1/", model: "llama" });
  assert.equal(compat.baseUrl, "http://localhost:11434/v1");
  assert.throws(() => resolveProviderConfig({ provider: "anthropic", apiKey: "" }), /API key/);
  assert.throws(() => resolveProviderConfig({ provider: "openai-compatible", baseUrl: "" }), /base URL/);
  assert.equal(resolveProviderConfig({ provider: "claude-cli" }, { claudeCliAvailable: true }).provider, "claude-cli");
  assert.throws(() => resolveProviderConfig({ provider: "claude-cli" }, { claudeCliAvailable: false }), /Claude CLI/);
});

test("Anthropic request maps system, tools and tool results correctly", () => {
  const cfg = resolveProviderConfig({ provider: "anthropic", apiKey: "sk-ant" });
  const mapped = toAnthropicMessages(messages);
  assert.equal(mapped[0].role, "user");
  assert.equal(mapped[1].role, "assistant");
  assert.equal(mapped[1].content[0].type, "text");
  assert.equal(mapped[1].content[1].type, "tool_use");
  assert.equal(mapped[1].content[1].input.id, "P1");
  assert.equal(mapped[2].role, "user");
  assert.equal(mapped[2].content.length, 2, "consecutive tool results merge into one user turn");
  assert.equal(mapped[2].content[0].type, "tool_result");
  const req = buildAnthropicRequest(cfg, { systemPrompt: "System rules", messages, tools });
  assert.equal(req.url, "https://api.anthropic.com/v1/messages");
  assert.equal(req.headers["x-api-key"], "sk-ant");
  assert.equal(req.headers["anthropic-version"], "2023-06-01");
  assert.equal(req.body.system, "System rules");
  assert.equal(req.body.model, "claude-sonnet-4-5");
  assert.equal(req.body.tools[0].name, "read_page");
  assert.equal(req.body.tools[0].input_schema.required[0], "id");
  const parsed = parseAnthropicResponse({ content: [{ type: "text", text: "Done." }, { type: "tool_use", id: "u1", name: "create_page", input: { title: "X" } }] });
  assert.equal(parsed.content, "Done.");
  assert.deepEqual(parsed.toolCalls, [{ id: "u1", name: "create_page", arguments: { title: "X" } }]);
});

test("OpenAI-compatible request maps chat completions and parses tool calls", () => {
  const cfg = resolveProviderConfig({ provider: "openai-compatible", baseUrl: "http://localhost:11434/v1", model: "llama3", apiKey: "k" });
  const mapped = toOpenAiMessages(messages, "System rules");
  assert.equal(mapped[0].role, "system");
  assert.equal(mapped[0].content, "System rules");
  assert.equal(mapped[2].role, "assistant");
  assert.equal(mapped[2].tool_calls[0].function.name, "read_page");
  assert.equal(mapped[3].role, "tool");
  assert.equal(mapped[3].tool_call_id, "tc1");
  const req = buildOpenAiRequest(cfg, { systemPrompt: "System rules", messages, tools });
  assert.equal(req.url, "http://localhost:11434/v1/chat/completions");
  assert.equal(req.headers.Authorization, "Bearer k");
  assert.equal(req.body.model, "llama3");
  assert.equal(req.body.tools[0].type, "function");
  assert.equal(req.body.tools[0].function.name, "read_page");
  const parsed = parseOpenAiResponse({
    choices: [{ message: { content: "Working", tool_calls: [{ id: "call_1", type: "function", function: { name: "add_row", arguments: '{"tableId":"T1"}' } }] } }],
  });
  assert.equal(parsed.content, "Working");
  assert.deepEqual(parsed.toolCalls, [{ id: "call_1", name: "add_row", arguments: { tableId: "T1" } }]);
  const noKey = buildOpenAiRequest(resolveProviderConfig({ provider: "openai-compatible", baseUrl: "http://localhost:11434/v1", model: "m" }), { systemPrompt: "s", messages: [], tools: [] });
  assert.equal(noKey.headers.Authorization, undefined);
  const dsCfg = resolveProviderConfig({ provider: "deepseek", apiKey: "sk-ds", model: "deepseek-reasoner" });
  const dsReq = buildOpenAiRequest(dsCfg, { systemPrompt: "s", messages: [], tools: [] });
  assert.equal(dsReq.url, "https://api.deepseek.com/chat/completions");
  assert.equal(dsReq.headers.Authorization, "Bearer sk-ds");
  assert.equal(dsReq.body.model, "deepseek-reasoner");
});

test("callProvider handles HTTP success and reports friendly provider errors", async () => {
  const prefs = { enabled: true, provider: "anthropic", apiKey: "k" };
  let seenUrl = "";
  let seenBody: any = null;
  const ok = await callProvider(prefs, { systemPrompt: "s", messages: [{ role: "user", content: "Hi" }], tools: [] }, {
    fetchImpl: async (url: string, init: any) => {
      seenUrl = url;
      seenBody = JSON.parse(init.body);
      return { ok: true, status: 200, statusText: "OK", text: async () => JSON.stringify({ content: [{ type: "text", text: "Hello" }] }) };
    },
  });
  assert.equal(seenUrl, "https://api.anthropic.com/v1/messages");
  assert.equal(seenBody.model, "claude-sonnet-4-5");
  assert.equal(ok.content, "Hello");
  await assert.rejects(
    () => callProvider(prefs, { systemPrompt: "s", messages: [], tools: [] }, {
      fetchImpl: async () => ({ ok: false, status: 401, statusText: "Unauthorized", text: async () => JSON.stringify({ error: { message: "invalid api key" } }) }),
    }),
    /Anthropic error: invalid api key/,
  );
  await assert.rejects(
    () => callProvider(prefs, { systemPrompt: "s", messages: [], tools: [] }, {
      fetchImpl: async () => { throw new Error("nightmare"); },
    }),
    /Could not reach Anthropic/,
  );
  const ds = await callProvider({ enabled: true, provider: "deepseek", apiKey: "sk-ds" }, { systemPrompt: "s", messages: [{ role: "user", content: "Hi" }], tools: [] }, {
    fetchImpl: async (url: string, init: any) => {
      seenUrl = url;
      seenBody = JSON.parse(init.body);
      return { ok: true, status: 200, statusText: "OK", text: async () => JSON.stringify({ choices: [{ message: { content: "Hello from DeepSeek" } }] }) };
    },
  });
  assert.equal(seenUrl, "https://api.deepseek.com/chat/completions");
  assert.equal(seenBody.model, "deepseek-chat");
  assert.equal(ds.content, "Hello from DeepSeek");
});

test("Claude CLI provider uses no built-in tools and parses JSON tool calls", async () => {
  const cfg = resolveProviderConfig({ provider: "claude-cli", model: "" }, { claudeCliAvailable: true });
  const args = buildClaudeCliArgs(cfg);
  assert.ok(args.includes("-p"));
  assert.ok(args.includes("--output-format") && args.includes("json"));
  const toolsIdx = args.indexOf("--tools");
  assert.ok(toolsIdx >= 0);
  assert.equal(args[toolsIdx + 1], "", "Claude CLI built-in tools are disabled");
  assert.ok(args.includes("--safe-mode"));
  assert.ok(args.includes("--strict-mcp-config"));
  assert.ok(args.includes("--no-session-persistence"));
  const prompt = buildClaudeCliPrompt({ systemPrompt: "Rules", messages, tools });
  assert.match(prompt, /Rules/);
  assert.match(prompt, /read_page/);
  assert.match(prompt, /"tool_calls"/);
  assert.match(prompt, /Tool result \(read_page\)/);
  assert.equal(extractClaudeCliResult(JSON.stringify({ type: "result", result: "hello" })), "hello");
  assert.throws(() => extractClaudeCliResult(JSON.stringify({ is_error: true, result: "boom" })), /boom/);
  const parsed = parseClaudeCliResponse(JSON.stringify({ result: JSON.stringify({ message: "Done", tool_calls: [{ name: "create_page", arguments: { title: "X" } }] }) }));
  assert.equal(parsed.content, "Done");
  assert.equal(parsed.toolCalls[0]!.name, "create_page");
  assert.equal(parsed.toolCalls[0]!.arguments.title, "X");
  const plain = parseClaudeCliResponse(JSON.stringify({ result: "Just text, no json" }));
  assert.equal(plain.content, "Just text, no json");
  assert.equal(plain.toolCalls.length, 0);

  let spawnedArgs: string[] = [];
  let stdinText = "";
  const spawnImpl = (bin: string, cliArgs: string[]) => {
    spawnedArgs = [bin, ...cliArgs];
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = { end: (s: string) => { stdinText = s; } };
    child.kill = () => {};
    setTimeout(() => {
      child.stdout.emit("data", Buffer.from(JSON.stringify({ type: "result", result: JSON.stringify({ message: "Hi", tool_calls: [{ name: "list_workspace", arguments: {} }] }) })));
      child.emit("close", 0);
    }, 0);
    return child;
  };
  const res = await callProvider({ provider: "claude-cli" }, { systemPrompt: "Rules", messages, tools }, { spawnImpl: spawnImpl as any, claudeCliAvailable: true });
  assert.equal(res.content, "Hi");
  assert.equal(res.toolCalls[0]!.name, "list_workspace");
  assert.ok(spawnedArgs.includes("--safe-mode"));
  assert.match(stdinText, /Rules/);
  const failSpawn = () => {
    const child: any = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = { end: () => {} };
    child.kill = () => {};
    setTimeout(() => {
      child.stdout.emit("data", Buffer.from(JSON.stringify({ is_error: true, result: "Not logged in · Please run /login", type: "result" })));
      child.emit("close", 1);
    }, 0);
    return child;
  };
  await assert.rejects(
    () => callProvider({ provider: "claude-cli" }, { systemPrompt: "Rules", messages, tools }, { spawnImpl: failSpawn as any, claudeCliAvailable: true }),
    /Not logged in/,
  );
});
