// AI provider adapters: Anthropic Messages API, OpenAI-compatible Chat
// Completions, and the local Claude Code CLI (using its existing login, with
// built-in tools disabled so every action still goes through Baseless's own
// tool executor and destructive-action confirmations).
import { spawn, spawnSync } from "node:child_process";
import { withSystemPath } from "./system-path.js";
import {
  aiProvider,
  effectiveAiModel,
  normalizeAiPrefs,
  validateAiConfig,
} from "./ai-prefs.js";

export function resolveProviderConfig(prefs, { claudeCliAvailable = true } = {}) {
  const p = normalizeAiPrefs(prefs);
  const check = validateAiConfig(p, { claudeCliAvailable });
  if (!check.ok) throw new Error(check.error || "AI provider is not configured.");
  const def = aiProvider(p.provider);
  let baseUrl = "";
  if (p.provider === "anthropic") baseUrl = "https://api.anthropic.com";
  else if (p.provider === "openai") baseUrl = "https://api.openai.com/v1";
  else if (p.provider === "deepseek") baseUrl = "https://api.deepseek.com";
  else if (p.provider === "openai-compatible") baseUrl = p.baseUrl.replace(/\/+$/, "");
  return {
    provider: p.provider,
    label: def?.label || p.provider,
    model: effectiveAiModel(p),
    baseUrl,
    apiKey: p.apiKey,
  };
}

/** Keep only image attachments that carry base64 data (`{ mime, data }`). */
function sanitizeAttachments(list) {
  return (Array.isArray(list) ? list : []).filter((a) => a && typeof a === "object"
    && typeof a.mime === "string" && /^image\/[a-z0-9.+-]+$/i.test(a.mime)
    && typeof a.data === "string" && a.data.trim().length > 0)
    .slice(0, 12)
    .map((a) => ({ mime: a.mime.toLowerCase(), data: a.data.trim(), name: typeof a.name === "string" ? a.name.slice(0, 120) : "" }));
}

function sanitizeMessages(messages) {
  return (Array.isArray(messages) ? messages : []).filter((m) => m && typeof m === "object" && typeof m.role === "string").map((m) => ({
    role: m.role,
    content: typeof m.content === "string" ? m.content : String(m.content ?? ""),
    attachments: sanitizeAttachments(m.attachments),
    toolCalls: Array.isArray(m.toolCalls)
      ? m.toolCalls.filter((t) => t && typeof t === "object" && typeof t.name === "string" && t.name).map((t, i) => ({
          id: String(t.id || `tool_${i + 1}`),
          name: String(t.name),
          arguments: normalizeArgs(t.arguments),
        }))
      : [],
    toolCallId: String(m.toolCallId || m.tool_call_id || ""),
    name: String(m.name || ""),
    isError: m.isError === true || m.ok === false || m.denied === true,
  }));
}

function normalizeArgs(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const v = JSON.parse(raw);
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch { /* ignore malformed tool args */ }
  }
  return {};
}

export function toolDefsForAnthropic(tools = []) {
  return (Array.isArray(tools) ? tools : []).filter((t) => t && t.name).map((t) => ({
    name: t.name,
    description: t.description || "",
    input_schema: t.inputSchema || { type: "object", properties: {} },
  }));
}

export function toolDefsForOpenAi(tools = []) {
  return (Array.isArray(tools) ? tools : []).filter((t) => t && t.name).map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description || "",
      parameters: t.inputSchema || { type: "object", properties: {} },
    },
  }));
}

export function toAnthropicMessages(messages = []) {
  const out = [];
  const pushUserBlocks = (blocks) => {
    if (!blocks.length) return;
    const last = out[out.length - 1];
    if (last && last.role === "user" && Array.isArray(last.content)) last.content.push(...blocks);
    else out.push({ role: "user", content: blocks });
  };
  for (const m of sanitizeMessages(messages)) {
    if (m.role === "user") {
      const blocks = [];
      for (const att of m.attachments) {
        blocks.push({ type: "image", source: { type: "base64", media_type: att.mime, data: att.data } });
      }
      if (m.content || !blocks.length) blocks.push({ type: "text", text: m.content });
      pushUserBlocks(blocks);
    } else if (m.role === "assistant") {
      const blocks = [];
      if (m.content) blocks.push({ type: "text", text: m.content });
      for (const tc of m.toolCalls) blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.arguments });
      if (blocks.length) out.push({ role: "assistant", content: blocks });
    } else if (m.role === "tool") {
      pushUserBlocks([{
        type: "tool_result",
        tool_use_id: m.toolCallId,
        content: m.content,
        ...(m.isError ? { is_error: true } : {}),
      }]);
    }
  }
  return out;
}

export function toOpenAiMessages(messages = [], systemPrompt = "") {
  const out = [];
  if (systemPrompt) out.push({ role: "system", content: systemPrompt });
  for (const m of sanitizeMessages(messages)) {
    if (m.role === "user") {
      if (m.attachments.length) {
        const parts = [];
        if (m.content) parts.push({ type: "text", text: m.content });
        for (const att of m.attachments) parts.push({ type: "image_url", image_url: { url: `data:${att.mime};base64,${att.data}` } });
        out.push({ role: "user", content: parts });
      } else {
        out.push({ role: "user", content: m.content });
      }
    }
    else if (m.role === "assistant") {
      const msg = { role: "assistant", content: m.content || "" };
      if (m.toolCalls.length) {
        msg.tool_calls = m.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments || {}) },
        }));
      }
      out.push(msg);
    } else if (m.role === "tool") {
      out.push({ role: "tool", tool_call_id: m.toolCallId, content: m.content });
    }
  }
  return out;
}

export function buildAnthropicRequest(config, { systemPrompt = "", messages = [], tools = [] } = {}) {
  const body = {
    model: config.model,
    max_tokens: 4096,
    system: systemPrompt,
    messages: toAnthropicMessages(messages),
  };
  const defs = toolDefsForAnthropic(tools);
  if (defs.length) body.tools = defs;
  return {
    url: `${config.baseUrl.replace(/\/+$/, "")}/v1/messages`,
    headers: {
      "content-type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body,
  };
}

export function buildOpenAiRequest(config, { systemPrompt = "", messages = [], tools = [] } = {}) {
  const body = {
    model: config.model,
    messages: toOpenAiMessages(messages, systemPrompt),
  };
  const defs = toolDefsForOpenAi(tools);
  if (defs.length) body.tools = defs;
  const headers = { "content-type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  return { url: `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`, headers, body };
}

function providerError(data, status, statusText, label) {
  const err = data && typeof data === "object" ? data.error : null;
  const msg = typeof err === "string"
    ? err
    : err && typeof err === "object" && typeof err.message === "string"
      ? err.message
      : (data && typeof data === "object" && typeof data.message === "string" ? data.message : "");
  return new Error(`${label} error: ${msg || `${status} ${statusText || "request failed"}`.trim()}`);
}

export function parseAnthropicResponse(data) {
  if (data && data.error) throw providerError(data, 400, "", "Anthropic");
  const blocks = Array.isArray(data?.content) ? data.content : [];
  let content = "";
  const toolCalls = [];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    if (block.type === "text" && typeof block.text === "string") content += block.text;
    else if (block.type === "tool_use" && typeof block.name === "string") {
      toolCalls.push({ id: String(block.id || `tool_${toolCalls.length + 1}`), name: block.name, arguments: normalizeArgs(block.input) });
    }
  }
  return { content: content.trim(), toolCalls };
}

export function parseOpenAiResponse(data) {
  if (data && data.error) throw providerError(data, 400, "", "AI provider");
  const msg = data?.choices?.[0]?.message || {};
  const content = typeof msg.content === "string"
    ? msg.content
    : Array.isArray(msg.content)
      ? msg.content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("")
      : "";
  const toolCalls = (Array.isArray(msg.tool_calls) ? msg.tool_calls : [])
    .map((tc, i) => {
      const fn = tc?.function || {};
      const name = typeof fn.name === "string" ? fn.name : "";
      if (!name) return null;
      return {
        id: String(tc.id || `call_${i + 1}`),
        name,
        arguments: normalizeArgs(fn.arguments),
      };
    })
    .filter(Boolean);
  return { content: content.trim(), toolCalls };
}

export function extractClaudeCliResult(output) {
  const text = String(output ?? "").trim();
  if (!text) throw new Error("Claude CLI returned no output.");
  let parsed;
  try { parsed = JSON.parse(text); } catch { return text; }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    if (item.is_error === true || (typeof item.subtype === "string" && /error/i.test(item.subtype))) {
      const msg = item.result || item.error?.message || item.error || item.subtype;
      throw new Error(`Claude CLI failed: ${String(msg)}`);
    }
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item && typeof item === "object" && typeof item.result === "string") return item.result;
  }
  return text;
}

function parseJsonObject(text) {
  const s = String(text ?? "").trim();
  const candidates = [s];
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  if (fence) candidates.push(fence[1].trim());
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(s.slice(first, last + 1));
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch { /* try next candidate */ }
  }
  return null;
}

export function parseClaudeCliResponse(output) {
  const text = extractClaudeCliResult(output);
  const obj = parseJsonObject(text);
  if (!obj) return { content: text.trim(), toolCalls: [] };
  const content = typeof obj.message === "string"
    ? obj.message
    : typeof obj.content === "string"
      ? obj.content
      : typeof obj.reply === "string" ? obj.reply : "";
  const rawCalls = Array.isArray(obj.tool_calls) ? obj.tool_calls : Array.isArray(obj.toolCalls) ? obj.toolCalls : [];
  const toolCalls = rawCalls.map((tc, i) => {
    const fn = tc && typeof tc === "object" ? (tc.function || tc) : {};
    const name = typeof fn.name === "string" ? fn.name : typeof tc?.tool === "string" ? tc.tool : "";
    if (!name) return null;
    return {
      id: String(tc.id || `cli_${i + 1}`),
      name,
      arguments: normalizeArgs(fn.arguments ?? tc.arguments ?? tc.input),
    };
  }).filter(Boolean);
  if (!content && !toolCalls.length) return { content: text.trim(), toolCalls: [] };
  return { content: content.trim(), toolCalls };
}

export function buildClaudeCliArgs(config) {
  const args = [
    "-p",
    "--output-format", "json",
    "--tools", "",
    "--safe-mode",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--disable-slash-commands",
    "--permission-mode", "plan",
    "--system-prompt", "You are the Baseless workspace assistant. Follow the user message exactly and respond with only the requested JSON object.",
  ];
  if (config.model) args.push("--model", config.model);
  return args;
}

export function buildClaudeCliPrompt({ systemPrompt = "", messages = [], tools = [] } = {}) {
  const lines = [];
  lines.push(String(systemPrompt || ""));
  lines.push("");
  lines.push("## Tool use protocol");
  lines.push("Respond with ONE JSON object only (no Markdown fence, no prose outside JSON):");
  lines.push('{"message":"Short reply for the user","tool_calls":[{"name":"tool_name","arguments":{...}}]}');
  lines.push("Use an empty tool_calls array when no tool is needed. Never invent tool results.");
  if (Array.isArray(tools) && tools.length) {
    lines.push("");
    lines.push("## Tool schemas");
    lines.push(JSON.stringify(toolDefsForAnthropic(tools), null, 2));
  }
  lines.push("");
  lines.push("## Conversation so far");
  for (const m of sanitizeMessages(messages)) {
    if (m.role === "user") {
      const note = m.attachments.length
        ? `\n[${m.attachments.length} image attachment${m.attachments.length === 1 ? "" : "s"} omitted — this text-only provider cannot display images: ${m.attachments.map((a) => a.name || a.mime).join(", ")}. Ask the user what the image shows if it matters.]`
        : "";
      lines.push(`\nUser: ${m.content}${note}`);
    } else if (m.role === "assistant") {
      if (m.content) lines.push(`\nAssistant: ${m.content}`);
      if (m.toolCalls.length) {
        lines.push(`\nAssistant tool calls: ${JSON.stringify(m.toolCalls.map((t) => ({ name: t.name, arguments: t.arguments })))}`);
      }
    } else if (m.role === "tool") {
      lines.push(`\nTool result (${m.name || "tool"}): ${m.content}`);
    }
  }
  lines.push("\nRespond now with the next JSON object.");
  return lines.join("\n");
}

export function claudeCliAvailable(bin = process.env.BASELESS_CLAUDE || "claude", spawnSyncImpl = spawnSync) {
  try {
    const r = spawnSyncImpl(bin, ["--version"], { encoding: "utf8", timeout: 5000, windowsHide: true, env: withSystemPath(process.env) });
    return !r.error && r.status === 0;
  } catch {
    return false;
  }
}

function cleanCliError(text) {
  return String(text || "").trim().split(/\r?\n/).filter(Boolean).slice(0, 6).join("\n");
}

function callClaudeCli(config, payload, { spawnImpl = spawn, env = process.env, timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const bin = process.env.BASELESS_CLAUDE || "claude";
    let child;
    try {
      child = spawnImpl(bin, buildClaudeCliArgs(config), {
        cwd: payload.cwd || process.cwd(),
        env: withSystemPath(env),
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (e) {
      reject(new Error(`Claude CLI error: ${e?.message || e}`));
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      try { child.kill?.(); } catch { /* ignore */ }
      finish(reject, new Error("Claude CLI timed out."));
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    child.stdout?.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr?.on("data", (chunk) => { stderr += String(chunk); });
    child.once("error", (err) => finish(reject, new Error(`Claude CLI error: ${err?.message || err}`)));
    child.once("close", (code) => {
      if (settled) return;
      if (code !== 0) {
        let friendly = "";
        if (stdout.trim()) {
          try { extractClaudeCliResult(stdout); } catch (e) { friendly = String((e && e.message) || e); }
        }
        const detail = friendly || cleanCliError(stderr || stdout) || `exit ${code}`;
        finish(reject, new Error(friendly ? detail : `Claude CLI failed: ${detail}`));
        return;
      }
      try {
        finish(resolve, parseClaudeCliResponse(stdout));
      } catch (e) {
        finish(reject, e instanceof Error ? e : new Error(String(e)));
      }
    });
    try {
      child.stdin?.end(buildClaudeCliPrompt({
        systemPrompt: payload.systemPrompt || "",
        messages: payload.messages || [],
        tools: payload.tools || [],
      }));
    } catch { /* child may already have closed */ }
  });
}

export async function callProvider(prefs, payload = {}, {
  fetchImpl = globalThis.fetch,
  spawnImpl = spawn,
  claudeCliAvailable: cliAvailable = true,
  env = process.env,
} = {}) {
  const config = resolveProviderConfig(prefs, { claudeCliAvailable: cliAvailable });
  if (config.provider === "claude-cli") {
    return callClaudeCli(config, payload, { spawnImpl, env });
  }
  if (typeof fetchImpl !== "function") throw new Error("Network requests are unavailable.");
  const req = config.provider === "anthropic"
    ? buildAnthropicRequest(config, payload)
    : buildOpenAiRequest(config, payload);
  let res;
  try {
    res = await fetchImpl(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body) });
  } catch (e) {
    throw new Error(`Could not reach ${config.label}: ${e?.message || e}`);
  }
  const raw = await res.text();
  let data = null;
  try { data = JSON.parse(raw); } catch {
    if (!res.ok) throw new Error(`${config.label} error: ${res.status} ${res.statusText || "request failed"}`.trim());
    throw new Error(`${config.label} returned an unreadable response.`);
  }
  if (!res.ok || (data && data.error)) throw providerError(data, res.status, res.statusText, config.label);
  return config.provider === "anthropic" ? parseAnthropicResponse(data) : parseOpenAiResponse(data);
}
