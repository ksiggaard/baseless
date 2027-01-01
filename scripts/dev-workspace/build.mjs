// Orchestrator for the generated dev-workspace: assembles databases (tables,
// columns, rows, views), pages, quizzes, slides and assets into a deterministic
// workspace directory. Everything is data-driven: content modules register
// into a WorkspaceBuilder, which emits workspace.json, log/, docs/ and assets/.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { emitFrontmatter } from "./frontmatter.mjs";
import { buildSegment, createOpWriter } from "./seed.mjs";
import { assetPath } from "./assets.mjs";

export const DEV_WORKSPACE_NAME = "Baseless Dev";
export const DEV_WORKSPACE_SECTION_DEFS = [
  { id: "SEC-DEV-START", name: "Start here" },
  { id: "SEC-DEV-FEATURES", name: "Features" },
  { id: "SEC-DEV-DATA", name: "Databases" },
  { id: "SEC-DEV-PLAY", name: "Slides & quizzes" },
  { id: "SEC-DEV-GALLERY", name: "Drawings & media" },
];
export const FIXED_TIME = "2026-12-31T12:00:00Z";
export const AUTHOR = "baseless";

/** Recursively sort object keys (serde_json maps are BTreeMaps). */
function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = sortKeysDeep(value[key]);
  return out;
}

export class WorkspaceBuilder {
  constructor() {
    this.op = createOpWriter();
    this.ops = [];
    this.pages = []; // { id, props, body }
    this.assets = new Map(); // rel -> Buffer
    this.tables = [];
    this.links = []; // [[fromId, toId]] for navigation pages
  }

  /** Register an asset (content-addressed); returns its workspace-relative path. */
  addAsset(bytes, ext) {
    const { rel } = assetPath(bytes, ext);
    if (!this.assets.has(rel)) this.assets.set(rel, bytes);
    return rel;
  }

  /** Declare a database table with its columns, rows and saved views. */
  addDatabase({ id, name, description = "", icon = null, iconColor = null, section, order = null, columns = [], rows = [], views = [] }) {
    const fields = { name, description };
    if (icon) fields.icon = icon;
    if (iconColor) fields.icon_color = iconColor;
    if (section) fields.section = section;
    if (order != null) fields.sort_order = order;
    this.ops.push(this.op("table", id, "upsert", fields));
    this.tables.push(id);
    columns.forEach((col, index) => {
      const { key, label, field_type = "scalar", config = null } = col;
      const cf = { table_id: id, key, label: label ?? key, field_type, sort_order: index };
      if (config != null) cf.config = config;
      this.ops.push(this.op("column", `COL-${id.replace(/^TBL-/, "")}-${key}`.replace(/[^A-Za-z0-9-]/g, "-"), "upsert", cf));
    });
    for (const row of rows) {
      const { id: rowId, page: pageId = null, title, ...rest } = row;
      const rf = { table_id: id, title, ...rest };
      if (pageId) rf.page = pageId;
      this.ops.push(this.op("row", rowId, "upsert", rf));
    }
    for (const view of views) {
      const { id: viewId, name: viewName, layout = "table", icon = null, visible_columns = null, active_overlays = null, ...ast } = view;
      const fields = {
        name: viewName,
        layout,
        table_id: id,
        query: { ast: { source: { kind: "table", table_id: id }, ...ast } },
      };
      if (visible_columns) fields.visible_columns = visible_columns;
      if (active_overlays) fields.active_overlays = active_overlays;
      if (icon) fields.icon = icon;
      this.ops.push(this.op("view", viewId, "upsert", fields));
    }
  }

  /** Register a page (frontmatter props + markdown body). */
  addPage({ id, title, body, ...props }) {
    const created_at = props.created_at ?? FIXED_TIME;
    const updated_at = props.updated_at ?? created_at;
    const fullProps = {
      title,
      created_at,
      updated_at,
      created_by: AUTHOR,
      last_edited_by: AUTHOR,
      ...props,
    };
    this.pages.push({ id, props: fullProps, body });
  }

  renderMeta() {
    const meta = {
      name: DEV_WORKSPACE_NAME,
      readonly: false,
      schema_version: 1,
      sections: DEV_WORKSPACE_SECTION_DEFS,
      icon: "material:construction",
      icon_color: "amber",
      home: {
        enabled: true,
        show_recent: true,
        show_dates: true,
        show_insights: true,
        show_pinned: true,
        pinned: [{ kind: "page", id: "DOC-DEV-OVERVIEW" }],
      },
    };
    // Match serde_json's pretty output (object keys sorted) so opening the
    // workspace in the app does not reformat workspace.json.
    return JSON.stringify(sortKeysDeep(meta), null, 2) + "\n";
  }

  /** Write the whole workspace to `root` (replacing its contents). */
  write(root) {
    rmSync(root, { recursive: true, force: true });
    mkdirSync(join(root, "docs"), { recursive: true });
    mkdirSync(join(root, "log"), { recursive: true });
    writeFileSync(join(root, "workspace.json"), this.renderMeta());
    writeFileSync(join(root, "log", "0001-dev.ndjson"), buildSegment("dev-0001", this.ops));
    for (const page of this.pages) {
      const content = emitFrontmatter(page.id, page.props) + page.body;
      const file = join(root, "docs", `${page.id}.md`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    for (const [rel, bytes] of [...this.assets.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const file = join(root, rel);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
  }
}

