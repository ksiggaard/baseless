//! Read-only MCP (Model Context Protocol) server over stdio.
//!
//! Access is gated by two switches:
//!   1. the app-wide `mcpEnabled` preference in `<app-data>/ui-prefs.json`
//!      (off by default), and
//!   2. per-workspace `allow_mcp` in `workspace.json` (default true; explicit
//!      `false` disallows MCP for the workspace).
//!
//! The server exposes read-only workspace tools and can list/switch between
//! recent workspaces for the current MCP session only; it never changes the
//! desktop app's active workspace.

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
        Ok(resp.get("result").cloned().unwrap_or(Value::Null))
    } else {
        Err(resp.get("error").and_then(|v| v.as_str()).unwrap_or("core request failed").to_string())
    }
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

pub fn tool_definitions() -> Value {
    json!([
        {
            "name": "list_workspaces",
            "description": "List recent Baseless workspaces that allow MCP access. Use switch_workspace with a returned root to make it the active workspace for this MCP session.",
            "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false}
        },
        {
            "name": "switch_workspace",
            "description": "Switch this MCP session to another recent workspace (by root path from list_workspaces). Does not change the desktop app's open workspace.",
            "inputSchema": {"type": "object", "properties": {"root": {"type": "string", "description": "Workspace root path from list_workspaces"}}, "required": ["root"], "additionalProperties": false}
        },
        {
            "name": "list_workspace",
            "description": "Overview of the active workspace: info, sidebar elements and databases.",
            "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false}
        },
        {
            "name": "search_workspace",
            "description": "Full-text search across pages, database rows and their contents in the active workspace.",
            "inputSchema": {"type": "object", "properties": {"query": {"type": "string", "description": "Search text"}, "limit": {"type": "number", "description": "Maximum results (1-100, default 20)"}}, "required": ["query"], "additionalProperties": false}
        },
        {
            "name": "read_page",
            "description": "Read a page (including row pages) by id: title, properties, markdown body, row link and row properties when applicable.",
            "inputSchema": {"type": "object", "properties": {"id": {"type": "string", "description": "Page id, for example DOC-ABC123"}}, "required": ["id"], "additionalProperties": false}
        },
        {
            "name": "read_database",
            "description": "Read a database by id: columns, views and rows. Optionally pass a viewId; otherwise reads raw all rows.",
            "inputSchema": {"type": "object", "properties": {"tableId": {"type": "string", "description": "Database id, for example TBL-ABC123"}, "viewId": {"type": "string", "description": "Optional saved view id"}, "limit": {"type": "number", "description": "Maximum rows (1-200, default 100)"}}, "required": ["tableId"], "additionalProperties": false}
        },
        {
            "name": "query_sql",
            "description": "Run a read-only SELECT/WITH/EXPLAIN query over the active workspace's local index (doc_ref, tables, rows, columns, views, etc.).",
            "inputSchema": {"type": "object", "properties": {"sql": {"type": "string", "description": "Read-only SQL query"}}, "required": ["sql"], "additionalProperties": false}
        }
    ])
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

    pub fn app_enabled(&self) -> bool {
        let Ok(text) = fs::read_to_string(&self.app_prefs_path) else { return false; };
        let Ok(v) = serde_json::from_str::<Value>(&text) else { return false; };
        v.get("mcpEnabled").and_then(|x| x.as_bool()) == Some(true)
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
            entries.push(json!({
                "root": root.to_string_lossy(),
                "name": workspace_name(&root),
                "current": current,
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
            // Keep the disposable index fresh with the workspace files/log.
            let _ = core_call(&mut conn, &root, "ingest", json!({}))?;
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
        Ok(json!({"workspace": info, "root": root.to_string_lossy()}))
    }

    fn call_workspace_tool(&mut self, name: &str, args: &Value) -> Result<Value, String> {
        let root = self.ensure_conn()?;
        let conn = self.conn.as_mut().ok_or("Workspace index unavailable")?;
        // Refresh from workspace files/log before reading so external edits show up.
        core_call(conn, &root, "ingest", json!({}))?;
        match name {
            "list_workspace" => {
                let info = core_call(conn, &root, "workspace_info", json!({}))?;
                let sidebar = core_call(conn, &root, "sidebar", json!({}))?;
                let tables = core_call(conn, &root, "tables", json!({}))?;
                Ok(json!({"workspace": info, "sidebar": sidebar, "tables": tables}))
            }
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
                json!({
                    "protocolVersion": protocol,
                    "capabilities": {"tools": {"listChanged": false}},
                    "serverInfo": {"name": "baseless-mcp", "version": env!("CARGO_PKG_VERSION")},
                    "instructions": "Read-only access to Baseless workspaces. MCP must be enabled in Baseless Settings → Application, and allowed for the workspace. Use list_workspaces and switch_workspace to choose a recent workspace."
                })
            }
            "ping" => json!({}),
            "tools/list" => json!({"tools": tool_definitions()}),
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
