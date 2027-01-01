import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { buildSystemPrompt } from "../electron/ai-prompt.js";
import { AI_TOOLS, aiTool } from "../electron/ai-tools.js";
import { aiModeAllowsTool, aiModeTools } from "../electron/ai-modes.js";
import { normalizeAddColumnArgs, normalizeDatabasePlan } from "../electron/ai-database.js";
import { buildAiAssistRequest } from "../electron/ai-assist.js";
import {
  AI_FEATURE_GUIDE_TOPICS,
  buildFeatureGuideIndex,
  featureGuideFor,
} from "../electron/ai-feature-guide.js";
import { readRendererSource } from "./renderer-source.ts";
import { renderAiFeatureGuideJson, buildAiFeatureGuideData } from "../scripts/build-ai-feature-guide.mjs";

const app = readRendererSource();
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0095-ai-progressive-feature-guide.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const REQUIRED_TOPICS = [
  "pages-blocks",
  "databases",
  "formulas",
  "dates-recurrence",
  "buttons",
  "views",
  "charts-summaries",
  "drawings",
  "slides",
  "quizzes",
];

test("built-in feature guide uses progressive disclosure with compact index and detailed topics", () => {
  const ids = AI_FEATURE_GUIDE_TOPICS.map((t: any) => t.id);
  for (const id of REQUIRED_TOPICS) assert.ok(ids.includes(id), `topic ${id} exists`);
  for (const t of AI_FEATURE_GUIDE_TOPICS) {
    assert.ok(t.title && t.summary && t.summary.length > 15, `${t.id} has title/summary`);
  }

  const index = buildFeatureGuideIndex();
  assert.match(index, /read_feature_guide/);
  assert.match(index, /progressive disclosure/i);
  assert.match(index, /do not guess/i);
  assert.match(index, /several topics|multiple topics|topic ids/i);
  for (const id of REQUIRED_TOPICS) assert.ok(index.includes(id), `index mentions ${id}`);
  assert.ok(index.length < 7000, `index stays compact (${index.length} chars)`);
  assert.doesNotMatch(index, /"batch_update"|"append_blocks"/, "index does not inline full schemas");

  const all = featureGuideFor(REQUIRED_TOPICS);
  assert.deepEqual(all.unknown, []);
  assert.equal(all.sections.length, REQUIRED_TOPICS.length);
  const byId = Object.fromEntries(all.sections.map((s: any) => [s.id, s.content]));

  assert.match(byId["pages-blocks"], /create_page|update_page/);
  assert.match(byId["pages-blocks"], /pipe table/i);
  assert.match(byId["pages-blocks"], /::: columns/);
  assert.match(byId["pages-blocks"], /inline-database/i);
  assert.match(byId["pages-blocks"], /\[\[DOC-/);
  assert.match(byId["pages-blocks"], /```math/);
  assert.match(byId["pages-blocks"], /```graph/);
  assert.match(byId["pages-blocks"], /KaTeX/);
  assert.match(byId["pages-blocks"], /graphing calculator/i);
  assert.match(byId["pages-blocks"], /preview/i);
  assert.match(byId["pages-blocks"], /xmin|xmax|ymin|ymax/);
  assert.ok(byId["pages-blocks"].length > 1200);

  assert.match(byId["databases"], /create_database/);
  assert.match(byId["databases"], /add_column/);
  assert.match(byId["databases"], /cardinality/);
  assert.match(byId["databases"], /rollup/i);
  assert.ok(byId["databases"].length > 1200);

  assert.match(byId["formulas"], /prop\("/);
  assert.match(byId["formulas"], /lets?\(/);
  assert.match(byId["formulas"], /dateAdd/);
  assert.match(byId["formulas"], /map\(/);
  assert.match(byId["formulas"], /formula:\s*\{\s*expr/);
  assert.ok(byId["formulas"].length > 1500);

  assert.match(byId["dates-recurrence"], /recurrence/);
  assert.match(byId["dates-recurrence"], /every/);
  assert.match(byId["dates-recurrence"], /unit/);
  assert.match(byId["dates-recurrence"], /calendar/i);
  assert.match(byId["dates-recurrence"], /update_column/);
  assert.ok(byId["dates-recurrence"].length > 600);

  assert.match(byId["buttons"], /```button|button fenced/i);
  assert.match(byId["buttons"], /batch_update/);
  assert.match(byId["buttons"], /set_props/);
  assert.match(byId["buttons"], /append_blocks|prepend_blocks/);
  assert.match(byId["buttons"], /valueExpr/);
  assert.match(byId["buttons"], /created_row_id/);
  assert.match(byId["buttons"], /nested/i);
  assert.ok(byId["buttons"].length > 1800);

  assert.match(byId["views"], /upsert_view/);
  assert.match(byId["views"], /dashboard/);
  assert.match(byId["views"], /timeline/);
  assert.match(byId["views"], /calendar/);
  assert.match(byId["views"], /list_items/);
  assert.match(byId["views"], /row_formatting/);
  assert.match(byId["views"], /summaries/);
  assert.ok(byId["views"].length > 1800);

  assert.match(byId["charts-summaries"], /```chart|chart block/i);
  assert.match(byId["charts-summaries"], /```summary|summary block/i);
  assert.match(byId["charts-summaries"], /aggregation/);
  assert.match(byId["charts-summaries"], /sparkline/i);
  assert.match(byId["charts-summaries"], /tableId/);
  assert.ok(byId["charts-summaries"].length > 1000);

  assert.match(byId["drawings"], /create_drawing/);
  assert.match(byId["drawings"], /nodes/);
  assert.match(byId["drawings"], /connections/);
  assert.match(byId["drawings"], /group/);
  assert.ok(byId["drawings"].length > 600);

  assert.match(byId["slides"], /page_type/);
  assert.match(byId["slides"], /slides/);
  assert.match(byId["slides"], /image-grid/);
  assert.match(byId["slides"], /cards/);
  assert.match(byId["slides"], /media/);
  assert.match(byId["slides"], /title/);
  assert.match(byId["slides"], /section/);
  assert.ok(byId["slides"].length > 900);

  assert.match(byId["quizzes"], /page_type/);
  assert.match(byId["quizzes"], /quiz/);
  assert.match(byId["quizzes"], /```quiz/);
  assert.match(byId["quizzes"], /\?\?\?/);
  assert.match(byId["quizzes"], /---/);
  assert.match(byId["quizzes"], /\[x\]/);
  assert.match(byId["quizzes"], /\[ \]/);
  assert.match(byId["quizzes"], /check_quiz/);
  assert.match(byId["quizzes"], /quiz_shuffle_answers/);
  assert.match(byId["quizzes"], /shuffle.*answer|answer.*shuffle/i);
  assert.match(byId["quizzes"], /random/i);
  assert.match(byId["quizzes"], /timeLimit/);
  assert.match(byId["quizzes"], /answerDelay/);
  assert.match(byId["quizzes"], /points/);
  assert.ok(byId["quizzes"].length > 1000);

  const partial = featureGuideFor(["buttons", "not-a-topic"]);
  assert.equal(partial.sections.length, 1);
  assert.equal(partial.sections[0]!.id, "buttons");
  assert.deepEqual(partial.unknown, ["not-a-topic"]);
  assert.match(partial.sections[0]!.content, /dialog/i);
});

test("system prompt exposes the advanced feature map and asks the AI to load detail on demand", () => {
  const prompt = buildSystemPrompt({ tools: AI_TOOLS });
  assert.match(prompt, /Advanced feature playbook/i);
  assert.match(prompt, /read_feature_guide/);
  assert.match(prompt, /progressiv/i);
  assert.match(prompt, /before (?:building|creating|configuring|authoring)/i);
  for (const id of REQUIRED_TOPICS) assert.ok(prompt.includes(id), `prompt map includes ${id}`);
  assert.match(prompt, /```math/);
  assert.match(prompt, /```graph/);
  assert.match(prompt, /preview/i);
  assert.ok(prompt.length < 25000, `base prompt stays bounded (${prompt.length} chars)`);
  assert.match(prompt, /buttons/i);
  assert.match(prompt, /recurring/i);
  assert.match(prompt, /slides/i);

  const tool = aiTool("read_feature_guide");
  assert.ok(tool, "read_feature_guide tool exists");
  assert.match(tool!.description, /playbook|guide/i);
  const schema = tool!.inputSchema as any;
  assert.ok(schema.properties.topics, "tool accepts topics");
  assert.equal(schema.properties.topics.type, "array");
  for (const mode of ["plan", "build", "web"]) {
    assert.equal(aiModeAllowsTool(mode, "read_feature_guide"), true, `${mode} can read the playbook`);
    assert.ok(aiModeTools(mode).some((t: any) => t.name === "read_feature_guide"));
  }
});

test("advanced AI tool schemas and property normalization support pages, views, formulas, dates and buttons", () => {
  const createPage = aiTool("create_page") as any;
  assert.ok(createPage.inputSchema.properties.properties, "create_page accepts properties (e.g. page_type slides)");
  assert.match(createPage.description, /slides|page_type/i);
  assert.match(createPage.description, /```math/);
  assert.match(createPage.description, /```graph/);
  const updatePage = aiTool("update_page") as any;
  assert.match(updatePage.description, /```math/);
  assert.match(updatePage.description, /```graph/);
  const readGuide = aiTool("read_feature_guide") as any;
  assert.match(readGuide.description, /math|graphing/i);
  assert.match(readGuide.description, /quiz/i);
  assert.match(createPage.description, /quiz/i);
  assert.match(updatePage.description, /quiz/i);
  const checkQuiz = aiTool("check_quiz") as any;
  assert.ok(checkQuiz, "check_quiz tool exists");
  assert.match(checkQuiz.description, /quiz/i);
  assert.match(checkQuiz.description, /valid|error|warning/i);
  assert.deepEqual(checkQuiz.inputSchema.required, ["id"]);

  const upsert = aiTool("upsert_view") as any;
  for (const key of ["layout", "list_items", "board", "calendar", "dashboard", "timeline", "hidden_columns", "hidden_groups", "hide_ungrouped", "group_order", "row_formatting", "summaries", "open_mode"]) {
    assert.ok(upsert.inputSchema.properties[key], `upsert_view schema includes ${key}`);
  }
  assert.match(upsert.description, /dashboard|timeline|calendar/i);

  const addColumn = aiTool("add_column") as any;
  assert.match(addColumn.description, /formula/i);
  assert.match(addColumn.description, /date|recurrence/i);
  assert.match(addColumn.description, /button/i);

  const formula = normalizeAddColumnArgs({
    tableId: "TBL-1", key: "total", label: "Total", prop_type: "formula",
    config: { formula: { expr: "Price * Quantity" } },
  });
  assert.equal(formula.field_type, "formula");
  assert.equal(formula.config.prop_type, "formula");
  assert.equal(formula.config.formula.expr, "Price * Quantity");

  const recurring = normalizeAddColumnArgs({
    tableId: "TBL-1", key: "next_due", label: "Next due", prop_type: "date",
    config: { date: { format: "date", recurrence: { every: 2, unit: "week" } } },
  });
  assert.equal(recurring.config.date.recurrence.every, 2);
  assert.equal(recurring.config.date.recurrence.unit, "week");

  const button = normalizeAddColumnArgs({
    tableId: "TBL-1", key: "complete", label: "Complete", prop_type: "button",
    config: { button: { label: "Complete", size: "small", color: "green", actions: [{ type: "set_props", values: [{ key: "status", expr: '"Done"' }] }] } },
  });
  assert.equal(button.config.prop_type, "button");
  assert.equal(button.field_type, "scalar");
  assert.equal(button.config.button.label, "Complete");

  const plan = normalizeDatabasePlan({
    titleColumnLabel: "Event",
    columns: [
      { key: "starts", label: "Starts", type: "date", config: { date: { format: "date", recurrence: { every: 1, unit: "year" } } } },
      { key: "total", label: "Total", type: "formula", config: { formula: { expr: "Price * Quantity" } } },
      { key: "run", label: "Run", type: "button", config: { button: { label: "Run", actions: [] } } },
    ],
  });
  assert.equal(plan.columns.find((c: any) => c.key === "starts")!.config.date.recurrence.unit, "year");
  assert.equal(plan.columns.find((c: any) => c.key === "total")!.field_type, "formula");
  assert.equal(plan.columns.find((c: any) => c.key === "run")!.config.prop_type, "button");
});

test("renderer serves feature guides, docs and ADR explain progressive disclosure", () => {
  assert.match(aiPanel, /import \{[^}]*featureGuideFor[^}]*\} from "\.\.\/\.\.\/ai-feature-guide\.js"/);
  assert.match(aiPanel, /case "read_feature_guide":/);
  assert.match(aiPanel, /featureGuideFor\(/);
  assert.match(aiPanel, /case "check_quiz":/);
  assert.match(aiPanel, /checkQuizPage/);
  assert.ok(existsSync(new URL("../electron/ai-feature-guide.d.ts", import.meta.url)));
  assert.match(guide, /read_feature_guide/);
  assert.match(guide, /progressive disclosure/i);
  for (const word of ["buttons", "formulas", "recurring", "drawings", "charts", "dashboards", "timelines", "calendars", "lists", "tables", "slides", "quizzes", "check_quiz", "math", "graphing"]) {
    assert.match(guide, new RegExp(word, "i"), `AI guide mentions ${word}`);
  }
  assert.match(adr, /progressive disclosure/i);
  assert.match(adr, /read_feature_guide/);
  assert.match(adrIndex, /0095-ai-progressive-feature-guide\.md/);
});

test("inline button and formula assistants carry complete advanced guidance", () => {
  const button = buildAiAssistRequest({
    kind: "button",
    description: "Ask for progress, branch, update status and append a note",
    current: null,
    context: { currentTableId: "TBL-1", currentPageId: "DOC-1" },
  });
  for (const token of ["valueExpr", "append_blocks", "prepend_blocks", "batch_update", "created_row_id", "created_page_id", "submitLabel", "nested", "displayColumns", "temporary variables"]) {
    assert.match(button.systemPrompt, new RegExp(token, "i"), `button prompt covers ${token}`);
  }
  const formula = buildAiAssistRequest({
    kind: "formula",
    description: "Progress percent from related tasks",
    current: null,
    context: { tableId: "TBL-1", tableName: "Projects", columns: [{ key: "tasks", label: "Tasks", type: "relation" }] },
  });
  for (const token of ["lets", "dateBetween", "style", "current.Prop", "unique", "timestamp", "fromTimestamp", "red_background", "empty\\("]) {
    assert.match(formula.systemPrompt, new RegExp(token, "i"), `formula prompt covers ${token}`);
  }
});

test("quiz skill covers the new quiz features (ordering, date, test mode, dialogs, rounds, number formats)", () => {
  const quizzes = featureGuideFor(["quizzes"]).sections[0]!.content;
  for (const [label, re] of [
    ["put-in-order questions", /Put-in-order questions/i],
    ["ordering items", /"type": "ordering"/],
    ["ordering scoring exact/partial", /"exact"|"partial"/],
    ["pick-a-date questions", /Pick-a-date questions/i],
    ["date precisions", /"precisions?"|"century".*"decade".*"year"/],
    ["test mode", /Test from here/i],
    ["test quiz", /Test quiz/i],
    ["simulated players", /simulated players/i],
    ["settings dialogs", /Question settings/],
    ["round settings", /round|Round/i],
    ["quiz settings", /Quiz settings/],
    ["number formats", /thousands/],
    ["number input styles", /slider/],
    ["intro transition", /quiz_intro_animate/],
    ["delay setting", /quiz_default_delay/],
  ] as const) {
    assert.match(quizzes, re, `quizzes feature guide covers ${label}`);
  }
});

test("MCP feature guide data is generated from the AI feature guide (no drift)", () => {
  const committed = readFileSync(new URL("../core/src/ai_feature_guide.json", import.meta.url), "utf8");
  assert.equal(committed, renderAiFeatureGuideJson(), "core/src/ai_feature_guide.json is stale — run `npm run build:ai-feature-guide`");
  const data = buildAiFeatureGuideData();
  assert.ok(data.index.includes("read_feature_guide"));
  const quizzes = data.topics.find((t: any) => t.id === "quizzes");
  assert.ok(quizzes, "quizzes topic is shared with MCP");
  for (const token of ["ordering", "date", "Test from here", "simulated players"]) {
    assert.ok(quizzes.content.toLowerCase().includes(token.toLowerCase()), `MCP quizzes guide covers ${token}`);
  }
});
