//! Read-only + opt-in write MCP (Model Context Protocol) server over stdio.
//!
//! Access is gated by independent switches:
//!   1. the app-wide `mcpEnabled` preference in `<app-data>/ui-prefs.json`
//!      (off by default),
//!   2. per-workspace `allow_mcp` in `workspace.json` (default true; explicit
//!      `false` disallows MCP for the workspace),
//!   3. the app-wide `mcpWritesEnabled` preference (off by default) for write
//!      tools, and
//!   4. per-workspace `allow_mcp_writes` (default false) for write tools.
//!
//! The server exposes read-only workspace tools and, when both write gates are
//! enabled, curated mutation tools. Destructive tools require an explicit
//! `confirm: true` argument. It can list/switch between recent workspaces for
//! the current MCP session only; it never changes the desktop app's active
//! workspace or toggles the Private flag.

use crate::db;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::fs;
use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default)]
pub struct McpOptions {
    pub root: Option<PathBuf>,
    pub index: Option<PathBuf>,
    pub recents: Option<PathBuf>,
    pub app_prefs: Option<PathBuf>,
    pub active_file: Option<PathBuf>,
}

pub fn app_data_dir() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        if !xdg.trim().is_empty() {
            return PathBuf::from(xdg).join("Baseless").join("baseless");
        }
    }
    if cfg!(target_os = "macos") {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join("Library/Application Support/Baseless/baseless");
        }
    }
    if cfg!(target_os = "windows") {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return PathBuf::from(appdata).join("Baseless").join("baseless");
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".config/Baseless/baseless");
    }
    PathBuf::from(".baseless")
}

pub struct McpServer {
    active_root: Option<PathBuf>,
    index_override: Option<PathBuf>,
    recents_path: PathBuf,
    app_prefs_path: PathBuf,
    conn: Option<Connection>,
}

fn canonical(p: &Path) -> PathBuf {
    fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf())
}

fn workspace_name(root: &Path) -> String {
    if let Ok(text) = fs::read_to_string(root.join("workspace.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
            if let Some(n) = v.get("name").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()) {
                return n.to_string();
            }
        }
    }
    root.file_name().and_then(|s| s.to_str()).filter(|s| !s.is_empty()).unwrap_or("workspace").to_string()
}

fn core_call(conn: &mut Connection, root: &Path, cmd: &str, args: Value) -> Result<Value, String> {
    let mut args = args;
    if let Some(obj) = args.as_object_mut() {
        obj.insert("exclude_private".into(), json!(true));
    }
    let resp = crate::protocol::handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}));
    if resp.get("ok").and_then(|v| v.as_bool()) == Some(true) {
        let result = resp.get("result").cloned().unwrap_or(Value::Null);
        if result.get("conflict").and_then(|v| v.as_bool()) == Some(true) {
            return Err(result.get("error").and_then(|v| v.as_str()).unwrap_or("page changed since it was loaded").to_string());
        }
        Ok(result)
    } else {
        Err(resp.get("error").and_then(|v| v.as_str()).unwrap_or("core request failed").to_string())
    }
}

/// Refresh the disposable index for MCP reads/writes without forcing a full
/// search-index rebuild; search refreshes only dirty docs lazily.
fn refresh_workspace(conn: &mut Connection, root: &Path) -> Result<(), String> {
    crate::db::ingest_log(conn, root).map_err(|e| e.to_string())?;
    crate::db::scan_docs(conn, root).map_err(|e| e.to_string())?;
    Ok(())
}

/// Only SELECT / WITH / EXPLAIN queries that do not contain mutation keywords
/// (outside quoted strings) are allowed through `query_sql`.
pub fn is_readonly_sql(sql: &str) -> bool {
    let s = sql.trim();
    if s.is_empty() { return false; }
    let first: String = s.chars().take_while(|c| c.is_ascii_alphabetic()).collect::<String>().to_ascii_lowercase();
    if !matches!(first.as_str(), "select" | "with" | "explain") { return false; }
    let mut words: Vec<String> = Vec::new();
    let mut cur = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut in_line_comment = false;
    let mut in_block_comment = false;
    let mut chars = s.chars().peekable();
    let mut semicolon_seen = false;
    while let Some(c) = chars.next() {
        if in_line_comment {
            if c == '\n' { in_line_comment = false; }
            continue;
        }
        if in_block_comment {
            if c == '*' && chars.peek() == Some(&'/') { chars.next(); in_block_comment = false; }
            continue;
        }
        if in_single { if c == '\'' { in_single = false; } continue; }
        if in_double { if c == '"' { in_double = false; } continue; }
        if c == '-' && chars.peek() == Some(&'-') { chars.next(); in_line_comment = true; continue; }
        if c == '/' && chars.peek() == Some(&'*') { chars.next(); in_block_comment = true; continue; }
        if c == '\'' { in_single = true; if !cur.is_empty() { words.push(std::mem::take(&mut cur)); } continue; }
        if c == '"' { in_double = true; if !cur.is_empty() { words.push(std::mem::take(&mut cur)); } continue; }
        if c == ';' {
            semicolon_seen = true;
            if !cur.is_empty() { words.push(std::mem::take(&mut cur)); }
            continue;
        }
        if semicolon_seen {
            if !c.is_whitespace() { return false; }
            continue;
        }
        if c.is_ascii_alphanumeric() || c == '_' {
            cur.push(c.to_ascii_lowercase());
        } else if !cur.is_empty() {
            words.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() { words.push(cur); }
    let forbidden = [
        "insert", "update", "delete", "drop", "alter", "create", "replace", "pragma",
        "attach", "detach", "vacuum", "reindex", "analyze",
    ];
    !words.iter().any(|w| forbidden.contains(&w.as_str()))
}

fn tool_text(v: &Value) -> Value {
    json!({"content": [{"type": "text", "text": serde_json::to_string(v).unwrap_or_else(|_| "null".into())}]})
}

fn tool_error(msg: &str) -> Value {
    json!({"content": [{"type": "text", "text": msg}], "isError": true})
}

fn str_prop(description: &str) -> Value { json!({"type": "string", "description": description}) }
fn bool_prop(description: &str) -> Value { json!({"type": "boolean", "description": description}) }
fn num_prop(description: &str) -> Value { json!({"type": "number", "description": description}) }
fn obj_prop(description: &str) -> Value { json!({"type": "object", "description": description, "additionalProperties": true}) }
fn arr_prop(description: &str, items: Value) -> Value { json!({"type": "array", "description": description, "items": items}) }
fn obj_schema(props: Value, required: &[&str]) -> Value {
    json!({"type": "object", "properties": props, "required": required, "additionalProperties": false})
}
fn tool(name: &str, description: &str, input_schema: Value, read_only: bool, destructive: bool) -> Value {
    json!({
        "name": name,
        "description": description,
        "inputSchema": input_schema,
        "annotations": {
            "readOnlyHint": read_only,
            "destructiveHint": destructive,
            "idempotentHint": read_only,
            "openWorldHint": false
        }
    })
}

fn confirm_prop() -> Value {
    bool_prop("Must be true to run this destructive tool")
}

pub fn tool_definitions() -> Value {
    json!([
        tool("list_workspaces", "List recent Baseless workspaces that allow MCP access. Use switch_workspace with a returned root to make it the active workspace for this MCP session.", obj_schema(json!({}), &[]), true, false),
        tool("switch_workspace", "Switch this MCP session to another recent workspace (by root path from list_workspaces). Does not change the desktop app's open workspace.", obj_schema(json!({"root": str_prop("Workspace root path from list_workspaces")}), &["root"]), true, false),
        tool("list_workspace", "Overview of the active workspace: info, sidebar elements and databases.", obj_schema(json!({}), &[]), true, false),
        tool("list_library", "Flat Library list of all pages and databases in the active workspace (including parentless/unreferenced items), respecting private-item filtering.", obj_schema(json!({}), &[]), true, false),
        tool("search_workspace", "Full-text search across pages, database rows and their contents using the local full-text index. Every query token must match; title matches rank first.", obj_schema(json!({"query": str_prop("Search text"), "limit": num_prop("Maximum results (1-100, default 20)")}), &["query"]), true, false),
        tool("read_page", "Read a page (including row pages) by id: title, properties, markdown body and blocks, row link and row properties.", obj_schema(json!({"id": str_prop("Page id, for example DOC-ABC123")}), &["id"]), true, false),
        tool("read_database", "Read a database by id: columns, views and rows. Optionally pass a viewId; otherwise reads raw all rows.", obj_schema(json!({"tableId": str_prop("Database id, for example TBL-ABC123"), "viewId": str_prop("Optional saved view id"), "limit": num_prop("Maximum rows (1-200, default 100)")}), &["tableId"]), true, false),
        tool("list_views", "List saved views for the workspace or one database (tableId).", obj_schema(json!({"tableId": str_prop("Optional database id")}), &[]), true, false),
        tool("read_view", "Render a saved view by id (its computed rows/columns). Unavailable while the workspace contains private items.", obj_schema(json!({"viewId": str_prop("Saved view id")}), &["viewId"]), true, false),
        tool("media_library", "Inspect the central media library: items, reference counts, orphan media and S3 summary.", obj_schema(json!({}), &[]), true, false),
        tool("workspace_stats", "Workspace statistics: page/database/column/row counts, asset sizes, log segments, node id and last ingest.", obj_schema(json!({}), &[]), true, false),
        tool("database_health", "Local index health: size, optimization score, level, issues and last optimized timestamp.", obj_schema(json!({}), &[]), true, false),
        tool("workspace_migrations", "Workspace schema migration status: current schema version, latest version and pending migrations.", obj_schema(json!({}), &[]), true, false),
        tool("read_feature_guide", "Load the built-in Baseless feature playbook before building or configuring advanced features (same topics as the in-app AI assistant): pages-blocks, databases, formulas, dates-recurrence, buttons, views, charts-summaries, drawings, slides and quizzes. Returns exact markdown/JSON schemas and recipes, including the quiz skill (question markdown, `---` separators, `???` answers, closest-number, put-in-order and pick-a-date questions, rounds, test mode and page settings). Pass one or more topic ids in topics; omit topics to list the available topics.", obj_schema(json!({
            "topics": arr_prop("Feature guide topic ids to load (for example [\"quizzes\"]). Available: pages-blocks, databases, formulas, dates-recurrence, buttons, views, charts-summaries, drawings, slides, quizzes", str_prop("Topic id"))
        }), &[]), true, false),
        tool("query_sql", "Run a read-only SELECT/WITH/EXPLAIN query over the active workspace's local index (doc_ref, tables, rows, columns, views, etc.). Unavailable while private items exist.", obj_schema(json!({"sql": str_prop("Read-only SQL query")}), &["sql"]), true, false)
    ])
}

/// Mutation tools, only exposed when the global MCP write preference is on.
pub fn write_tool_definitions() -> Value {
    json!([
        tool("create_page", "Create a new page with optional markdown content, parent, sidebar section and properties. Safe/additive; requires MCP write access. For a Quiz page pass properties:{page_type:\"quiz\", quiz_shuffle_answers:true}, write standalone --- lines between questions and a standalone ??? line before answer to-dos ([x] correct, [ ] wrong); load the quizzes guide with read_feature_guide first (it covers single/multiple, closest-number, put-in-order and pick-a-date questions, rounds and settings).", obj_schema(json!({"title": str_prop("Page title"), "markdown": str_prop("Initial page body as markdown"), "parentId": str_prop("Optional parent page/database id"), "section": str_prop("Optional sidebar section id"), "properties": obj_prop("Optional page properties")}), &["title"]), false, false),
        tool("update_page", "Update an existing page. mode:'append' (default) adds markdown to the end; mode:'replace' overwrites the body. properties patches frontmatter (null removes a property). Quiz pages use properties.page_type \"quiz\" with --- between questions and ??? before answer to-dos ([x] correct, [ ] wrong); load read_feature_guide \"quizzes\" before writing questions, rounds or settings.", obj_schema(json!({"id": str_prop("Page id"), "title": str_prop("Optional new title"), "markdown": str_prop("Markdown to append/use as body"), "mode": {"type": "string", "enum": ["append", "replace"], "description": "append (default) or replace"}, "properties": obj_prop("Optional properties patch; null removes a property")}), &["id"]), false, false),
        tool("create_database", "Create a database with optional title column label, typed columns and initial rows. fields values must match column types.", obj_schema(json!({
            "title": str_prop("Database title"),
            "parentId": str_prop("Optional parent id"),
            "titleColumnLabel": str_prop("Label for the required title column (default Name)"),
            "columns": arr_prop("Extra columns to add", json!({"type": "object", "properties": {"key": str_prop("Column key"), "label": str_prop("Column label"), "field_type": str_prop("scalar, number, date, select, multi_select, checkbox, url, long_text, relation, rollup, formula"), "config": obj_prop("Optional column config")}, "required": ["key"], "additionalProperties": true})),
            "rows": arr_prop("Initial row field maps (keys match columns)", obj_prop("Row fields"))
        }), &["title"]), false, false),
        tool("add_column", "Add a column to a database. field_type is one of the typed property types.", obj_schema(json!({"tableId": str_prop("Database id"), "key": str_prop("Column key"), "label": str_prop("Column label"), "field_type": str_prop("Field type (default scalar)"), "config": obj_prop("Optional column config")}), &["tableId", "key"]), false, false),
        tool("update_column", "Update a column label, field type or config.", obj_schema(json!({"columnId": str_prop("Column id"), "label": str_prop("Optional new label"), "field_type": str_prop("Optional new field type"), "config": obj_prop("Optional new config")}), &["columnId"]), false, false),
        tool("add_column_option", "Add an option to a select/multi-select column.", obj_schema(json!({"columnId": str_prop("Column id"), "name": str_prop("Option name"), "color": str_prop("Optional color")}), &["columnId", "name"]), false, false),
        tool("rename_column_option", "Rename an option on a select/multi-select column.", obj_schema(json!({"columnId": str_prop("Column id"), "from": str_prop("Existing option"), "to": str_prop("New option")}), &["columnId", "from", "to"]), false, false),
        tool("delete_column_option", "Delete an option from a select/multi-select column (destructive; confirm:true required).", obj_schema(json!({"columnId": str_prop("Column id"), "name": str_prop("Option name"), "confirm": confirm_prop()}), &["columnId", "name", "confirm"]), false, true),
        tool("set_column_option_color", "Set the color of a select/multi-select option.", obj_schema(json!({"columnId": str_prop("Column id"), "name": str_prop("Option name"), "color": str_prop("Color")}), &["columnId", "name", "color"]), false, false),
        tool("add_row", "Add a row (page) to a database.", obj_schema(json!({"tableId": str_prop("Database id"), "fields": obj_prop("Row field values keyed by column key"), "templateId": str_prop("Optional template page id")}), &["tableId", "fields"]), false, false),
        tool("set_cell", "Set a field value on a database row.", obj_schema(json!({"rowId": str_prop("Row id"), "key": str_prop("Column key"), "value": {"description": "New value (string, number, boolean, array, or null)"}, "tableId": str_prop("Optional database id")}), &["rowId", "key"]), false, false),
        tool("delete_row", "Delete a database row/page (destructive; confirm:true required).", obj_schema(json!({"rowId": str_prop("Row id"), "tableId": str_prop("Optional database id"), "confirm": confirm_prop()}), &["rowId", "confirm"]), false, true),
        tool("delete_column", "Delete a column from a database (destructive; confirm:true required).", obj_schema(json!({"columnId": str_prop("Column id"), "confirm": confirm_prop()}), &["columnId", "confirm"]), false, true),
        tool("upsert_view", "Create or update a saved database view (layout, filter, columns, sort, grouping, board/calendar/dashboard/timeline config, summaries, formatting).", obj_schema(json!({"id": str_prop("Optional existing view id"), "tableId": str_prop("Database id"), "name": str_prop("View name"), "layout": str_prop("table, list, board, calendar, dashboard or timeline"), "filter": obj_prop("Filter config"), "visible_columns": {"description": "Array of column keys or null to clear"}, "hidden_columns": {"description": "Array of hidden column keys"}, "sort": {"description": "Sort config"}, "group_by": {"description": "Grouping config"}, "hidden_groups": {"description": "Hidden groups"}, "hide_ungrouped": bool_prop("Hide ungrouped rows"), "group_order": {"description": "Group order"}, "icon": str_prop("View icon"), "open_mode": {"type": ["string", "null"], "description": "Row open mode"}, "list_items": {"description": "List layout items"}, "board": {"description": "Board layout config"}, "calendar": {"description": "Calendar layout config"}, "dashboard": {"description": "Dashboard layout config"}, "timeline": {"description": "Timeline layout config"}, "row_formatting": {"description": "Row formatting rules"}, "summaries": {"description": "Column summaries"}}), &["name"]), false, false),
        tool("set_view", "Make a saved view the active view of a database (or omit viewId for All rows).", obj_schema(json!({"tableId": str_prop("Database id"), "viewId": str_prop("Optional saved view id")}), &["tableId"]), false, false),
        tool("delete_view", "Delete a saved view (destructive; confirm:true required).", obj_schema(json!({"id": str_prop("View id"), "confirm": confirm_prop()}), &["id", "confirm"]), false, true),
        tool("set_view_options", "Update page/database view options (density, font, toc, max_width, row_limit, view tabs, layout, list/board/calendar/dashboard/timeline formatting, summaries, page layout).", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Page/database id"), "density": str_prop("compact, normal or comfy"), "font": str_prop("sans, serif or mono"), "toc": bool_prop("Table of contents"), "max_width": {"type": ["number", "null"]}, "row_limit": {"type": ["number", "null"]}, "view_tabs_position": str_prop("left or top"), "view_tabs_visibility": {"description": "Visible view tabs"}, "hide_all_rows": bool_prop("Hide All rows tab"), "show_view_counts": bool_prop("Show view counts"), "layout": str_prop("Layout"), "open_mode": {"type": ["string", "null"]}, "list_items": {"description": "List layout items"}, "board": {"description": "Board config"}, "calendar": {"description": "Calendar config"}, "dashboard": {"description": "Dashboard config"}, "timeline": {"description": "Timeline config"}, "row_formatting": {"description": "Formatting rules"}, "summaries": {"description": "Column summaries"}, "page_layout": {"description": "Page property layout"}}), &["kind", "id"]), false, false),
        tool("rename_element", "Rename a page or database.", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "title": str_prop("New title")}), &["kind", "id", "title"]), false, false),
        tool("move_element", "Move a page or database in the sidebar hierarchy.", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "parentId": str_prop("Optional new parent id; omit/empty for root"), "index": num_prop("Sort index (default 0)")}), &["kind", "id"]), false, false),
        tool("duplicate_element", "Duplicate a page or database.", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id")}), &["kind", "id"]), false, false),
        tool("set_favorite", "Add or remove a page/database from favorites.", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "favorite": bool_prop("Favorite state")}), &["kind", "id", "favorite"]), false, false),
        tool("set_locked", "Lock or unlock a page/database (locked items reject edits).", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "locked": bool_prop("Locked state")}), &["kind", "id", "locked"]), false, false),
        tool("delete_element", "Delete a page/database (destructive; confirm:true required). mode 'cascade' deletes descendants; 'orphan' keeps children in the Library.", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "mode": {"type": "string", "enum": ["cascade", "orphan"]}, "confirm": confirm_prop()}), &["kind", "id", "confirm"]), false, true),
        tool("add_section", "Add a custom sidebar section.", obj_schema(json!({"name": str_prop("Section name")}), &["name"]), false, false),
        tool("rename_section", "Rename a sidebar section.", obj_schema(json!({"id": str_prop("Section id"), "name": str_prop("New name")}), &["id", "name"]), false, false),
        tool("delete_section", "Delete a sidebar section; its elements move back to Pages (destructive; confirm:true required).", obj_schema(json!({"id": str_prop("Section id"), "confirm": confirm_prop()}), &["id", "confirm"]), false, true),
        tool("set_element_section", "Move a page/database into a sidebar section (null clears it).", obj_schema(json!({"kind": {"type": "string", "enum": ["page", "database"]}, "id": str_prop("Element id"), "section": {"type": ["string", "null"], "description": "Section id or null"}}), &["kind", "id"]), false, false),
        tool("clean_orphaned_assets", "Delete media/asset files not referenced anywhere (destructive; confirm:true required).", obj_schema(json!({"confirm": confirm_prop()}), &["confirm"]), false, true)
    ])
}

fn is_write_tool(name: &str) -> bool {
    matches!(
        name,
        "create_page" | "update_page" | "create_database" | "add_column" | "update_column"
            | "add_column_option" | "rename_column_option" | "delete_column_option" | "set_column_option_color"
            | "add_row" | "set_cell" | "delete_row" | "delete_column"
            | "upsert_view" | "set_view" | "delete_view" | "set_view_options"
            | "rename_element" | "move_element" | "duplicate_element" | "set_favorite" | "set_locked" | "delete_element"
            | "add_section" | "rename_section" | "delete_section" | "set_element_section" | "clean_orphaned_assets"
    )
}

fn read_active_file(file: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(file).ok()?;
    let v: Value = serde_json::from_str(&text).ok()?;
    v.get("root").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()).map(PathBuf::from)
}

impl McpServer {
    pub fn new(opts: McpOptions) -> Self {
        let base = app_data_dir();
        let active = opts.root.map(|p| canonical(&p)).or_else(|| {
            let file = opts.active_file.clone().unwrap_or_else(|| base.join("active-workspace.json"));
            read_active_file(&file).map(|p| canonical(&p))
        });
        Self {
            active_root: active,
            index_override: opts.index,
            recents_path: opts.recents.unwrap_or_else(|| base.join("recent-workspaces.json")),
            app_prefs_path: opts.app_prefs.unwrap_or_else(|| base.join("ui-prefs.json")),
            conn: None,
        }
    }

    fn app_prefs(&self) -> Value {
        fs::read_to_string(&self.app_prefs_path).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
    }

    pub fn app_enabled(&self) -> bool {
        self.app_prefs().get("mcpEnabled").and_then(|x| x.as_bool()) == Some(true)
    }

    pub fn app_writes_enabled(&self) -> bool {
        self.app_prefs().get("mcpWritesEnabled").and_then(|x| x.as_bool()) == Some(true)
    }

    fn allowed_root(&self, root: &Path) -> bool {
        root.is_dir() && crate::workspace::mcp_allowed(root)
    }

    fn recent_roots(&self) -> Vec<PathBuf> {
        let Ok(text) = fs::read_to_string(&self.recents_path) else { return Vec::new(); };
        let Ok(v) = serde_json::from_str::<Value>(&text) else { return Vec::new(); };
        let Some(arr) = v.as_array() else { return Vec::new(); };
        let mut out: Vec<PathBuf> = Vec::new();
        for item in arr {
            let Some(root) = item.get("root").and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty()) else { continue; };
            let p = canonical(Path::new(root));
            if out.iter().any(|x| x == &p) { continue; }
            out.push(p);
        }
        out
    }

    fn list_workspaces_value(&self) -> Value {
        let mut entries: Vec<Value> = Vec::new();
        let mut seen: Vec<PathBuf> = Vec::new();
        let mut add = |root: PathBuf| {
            if seen.iter().any(|x| x == &root) { return; }
            if !self.allowed_root(&root) { return; }
            seen.push(root.clone());
            let current = self.active_root.as_ref().map(|a| a == &root).unwrap_or(false);
            let writes_allowed = self.app_writes_enabled() && crate::workspace::mcp_writes_allowed(&root) && !crate::workspace::is_readonly(&root);
            entries.push(json!({
                "root": root.to_string_lossy(),
                "name": workspace_name(&root),
                "current": current,
                "writes_allowed": writes_allowed,
            }));
        };
        for root in self.recent_roots() { add(root); }
        if let Some(active) = &self.active_root { add(active.clone()); }
        json!({"workspaces": entries})
    }

    fn ensure_conn(&mut self) -> Result<PathBuf, String> {
        if !self.app_enabled() {
            return Err("MCP access is disabled in Baseless Settings (Settings → Application → MCP).".into());
        }
        let root = self.active_root.clone().ok_or_else(|| "No workspace selected. Call list_workspaces then switch_workspace.".to_string())?;
        if !root.is_dir() {
            return Err(format!("Workspace folder not found: {}", root.display()));
        }
        if !crate::workspace::mcp_allowed(&root) {
            return Err("MCP access is disabled for this workspace (workspace.json has allow_mcp: false).".into());
        }
        if self.conn.is_none() {
            let index = self.index_override.clone().unwrap_or_else(|| root.join("local/index.sqlite"));
            if let Some(parent) = index.parent() { let _ = fs::create_dir_all(parent); }
            let mut conn = db::open(&index).map_err(|e| format!("Cannot open workspace index: {e}"))?;
            refresh_workspace(&mut conn, &root)?;
            self.conn = Some(conn);
        }
        Ok(root)
    }

    fn switch_workspace(&mut self, requested: &str) -> Result<Value, String> {
        if !self.app_enabled() {
            return Err("MCP access is disabled in Baseless Settings (Settings → Application → MCP).".into());
        }
        let req = canonical(Path::new(requested.trim()));
        let mut candidates = self.recent_roots();
        if let Some(a) = &self.active_root { if !candidates.iter().any(|x| x == a) { candidates.push(a.clone()); } }
        let Some(found) = candidates.into_iter().find(|r| r == &req) else {
            return Err("Workspace not found in recent workspaces (or MCP access is disabled for it).".into());
        };
        if !self.allowed_root(&found) {
            return Err("MCP access is disabled for this workspace (workspace.json has allow_mcp: false).".into());
        }
        self.active_root = Some(found.clone());
        self.conn = None;
        let root = self.ensure_conn()?;
        let conn = self.conn.as_mut().ok_or("Workspace index unavailable")?;
        let info = core_call(conn, &root, "workspace_info", json!({}))?;
        Ok(json!({"workspace": info, "root": root.to_string_lossy(), "writes_allowed": self.app_writes_enabled() && crate::workspace::mcp_writes_allowed(&root) && !crate::workspace::is_readonly(&root)}))
    }

    fn call_workspace_tool(&mut self, name: &str, args: &Value) -> Result<Value, String> {
        let root = self.ensure_conn()?;
        let conn = self.conn.as_mut().ok_or("Workspace index unavailable")?;
        refresh_workspace(conn, &root)?;
        match name {
            "list_workspace" => {
                let info = core_call(conn, &root, "workspace_info", json!({}))?;
                let sidebar = core_call(conn, &root, "sidebar", json!({}))?;
                let tables = core_call(conn, &root, "tables", json!({}))?;
                Ok(json!({"workspace": info, "sidebar": sidebar, "tables": tables}))
            }
            "list_library" => core_call(conn, &root, "library", json!({})),
            "media_library" => core_call(conn, &root, "media_library", json!({})),
            "list_views" => {
                let mut req = serde_json::Map::new();
                if let Some(tid) = args.get("tableId").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                    req.insert("tableId".into(), json!(tid));
                }
                core_call(conn, &root, "views", Value::Object(req))
            }
            "read_view" => {
                let view_id = args.get("viewId").and_then(|v| v.as_str()).ok_or("read_view requires args.viewId")?;
                core_call(conn, &root, "view", json!({"viewId": view_id}))
            }
            "workspace_stats" => core_call(conn, &root, "workspace_stats", json!({})),
            "database_health" => core_call(conn, &root, "database_health", json!({})),
            "workspace_migrations" => core_call(conn, &root, "workspace_migrations", json!({})),
            "search_workspace" => {
                let query = args.get("query").and_then(|v| v.as_str()).ok_or("search_workspace requires args.query")?;
                let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(20).clamp(1, 100) as usize;
                core_call(conn, &root, "search", json!({"query": query, "limit": limit}))
            }
            "read_page" => {
                let id = args.get("id").and_then(|v| v.as_str()).ok_or("read_page requires args.id")?;
                core_call(conn, &root, "page", json!({"id": id}))
            }
            "read_database" => {
                let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("read_database requires args.tableId")?;
                let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(100).clamp(1, 200);
                let mut req = serde_json::Map::new();
                req.insert("tableId".into(), json!(table_id));
                req.insert("limit".into(), json!(limit));
                if let Some(vid) = args.get("viewId").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                    req.insert("viewId".into(), json!(vid));
                } else {
                    req.insert("raw".into(), json!(true));
                }
                core_call(conn, &root, "table", Value::Object(req))
            }
            "query_sql" => {
                let sql = args.get("sql").and_then(|v| v.as_str()).ok_or("query_sql requires args.sql")?;
                if !is_readonly_sql(sql) {
                    return Err("Only read-only SELECT, WITH or EXPLAIN queries are allowed.".into());
                }
                core_call(conn, &root, "query", json!({"sql": sql}))
            }
            _ => Err(format!("Unknown tool: {name}")),
        }
    }

    fn call_write_tool(&mut self, name: &str, args: &Value) -> Result<Value, String> {
        if !self.app_writes_enabled() {
            return Err("MCP write tools are disabled in Baseless Settings (Settings → Application → MCP).".into());
        }
        let root = self.ensure_conn()?;
        if !crate::workspace::mcp_writes_allowed(&root) {
            return Err("MCP write tools are disabled for this workspace (workspace.json has allow_mcp_writes: false).".into());
        }
        if crate::workspace::is_readonly(&root) {
            return Err("workspace is read-only: edits are disabled".into());
        }
        let conn = self.conn.as_mut().ok_or("Workspace index unavailable")?;
        refresh_workspace(conn, &root)?;
        dispatch_write_tool(conn, &root, name, args)
    }

    fn call_tool(&mut self, name: &str, args: &Value) -> Value {
        if !self.app_enabled() {
            return tool_error("MCP access is disabled in Baseless Settings (Settings → Application → MCP).");
        }
        let result = match name {
            "list_workspaces" => Ok(self.list_workspaces_value()),
            "switch_workspace" => {
                let root = args.get("root").and_then(|v| v.as_str()).unwrap_or("");
                if root.trim().is_empty() { Err("switch_workspace requires args.root".into()) } else { self.switch_workspace(root) }
            }
            "read_feature_guide" => feature_guide_tool(args),
            _ if is_write_tool(name) => self.call_write_tool(name, args),
            _ => self.call_workspace_tool(name, args),
        };
        match result {
            Ok(v) => tool_text(&v),
            Err(e) => tool_error(&e),
        }
    }

    pub fn handle(&mut self, req: &Value) -> Option<Value> {
        let id = req.get("id").cloned();
        let method = req.get("method").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_none() { return None; } // JSON-RPC notification (notifications/initialized, etc.)
        let id = id.unwrap();
        let params = req.get("params").cloned().unwrap_or_else(|| json!({}));
        let response = match method {
            "initialize" => {
                let protocol = params.get("protocolVersion").and_then(|v| v.as_str()).unwrap_or("2024-11-05");
                let write_note = if self.app_enabled() && self.app_writes_enabled() {
                    " Write tools are enabled globally; each workspace must also opt in with allow_mcp_writes: true, and destructive tools require confirm: true."
                } else {
                    " Read-only: write tools are off unless enabled in Settings → Application and allowed by the workspace."
                };
                json!({
                    "protocolVersion": protocol,
                    "capabilities": {"tools": {"listChanged": false}},
                    "serverInfo": {"name": "baseless-mcp", "version": env!("CARGO_PKG_VERSION")},
                    "instructions": format!("Access to Baseless workspaces. MCP must be enabled in Baseless Settings → Application, and allowed for the workspace. Use list_workspaces and switch_workspace to choose a recent workspace. Before building or configuring advanced features, call read_feature_guide with the matching topic ids (for example quizzes, slides, buttons, formulas, views) and follow the loaded schemas exactly; quiz pages are normal pages with properties.page_type set to \"quiz\", standalone --- lines between questions, a standalone ??? line before answer to-dos ([x] correct, [ ] wrong), optional ```quiz settings blocks and types single, multiple, number, ordering and date, plus round separators.{write_note}")
                })
            }
            "ping" => json!({}),
            "tools/list" => {
                let mut tools = tool_definitions().as_array().cloned().unwrap_or_default();
                if self.app_enabled() && self.app_writes_enabled() {
                    if let Some(w) = write_tool_definitions().as_array() {
                        tools.extend(w.iter().cloned());
                    }
                }
                json!({"tools": Value::Array(tools)})
            }
            "tools/call" => {
                let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
                self.call_tool(name, &args)
            }
            _ => {
                return Some(json!({"jsonrpc": "2.0", "id": id, "error": {"code": -32601, "message": format!("Method not found: {method}")}}));
            }
        };
        Some(json!({"jsonrpc": "2.0", "id": id, "result": response}))
    }

    pub fn serve_stdio(&mut self) {
        let stdin = io::stdin();
        let stdout = io::stdout();
        let mut out = stdout.lock();
        for line in stdin.lock().lines() {
            let Ok(line) = line else { break; };
            if line.trim().is_empty() { continue; }
            let req: Value = match serde_json::from_str(&line) {
                Ok(v) => v,
                Err(e) => {
                    let resp = json!({"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": format!("Parse error: {e}")}});
                    let _ = writeln!(out, "{resp}");
                    let _ = out.flush();
                    continue;
                }
            };
            if let Some(resp) = self.handle(&req) {
                if writeln!(out, "{resp}").is_err() || out.flush().is_err() { break; }
            }
        }
    }
}

/// MCP `read_feature_guide`: mirrors the in-app AI tool's result shape.
fn feature_guide_tool(args: &Value) -> Result<Value, String> {
    let mut topics: Vec<String> = args
        .get("topics")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();
    if topics.is_empty() {
        if let Some(topic) = args.get("topic").and_then(|v| v.as_str()) {
            topics.push(topic.to_string());
        }
    }
    if topics.is_empty() {
        return Ok(json!({"ok": true, "available_topics": crate::ai_feature_guide::topic_list()}));
    }
    let (sections, unknown) = crate::ai_feature_guide::sections_for(&topics);
    if sections.is_empty() {
        let ids: Vec<Value> = crate::ai_feature_guide::topic_list().iter().filter_map(|t| t.get("id").cloned()).collect();
        return Err(format!("Unknown feature guide topic(s): {}. Available topics: {}", unknown.join(", "), ids.iter().filter_map(|v| v.as_str()).collect::<Vec<_>>().join(", ")));
    }
    let mut out = json!({"ok": true, "guides": sections});
    if !unknown.is_empty() {
        out["unknown"] = json!(unknown);
    }
    Ok(out)
}

fn require_confirm(args: &Value, name: &str) -> Result<(), String> {
    if args.get("confirm").and_then(|v| v.as_bool()) == Some(true) {
        Ok(())
    } else {
        Err(format!("{name} is destructive: pass confirm:true to run it."))
    }
}

fn req_str<'a>(args: &'a Value, key: &str, tool: &str) -> Result<&'a str, String> {
    args.get(key).and_then(|v| v.as_str()).filter(|s| !s.is_empty()).ok_or_else(|| format!("{tool} requires args.{key}"))
}

fn forward_present(args: &Value, keys: &[&str]) -> Value {
    let mut out = serde_json::Map::new();
    for key in keys {
        if let Some(v) = args.get(*key) {
            out.insert((*key).to_string(), v.clone());
        }
    }
    Value::Object(out)
}

fn dispatch_write_tool(conn: &mut Connection, root: &Path, name: &str, args: &Value) -> Result<Value, String> {
    match name {
        "create_page" => {
            let title = req_str(args, "title", name)?;
            let markdown = args.get("markdown").and_then(|v| v.as_str()).unwrap_or("");
            let mut create = json!({"kind": "page", "title": title});
            if let Some(parent) = args.get("parentId").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                create["parent_id"] = json!(parent);
            }
            if let Some(props) = args.get("properties").filter(|v| v.is_object()) {
                create["properties"] = props.clone();
            }
            let created = core_call(conn, root, "create", create)?;
            let id = created["id"].as_str().ok_or("create did not return an id")?.to_string();
            let saved = core_call(conn, root, "save_page", json!({"id": id, "title": title, "body": markdown}))?;
            if let Some(section) = args.get("section").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                core_call(conn, root, "set_element_section", json!({"kind": "page", "id": id, "section": section}))?;
            }
            Ok(json!({"ok": true, "id": id, "title": saved.get("title").cloned().unwrap_or(json!(title)), "path": created.get("path").cloned().unwrap_or(Value::Null)}))
        }
        "update_page" => {
            let id = req_str(args, "id", name)?;
            let page = core_call(conn, root, "page", json!({"id": id}))?;
            let cur_title = page.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let cur_body = page.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or(&cur_title).to_string();
            let markdown = args.get("markdown").and_then(|v| v.as_str()).unwrap_or("");
            let replace = args.get("mode").and_then(|v| v.as_str()) == Some("replace");
            let body = if replace {
                markdown.to_string()
            } else if markdown.is_empty() {
                cur_body
            } else if cur_body.trim_end().is_empty() {
                markdown.to_string()
            } else {
                format!("{}\n\n{}", cur_body.trim_end_matches('\n'), markdown)
            };
            let mut save = json!({"id": id, "title": title, "body": body});
            if let Some(hash) = page.get("content_hash").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                save["base_hash"] = json!(hash);
            }
            if let Some(props) = args.get("properties").filter(|v| v.is_object()) {
                save["properties"] = props.clone();
            }
            let saved = core_call(conn, root, "save_page", save)?;
            Ok(json!({"ok": true, "id": id, "title": saved.get("title").cloned().unwrap_or(json!(title)), "path": saved.get("path").cloned().unwrap_or(Value::Null)}))
        }
        "create_database" => {
            let title = req_str(args, "title", name)?;
            let mut create = json!({"kind": "database", "title": title});
            if let Some(parent) = args.get("parentId").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                create["parent_id"] = json!(parent);
            }
            let created = core_call(conn, root, "create", create)?;
            let table_id = created["id"].as_str().ok_or("create did not return an id")?.to_string();
            refresh_workspace(conn, root)?;
            let mut warnings: Vec<String> = Vec::new();
            if let Some(label) = args.get("titleColumnLabel").and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()) {
                let t = core_call(conn, root, "table", json!({"tableId": table_id, "raw": true, "limit": 1}))?;
                let title_col = t.get("column_defs").and_then(|v| v.as_array()).and_then(|a| a.iter().find(|c| c.get("key").and_then(|k| k.as_str()) == Some("title"))).and_then(|c| c.get("id").and_then(|v| v.as_str())).map(|s| s.to_string());
                if let Some(col_id) = title_col {
                    if let Err(e) = core_call(conn, root, "update_column", json!({"columnId": col_id, "label": label})) {
                        warnings.push(format!("title column label: {e}"));
                    }
                } else {
                    warnings.push("could not find title column".into());
                }
            }
            let mut created_columns: Vec<Value> = Vec::new();
            if let Some(cols) = args.get("columns").and_then(|v| v.as_array()) {
                for col in cols {
                    let key = col.get("key").and_then(|v| v.as_str()).ok_or("each column requires key")?;
                    let mut req = json!({"tableId": table_id, "key": key, "field_type": col.get("field_type").and_then(|v| v.as_str()).unwrap_or("scalar")});
                    if let Some(label) = col.get("label").and_then(|v| v.as_str()) { req["label"] = json!(label); }
                    if let Some(cfg) = col.get("config").filter(|v| !v.is_null()) { req["config"] = cfg.clone(); }
                    let r = core_call(conn, root, "add_column", req)?;
                    created_columns.push(json!({"id": r.get("id").cloned().unwrap_or(Value::Null), "key": key, "label": col.get("label").cloned().unwrap_or(json!(key))}));
                }
            }
            let mut created_rows: Vec<Value> = Vec::new();
            if let Some(rows) = args.get("rows").and_then(|v| v.as_array()) {
                for fields in rows {
                    if !fields.is_object() { continue; }
                    let r = core_call(conn, root, "add_row", json!({"tableId": table_id, "fields": fields}))?;
                    created_rows.push(json!({"id": r.get("id").cloned().unwrap_or(Value::Null), "page": r.get("page").cloned().unwrap_or(Value::Null), "title": fields.get("title").cloned().unwrap_or(Value::Null)}));
                }
            }
            let mut out = json!({"ok": true, "id": table_id, "tableId": table_id, "title": title, "path": created.get("path").cloned().unwrap_or(Value::Null), "columns": created_columns, "rows": created_rows});
            if !warnings.is_empty() { out["warnings"] = json!(warnings); }
            Ok(out)
        }
        "add_column" => {
            let table_id = req_str(args, "tableId", name)?;
            let key = req_str(args, "key", name)?;
            let mut req = json!({"tableId": table_id, "key": key, "field_type": args.get("field_type").and_then(|v| v.as_str()).unwrap_or("scalar")});
            if let Some(label) = args.get("label").and_then(|v| v.as_str()) { req["label"] = json!(label); }
            if let Some(cfg) = args.get("config").filter(|v| !v.is_null()) { req["config"] = cfg.clone(); }
            core_call(conn, root, "add_column", req)
        }
        "update_column" => {
            let column_id = req_str(args, "columnId", name)?;
            let mut req = json!({"columnId": column_id});
            for key in ["label", "field_type"] {
                if let Some(v) = args.get(key).and_then(|v| v.as_str()) { req[key] = json!(v); }
            }
            if let Some(cfg) = args.get("config").filter(|v| !v.is_null()) { req["config"] = cfg.clone(); }
            core_call(conn, root, "update_column", req)
        }
        "add_column_option" => {
            let mut req = json!({"columnId": req_str(args, "columnId", name)?, "name": req_str(args, "name", name)?});
            if let Some(c) = args.get("color").and_then(|v| v.as_str()) { req["color"] = json!(c); }
            core_call(conn, root, "add_column_option", req)
        }
        "rename_column_option" => core_call(conn, root, "rename_column_option", json!({"columnId": req_str(args, "columnId", name)?, "from": req_str(args, "from", name)?, "to": req_str(args, "to", name)?})),
        "delete_column_option" => {
            require_confirm(args, name)?;
            core_call(conn, root, "delete_column_option", json!({"columnId": req_str(args, "columnId", name)?, "name": req_str(args, "name", name)?}))
        }
        "set_column_option_color" => core_call(conn, root, "set_column_option_color", json!({"columnId": req_str(args, "columnId", name)?, "name": req_str(args, "name", name)?, "color": req_str(args, "color", name)?})),
        "add_row" => {
            let table_id = req_str(args, "tableId", name)?;
            let fields = args.get("fields").filter(|v| v.is_object()).ok_or("add_row requires args.fields object")?;
            let mut req = json!({"tableId": table_id, "fields": fields});
            if let Some(tid) = args.get("templateId").and_then(|v| v.as_str()) { req["templateId"] = json!(tid); }
            core_call(conn, root, "add_row", req)
        }
        "set_cell" => {
            let mut req = json!({"rowId": req_str(args, "rowId", name)?, "key": req_str(args, "key", name)?, "value": args.get("value").cloned().unwrap_or(Value::Null)});
            if let Some(tid) = args.get("tableId").and_then(|v| v.as_str()) { req["tableId"] = json!(tid); }
            core_call(conn, root, "set_cell", req)
        }
        "delete_row" => {
            require_confirm(args, name)?;
            let mut req = json!({"rowId": req_str(args, "rowId", name)?, "confirm": true});
            if let Some(tid) = args.get("tableId").and_then(|v| v.as_str()) { req["tableId"] = json!(tid); }
            core_call(conn, root, "delete_row", req)
        }
        "delete_column" => {
            require_confirm(args, name)?;
            core_call(conn, root, "delete_column", json!({"columnId": req_str(args, "columnId", name)?}))
        }
        "upsert_view" => {
            let mut req = forward_present(args, &[
                "id", "tableId", "name", "layout", "filter", "visible_columns", "hidden_columns", "sort", "group_by",
                "hidden_groups", "hide_ungrouped", "group_order", "icon", "open_mode", "list_items", "board", "calendar",
                "dashboard", "timeline", "row_formatting", "summaries",
            ]);
            if req.get("name").and_then(|v| v.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true) {
                if req.get("id").is_none() { return Err("upsert_view requires args.name for a new view".into()); }
            }
            core_call(conn, root, "upsert_view", req.take())
        }
        "set_view" => {
            let mut req = json!({"tableId": req_str(args, "tableId", name)?});
            if let Some(vid) = args.get("viewId").and_then(|v| v.as_str()) { req["viewId"] = json!(vid); }
            core_call(conn, root, "set_view", req)
        }
        "delete_view" => {
            require_confirm(args, name)?;
            core_call(conn, root, "delete_view", json!({"id": req_str(args, "id", name)?}))
        }
        "set_view_options" => {
            let mut req = forward_present(args, &[
                "kind", "id", "density", "font", "toc", "max_width", "row_limit", "view_tabs_position", "view_tabs_visibility",
                "hide_all_rows", "show_view_counts", "layout", "open_mode", "list_items", "board", "calendar", "dashboard",
                "timeline", "row_formatting", "summaries", "page_layout",
            ]);
            req_str(&req, "kind", name)?;
            req_str(&req, "id", name)?;
            core_call(conn, root, "set_view_options", req.take())
        }
        "rename_element" => core_call(conn, root, "rename_element", json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?, "title": req_str(args, "title", name)?})),
        "move_element" => {
            let mut req = json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?});
            if let Some(parent) = args.get("parentId").and_then(|v| v.as_str()) { req["parent_id"] = json!(parent); }
            if let Some(index) = args.get("index").and_then(|v| v.as_u64()) { req["index"] = json!(index); }
            core_call(conn, root, "move_element", req)
        }
        "duplicate_element" => core_call(conn, root, "duplicate_element", json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?})),
        "set_favorite" => core_call(conn, root, "set_favorite", json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?, "favorite": args.get("favorite").and_then(|v| v.as_bool()).unwrap_or(false)})),
        "set_locked" => core_call(conn, root, "set_locked", json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?, "locked": args.get("locked").and_then(|v| v.as_bool()).unwrap_or(false)})),
        "delete_element" => {
            require_confirm(args, name)?;
            let mode = args.get("mode").and_then(|v| v.as_str()).unwrap_or("cascade");
            core_call(conn, root, "delete_element", json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?, "mode": mode}))
        }
        "add_section" => core_call(conn, root, "add_section", json!({"name": req_str(args, "name", name)?})),
        "rename_section" => core_call(conn, root, "rename_section", json!({"id": req_str(args, "id", name)?, "name": req_str(args, "name", name)?})),
        "delete_section" => {
            require_confirm(args, name)?;
            core_call(conn, root, "delete_section", json!({"id": req_str(args, "id", name)?}))
        }
        "set_element_section" => {
            let mut req = json!({"kind": req_str(args, "kind", name)?, "id": req_str(args, "id", name)?});
            if let Some(sec) = args.get("section") {
                if sec.is_null() { req["section"] = Value::Null; } else if let Some(s) = sec.as_str() { req["section"] = json!(s); }
            }
            core_call(conn, root, "set_element_section", req)
        }
        "clean_orphaned_assets" => {
            require_confirm(args, name)?;
            core_call(conn, root, "clean_orphaned_assets", json!({}))
        }
        _ => Err(format!("Unknown write tool: {name}")),
    }
}

pub fn run(opts: McpOptions) {
    let mut server = McpServer::new(opts);
    server.serve_stdio();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn readonly_sql_guard() {
        assert!(is_readonly_sql("SELECT * FROM doc_ref"));
        assert!(is_readonly_sql("WITH x AS (SELECT 1) SELECT * FROM x"));
        assert!(is_readonly_sql("EXPLAIN SELECT 1;"));
        assert!(!is_readonly_sql("DELETE FROM doc_ref"));
        assert!(!is_readonly_sql("SELECT 1; DROP TABLE doc_ref"));
        assert!(!is_readonly_sql("WITH x AS (SELECT 1) UPDATE doc_ref SET title='x'"));
        assert!(is_readonly_sql("SELECT 'update' AS word"));
    }
}
