import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  buildAiAssistRequest,
  parseButtonAssistResponse,
  parseFormulaAssistResponse,
} from "../electron/ai-assist.js";
import { readRendererSource } from "./renderer-source.ts";

const buttonContext = {
  currentTableId: "TBL-1",
  currentTableName: "Tasks",
  currentPageId: "DOC-1",
  currentColumns: [{ key: "status", label: "Status", type: "select" }],
  databases: [{ id: "TBL-1", name: "Tasks", columns: [{ key: "status", label: "Status", type: "select" }] }],
  pages: [{ id: "DOC-1", title: "Home" }],
};

test("button AI request includes the flow schema, current config, workspace context and instructions", () => {
  const current = { v: 1, label: "Run", size: "small", color: "green", actions: [{ type: "set", name: "x", expr: "1" }] };
  const req = buildAiAssistRequest({
    kind: "button",
    description: "Ask for a name, then create a row in Tasks and show it",
    current,
    context: buttonContext,
  }, {
    workspaceName: "Acme",
    instructions: "Use short button labels.",
    memory: "Tasks are in TBL-1.",
  });
  assert.match(req.systemPrompt, /Return ONLY a JSON object/i);
  assert.match(req.systemPrompt, /append_blocks|prepend_blocks/);
  assert.match(req.systemPrompt, /batch_update/);
  assert.match(req.systemPrompt, /batch_delete/);
  assert.match(req.systemPrompt, /"dialog"|dialog/);
  assert.match(req.systemPrompt, /set_props/);
  assert.match(req.systemPrompt, /temporary variables/i);
  assert.match(req.systemPrompt, /Use short button labels/);
  assert.match(req.systemPrompt, /Tasks are in TBL-1/);
  assert.equal(req.messages.length, 1);
  assert.match(req.messages[0]!.content, /Ask for a name/);
  assert.match(req.messages[0]!.content, /TBL-1/);
  assert.match(req.messages[0]!.content, /"label": "Run"/);
  assert.throws(() => buildAiAssistRequest({ kind: "button", description: "   " }), /description/i);
  assert.throws(() => buildAiAssistRequest({ kind: "unknown", description: "x" }), /kind/i);
});

test("formula AI request includes formula rules, columns and current expression", () => {
  const req = buildAiAssistRequest({
    kind: "formula",
    description: "Remaining budget as a percentage",
    current: "Spent / Budget",
    context: {
      tableId: "TBL-1",
      tableName: "Projects",
      currentColumn: { key: "remaining_pct", label: "Remaining %", type: "formula" },
      columns: [
        { key: "budget", label: "Budget", type: "number" },
        { key: "spent", label: "Spent", type: "number" },
      ],
    },
  });
  assert.match(req.systemPrompt, /Return ONLY the Baseless formula expression/i);
  assert.match(req.systemPrompt, /prop\("Label"\)|prop\("/);
  assert.match(req.systemPrompt, /style\(/);
  assert.match(req.messages[0]!.content, /Remaining budget as a percentage/);
  assert.match(req.messages[0]!.content, /Spent \/ Budget/);
  assert.match(req.messages[0]!.content, /"label": "Budget"/);
});

test("parseButtonAssistResponse extracts JSON, normalizes actions and maps current IDs", () => {
  const raw = "Here you go:\n```json\n" + JSON.stringify({
    label: "Complete task",
    size: "large",
    color: "purple",
    actions: [
      { type: "dialog", title: "Confirm", fields: [{ key: "note", label: "Note", type: "text" }] },
      { type: "set_props", values: [{ key: "status", expr: '"Done"' }] },
      { type: "if", condition: "note != \"\"", then: [
        { type: "create_row", tableId: "current", fields: [{ key: "title", expr: "note" }] },
        { type: "query", tableId: "TBL-1", filters: [{ field: "status", op: "=", valueExpr: '"Open"' }], varName: "rows", display: true },
      ], else: [
        { type: "append_blocks", target: "current", blocks: [{ type: "paragraph", text: "Done {{note}}" }] },
      ] },
      { type: "open", target: "page", targetId: "current", mode: "side" },
      { type: "batch_update", filters: [], values: [{ key: "status", expr: '"Done"' }] },
    ],
  }) + "\n```";
  const current = { v: 1, label: "Old", size: "small", color: "accent", future: true, actions: [] };
  const parsed = parseButtonAssistResponse(raw, { current, context: buttonContext });
  assert.equal(parsed.ok, true, parsed.error);
  assert.equal(parsed.config.label, "Complete task");
  assert.equal(parsed.config.size, "large");
  assert.equal(parsed.config.color, "purple");
  assert.equal(parsed.config.future, true, "unknown config keys from current are preserved");
  assert.equal(parsed.config.actions.length, 5);
  assert.ok(parsed.config.actions.every((a: any) => /^BA-/.test(a.id)), "missing ids are generated");
  assert.equal(parsed.config.actions[3].targetId, "DOC-1", "current page id is mapped");
  assert.equal(parsed.config.actions[2].then[0].tableId, "TBL-1", "current table id is mapped");
  assert.equal(parsed.config.actions[2].then[1].tableId, "TBL-1");
  assert.equal(parsed.config.actions[4].tableId, "TBL-1", "batch table defaults to the current table");
  // Missing appearance fields fall back to the current config.
  const partial = parseButtonAssistResponse('{"actions":[{"type":"set","name":"x","expr":"1"}]}', { current });
  assert.equal(partial.ok, true, partial.error);
  assert.equal(partial.config.label, "Old");
  assert.equal(partial.config.size, "small");
  assert.equal(partial.config.actions[0].type, "set");
  // Wrapped shapes and plain JSON without fences also work.
  const wrapped = parseButtonAssistResponse('{"button":{"label":"Wrapped","actions":[]}}');
  assert.equal(wrapped.ok, true);
  assert.equal(wrapped.config.label, "Wrapped");
  const bad = parseButtonAssistResponse("I cannot do that.");
  assert.equal(bad.ok, false);
  assert.match(bad.error || "", /JSON/i);
});

test("parseFormulaAssistResponse returns clean expression text or JSON formula", () => {
  const plain = parseFormulaAssistResponse("if(Budget > 0, round((Budget - Spent) / Budget * 100, 1), 0)");
  assert.equal(plain.ok, true);
  assert.equal(plain.formula, "if(Budget > 0, round((Budget - Spent) / Budget * 100, 1), 0)");
  const fenced = parseFormulaAssistResponse("Sure:\n```text\nupper(Name) + \"!\"\n```");
  assert.equal(fenced.ok, true);
  assert.equal(fenced.formula, 'upper(Name) + "!"');
  const json = parseFormulaAssistResponse('{"formula":"round(Spent / Budget, 2)"}');
  assert.equal(json.ok, true);
  assert.equal(json.formula, "round(Spent / Budget, 2)");
  const prefixed = parseFormulaAssistResponse("Formula: `today()`");
  assert.equal(prefixed.ok, true);
  assert.equal(prefixed.formula, "today()");
  assert.equal(parseFormulaAssistResponse("   ").ok, false);
});

test("button, formula and AI views are wired to the inline AI assistant and docs", () => {
  const app = readRendererSource();
  const buttonRuntime = readFileSync(new URL("../electron/renderer/features/button-runtime.ts", import.meta.url), "utf8");
  const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
  const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
  const renderer = app + buttonRuntime + aiPanel + columnDialogs;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0082-ai-button-formula-assist.md", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  assert.match(main, /ipcMain\.handle\("ai:generate"/);
  assert.match(main, /ai-assist\.js/);
  assert.match(preload, /aiGenerate:/);
  assert.match(preload, /"ai:generate"/);
  for (const token of [
    "aiGenerate", "parseButtonAssistResponse", "parseFormulaAssistResponse",
    "createAiAssistBox", "aiInlineAssistEnabled", "ai-assist-box", "ai-assist-input",
    "ai-assist-run", "Configure with AI", "Write with AI",
  ]) {
    assert.ok(renderer.includes(token) || css.includes(token), `wired ${token}`);
  }
  const buttonDialog = buttonRuntime.slice(buttonRuntime.indexOf("async function openButtonEditor"), buttonRuntime.indexOf("async function configureButtonColumn") > 0 ? buttonRuntime.length : buttonRuntime.length);
  assert.match(buttonDialog, /createAiAssistBox\(\{[\s\S]{0,500}kind:\s*"button"/);
  const formulaDialog = columnDialogs.slice(columnDialogs.indexOf("async function openFormulaDialog("), columnDialogs.indexOf("function openRollupDialog("));
  assert.match(formulaDialog, /createAiAssistBox\(\{[\s\S]{0,500}kind:\s*"formula"/);
  assert.match(renderer, /state\.ai\.prefs\.enabled[\s\S]{0,200}ai-assist|aiInlineAssistEnabled\(\)/);
  assert.match(css, /\.ai-assist-box\s*\{/);
  assert.match(guide, /Button editor/i);
  assert.match(guide, /formula editor/i);
  assert.match(guide, /Configure with AI|Write with AI/);
  assert.match(adr, /AI/);
  assert.match(readme, /0082-ai-button-formula-assist\.md/);
});
