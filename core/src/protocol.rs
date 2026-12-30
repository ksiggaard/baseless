//! NDJSON request/response protocol between shell and core.
//! The shell writes one JSON request per line to stdin; the core replies
//! with one JSON response line per request on stdout.
mod query;
mod table;

use query::*;
use crate::db;
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::path::Path;

pub fn handle_request(conn: &mut Connection, sync_root: &Path, req: &Value) -> Value {
    let id = req.get("id").cloned().unwrap_or(Value::Null);
    let cmd = req.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
    let args = req.get("args").cloned().unwrap_or_else(|| json!({}));
    let result = match dispatch(conn, sync_root, cmd, &args) {
        Ok(v) => json!({"id": id, "ok": true, "result": v}),
        Err(e) => json!({"id": id, "ok": false, "error": e}),
    };
    result
}

/// Commands that read only (never write the op-log or files). Every other
/// command is a mutation and rejects a non-empty `overlay`: overlays are
/// reserved for future branching and `overlay = ''` is the only active one.
fn is_read_only(cmd: &str) -> bool {
    matches!(
        cmd,
        "ping" | "ingest" | "query" | "view" | "tables" | "views" | "table"
            | "sidebar" | "library" | "media_library" | "page" | "search" | "export_snapshot" | "workspace_stats" | "workspace_info" | "workspace_migrations" | "database_health"
    )
}

/// Workspace metadata commands are allowed even in a read-only workspace
/// (they don't mutate the workspace content).
fn is_workspace_command(cmd: &str) -> bool {
    matches!(cmd, "workspace_info" | "workspace_set_name" | "workspace_set_regional" | "workspace_set_mcp" | "workspace_set_mcp_writes" | "workspace_set_content" | "workspace_set_media" | "workspace_set_home" | "workspace_set_web" | "workspace_set_web_writes" | "workspace_check" | "workspace_stats" | "workspace_migrate" | "set_workspace_readonly" | "set_author" | "optimize_database" | "rebuild_search_index")
}

fn dispatch(conn: &mut Connection, sync_root: &Path, cmd: &str, args: &Value) -> Result<Value, String> {
    let merge_dry_run = cmd == "merge_extension" && args.get("dryRun").and_then(|v| v.as_bool()).unwrap_or(false);
    if !is_read_only(cmd) && !is_workspace_command(cmd) && !merge_dry_run && crate::workspace::is_readonly(sync_root) {
        return Err("workspace is read-only: edits are disabled".into());
    }
    if !is_read_only(cmd) && !merge_dry_run {
        if let Some(ov) = args.get("overlay").and_then(|v| v.as_str()) {
            if !ov.is_empty() {
                return Err("overlay not supported yet: only the default ('') overlay is writable".into());
            }
        }
    }
    let ai = args.get("exclude_private").and_then(|v| v.as_bool()).unwrap_or(false);
    let ai_set = if ai {
        let set = crate::privacy::PrivacySet::compute(conn, sync_root);
        crate::privacy::guard_ai_request(conn, cmd, args, &set)?;
        Some(set)
    } else {
        None
    };
    match cmd {
        "ping" => Ok(json!({"pong": true})),
        "ingest" => {
            let stats = db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            let docs = db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            let _ = crate::search::rebuild_search_index(conn, sync_root);
            Ok(json!({
                "applied": stats.applied, "skipped": stats.skipped, "quarantined": stats.quarantined,
                "docs_indexed": docs.indexed, "doc_conflicts": docs.conflicts,
            }))
        }
        "query" => {
            let sql = args.get("sql").and_then(|v| v.as_str()).ok_or("query requires args.sql")?;
            query_rows(conn, sql)
        }
        "view" => {
            let view_id = args.get("viewId").and_then(|v| v.as_str()).ok_or("view requires args.viewId")?;
            render_view(conn, view_id)
        }
        "tables" => {
            let mut stmt = conn
                .prepare("SELECT id, name, description, icon, icon_image, source_table_id FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY name")
                .map_err(|e| e.to_string())?;
            let base: Vec<Value> = stmt
                .query_map([], |r| {
                    Ok(json!({"id": r.get::<_, String>(0)?, "name": r.get::<_, Option<String>>(1)?, "description": r.get::<_, Option<String>>(2)?, "icon": r.get::<_, Option<String>>(3)?, "icon_image": r.get::<_, Option<String>>(4)?, "source_table_id": r.get::<_, Option<String>>(5)?}))
                })
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            // Each database carries its live column_defs so the renderer can
            // build relation/rollup pickers from one payload.
            let mut rows: Vec<Value> = Vec::with_capacity(base.len());
            for mut t in base {
                let tid = t["id"].as_str().unwrap_or("").to_string();
                let cols = table_column_defs(conn, &tid).unwrap_or_else(|_| json!([]));
                t["columns"] = cols;
                rows.push(t);
            }
            let mut out = json!({"tables": rows});
            let pset = ai_set.clone().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
            crate::privacy::annotate_elements(&mut out, "tables", &pset, ai);
            Ok(out)
        }
        "views" => {
            let table_filter = args.get("tableId").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
            let mut views = list_views(conn, table_filter)?;
            if ai {
                if let Some(set) = &ai_set {
                    views.retain(|v| {
                        let tid = v.get("table_id").and_then(|x| x.as_str()).unwrap_or("");
                        !set.table_private(tid)
                    });
                }
            }
            Ok(json!({"views": views}))
        }
        "table" => table::table_command(conn, sync_root, args, ai, ai_set.as_ref()),
        "eval_formula" => {
            // Preview/evaluate a formula expression for a row (or with no row:
            // after the live column props). Returns {value, display, type}.
            let table_id = args.get("tableId").and_then(|v| v.as_str()).unwrap_or("");
            let row_id = args.get("rowId").and_then(|v| v.as_str()).unwrap_or("");
            let expr = args.get("expr").and_then(|v| v.as_str()).ok_or("eval_formula requires args.expr")?;
            let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as f64).unwrap_or(0.0);
            let vars = args.get("vars").filter(|v| v.is_object()).map(crate::formula::vars_from_json);
            let val = if let Some(vars) = vars {
                if row_id.is_empty() || table_id.is_empty() {
                    let ctx = crate::formula::DbCtx { conn, now, cache: std::cell::RefCell::new(std::collections::HashMap::new()) };
                    let row = if table_id.is_empty() { None } else { Some(crate::formula::RowRef { id: String::new(), table_id: table_id.to_string(), title: String::new() }) };
                    crate::formula::eval_source_with_vars(expr, &ctx, row, &vars)?
                } else {
                    crate::formula::eval_for_row_with_vars(conn, table_id, row_id, expr, now, &vars)?
                }
            } else if row_id.is_empty() || table_id.is_empty() {
                // No row context: evaluate with the table's columns (props null)
                // via a synthetic row.
                let ctx = crate::formula::DbCtx { conn, now, cache: std::cell::RefCell::new(std::collections::HashMap::new()) };
                let row = if table_id.is_empty() { None } else { Some(crate::formula::RowRef { id: String::new(), table_id: table_id.to_string(), title: String::new() }) };
                crate::formula::eval_source(expr, &ctx, row)?
            } else {
                crate::formula::eval_for_row(conn, table_id, row_id, expr, now)?
            };
            Ok(json!({"value": val.to_json(), "display": val.to_text(), "type": val.type_name()}))
        }
        "add_column" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("add_column requires args.tableId")?;
            let key = args.get("key").and_then(|v| v.as_str()).ok_or("add_column requires args.key")?;
            let label = args.get("label").and_then(|v| v.as_str());
            let field_type = args.get("field_type").and_then(|v| v.as_str());
            crate::create::add_column(sync_root, conn, table_id, key, label, field_type, args.get("config"), args)
        }
        "update_column" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("update_column requires args.columnId")?;
            let label = args.get("label").and_then(|v| v.as_str());
            let field_type = args.get("field_type").and_then(|v| v.as_str());
            crate::create::update_column(sync_root, conn, column_id, label, field_type, args.get("config"), args)
        }
        "add_column_option" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("add_column_option requires args.columnId")?;
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("add_column_option requires args.name")?;
            let color = args.get("color").and_then(|v| v.as_str());
            crate::create::add_column_option(sync_root, conn, column_id, name, color)
        }
        "rename_column_option" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("rename_column_option requires args.columnId")?;
            let from = args.get("from").and_then(|v| v.as_str()).ok_or("rename_column_option requires args.from")?;
            let to = args.get("to").and_then(|v| v.as_str()).ok_or("rename_column_option requires args.to")?;
            crate::create::rename_column_option(sync_root, conn, column_id, from, to)
        }
        "delete_column_option" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("delete_column_option requires args.columnId")?;
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("delete_column_option requires args.name")?;
            crate::create::delete_column_option(sync_root, conn, column_id, name)
        }
        "set_column_option_color" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("set_column_option_color requires args.columnId")?;
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("set_column_option_color requires args.name")?;
            let color = args.get("color").and_then(|v| v.as_str()).ok_or("set_column_option_color requires args.color")?;
            crate::create::set_column_option_color(sync_root, conn, column_id, name, color)
        }
        "reorder_column_options" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("reorder_column_options requires args.columnId")?;
            let names = args.get("names").and_then(|v| v.as_array()).ok_or("reorder_column_options requires args.names")?;
            let names: Vec<String> = names.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect();
            crate::create::reorder_column_options(sync_root, conn, column_id, &names)
        }
        "reorder_columns" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("reorder_columns requires args.tableId")?;
            let ids = args.get("ids").and_then(|v| v.as_array()).ok_or("reorder_columns requires args.ids")?;
            let ids: Vec<String> = ids.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect();
            crate::create::reorder_columns(sync_root, conn, table_id, &ids)
        }
        "duplicate_column" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("duplicate_column requires args.columnId")?;
            // with_data (default true): also copy the values of every row; false
            // duplicates the property structure only (empty cells).
            let with_data = args.get("with_data").and_then(|v| v.as_bool()).unwrap_or(true);
            crate::create::duplicate_column(sync_root, conn, column_id, with_data)
        }
        "delete_column" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("delete_column requires args.columnId")?;
            crate::create::delete_column(sync_root, conn, column_id)
        }
        "move_row" => {
            let row_id = args.get("rowId").and_then(|v| v.as_str()).ok_or("move_row requires args.rowId")?;
            let index = args.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
            let table_id = args.get("tableId").and_then(|v| v.as_str());
            crate::create::move_row_in_table(sync_root, conn, row_id, index, table_id)
        }
        "add_row" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("add_row requires args.tableId")?;
            let template_id = match args.get("templateId") {
                None => None,
                Some(Value::Null) => Some(""),
                Some(v) => Some(v.as_str().unwrap_or("")),
            };
            crate::create::add_row(sync_root, conn, table_id, args.get("fields"), template_id)
        }
        "create_template" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("create_template requires args.tableId")?;
            let name = args.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let title = args.get("title").and_then(|v| v.as_str());
            let properties = args.get("properties").filter(|v| v.is_object());
            let default = args.get("default").and_then(|v| v.as_bool()).unwrap_or(false);
            crate::create::create_template(sync_root, conn, table_id, name, title, properties, default)
        }
        "update_template" => {
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("update_template requires args.id")?;
            let name = args.get("name").and_then(|v| v.as_str());
            let title: Option<Option<&str>> = match args.get("title") {
                None => None,
                Some(Value::Null) => Some(None),
                Some(Value::String(s)) => Some(Some(s.as_str())),
                Some(_) => return Err("update_template title must be a string or null".into()),
            };
            let properties: Option<Option<&Value>> = match args.get("properties") {
                None => None,
                Some(Value::Null) => Some(None),
                Some(v @ Value::Object(_)) => Some(Some(v)),
                Some(_) => return Err("update_template properties must be an object or null".into()),
            };
            let default = args.get("default").and_then(|v| v.as_bool());
            crate::create::update_template(sync_root, conn, id, name, title, properties, default)
        }
        "delete_template" => {
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("delete_template requires args.id")?;
            crate::create::delete_template(sync_root, conn, id)
        }
        "detach_row_page" => {
            let page_id = args.get("pageId").and_then(|v| v.as_str()).ok_or("detach_row_page requires args.pageId")?;
            let parent_id = args.get("parentId").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
            crate::create::detach_row_page(sync_root, conn, page_id, parent_id)
        }
        "delete_row" => {
            let row_id = args.get("rowId").and_then(|v| v.as_str()).ok_or("delete_row requires args.rowId")?;
            let table_id = args.get("tableId").and_then(|v| v.as_str());
            let confirm = args.get("confirm").and_then(|v| v.as_bool()).unwrap_or(false);
            crate::create::delete_row_in_table(sync_root, conn, row_id, table_id, confirm)
        }
        "set_row_property" => {
            let page_id = args.get("pageId").and_then(|v| v.as_str()).ok_or("set_row_property requires args.pageId")?;
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("set_row_property requires args.name")?;
            let value = args.get("value").cloned().unwrap_or(Value::Null);
            crate::create::set_row_property(sync_root, conn, page_id, name, &value)
        }
        "set_cell" => {
            let row_id = args.get("rowId").and_then(|v| v.as_str()).ok_or("set_cell requires args.rowId")?;
            let key = args.get("key").and_then(|v| v.as_str()).ok_or("set_cell requires args.key")?;
            let value = args.get("value").cloned().unwrap_or(Value::Null);
            let table_id = args.get("tableId").and_then(|v| v.as_str());
            crate::create::set_cell_in_table(sync_root, conn, row_id, key, &value, table_id)
        }
        "set_locked" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_locked requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_locked requires args.id")?;
            let locked = args.get("locked").and_then(|v| v.as_bool()).ok_or("set_locked requires args.locked")?;
            crate::create::set_locked(sync_root, conn, kind, id, locked)
        }
        "set_private" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_private requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_private requires args.id")?;
            let private = args.get("private").and_then(|v| v.as_bool()).ok_or("set_private requires args.private")?;
            crate::create::set_private(sync_root, conn, kind, id, private)
        }
        "export_snapshot" => {
            let dest = args.get("dest").and_then(|v| v.as_str()).ok_or("export_snapshot requires args.dest")?;
            crate::snapshot::export(conn, sync_root, &std::path::PathBuf::from(dest))
        }
        "compact" => {
            let min_segments = args.get("min_segments").and_then(|v| v.as_u64()).unwrap_or(50) as usize;
            let stats = crate::compact::compact(conn, sync_root, min_segments)?;
            Ok(json!({
                "compacted_nodes": stats.compacted_nodes,
                "removed_files": stats.removed_files,
                "created_files": stats.created_files,
            }))
        }
        "set_icon" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_icon requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_icon requires args.id")?;
            let icon = args.get("icon");
            let image_b64 = args.get("image_base64").and_then(|v| v.as_str());
            let image_path = args.get("image_path").and_then(|v| v.as_str());
            let filename = args.get("filename").and_then(|v| v.as_str());
            crate::create::set_icon(sync_root, conn, kind, id, icon, image_b64, filename, args.get("icon_color"), image_path)
        }
        "store_asset" => {
            let filename = args.get("filename").and_then(|v| v.as_str()).unwrap_or("file");
            let b64 = args.get("data_base64").and_then(|v| v.as_str()).ok_or("store_asset requires args.data_base64")?;
            use base64::Engine;
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| format!("bad base64: {e}"))?;
            let path = crate::create::store_asset(sync_root, &bytes, filename)?;
            Ok(json!({"path": path}))
        }
        "media_library" => crate::media::media_library(conn, sync_root),
        "delete_media" => {
            let path = args.get("path").and_then(|v| v.as_str()).ok_or("delete_media requires args.path")?;
            let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            crate::media::delete_media(conn, sync_root, path, force)
        }
        "clean_orphaned_assets" => {
            let grace = args.get("grace_secs").and_then(|v| v.as_u64()).unwrap_or(0);
            let removed = crate::create::clean_orphaned_assets(sync_root, conn, grace)?;
            Ok(json!({"removed": removed}))
        }
        "move_element" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("move_element requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("move_element requires args.id")?;
            let parent_id = args.get("parent_id").and_then(|v| v.as_str());
            let index = args.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
            crate::create::move_element(sync_root, conn, kind, id, parent_id, index)
        }
        "rename_element" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("rename_element requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("rename_element requires args.id")?;
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("");
            crate::create::rename_element(sync_root, conn, kind, id, title)
        }
        "delete_element" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("delete_element requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("delete_element requires args.id")?;
            let mode = args.get("mode").and_then(|v| v.as_str()).unwrap_or("cascade");
            crate::create::delete_element_mode(sync_root, conn, kind, id, mode)
        }
        "duplicate_element" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("duplicate_element requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("duplicate_element requires args.id")?;
            crate::create::duplicate_element(sync_root, conn, kind, id)
        }
        "search" => {
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
            let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(20) as usize;
            let results = crate::search::search_elements_filtered(sync_root, conn, query, limit, ai_set.as_ref())?;
            let mut out = json!({"results": results});
            if ai {
                if let Some(set) = &ai_set { crate::privacy::filter_search_results(&mut out, set); }
            }
            Ok(out)
        }
        "optimize_database" => crate::create::optimize_database(conn),
        "database_health" => crate::create::database_health(conn),
        "rebuild_search_index" => crate::create::rebuild_search_index(conn, sync_root),
        "set_cover" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_cover requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_cover requires args.id")?;
            let cover = args.get("cover").and_then(|v| v.as_str());
            let pos_given = args.get("pos").map(|v| !v.is_null()).unwrap_or(false);
            let pos = args.get("pos").and_then(|v| v.as_i64());
            crate::create::set_cover_with_pos(sync_root, conn, kind, id, cover, pos, pos_given)
        }
        "set_favorite" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_favorite requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_favorite requires args.id")?;
            let favorite = args.get("favorite").and_then(|v| v.as_bool()).unwrap_or(false);
            crate::create::set_favorite(sync_root, conn, kind, id, favorite)
        }
        "sidebar" => {
            let mut out = crate::create::sidebar(sync_root, conn)?;
            let pset = ai_set.clone().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
            crate::privacy::annotate_elements(&mut out, "elements", &pset, ai);
            Ok(out)
        }
        "library" => {
            let mut out = crate::create::library(conn, sync_root)?;
            let pset = ai_set.clone().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
            crate::privacy::annotate_elements(&mut out, "elements", &pset, ai);
            Ok(out)
        }
        "page" => {
            let doc_id = args.get("id").and_then(|v| v.as_str()).ok_or("page requires args.id")?;
            let pset = ai_set.clone().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
            if ai && pset.page_private(doc_id) {
                return Err(format!("page {doc_id} not found"));
            }
            let mut page = crate::create::read_page(sync_root, doc_id)?;
            // ADR-0010: a row page's properties are the database columns.
            if let Some((table_id, row_id)) = crate::create::page_row_link(conn, page["properties"].as_object().unwrap_or(&Map::new())) {
                let mut props = crate::create::row_properties(conn, &table_id, &row_id)?;
                if ai && !pset.is_empty() {
                    let mut pv = json!(props);
                    crate::privacy::scrub_page_row_properties(&mut pv, &pset);
                    props = pv.as_array().cloned().unwrap_or_default();
                }
                page["row"] = json!({"table_id": table_id, "row_id": row_id});
                page["row_properties"] = json!(props);
                page["page_layout"] = crate::create::table_page_layout(conn, &table_id);
            }
            // Template pages expose their template metadata and the database's
            // property rows populated with preset values, so the template page
            // can be edited inline like a row page.
            if let Some(table_id) = page["properties"].as_object().and_then(|p| p.get("template_for")).and_then(|v| v.as_str()).map(|s| s.to_string()) {
                let list = crate::create::list_templates(conn, &table_id)?;
                if let Some(meta) = list.into_iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(doc_id)) {
                    let preset = meta.get("properties").cloned().unwrap_or_else(|| json!({}));
                    page["template"] = json!({
                        "id": doc_id,
                        "table_id": table_id,
                        "name": meta.get("name").cloned().unwrap_or(Value::Null),
                        "title": meta.get("title").cloned().unwrap_or(Value::Null),
                        "default": meta.get("default").cloned().unwrap_or(json!(false)),
                        "properties": preset,
                    });
                    page["template_properties"] = json!(crate::create::template_properties(conn, &table_id, &preset)?);
                    page["page_layout"] = crate::create::table_page_layout(conn, &table_id);
                }
            }
            // Full ancestor chain for breadcrumbs (root-first), including
            // databases and row pages that are hidden from the sidebar.
            if ai && !pset.is_empty() {
                if let Some(blocks) = page.get_mut("blocks").and_then(|v| v.as_array_mut()) {
                    for b in blocks {
                        let ty = b.get("type").and_then(|v| v.as_str()).unwrap_or("");
                        if ty == "inlinedb" || ty == "inline_database" {
                            if let Some(o) = b.as_object_mut() {
                                o.insert("text".into(), json!("{\"redacted\":true}"));
                            }
                        }
                    }
                }
            }
            page["ancestors"] = json!(crate::create::ancestor_chain(sync_root, conn, "page", doc_id));
            page["private"] = json!(pset.page_private(doc_id));
            page["private_local"] = json!(pset.page_local(doc_id));
            Ok(page)
        }
        "save_page" => {
            let doc_id = args.get("id").and_then(|v| v.as_str()).ok_or("save_page requires args.id")?;
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let body = args.get("body").and_then(|v| v.as_str()).unwrap_or("");
            // Optimistic concurrency: when the caller supplies the hash it read,
            // reject stale saves with the current page instead of clobbering it.
            if let Some(base_hash) = args.get("base_hash").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                let current = crate::create::read_page(sync_root, doc_id)?;
                let current_hash = current.get("content_hash").and_then(|v| v.as_str()).unwrap_or("");
                if base_hash != current_hash {
                    return Ok(json!({
                        "conflict": true,
                        "error": "page changed since it was loaded",
                        "expected_hash": base_hash,
                        "current_hash": current_hash,
                        "current": current,
                    }));
                }
            }
            let saved = crate::create::save_page(sync_root, doc_id, title, body, args.get("properties"), args.get("blocks"))?;
            // ADR-0010: renaming a row page updates the row's title column.
            if let Some(props) = saved.get("properties").and_then(|v| v.as_object()) {
                let t = saved.get("title").and_then(|v| v.as_str()).unwrap_or("");
                if !t.is_empty() {
                    let _ = crate::create::sync_row_title_from_page(sync_root, conn, props, t);
                }
            }
            db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(saved)
        }
        "create" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("");
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let parent_id = args.get("parent_id").and_then(|v| v.as_str());
            let created = match kind {
                "page" => {
                    let props = args.get("properties").cloned().unwrap_or_else(|| json!({}));
                    crate::create::create_page(sync_root, title, &props, parent_id)?
                }
                "database" => crate::create::create_database(sync_root, title, parent_id)?,
                other => return Err(format!("unknown kind: {other}")),
            };
            Ok(json!({"id": created.id, "path": created.path}))
        }
        "create_extension" => {
            let source_table_id = args.get("sourceTableId").and_then(|v| v.as_str()).ok_or("create_extension requires args.sourceTableId")?;
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let created = crate::create::create_extension(sync_root, conn, source_table_id, title)?;
            Ok(json!({"id": created.id, "path": created.path}))
        }
        "merge_extension" => {
            let extension_id = args.get("extensionId").and_then(|v| v.as_str()).ok_or("merge_extension requires args.extensionId")?;
            let dry_run = args.get("dryRun").and_then(|v| v.as_bool()).unwrap_or(false);
            crate::create::merge_extension(sync_root, conn, extension_id, dry_run)
        }
        "upsert_view" => {
            let id = args.get("id").and_then(|v| v.as_str());
            let table_id = args.get("tableId").and_then(|v| v.as_str());
            let name = args.get("name").and_then(|v| v.as_str());
            let filter = args.get("filter").filter(|v| !v.is_null());
            // visible_columns/sort/group_by accept absent (keep), null (clear)
            // and values (set); preserve null so upsert_view can clear them.
            let visible_columns = args.get("visible_columns");
            let sort = args.get("sort");
            let group_by = args.get("group_by");
            let hidden_groups = args.get("hidden_groups");
            let hide_ungrouped = args.get("hide_ungrouped").and_then(|v| v.as_bool());
            let group_order = args.get("group_order");
            let icon = args.get("icon");
            let layout = args.get("layout").and_then(|v| v.as_str());
            let list_items = args.get("list_items");
            let hidden_columns = args.get("hidden_columns");
            let board = args.get("board");
            let calendar = args.get("calendar");
            let dashboard = args.get("dashboard");
            let timeline = args.get("timeline");
            let row_formatting = args.get("row_formatting");
            let summaries = args.get("summaries");
            let open_mode: Option<Option<&str>> = match args.get("open_mode") {
                None => None,
                Some(Value::Null) => Some(None),
                Some(Value::String(s)) => Some(Some(s.as_str())),
                Some(_) => return Err("open_mode must be a string or null".into()),
            };
            crate::create::upsert_view(sync_root, conn, id, table_id, name, filter, visible_columns, sort, group_by, hidden_groups, hide_ungrouped, group_order, icon, layout, list_items, hidden_columns, board, calendar, dashboard, timeline, row_formatting, summaries, open_mode)
        }
        "reorder_views" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("reorder_views requires args.tableId")?;
            let ids = args.get("ids").and_then(|v| v.as_array()).ok_or("reorder_views requires args.ids")?;
            let ids: Vec<String> = ids.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect();
            crate::create::reorder_views(sync_root, conn, table_id, &ids)
        }
        "delete_view" => {
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("delete_view requires args.id")?;
            crate::create::delete_view(sync_root, conn, id)
        }
        "set_view" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("set_view requires args.tableId")?;
            let view_id = args.get("viewId").and_then(|v| v.as_str());
            crate::create::set_view(sync_root, conn, table_id, view_id)
        }
        "set_view_options" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_view_options requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_view_options requires args.id")?;
            let density = args.get("density").and_then(|v| v.as_str());
            let font = args.get("font").and_then(|v| v.as_str());
            let toc = args.get("toc").and_then(|v| v.as_bool());
            // max_width: absent = no change; null = clear; number = set.
            let max_width: Option<Option<i64>> = args.get("max_width").map(|v| if v.is_null() { None } else { v.as_i64() });
            // row_limit: absent = no change; null = unlimited; positive int = limit.
            let row_limit: Option<Option<i64>> = args.get("row_limit").map(|v| if v.is_null() { None } else { v.as_i64() });
            if let Some(rl) = &row_limit {
                if let Some(n) = rl {
                    if *n <= 0 {
                        return Err(format!("invalid row_limit '{n}' (expected a positive integer or null)"));
                    }
                }
            }
            let view_tabs_position = args.get("view_tabs_position").and_then(|v| v.as_str());
            let view_tabs_visibility = args.get("view_tabs_visibility").and_then(|v| v.as_str());
            let hide_all_rows = args.get("hide_all_rows").and_then(|v| v.as_bool());
            let show_view_counts = args.get("show_view_counts").and_then(|v| v.as_bool());
            let layout = args.get("layout").and_then(|v| v.as_str());
            let list_items = args.get("list_items");
            let board = args.get("board");
            let calendar = args.get("calendar");
            let dashboard = args.get("dashboard");
            let timeline = args.get("timeline");
            let row_formatting = args.get("row_formatting");
            let summaries = args.get("summaries");
            let page_layout = args.get("page_layout");
            let open_mode: Option<Option<&str>> = match args.get("open_mode") {
                None => None,
                Some(Value::Null) => Some(None),
                Some(Value::String(s)) => Some(Some(s.as_str())),
                Some(_) => return Err("open_mode must be a string or null".into()),
            };
            crate::create::set_view_options(sync_root, conn, kind, id, density, font, toc, max_width, row_limit, view_tabs_position, view_tabs_visibility, hide_all_rows, show_view_counts, layout, list_items, board, calendar, dashboard, timeline, row_formatting, summaries, page_layout, open_mode)
        }
        "add_section" => {
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("add_section requires args.name")?;
            crate::workspace::add_section(sync_root, name)
        }
        "rename_section" => {
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("rename_section requires args.id")?;
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("rename_section requires args.name")?;
            crate::workspace::rename_section(sync_root, id, name)
        }
        "reorder_sections" => {
            let ids = args.get("ids").and_then(|v| v.as_array()).ok_or("reorder_sections requires args.ids")?;
            let ids: Vec<String> = ids.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect();
            let list = crate::workspace::reorder_sections(sync_root, &ids)?;
            Ok(json!({"sections": list}))
        }
        "delete_section" => {
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("delete_section requires args.id")?;
            crate::create::delete_section(sync_root, conn, id)
        }
        "set_element_section" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_element_section requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_element_section requires args.id")?;
            let section = args.get("section").and_then(|v| v.as_str());
            crate::create::set_element_section(sync_root, conn, kind, id, section)
        }
        "workspace_check" => {
            let root = args.get("root").and_then(|v| v.as_str()).map(|s| s.to_string()).unwrap_or_else(|| sync_root.to_string_lossy().to_string());
            let app_version = args.get("appVersion").and_then(|v| v.as_str()).unwrap_or("");
            let c = crate::workspace::check(std::path::Path::new(&root), app_version);
            Ok(serde_json::to_value(c).map_err(|e| e.to_string())?)
        }
        "workspace_touch_client" => {
            let app_version = args.get("appVersion").and_then(|v| v.as_str()).unwrap_or("");
            let m = crate::workspace::touch_client(sync_root, app_version)?;
            Ok(json!({"name": m.name, "readonly": m.readonly, "version": m.version, "last_client": m.last_client}))
        }
        "workspace_migrations" => {
            let current = crate::workspace::schema_version(sync_root);
            let all = crate::migrations::builtin_migrations();
            let latest = crate::migrations::latest_version(all);
            let pending: Vec<Value> = crate::migrations::pending(sync_root, all)
                .into_iter()
                .map(crate::migrations::describe)
                .collect();
            Ok(json!({"schema_version": current, "latest": latest, "newer": current > latest, "pending": pending}))
        }
        "workspace_migrate" => {
            let fresh = args.get("fresh").and_then(|v| v.as_bool()).unwrap_or(false);
            let dry_run = args.get("dry_run").and_then(|v| v.as_bool()).unwrap_or(false);
            if dry_run {
                // Dry runs work on a temporary copy, so they are safe even in a read-only workspace.
                let would = crate::migrations::dry_run(sync_root, crate::migrations::builtin_migrations())?;
                Ok(json!({"dry_run": true, "wouldApply": would, "schemaVersion": crate::workspace::schema_version(sync_root)}))
            } else {
                if crate::workspace::is_readonly(sync_root) {
                    return Err("workspace is read-only: edits are disabled".into());
                }
                if fresh {
                    let latest = crate::migrations::latest_version(crate::migrations::builtin_migrations());
                    crate::workspace::set_schema_version(sync_root, latest)?;
                    Ok(json!({"applied": [], "schemaVersion": latest}))
                } else {
                    let applied = crate::migrations::apply(sync_root, crate::migrations::builtin_migrations())?;
                    Ok(json!({"applied": applied, "schemaVersion": crate::workspace::schema_version(sync_root)}))
                }
            }
        }
        "workspace_stats" => {
            crate::workspace::stats(conn, sync_root).map_err(|e| e.to_string())
        }
        "workspace_info" => {
            let m = crate::workspace::meta(sync_root);
            Ok(json!({"root": sync_root.to_string_lossy(), "name": m.name, "readonly": m.readonly, "version": m.version,
                "last_client": m.last_client, "allow_mcp": m.allow_mcp, "allow_mcp_writes": m.allow_mcp_writes, "allow_web": crate::workspace::web_allowed(sync_root), "allow_web_writes": crate::workspace::web_writes_allowed(sync_root), "schema_version": m.schema_version, "icon": m.icon, "icon_color": m.icon_color, "icon_image": m.icon_image,
                "sections": crate::workspace::sections(sync_root), "regional": crate::workspace::regional(sync_root),
                "content": crate::workspace::content(sync_root), "media": crate::workspace::media_config(sync_root),
                "home": crate::workspace::home_config(sync_root)}))
        }
        "set_workspace_readonly" => {
            let readonly = args.get("readonly").and_then(|v| v.as_bool()).ok_or("set_workspace_readonly requires args.readonly")?;
            let m = crate::workspace::set_readonly(sync_root, readonly)?;
            Ok(json!({"name": m.name, "readonly": m.readonly}))
        }
        "workspace_set_regional" => {
            let regional = crate::workspace::set_regional(sync_root, args)?;
            Ok(json!({"regional": regional}))
        }
        "workspace_set_mcp" => {
            let allow = args.get("allow_mcp").and_then(|v| v.as_bool()).ok_or("workspace_set_mcp requires args.allow_mcp")?;
            let m = crate::workspace::set_mcp_allowed(sync_root, allow)?;
            Ok(json!({"allow_mcp": m.allow_mcp}))
        }
        "workspace_set_mcp_writes" => {
            let allow = args.get("allow_mcp_writes").and_then(|v| v.as_bool()).ok_or("workspace_set_mcp_writes requires args.allow_mcp_writes")?;
            let m = crate::workspace::set_mcp_writes_allowed(sync_root, allow)?;
            Ok(json!({"allow_mcp_writes": m.allow_mcp_writes}))
        }
        "workspace_set_content" => {
            let content = crate::workspace::set_content(sync_root, args)?;
            Ok(json!({"content": content}))
        }
        "workspace_set_media" => {
            let exclude = args.get("exclude_from_git").and_then(|v| v.as_bool()).ok_or("workspace_set_media requires args.exclude_from_git")?;
            let media = crate::workspace::set_media_git_excluded(sync_root, exclude)?;
            Ok(json!({"media": media}))
        }
        "workspace_set_home" => {
            let home = crate::workspace::set_home(sync_root, args)?;
            Ok(json!({"home": home}))
        }
        "workspace_set_web" => {
            let allow = args.get("allow_web").and_then(|v| v.as_bool()).ok_or("workspace_set_web requires args.allow_web")?;
            crate::workspace::set_web_allowed(sync_root, allow)
        }
        "workspace_set_web_writes" => {
            let allow = args.get("allow_web_writes").and_then(|v| v.as_bool()).ok_or("workspace_set_web_writes requires args.allow_web_writes")?;
            crate::workspace::set_web_writes_allowed(sync_root, allow)
        }
        "set_author" => {
            let name = args.get("name").and_then(|v| v.as_str()).unwrap_or("");
            crate::create::set_author(Some(name));
            Ok(json!({"author": name.trim()}))
        }
        "workspace_set_name" => {
            let name = args.get("name").and_then(|v| v.as_str()).ok_or("workspace_set_name requires args.name")?;
            crate::workspace::set_name(sync_root, name)?;
            let m = crate::workspace::meta(sync_root);
            Ok(json!({"name": m.name}))
        }
        _ => Err(format!("unknown cmd: {cmd}")),
    }
}
