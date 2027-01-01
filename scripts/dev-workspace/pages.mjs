// Page showcase: every block type, the formula catalogue, chart gallery,
// columns, inline databases, tables, drawings and media.
import { emptyDrawing, addShape, addArrow, addLine, addText, addFreehand, setShapeText, serializeDrawingBlock } from "../../electron/renderer/drawing-model.js";
import { serializeTable, setCellText } from "../../electron/renderer/table-block.js";
import { serializeInlineConfig } from "../../electron/renderer/inline-database.js";
import { makePng, makeWav, makeWebm } from "./assets.mjs";

function linkLine(style, url, meta) {
  const base = { title: "", description: "", site: "", image: "", videoId: "", fill: "", start: "", end: "" };
  for (const k of Object.keys(base)) if (meta && typeof meta[k] === "string") base[k] = meta[k];
  return `[link:${style}] ${url} ${JSON.stringify(base).replace(/[\r\n]+/g, "\\n")}`;
}

function chartBlock(cfg) {
  return "```chart\n" + JSON.stringify({ v: 1, value2: "", size: "", aggregation: "sum", groupBy: "", filter: null, palette: "default", legend: true, legendPosition: "bottom", stacked: false, title: "", ...cfg }, null, 2) + "\n```";
}

/** Build the drawing gallery page blocks using canonical serializers. */
function drawingBlocks() {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { id: "el-dev-rect", x: 40, y: 40, w: 200, h: 100, stroke: "#4b5cc4", fill: "#dbeafe", rounded: true });
  setShapeText(scene, a.id, "Rectangle", { fontSize: 18, fontWeight: "bold" });
  const b = addShape(scene, "ellipse", { id: "el-dev-ellipse", x: 320, y: 40, w: 180, h: 100, stroke: "#2a9d8f", fill: "#d1fae5" });
  setShapeText(scene, b.id, "Ellipse", { fontSize: 18 });
  const c = addShape(scene, "diamond", { id: "el-dev-diamond", x: 40, y: 200, w: 160, h: 100, stroke: "#b45309", fill: "#fef3c7" });
  setShapeText(scene, c.id, "Decision", { fontSize: 16 });
  addShape(scene, "rect", { id: "el-dev-dashed", x: 320, y: 200, w: 180, h: 80, strokeStyle: "dashed", rounded: true });
  addArrow(scene, { id: "el-dev-arrow", from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" }, stroke: "#334155" });
  addArrow(scene, { id: "el-dev-arrow-curved", from: { id: c.id, side: "right" }, to: { id: "el-dev-dashed", side: "left" }, route: "curved", stroke: "#7c3aed" });
  addLine(scene, { id: "el-dev-line", from: { x: 40, y: 160 }, to: { x: 500, y: 160 }, stroke: "#64748b", strokeStyle: "dotted" });
  addFreehand(scene, { id: "el-dev-freehand", points: [[540, 60], [560, 100], [580, 70], [600, 120], [620, 90]], stroke: "#e4572e", strokeWidth: 4 });
  addText(scene, { id: "el-dev-text", x: 540, y: 160, text: "Free text\nwith two lines", fontSize: 18 });
  scene.grid = true;
  scene.snap = true;
  return "```baseless-drawing\n" + serializeDrawingBlock(scene) + "\n```";
}

/** Deterministic table-block model: fixed column keys and row ids. */
function makeTable(prefix, rows, cols) {
  const columns = Array.from({ length: cols }, (_, c) => ({ key: `${prefix}c${c + 1}` }));
  const rowList = Array.from({ length: rows }, (_, r) => ({ id: `${prefix}r${r + 1}` }));
  return { columns, rows: rowList, headerRow: false, headerCol: false, cells: {}, merges: [], full_width: false };
}

function fillTable(model, grid) {
  let out = model;
  model.rows.forEach((row, r) => {
    model.columns.forEach((col, c) => {
      const v = grid[r]?.[c];
      if (v != null && v !== "") out = setCellText(out, row.id, col.key, v);
    });
  });
  return out;
}

function tableBlocks() {
  let t = makeTable("dev-tbl-", 4, 4);
  t.headerRow = true;
  t.headerCol = true;
  t = fillTable(t, [
    ["Step", "Owner", "Estimate", "Done"],
    ["Design", "Maya", "4h", "yes"],
    ["Build", "Jonas", "8h", "no"],
    ["Review", "Sofia", "2h", "no"],
  ]);
  let merged = makeTable("dev-mrg-", 3, 3);
  merged.headerRow = true;
  merged.merges = [{ row: 0, col: 0, rowspan: 1, colspan: 3 }];
  merged = fillTable(merged, [
    ["Merged banner across three columns", "", ""],
    ["A", "B", ""],
    ["C", "", "D"],
  ]);
  return {
    basic: "```table\n" + serializeTable(t) + "\n```",
    merged: "```table\n" + serializeTable(merged) + "\n```",
  };
}

function inlineDatabaseBlock(b) {
  const cfg = {
    v: 1,
    id: "INL-DEV-1",
    table_id: "TBL-DEV-PROJECTS",
    active_view_id: "VI-DEV-1",
    layout: "table",
    views: [
      { id: "VI-DEV-1", name: "Active projects", layout: "table", filter: { combinator: "and", children: [{ field: "status", op: "=", value: "Active" }] },
        visible_columns: ["title", "status", "budget", "progress", "due"], sort: [{ field: "budget", direction: "desc" }],
        list_items: null, board: null, calendar: null, dashboard: null, timeline: null },
      { id: "VI-DEV-2", name: "By status", layout: "board", filter: null,
        visible_columns: ["title", "status", "progress"], sort: null,
        board: { by: "status", card_size: "small", properties: ["progress"], colored_cards: true },
        list_items: null, calendar: null, dashboard: null, timeline: null },
      { id: "VI-DEV-3", name: "Roadmap", layout: "timeline", filter: null,
        visible_columns: ["title", "start", "due"], sort: null,
        timeline: { v: 1, start: "start", end: "due", zoom: "month", color_by: "status" },
        list_items: null, board: null, calendar: null, dashboard: null },
    ],
  };
  return "```inline-database\n" + serializeInlineConfig(cfg) + "\n```";
}

export function addPages(b) {
  const avatar = b.addAsset(makePng(320, 320, 1, [[88, 112, 170], [240, 196, 120]]), "png");
  const sunset = b.addAsset(makePng(480, 270, 2, [[42, 61, 92], [244, 152, 90]]), "png");
  const meadow = b.addAsset(makePng(480, 270, 3, [[76, 132, 98], [224, 226, 148]]), "png");
  const diagram = b.addAsset(makePng(480, 270, 4, [[72, 52, 120], [140, 190, 240]]), "png");
  const chime = b.addAsset(makeWav(1, 440), "wav");
  const clip = b.addAsset(makeWebm(), "webm");
  b.media = { avatar, sunset, meadow, diagram, chime, clip };

  // ------------------------------------------------------------- Overview ----
  b.addPage({
    id: "DOC-DEV-OVERVIEW",
    title: "Baseless Dev — showcase",
    section: "SEC-DEV-START",
    order: 0,
    icon: "material:construction",
    icon_color: "amber",
    summary: "The living showcase workspace: every block, page type, property type, view, quiz and slide feature.",
    tags: ["dev", "showcase"],
    cover: `gradient:forest`,
    cover_pos: 50,
    body: [
      "# Baseless Dev — showcase",
      "",
      "This workspace is generated by `scripts/build-dev-workspace.mjs` and tracks the newest feature set. It is the development workspace for Baseless: if a feature exists in the app, it is represented here.",
      "",
      "## Start here",
      "",
      "[[DOC-DEV-BLOCKS]]",
      "",
      "[[DOC-DEV-FORMULAS]]",
      "",
      "[[DOC-DEV-TABLES]]",
      "",
      "[[DOC-DEV-CHARTS]]",
      "",
      "[[DOC-DEV-COLUMNS]]",
      "",
      "[[DOC-DEV-SLIDES]]",
      "",
      "[[DOC-DEV-QUIZ]]",
      "",
      "[[DOC-DEV-DRAWING]]",
      "",
      "[[DOC-DEV-MEDIA]]",
      "",
      "## Databases",
      "",
      "Open the **Databases** section in the sidebar for **Projects**, **Team**, **Tasks** and **Metrics** — together they demonstrate every property type, relation direction, rollup and view.",
      "",
      "## What is covered",
      "",
      "- **Blocks**: headings, lists, to-do, quote, spoiler, code (line numbers, preview), divider, step break, image, audio, video, link cards, page links, math, graph, mermaid, chart, table, columns, inline database, drawing.",
      "- **Page types**: page, database, slides, quiz, plus row pages for database rows.",
      "- **Properties**: text, number, select, multi-select, date (date, datetime, range, recurring), files, checkbox, URL, email, phone, formula, relation, rollup, created/edited time and by, button, place, ID and long text.",
      "- **Views**: table, list, board, calendar, dashboard, timeline; filters, grouping, sorting, summaries, conditional row formatting, hidden columns and view options.",
      "- **Quiz**: single, multiple, closest number, put in order, pick a date, rounds, timers, points, explanations, backgrounds.",
      "- **Slides**: every layout, steps, transitions, backgrounds, notes and columns.",
      "",
      "> The workspace is regenerated from code; edits made here are overwritten by the generator.",
    ].join("\n") + "\n",
  });

  // --------------------------------------------------------------- Blocks ----
  const tables = tableBlocks();
  const introImage = `![Sunset over the hills](${sunset}){width=420}`;
  b.addPage({
    id: "DOC-DEV-BLOCKS",
    title: "Every block type",
    section: "SEC-DEV-FEATURES",
    order: 1,
    icon: "material:widgets",
    icon_color: "blue",
    summary: "Headings, lists, to-dos, quotes, spoilers, code, media, links, math, graphs, mermaid, tables, columns and drawings.",
    tags: ["dev", "blocks"],
    body: [
      "# Every block type",
      "",
      "Baseless pages are built from blocks. This page shows each block type in the order the editor supports it.",
      "",
      "## Headings and text",
      "",
      "# Heading 1",
      "",
      "## Heading 2",
      "",
      "### Heading 3",
      "",
      "#### Heading 4",
      "",
      "A plain paragraph. Inline **bold**, *italic*, `code`, ~~strikethrough~~, [a link](https://baseless.example) and ==highlight== all work inside text blocks.",
      "",
      "> A quote block, for capturing a thought or a citation.",
      "",
      "---",
      "",
      "A divider separates sections. Below it, a step break (useful in slides):",
      "",
      "+++",
      "",
      "After the step break.",
      "",
      "## Lists",
      "",
      "- First bullet",
      "- Second bullet",
      "  - Nested bullet",
      "    - Deeper bullet",
      "      - Deepest bullet",
      "- Back to the root",
      "",
      "1. First numbered step",
      "2. Second numbered step",
      "   1. Nested step",
      "   2. Another nested step",
      "3. Third numbered step",
      "",
      "- [ ] Open task",
      "- [x] Done task",
      "- [ ] Another open task",
      "  - [x] Nested done task",
      "",
      "## Spoiler",
      "",
      "```spoiler",
      "Hidden until revealed: the answer is 42.",
      "```",
      "",
      "## Code",
      "",
      "```js",
      "export function greet(name) {",
      "  return `Hello, ${name}!`;",
      "}",
      "```",
      "",
      "A code block with line numbers:",
      "",
      "```ts linenos",
      "type Task = { id: string; title: string; done: boolean };",
      "",
      "export function remaining(points: number, done: boolean): number {",
      "  return done ? 0 : points;",
      "}",
      "```",
      "",
      "A mermaid diagram with a hidden source preview:",
      "",
      "```mermaid preview",
      "flowchart LR",
      "  Idea --> Draft --> Review --> Publish",
      "  Review -->|changes| Draft",
      "```",
      "",
      "## Math",
      "",
      "```math",
      "\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}",
      "```",
      "",
      "```math preview",
      "\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}",
      "```",
      "",
      "## Graphing calculator",
      "",
      "```graph preview",
      "y = sin(x)",
      "y = 0.5 * x",
      "```",
      "",
      "```graph",
      "y = x^2 - 2",
      "```",
      "",
      "## Images, audio and video",
      "",
      introImage,
      "<!-- baseless-caption: The sunset image block with a caption -->",
      "",
      `![Avatar](${avatar}){width=120}`,
      "",
      "![A cropped image]{width=200 crop=0.1,0.1,0.1,0.1}",
      "",
      `![Cropped sunset](${sunset}){width=200 crop=0.1,0.1,0.1,0.1}`,
      "",
      `[audio](${chime})`,
      "",
      `[video](${clip})`,
      "",
      "## Links",
      "",
      linkLine("card", "https://baseless.dev", { title: "Baseless", description: "A calm, private home for notes and databases.", site: "baseless.dev" }),
      "",
      linkLine("url", "https://example.com/docs", { title: "Docs" }),
      "",
      linkLine("title", "https://example.com/guide", { title: "Guide" }),
      "",
      linkLine("embed", "https://www.youtube.com/watch?v=e9Ru3OYPi04", { title: "www.youtube.com", site: "www.youtube.com", videoId: "e9Ru3OYPi04" }),
      "",
      "A page link block:",
      "",
      "[[DOC-DEV-CHARTS]]",
      "",
      "## Tables",
      "",
      "A table block with typed columns, headers and sorting:",
      "",
      tables.basic,
      "",
      "A table block with merged cells:",
      "",
      tables.merged,
      "",
      "## Inline database",
      "",
      "An inline database embeds a saved database with page-local views:",
      "",
      inlineDatabaseBlock(b),
      "",
      "## Drawing",
      "",
      drawingBlocks(),
      "",
      "## Columns",
      "",
      "::: columns",
      "::: column",
      "### Left column",
      "",
      "Text in the left column.",
      ":::",
      "::: column",
      "### Right column",
      "",
      "Text in the right column.",
      ":::",
      ":::",
    ].join("\n") + "\n",
  });

  // -------------------------------------------------------------- Formulas ----
  let formulaTable = makeTable("dev-fx-", 6, 3);
  formulaTable.headerRow = true;
  formulaTable = fillTable(formulaTable, [
    ["Feature", "Example", "Result"],
    ["Arithmetic", "round((Budget - 1000) / 4, 0)", "—"],
    ["Logic", 'ifs(Status == "Done", "✅", Progress >= 50, "🟡", "🔵")', "—"],
    ["Text", 'upper(title) + " (" + Status + ")"', "—"],
    ["List", 'join(Tags, ", ")', "—"],
    ["Relation", "sum(Tasks.map(current.Points))", "—"],
  ]);
  b.addPage({
    id: "DOC-DEV-FORMULAS",
    title: "Formula cookbook",
    section: "SEC-DEV-FEATURES",
    order: 2,
    icon: "material:functions",
    icon_color: "purple",
    summary: "Formula columns, rollups and the functions the showcase uses.",
    tags: ["dev", "formulas"],
    body: [
      "# Formula cookbook",
      "",
      "Formula columns calculate values from the row's own properties and its related rows. The **Projects**, **Team**, **Tasks** and **Metrics** databases in this workspace contain working formula columns.",
      "",
      "## Functions used in the showcase",
      "",
      "```table",
      serializeTable(formulaTable),
      "```",
      "",
      "## Styles",
      "",
      "`style(text, \"bold\", \"blue\", \"red_background\")` colours formula results. Look at the **Health**, **Status** and **Good?** columns in the **Tasks** and **Metrics** databases.",
      "",
      "## Relation traversal",
      "",
      "- `Tasks.map(current.title)` — the titles of every linked task.",
      "- `sum(Tasks.map(current.Points))` — total task points (also available as the **Points** rollup).",
      "- `Tasks.filter(not current.Done).map(current.Points)` — only open tasks.",
      "- `Tasks.filter(not current.Done)` — relation results render as clickable chips.",
      "",
      "## Rollups and relations",
      "",
      "- **Projects → Points** sums the `points` field of tasks that point at the project (inbound rollup).",
      "- **Team → Tasks** counts and sums the tasks assigned to each person (inbound rollup through `assignee`).",
      "- **Projects → Client / Members** are one-to-one and one-to-many relations; **Tasks → Project** is the reverse edge.",
      "",
      "> Open the **Projects** database and switch to **By status** to see conditional row formatting in action.",
    ].join("\n") + "\n",
  });

  // ---------------------------------------------------------------- Tables ----
  b.addPage({
    id: "DOC-DEV-TABLES",
    title: "Table blocks and inline databases",
    section: "SEC-DEV-FEATURES",
    order: 3,
    icon: "material:table_chart",
    icon_color: "green",
    summary: "Table blocks (merge, headers, column types) and inline databases with page-local views.",
    tags: ["dev", "tables"],
    body: [
      "# Table blocks and inline databases",
      "",
      "A **table block** is a self-contained grid stored in the page. Each column can be text, number, select, multi-select, date, URL or email; cells can be merged and headers toggled.",
      "",
      tables.basic,
      "",
      "An **inline database** embeds a database with page-local views. This one shows the **Projects** database with an **Active projects** table view, a **By status** board and a **Roadmap** timeline:",
      "",
      inlineDatabaseBlock(b),
    ].join("\n") + "\n",
  });

  // ---------------------------------------------------------------- Charts ----
  const chartBase = { tableId: "TBL-DEV-PROJECTS", x: "title", y: "budget" };
  const chartBlocks = [
    chartBlock({ ...chartBase, type: "bar", title: "Budget by project" }),
    chartBlock({ ...chartBase, type: "line", title: "Budget trend" }),
    chartBlock({ tableId: "TBL-DEV-PROJECTS", x: "status", y: "budget", type: "stacked", title: "Budget by status" }),
    chartBlock({ tableId: "TBL-DEV-TASKS", x: "title", y: "points", type: "pie", title: "Points by task" }),
    chartBlock({ tableId: "TBL-DEV-TASKS", x: "title", y: "points", type: "donut", title: "Points share (donut)" }),
    chartBlock({ tableId: "TBL-DEV-PROJECTS", x: "title", y: "progress", type: "radar", title: "Progress radar" }),
    chartBlock({ tableId: "TBL-DEV-PROJECTS", x: "budget", y: "progress", type: "scatter", title: "Budget vs progress" }),
    chartBlock({ tableId: "TBL-DEV-PROJECTS", x: "title", y: "budget", value2: "progress", type: "bubble", title: "Bubble: budget & progress" }),
    chartBlock({ tableId: "TBL-DEV-PROJECTS", x: "title", y: "budget", value2: "progress", type: "mixed", title: "Mixed bar + line" }),
  ];
  b.addPage({
    id: "DOC-DEV-CHARTS",
    title: "Chart gallery",
    section: "SEC-DEV-FEATURES",
    order: 4,
    icon: "material:insert_chart",
    icon_color: "orange",
    summary: "Every chart type from the showcase databases.",
    tags: ["dev", "charts"],
    body: [
      "# Chart gallery",
      "",
      "Chart blocks are live views over a database: they read the rows and aggregate the selected columns. Every chart type is shown here.",
      "",
      ...chartBlocks.flatMap((c, i) => [c, ""]),
    ].join("\n") + "\n",
  });

  // --------------------------------------------------------------- Columns ----
  b.addPage({
    id: "DOC-DEV-COLUMNS",
    title: "Columns and layout",
    section: "SEC-DEV-FEATURES",
    order: 5,
    icon: "material:view_column",
    icon_color: "cyan",
    summary: "Two, three and four column layouts with mixed blocks inside.",
    tags: ["dev", "columns"],
    body: [
      "# Columns and layout",
      "",
      "Blocks can sit side by side in 2, 3 or 4 equal-width columns.",
      "",
      "::: columns",
      "::: column",
      "### Two columns",
      "",
      "Left side text.",
      ":::",
      "::: column",
      "### Side by side",
      "",
      `![Meadow](${meadow}){width=260}`,
      ":::",
      ":::",
      "",
      "::: columns",
      "::: column",
      "### Three columns",
      "",
      "- One",
      "- Two",
      ":::",
      "::: column",
      "### Middle",
      "",
      "> Quote in the middle",
      ":::",
      "::: column",
      "### Right",
      "",
      "```js",
      "console.log('right');",
      "```",
      ":::",
      ":::",
      "",
      "::: columns",
      "::: column",
      "### Four columns",
      "",
      "A",
      ":::",
      "::: column",
      "### B",
      "",
      "B",
      ":::",
      "::: column",
      "### C",
      "",
      "C",
      ":::",
      "::: column",
      "### D",
      "",
      "D",
      ":::",
      ":::",
    ].join("\n") + "\n",
  });

  // ---------------------------------------------------------------- Media ----
  b.addPage({
    id: "DOC-DEV-MEDIA",
    title: "Media: images, audio and video",
    section: "SEC-DEV-GALLERY",
    order: 1,
    icon: "material:photo_library",
    icon_color: "pink",
    summary: "Image blocks with widths, crops and captions, audio and video blocks.",
    tags: ["dev", "media"],
    body: [
      "# Media: images, audio and video",
      "",
      "Images are stored content-addressed under `assets/`. Image blocks support widths, crops, a fill mode and captions.",
      "",
      `![Sunset](${sunset}){width=480}`,
      "<!-- baseless-caption: Full-size image block -->",
      "",
      `![Sunset filled](${sunset}){fill=container}`,
      "<!-- baseless-caption: Fill-container image -->",
      "",
      `![Meadow cropped](${meadow}){width=240 crop=0.1,0.1,0.1,0.1}`,
      "<!-- baseless-caption: Cropped image -->",
      "",
      `![Diagram](${diagram}){width=360}`,
      "",
      "## Audio",
      "",
      `[audio](${chime})`,
      "",
      "## Video",
      "",
      `[video](${clip})`,
      "",
      "## Files",
      "",
      "Files & media properties bind assets to database rows. See the **Attachments** property on the **Projects** database.",
    ].join("\n") + "\n",
  });

  // -------------------------------------------------------- Row pages -------
  // Row pages make result rows open a page with notes.
  const rowPages = [
    { id: "DOC-DEV-ROW-P1", row: "ROW-DEV-P1", table: "TBL-DEV-PROJECTS", title: "Website redesign",
      icon: "material:folder_special", section: "SEC-DEV-DATA", parent: "TBL-DEV-PROJECTS",
      body: "# Website redesign\n\nKickoff notes for the website redesign. The design system tokens drive every component, and accessibility is audited at each step.\n\n## Next steps\n\n- [ ] Finish the contrast audit\n- [ ] Review the landing page\n" },
    { id: "DOC-DEV-ROW-P2", row: "ROW-DEV-P2", table: "TBL-DEV-PROJECTS", title: "Mobile sync",
      icon: "material:folder_special", section: "SEC-DEV-DATA", parent: "TBL-DEV-PROJECTS",
      body: "# Mobile sync\n\nOffline-first sync with conflict-free merges.\n\nThe **Offline queue prototype** task is the riskiest item.\n" },
    { id: "DOC-DEV-ROW-T1", row: "ROW-DEV-T1", table: "TBL-DEV-TEAM", title: "Maya Chen",
      icon: "material:person", section: "SEC-DEV-DATA", parent: "TBL-DEV-TEAM",
      body: "# Maya Chen\n\nProduct designer focused on calm, accessible interfaces and design systems.\n" },
  ];
  for (const rp of rowPages) {
    b.addPage({
      id: rp.id,
      title: rp.title,
      icon: rp.icon,
      section: rp.section,
      order: 20,
      parent: rp.parent,
      row: rp.row,
      body: rp.body,
    });
  }
}

