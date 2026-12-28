// Inline AI configuration assistance for the Button editor and Formula editor.
// Pure prompt builders and response parsers shared by main, renderer and tests.
import { normalizeButtonConfig } from "./renderer/button-model.js";

export const AI_ASSIST_KINDS = ["button", "formula"];

function clipText(text, max) {
  const s = typeof text === "string" ? text : String(text ?? "");
  if (s.length <= max) return s;
  const suffix = "\n… [truncated]";
  return s.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

const BUTTON_SYSTEM_PROMPT = `You are Baseless's inline Button configuration assistant. Turn the user's plain-language description into a complete, valid Baseless Button config.
Return ONLY a JSON object (no markdown fences, no commentary, no extra text) with this shape:
{"v":1,"label":"Button label","size":"small|medium|large","color":"accent|neutral|green|blue|orange|red|purple","actions":[...]}

Action objects (actions run top to bottom; each press starts fresh temporary flow variables; branches may be nested up to 20 levels):
- {"type":"dialog","title":"...","description":"...","submitLabel":"Continue","fields":[{"key":"snake_case","label":"...","type":"text|long_text|number|checkbox|date|select|url|email","options":["..."],"defaultValue":"...","required":true,"description":"..."}]} — prompts for typed inputs and stores answers as temporary variables keyed by field key. Cancel stops the flow; required fields validate first.
- {"type":"set","name":"variable_name","expr":"formula"} — evaluates a formula and stores the result in a temporary variable.
- {"type":"if","condition":"formula","then":[actions],"else":[actions]} — lazy conditional branch; branches may contain any actions including nested ifs.
- {"type":"open","target":"page|database|current_page","targetId":"DOC-... or TBL-...","openCurrentPage":false,"mode":"navigate|new_tab|modal|side"} — opens a page/database. For a database target, openCurrentPage:true opens the current page; current_page opens the page the button lives on.
- {"type":"create_row","tableId":"TBL-...","fields":[{"key":"column_key","expr":"formula"}]} — creates a database entry from mapped expressions; sets flow variables created_row_id and created_page_id for later actions.
- {"type":"set_props","values":[{"key":"column_or_property_key","expr":"formula"}]} — sets properties on the current row page or plain page (or template preset properties).
- {"type":"query","tableId":"TBL-...","filters":[{"field":"column_key","op":"= | != | contains | not_contains | > | >= | < | <= | is_empty | is_not_empty","valueExpr":"formula"}],"varName":"rows","display":true,"title":"...","displayColumns":["title","status"]} — ANDed filters query rows into a temporary variable and optionally show a read-only results modal (display:true). Omit valueExpr for is_empty/is_not_empty.
- {"type":"batch_update","tableId":"TBL-...","filters":[...],"values":[{"key":"column_key","expr":"formula"}]} — updates every matching row; formulas can read row properties and flow variables.
- {"type":"batch_delete","tableId":"TBL-...","filters":[...]} — deletes matching rows (destructive; the app asks for confirmation). Use only when the user asks to delete.
- {"type":"append_blocks"|"prepend_blocks","target":"current|page","pageId":"DOC-...","blocks":[{"type":"paragraph|h2|h3|bullet|numbered|todo|quote|divider","text":"..."}]} — adds blocks to the current or another page. Block text supports {{formula}} placeholders or a leading =formula expression.

Formula rules:
- Every expr, condition, valueExpr and filter value is a Baseless formula expression string (strings inside formulas use double quotes, e.g. "Done").
- Dialog field keys and Set variable names become temporary flow variables readable by later formulas by bare name; variables shadow same-named row properties for that press only.
- The current row/page properties are readable with prop("Label") or bare names without spaces (for example Budget, Status). Use lets(...) for multi-step derived values, if/ifs for choices, and empty(...) before arithmetic on optional fields.
- Filter valueExpr is evaluated once as a formula; string literals need quotes (for example "Open").
- Use exact workspace IDs from the configuration context for tables and pages. When the user says "current database" or "current page", use currentTableId/currentPageId (or "current" where the schema allows it). If the existing current config is provided, treat it as the starting point and preserve unrelated parts unless the description asks to change them.
- Use query displayColumns with real column keys for readable results; prefer per-row batch_update formulas for cross-row updates; only use batch_delete when explicitly asked.
- action ids are optional; the app assigns them.
- Keep flows deterministic, concise and safe. Prefer a dialog for user input, temporary variables for derived values, branches for choices, and only use actions needed by the request.`;

const FORMULA_SYSTEM_PROMPT = `You are Baseless's inline Formula assistant. Turn the user's plain-language description into one valid Baseless formula expression.
Return ONLY the Baseless formula expression text (no markdown fences, no surrounding quotes, no explanation, no "Formula:" prefix).

Baseless formula syntax:
- Operators: + - * / % ^, == != > >= < <=, and/or/not, ternary ? :; parentheses group; + concatenates text and adds days to dates; Date - Date gives day difference.
- Properties: use prop("Label") for names with spaces or punctuation, or bare property names without spaces (for example Budget, Status). title/name refer to the page title. Names are case-insensitive.
- Booleans are true/false; strings use double quotes inside formulas. Use empty(...) or length(...) to guard optional values.
- Logic and bindings: if(cond, a, b), ifs(cond, a, ..., default), let(name, value, expr), lets(a, 1, b, a + 1, b * 2), equal(a,b), unequal(a,b).
- Text functions: upper, lower, trim, substring, contains, test, match, replace, replaceAll, repeat, format/toText, toNumber, name, email, id.
- Math functions: min, max, sum, mean, median, abs, round(x, digits), ceil, floor, sign, sqrt, cbrt, exp, ln, log10, log2, pow, pi(), e(); add/subtract/multiply/divide/mod/pow helpers.
- List functions: length, first, last, at(list, index), slice, concat, sort, reverse, unique, flat, join(list, sep), split, includes, find, findIndex, some, every, map(list, expr), filter(list, cond). Callbacks can use current and index; when the item is a page reference, current.Prop reads that page's property. Method style Rel.map(current.Prop) / Rel.filter(not current.Done) also works.
- Relations: a relation property is a list of linked page references. Read one with prop("Rel").first().Prop or Rel.first().Prop; test with Rel.some(current.Done); return a page reference or list of page references to render clickable relation chips (other formulas can traverse them).
- Dates: now(), today(), parseDate(text), timestamp(date), fromTimestamp(number), dateAdd(date, amount, unit), dateSubtract, dateBetween(a, b, unit) with units year|quarter|month|week|day|hour|minute (singular/plural), parts year/month/date/day(1=Monday..7=Sunday)/hour/minute/week, formatDate(date, pattern) with YYYY/MMMM/MM/DD/HH/mm.
- style(value, "bold", "green") applies display styles: bold/b, italic/i, underline/u, code/c, strikethrough/s and colors gray, brown, orange, yellow, green, blue, purple, pink, red, optionally red_background etc. unstyle(value, ...) removes styles; styles survive + and still compare as text.
- Button flow formulas also receive temporary dialog/set variables in scope (variables shadow properties for that press only).
- If a current expression is provided, refine or replace it as the description asks; otherwise write a new expression. Use the provided sample values only to understand the data, never hard-code sample row values unless the description asks for constants.
- Prefer readable lets(...) expressions for multi-step calculations; guard division by zero and empty relations/list values.`;

function workspaceSections(workspace = {}) {
  const w = workspace && typeof workspace === "object" ? workspace : {};
  const out = [];
  if (w.workspaceName) out.push(`Workspace: ${w.workspaceName}`);
  if (String(w.instructions || "").trim()) out.push("Workspace instructions (follow when relevant):\n" + clipText(String(w.instructions), 12000));
  if (String(w.memory || "").trim()) out.push("Workspace memory:\n" + clipText(String(w.memory), 8000));
  const skills = Array.isArray(w.skills) ? w.skills.filter((s) => s && (s.name || s.content)) : [];
  if (skills.length) {
    out.push("Workspace skills relevant when applicable:\n" + skills.map((s) => `### ${s.name || s.slug || "Skill"}\n${clipText(String(s.content || ""), 4000).trim()}`).join("\n\n"));
  }
  if (String(w.clientMemory || "").trim()) out.push("Personal memory about the user:\n" + clipText(String(w.clientMemory), 6000));
  return out;
}

export function buildAiAssistRequest(input = {}, workspace = {}) {
  const kind = String(input && input.kind ? input.kind : "").trim().toLowerCase();
  if (!AI_ASSIST_KINDS.includes(kind)) throw new Error("Unknown AI assist kind. Expected button or formula.");
  const description = String(input && input.description != null ? input.description : "").trim();
  if (!description) throw new Error("A description is required: describe what you want the AI to generate first.");
  const current = input && input.current != null ? input.current : null;
  const context = input && input.context != null ? input.context : null;
  const baseSystem = kind === "button" ? BUTTON_SYSTEM_PROMPT : FORMULA_SYSTEM_PROMPT;
  const parts = [baseSystem, ...workspaceSections(workspace)];
  const systemPrompt = parts.filter(Boolean).join("\n\n");
  const payload = { description };
  if (current !== null && current !== undefined && current !== "") payload.current = current;
  if (context !== null && context !== undefined) payload.context = context;
  const label = kind === "button" ? "Configuration context (JSON)" : "Formula context (JSON)";
  const content = `User request:\n${description}\n\n${label}:\n${clipText(JSON.stringify(payload, null, 2), 50000)}`;
  return { systemPrompt, messages: [{ role: "user", content }] };
}

function extractFenced(text) {
  const s = String(text ?? "");
  const m = /```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/.exec(s);
  return m ? m[1] : null;
}

/** Extract the first balanced JSON object from an AI response. */
export function extractAiJsonObject(text) {
  const src = String(text ?? "").trim();
  if (!src) throw new Error("AI returned an empty response.");
  const fenced = extractFenced(src);
  const candidate = (fenced != null ? fenced : src).trim();
  const start = candidate.indexOf("{");
  if (start < 0) throw new Error("AI response did not contain a JSON object.");
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const jsonText = candidate.slice(start, i + 1);
        try {
          return JSON.parse(jsonText);
        } catch (e) {
          throw new Error(`AI returned invalid JSON: ${e && e.message ? e.message : e}`);
        }
      }
    }
  }
  throw new Error("AI returned incomplete JSON.");
}

function mapActionIds(actions, context) {
  const curTable = String(context && (context.currentTableId || context.tableId) || "").trim();
  const curPage = String(context && (context.currentPageId || context.pageId) || "").trim();
  const isCurrent = (v) => {
    const s = String(v ?? "").trim().toLowerCase();
    return !s || s === "current" || s === "current_table" || s === "current_page" || s === "self" || s === "this";
  };
  const fixTable = (id) => (isCurrent(id) ? curTable : String(id ?? "").trim());
  const fixPage = (id) => (isCurrent(id) ? curPage : String(id ?? "").trim());
  const modeAlias = (mode) => {
    const m = String(mode ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (m === "navigate_to" || m === "page" || m === "same_tab") return "navigate";
    if (m === "newtab" || m === "new_tab") return "new_tab";
    if (m === "side_panel" || m === "panel" || m === "sidepanel") return "side";
    return mode;
  };
  const walk = (list) => {
    if (!Array.isArray(list)) return;
    for (const a of list) {
      if (!a || typeof a !== "object") continue;
      if (a.type === "if") { walk(a.then); walk(a.else); continue; }
      if (a.type === "open") {
        if (a.target !== "current_page") {
          if (a.target === "database") a.targetId = fixTable(a.targetId);
          else a.targetId = fixPage(a.targetId);
        }
        if (a.mode != null) a.mode = modeAlias(a.mode);
      } else if (["create_row", "query", "batch_update", "batch_delete"].includes(a.type)) {
        a.tableId = fixTable(a.tableId);
      } else if (a.type === "append_blocks" || a.type === "prepend_blocks") {
        if (a.target === "page") a.pageId = fixPage(a.pageId);
      }
    }
  };
  walk(actions);
}

export function parseButtonAssistResponse(text, { current = null, context = null } = {}) {
  try {
    let raw = extractAiJsonObject(text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("AI returned a non-object button config.");
    if (raw.button && typeof raw.button === "object" && !Array.isArray(raw.button)) raw = raw.button;
    else if (raw.config && typeof raw.config === "object" && raw.config.button && typeof raw.config.button === "object" && !Array.isArray(raw.config.button)) raw = raw.config.button;
    let cur = null;
    if (current && typeof current === "object" && !Array.isArray(current)) {
      try { cur = normalizeButtonConfig(current); } catch { cur = null; }
    }
    const merged = cur ? { ...cur, ...raw } : { ...raw };
    if (merged.v == null) merged.v = 1;
    if (cur && raw.actions === undefined && Array.isArray(cur.actions)) merged.actions = cur.actions;
    if (Array.isArray(merged.actions)) mapActionIds(merged.actions, context && typeof context === "object" ? context : {});
    const config = normalizeButtonConfig(merged);
    return { ok: true, config };
  } catch (e) {
    return { ok: false, error: (e && e.message) || "Could not parse the AI button config." };
  }
}

export function parseFormulaAssistResponse(text) {
  try {
    let s = String(text ?? "").trim();
    if (!s) return { ok: false, error: "AI returned an empty formula." };
    const fence = extractFenced(s);
    if (fence != null) s = fence.trim();
    if (s.startsWith("{")) {
      try {
        const obj = JSON.parse(s);
        if (obj && typeof obj === "object") {
          const formula = obj.formula ?? obj.expr ?? obj.expression;
          if (typeof formula === "string" && formula.trim()) s = formula.trim();
        }
      } catch { /* not JSON; treat as expression text */ }
    }
    s = s.trim();
    s = s.replace(/^formula\s*:\s*/i, "").trim();
    s = s.replace(/^expression\s*:\s*/i, "").trim();
    if ((s.startsWith("`") && s.endsWith("`")) || (s.startsWith("```") && s.endsWith("```"))) {
      s = s.replace(/^`+/, "").replace(/`+$/, "").trim();
    }
    if (!s) return { ok: false, error: "AI returned an empty formula." };
    // If the model prefixed prose and then gave a final expression on the last non-empty line,
    // only recover when the response has a clear "Formula:" label (handled above) or a fence.
    return { ok: true, formula: s };
  } catch (e) {
    return { ok: false, error: (e && e.message) || "Could not parse the AI formula." };
  }
}
