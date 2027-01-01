import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_TOOLS, aiTool, toolRequiresConfirmation, describeToolCall, toolSpecsForProvider } from "../electron/ai-tools.js";

test("AI tools cover reading, navigation, pages, databases and AI workspace, with valid schemas", () => {
  const names = AI_TOOLS.map((t: any) => t.name);
  for (const required of ["list_workspace", "read_page", "read_database", "search_workspace", "query_sql", "read_feature_guide", "open_item", "web_search", "web_fetch", "create_page", "update_page", "create_drawing", "create_database", "add_column", "add_row", "set_cell", "upsert_view", "set_view", "delete_element", "delete_row", "delete_column", "delete_view", "update_workspace_memory", "update_client_memory", "save_skill", "delete_skill", "check_quiz"]) {
    assert.ok(names.includes(required), `missing AI tool ${required}`);
  }
  assert.equal(new Set(names).size, names.length, "tool names are unique");
  for (const t of AI_TOOLS) {
    assert.equal(typeof t.description, "string");
    assert.ok(t.description.length > 10, `${t.name} has a description`);
    assert.equal(t.inputSchema.type, "object");
    assert.equal(typeof t.inputSchema.properties, "object");
  }
  assert.match(aiTool("update_page")?.description || "", /markdown|blocks|image/i);
  assert.match(aiTool("update_page")?.description || "", /pipe table|table block/i);
  assert.match(aiTool("create_page")?.description || "", /pipe table|table block/i);
  const createDb = aiTool("create_database") as any;
  assert.match(createDb?.description || "", /typed|properties|columns/i);
  assert.ok(createDb?.inputSchema?.properties?.columns, "create_database accepts typed columns");
  assert.ok(createDb?.inputSchema?.properties?.rows, "create_database accepts initial rows");
  assert.ok(createDb?.inputSchema?.properties?.titleColumnLabel, "create_database accepts titleColumnLabel");
  const createDrawing = aiTool("create_drawing") as any;
  assert.match(createDrawing?.description || "", /drawing|diagram/i);
  assert.ok(createDrawing?.inputSchema?.properties?.nodes, "create_drawing accepts nodes");
  assert.ok(createDrawing?.inputSchema?.properties?.connections, "create_drawing accepts connections");
  assert.ok(createDrawing?.inputSchema?.properties?.pageId, "create_drawing accepts pageId");
  const addCol = aiTool("add_column") as any;
  assert.match(addCol?.description || "", /select|url|number/i);
  const checkQuiz = aiTool("check_quiz") as any;
  assert.match(checkQuiz?.description || "", /quiz/i);
  assert.deepEqual(checkQuiz?.inputSchema?.required, ["id"]);
  assert.equal(aiTool("read_page")?.name, "read_page");
  assert.equal(aiTool("nope"), null);
  const specs = toolSpecsForProvider();
  assert.equal(specs.length, AI_TOOLS.length);
  assert.equal("destructive" in specs[0]!, false);
});

test("destructive AI actions require confirmation; reads and additive actions do not", () => {
  for (const [name, args] of [
    ["delete_element", { kind: "page", id: "P1" }],
    ["delete_row", { rowId: "R1" }],
    ["delete_column", { columnId: "C1" }],
    ["delete_view", { id: "V1" }],
    ["delete_column_option", { columnId: "C1", name: "Done" }],
    ["delete_section", { id: "SEC-1" }],
    ["delete_skill", { slug: "research" }],
    ["update_page", { id: "P1", mode: "replace", markdown: "new" }],
    ["save_skill", { name: "Research", content: "new" }],
    ["update_workspace_memory", { mode: "replace", content: "new" }],
    ["update_client_memory", { mode: "replace", content: "new" }],
  ] as const) {
    assert.equal(toolRequiresConfirmation(name, args), true, `${name} should ask for confirmation`);
  }
  for (const [name, args] of [
    ["read_page", { id: "P1" }],
    ["check_quiz", { id: "P1" }],
    ["create_page", { title: "New" }],
    ["update_page", { id: "P1", mode: "append", markdown: "more" }],
    ["web_search", { query: "OpenCode modes" }],
    ["web_fetch", { url: "https://example.com" }],
    ["add_row", { tableId: "T1", fields: { title: "Row" } }],
    ["set_cell", { rowId: "R1", key: "done", value: true }],
    ["update_workspace_memory", { mode: "append", content: "Note" }],
    ["update_client_memory", { mode: "append", content: "Note" }],
  ] as const) {
    assert.equal(toolRequiresConfirmation(name, args), false, `${name} should not ask for confirmation`);
  }
});

test("describeToolCall gives a short human summary for confirmations and activity", () => {
  assert.match(describeToolCall("delete_row", { rowId: "ROW-123" }), /Delete page.*ROW-123/);
  assert.match(describeToolCall("update_page", { id: "DOC-1", mode: "replace" }), /Replace page content.*DOC-1/);
  assert.match(describeToolCall("update_page", { id: "DOC-1", mode: "append" }), /Append to page.*DOC-1/);
  assert.match(describeToolCall("create_page", { title: "Project notes" }), /Create page.*Project notes/);
  assert.match(describeToolCall("web_search", { query: "OpenCode modes" }), /Search the web.*OpenCode modes/);
  assert.match(describeToolCall("web_fetch", { url: "https://example.com" }), /Read web page.*example\.com/);
  assert.ok(describeToolCall("list_workspace", {}).length > 3);
});

test("web_image downloads internet images with per-image permission and set_cover sets page/database covers", () => {
  const webImage = aiTool("web_image") as any;
  assert.ok(webImage, "web_image tool exists");
  assert.deepEqual(webImage.inputSchema.required, ["url"]);
  assert.ok(webImage.inputSchema.properties.url, "web_image takes a url");
  assert.ok(webImage.inputSchema.properties.alt, "web_image takes an optional alt");
  assert.match(webImage.description, /download|save/i);
  assert.match(webImage.description, /assets\//);
  assert.match(webImage.description, /permission|confirm|ask/i);
  assert.match(webImage.description, /cover|slide|quiz/i);
  // Every web_image call asks the user before downloading.
  assert.equal(toolRequiresConfirmation("web_image", { url: "https://example.com/a.jpg" }), true);
  assert.match(describeToolCall("web_image", { url: "https://example.com/a.jpg" }), /image.*example\.com/i);
  const setCover = aiTool("set_cover") as any;
  assert.ok(setCover, "set_cover tool exists");
  assert.deepEqual([...setCover.inputSchema.required].sort(), ["cover", "id", "kind"]);
  assert.match(setCover.description, /cover/i);
  assert.equal(toolRequiresConfirmation("set_cover", { kind: "page", id: "P1", cover: "assets/x.png" }), false);
  assert.match(describeToolCall("set_cover", { kind: "page", id: "P1", cover: "assets/x.png" }), /cover.*P1/i);
});
