//! NDJSON request/response protocol between shell and core.
//! The shell writes one JSON request per line to stdin; the core replies
//! with one JSON response line per request on stdout.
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
            | "sidebar" | "library" | "page" | "search" | "export_snapshot" | "workspace_stats" | "workspace_info"
    )
}

/// Workspace metadata commands are allowed even in a read-only workspace
/// (they don't mutate the workspace content).
fn is_workspace_command(cmd: &str) -> bool {
    matches!(cmd, "workspace_info" | "workspace_set_name" | "workspace_check" | "workspace_stats" | "set_workspace_readonly")
}

fn dispatch(conn: &mut Connection, sync_root: &Path, cmd: &str, args: &Value) -> Result<Value, String> {
    if !is_read_only(cmd) && !is_workspace_command(cmd) && crate::workspace::is_readonly(sync_root) {
        return Err("workspace is read-only: edits are disabled".into());
    }
    if !is_read_only(cmd) {
        if let Some(ov) = args.get("overlay").and_then(|v| v.as_str()) {
            if !ov.is_empty() {
                return Err("overlay not supported yet: only the default ('') overlay is writable".into());
            }
        }
    }
    match cmd {
        "ping" => Ok(json!({"pong": true})),
        "ingest" => {
            let stats = db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            let docs = db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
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
                .prepare("SELECT id, name, description, icon, icon_image FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY name")
                .map_err(|e| e.to_string())?;
            let base: Vec<Value> = stmt
                .query_map([], |r| {
                    Ok(json!({"id": r.get::<_, String>(0)?, "name": r.get::<_, Option<String>>(1)?, "description": r.get::<_, Option<String>>(2)?, "icon": r.get::<_, Option<String>>(3)?, "icon_image": r.get::<_, Option<String>>(4)?}))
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
            Ok(json!({"tables": rows}))
        }
        "views" => {
            let mut stmt = conn
                .prepare("SELECT id, name, layout FROM views WHERE deleted = 0 AND overlay = '' ORDER BY name")
                .map_err(|e| e.to_string())?;
            let rows: Vec<Value> = stmt
                .query_map([], |r| Ok(json!({"id": r.get::<_, String>(0)?, "name": r.get::<_, String>(1)?, "layout": r.get::<_, String>(2)?})))
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            Ok(json!({"views": rows}))
        }
        "table" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("table requires args.tableId")?;
            let row: Option<(Option<String>, Option<String>, Option<String>, Option<String>, Option<i64>, Option<String>)> = conn
                .query_row("SELECT name, icon, icon_image, cover, cover_pos, icon_color FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))
                .ok();
            let Some((name, icon, icon_image, cover, cover_pos, icon_color)) = row else {
                return Err(format!("table {table_id} not found"));
            };
            // Heal column-less databases (created before databases got a title
            // column): add the default required `title` column on read.
            let col_count: i64 = conn
                .query_row("SELECT COUNT(*) FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
                .unwrap_or(0);
            if col_count == 0 && !crate::workspace::is_readonly(sync_root) {
                let locked: i64 = conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).unwrap_or(0);
                if locked == 0 {
                    let _ = crate::create::add_column(sync_root, conn, table_id, "title", Some("Name"), Some("scalar"), None, &json!({}));
                }
            }
            // Backfill rows whose title is null/empty (legacy data): every row
            // must have a non-empty title (ADR-0010).
            let tlocked: i64 = conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).unwrap_or(0);
            if tlocked == 0 && !crate::workspace::is_readonly(sync_root) {
                if let Some(tkey) = crate::create::title_column_key(conn, table_id) {
                    let row_ids: Vec<String> = conn
                        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
                        .and_then(|mut st| {
                            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
                            Ok(it.filter_map(|r| r.ok()).collect())
                        })
                        .unwrap_or_default();
                    for rid in row_ids {
                        let cur: Option<String> = conn
                            .query_row(
                                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
                                rusqlite::params![rid, tkey],
                                |r| r.get::<_, Option<String>>(0),
                            )
                            .ok()
                            .flatten();
                        let empty = cur.and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v.as_str().map(|x| x.trim().is_empty())).unwrap_or(true);
                        if empty {
                            let title = crate::create::row_page_id(conn, &rid)
                                .and_then(|pid| crate::create::read_page(sync_root, &pid).ok())
                                .and_then(|p| p.get("title").and_then(|v| v.as_str()).map(|x| x.to_string()))
                                .filter(|t| !t.trim().is_empty())
                                .unwrap_or_else(|| "Untitled".to_string());
                            let _ = crate::create::set_cell(sync_root, conn, &rid, &tkey, &json!(title));
                        }
                    }
                }
            }
            // No explicit projection: execute_ast projects the row id first
            // (as "id") then every column key (labelled), so editing UI has
            // stable row ids; renderTable skips the `id` column in display.
            let ast = json!({"source": {"kind": "table", "table_id": table_id}});
            let result = execute_ast(conn, &ast, &[])?;
            let mut out = result.as_object().cloned().unwrap_or_default();
            out.insert("id".into(), json!(table_id));
            out.insert("name".into(), json!(name));
            out.insert("icon".into(), json!(icon));
            out.insert("icon_image".into(), json!(icon_image));
            out.insert("icon_color".into(), json!(icon_color));
            out.insert("cover".into(), json!(cover));
            out.insert("cover_pos".into(), json!(cover_pos));
            let locked: i64 = conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).unwrap_or(0);
            out.insert("locked".into(), json!(locked != 0));
            let section: Option<String> = conn.query_row("SELECT section FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).ok().flatten();
            out.insert("section".into(), json!(section));
            out.insert("view".into(), crate::create::table_view(conn, table_id));
            out.insert("column_defs".into(), table_column_defs(conn, table_id)?);
            out.insert("ancestors".into(), json!(crate::create::ancestor_chain(sync_root, conn, "database", table_id)));
            Ok(Value::Object(out))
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
            crate::create::duplicate_column(sync_root, conn, column_id)
        }
        "delete_column" => {
            let column_id = args.get("columnId").and_then(|v| v.as_str()).ok_or("delete_column requires args.columnId")?;
            crate::create::delete_column(sync_root, conn, column_id)
        }
        "move_row" => {
            let row_id = args.get("rowId").and_then(|v| v.as_str()).ok_or("move_row requires args.rowId")?;
            let index = args.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
            crate::create::move_row(sync_root, conn, row_id, index)
        }
        "add_row" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("add_row requires args.tableId")?;
            crate::create::add_row(sync_root, conn, table_id, args.get("fields"))
        }
        "delete_row" => {
            let row_id = args.get("rowId").and_then(|v| v.as_str()).ok_or("delete_row requires args.rowId")?;
            crate::create::delete_row(sync_root, conn, row_id)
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
            crate::create::set_cell(sync_root, conn, row_id, key, &value)
        }
        "set_locked" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_locked requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_locked requires args.id")?;
            let locked = args.get("locked").and_then(|v| v.as_bool()).ok_or("set_locked requires args.locked")?;
            crate::create::set_locked(sync_root, conn, kind, id, locked)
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
            let filename = args.get("filename").and_then(|v| v.as_str());
            crate::create::set_icon(sync_root, conn, kind, id, icon, image_b64, filename, args.get("icon_color"))
        }
        "store_asset" => {
            let filename = args.get("filename").and_then(|v| v.as_str()).unwrap_or("file");
            let b64 = args.get("data_base64").and_then(|v| v.as_str()).ok_or("store_asset requires args.data_base64")?;
            use base64::Engine;
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| format!("bad base64: {e}"))?;
            let path = crate::create::store_asset(sync_root, &bytes, filename)?;
            Ok(json!({"path": path}))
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
            let results = crate::create::search_elements(sync_root, conn, query, limit)?;
            Ok(json!({"results": results}))
        }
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
        "sidebar" => crate::create::sidebar(conn),
        "library" => crate::create::library(conn, sync_root),
        "page" => {
            let doc_id = args.get("id").and_then(|v| v.as_str()).ok_or("page requires args.id")?;
            let mut page = crate::create::read_page(sync_root, doc_id)?;
            // ADR-0010: a row page's properties are the database columns.
            if let Some((table_id, row_id)) = crate::create::page_row_link(conn, page["properties"].as_object().unwrap_or(&Map::new())) {
                let props = crate::create::row_properties(conn, &table_id, &row_id)?;
                page["row"] = json!({"table_id": table_id, "row_id": row_id});
                page["row_properties"] = json!(props);
            }
            // Full ancestor chain for breadcrumbs (root-first), including
            // databases and row pages that are hidden from the sidebar.
            page["ancestors"] = json!(crate::create::ancestor_chain(sync_root, conn, "page", doc_id));
            Ok(page)
        }
        "save_page" => {
            let doc_id = args.get("id").and_then(|v| v.as_str()).ok_or("save_page requires args.id")?;
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let body = args.get("body").and_then(|v| v.as_str()).unwrap_or("");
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
        "set_view_options" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).ok_or("set_view_options requires args.kind")?;
            let id = args.get("id").and_then(|v| v.as_str()).ok_or("set_view_options requires args.id")?;
            let density = args.get("density").and_then(|v| v.as_str());
            let font = args.get("font").and_then(|v| v.as_str());
            let toc = args.get("toc").and_then(|v| v.as_bool());
            // max_width: absent = no change; null = clear; number = set.
            let max_width: Option<Option<i64>> = args.get("max_width").map(|v| if v.is_null() { None } else { v.as_i64() });
            crate::create::set_view_options(sync_root, conn, kind, id, density, font, toc, max_width)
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
        "workspace_stats" => {
            crate::workspace::stats(conn, sync_root).map_err(|e| e.to_string())
        }
        "workspace_info" => {
            let m = crate::workspace::meta(sync_root);
            Ok(json!({"root": sync_root.to_string_lossy(), "name": m.name, "readonly": m.readonly, "version": m.version,
                "last_client": m.last_client, "icon": m.icon, "icon_color": m.icon_color, "icon_image": m.icon_image,
                "sections": crate::workspace::sections(sync_root)}))
        }
        "set_workspace_readonly" => {
            let readonly = args.get("readonly").and_then(|v| v.as_bool()).ok_or("set_workspace_readonly requires args.readonly")?;
            let m = crate::workspace::set_readonly(sync_root, readonly)?;
            Ok(json!({"name": m.name, "readonly": m.readonly}))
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

/// Column definitions of a table for editing UI (id/key/label/type/config).
fn table_column_defs(conn: &Connection, table_id: &str) -> Result<Value, String> {
    let mut stmt = conn
        .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json, sort_order FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let defs: Vec<Value> = stmt
        .query_map(rusqlite::params![table_id], |r| {
            let id: String = r.get(0)?;
            let key: String = r.get(1)?;
            let label: String = r.get(2)?;
            let ftype: String = r.get(3)?;
            let cfg: Option<String> = r.get(4)?;
            Ok(json!({
                "id": id, "key": key, "label": label, "field_type": ftype,
                "config": cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()),
                "sort_order": r.get::<_, Option<i64>>(5)?,
            }))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(Value::Array(defs))
}

fn query_rows(conn: &Connection, sql: &str) -> Result<Value, String> {
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let col_names: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
    let rows: Vec<Value> = stmt
        .query_map([], |row| {
            let mut obj = Map::new();
            for (i, name) in col_names.iter().enumerate() {
                let v = row.get_ref(i).map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
                let jv = match v {
                    rusqlite::types::ValueRef::Null => Value::Null,
                    rusqlite::types::ValueRef::Integer(n) => json!(n),
                    rusqlite::types::ValueRef::Real(f) => json!(f),
                    rusqlite::types::ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).to_string()),
                    rusqlite::types::ValueRef::Blob(_) => Value::String("<blob>".into()),
                };
                obj.insert(name.clone(), jv);
            }
            Ok(Value::Object(obj))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(json!({"columns": col_names, "rows": rows}))
}

/// Materialize one view: resolve its QueryDef, assemble rows over active
/// overlays, and return display-ready columns + rows. AST and SQL paths are
/// supported; SQL takes precedence when non-empty.
fn render_view(conn: &Connection, view_id: &str) -> Result<Value, String> {
    let (name, layout, query_json, visible_json, active_json): (String, String, String, Option<String>, Option<String>) = conn
        .query_row(
            "SELECT name, layout, query_json, visible_columns_json, active_overlays_json FROM views WHERE id = ?1 AND deleted = 0",
            rusqlite::params![view_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .map_err(|e| format!("view {view_id}: {e}"))?;
    let query: Value = serde_json::from_str(&query_json).map_err(|e| e.to_string())?;
    let active_overlays: Vec<String> = active_json
        .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
        .unwrap_or_default()
        .into_iter()
        .map(|s| s.to_string())
        .collect();

    let result = if let Some(sql) = query.get("sql").and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()) {
        query_rows(conn, sql)?
    } else if let Some(ast) = query.get("ast") {
        execute_ast(conn, ast, &active_overlays)?
    } else {
        return Err(format!("view {view_id} has no query"));
    };

    // visible_columns optionally projects/renames; if absent, show all columns.
    let visible: Option<Vec<String>> = visible_json.and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok());
    let result = match visible {
        Some(vc) if !vc.is_empty() => project_columns(&result, &vc),
        _ => result,
    };

    Ok(json!({
        "id": view_id, "name": name, "layout": layout, "active_overlays": active_overlays,
        "columns": result.get("columns").cloned().unwrap_or(json!([])),
        "rows": result.get("rows").cloned().unwrap_or(json!([])),
    }))
}

fn project_columns(result: &Value, visible: &[String]) -> Value {
    let rows = result.get("rows").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let projected: Vec<Value> = rows
        .iter()
        .map(|row| {
            let mut obj = Map::new();
            for key in visible {
                obj.insert(key.clone(), row.get(key).cloned().unwrap_or(Value::Null));
            }
            Value::Object(obj)
        })
        .collect();
    json!({"columns": visible, "rows": projected})
}

/// Minimal AST executor for a single-table source: filter → sort → select.
/// (Join/group_by/aggregates come next; SQL is the escape hatch meanwhile.)
fn execute_ast(conn: &Connection, ast: &Value, _active_overlays: &[String]) -> Result<Value, String> {
    let source = ast.get("source").ok_or("ast requires source")?;
    let kind = source.get("kind").and_then(|v| v.as_str()).unwrap_or("table");
    let (table, table_id) = match kind {
        "table" => ("rows", source.get("table_id").and_then(|v| v.as_str()).ok_or("source.table_id")?),
        "doc_ref" => ("doc_ref", ""),
        other => return Err(format!("source kind not yet supported: {other}")),
    };

    // Columns available: from the columns table for a table source.
    let mut col_defs: Vec<(String, String)> = Vec::new();
    let mut stmt = conn
        .prepare("SELECT id, key FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let ids: Vec<String> = stmt
        .query_map(rusqlite::params![table_id], |r| r.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    for col_id in ids {
        let key: String = conn
            .query_row("SELECT key FROM columns WHERE id = ?1", rusqlite::params![col_id], |r| r.get(0))
            .unwrap_or_default();
        let label: String = conn
            .query_row("SELECT COALESCE(label, key) FROM columns WHERE id = ?1", rusqlite::params![col_id], |r| r.get(0))
            .unwrap_or_else(|_| key.clone());
        col_defs.push((key, label));
    }

    // For table sources, assemble rows in Rust from the normalized tables.
    if table == "rows" {
        // Rows in custom row order (`position` row-field, then insertion order).
        let row_ids: Vec<String> = crate::create::ordered_row_ids(conn, table_id);
        let mut out_rows: Vec<Value> = Vec::new();
        for row_id in row_ids {
            let mut obj = Map::new();
            obj.insert("id".into(), json!(row_id));
            // ADR-0010: every row references a page (row field `page`, hidden from columns).
            if let Some(pid) = crate::create::row_page_id(conn, &row_id) {
                obj.insert("page".into(), json!(pid));
                // The row page's icon (frontmatter, via the doc_ref index) so
                // the table can show it next to the title.
                let props: Option<String> = conn
                    .query_row("SELECT properties_json FROM doc_ref WHERE id = ?1 AND active = 1", rusqlite::params![pid], |r| r.get(0))
                    .ok()
                    .flatten();
                let pv: Value = props.as_deref().and_then(|t| serde_json::from_str(t).ok()).unwrap_or(Value::Null);
                obj.insert("page_icon".into(), pv.get("icon").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert("page_icon_image".into(), pv.get("icon_image").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert("page_icon_color".into(), pv.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
            } else {
                obj.insert("page".into(), Value::Null);
            }
            for (key, _label) in &col_defs {
                let scalar: Option<(Option<String>, i64)> = conn
                    .query_row(
                        "SELECT value_json, deleted FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = ''",
                        rusqlite::params![row_id, key],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .ok();
                if let Some((v, deleted)) = scalar {
                    if deleted == 0 {
                        if let Some(t) = v {
                            obj.insert(key.clone(), serde_json::from_str(&t).unwrap_or(Value::Null));
                        }
                    }
                    continue;
                }
                let mut sset = conn
                    .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
                    .map_err(|e| e.to_string())?;
                let vals: Vec<String> = sset
                    .query_map(rusqlite::params![row_id, key], |r| r.get(0))
                    .map_err(|e| e.to_string())?
                    .filter_map(|r| r.ok())
                    .collect();
                if !vals.is_empty() {
                    // Relation fields show the target's title/cell (or the raw
                    // id for a dangling target) rather than internal ids.
                    let ftype = col_defs.iter().find(|(k, _)| k == key).map(|_| {
                        conn.query_row(
                            "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = '' AND deleted = 0 ORDER BY rowid LIMIT 1",
                            rusqlite::params![table_id, key],
                            |r| r.get::<_, String>(0),
                        )
                        .unwrap_or_default()
                    }).unwrap_or_default();
                    if ftype == "edge_ref" {
                        let resolved: Vec<String> = vals
                            .iter()
                            .map(|id| crate::db::resolve_ref_title(conn, id, "").unwrap_or_else(|| id.clone()))
                            .collect();
                        // The UI picks targets by id, so keep the member ids
                        // alongside the display titles: {id, title} per member,
                        // displayed as titles in columns.
                        obj.insert(key.clone(), json!(resolved));
                    } else {
                        obj.insert(key.clone(), json!(vals));
                    }
                    continue;
                }
                // Rollup columns read their computed value from the read model
                // (only while the column is still a rollup — a stale
                // row_field_rollup row must not resurface on a column whose
                // type/config changed away from rollup).
                let is_rollup_col: bool = conn
                    .query_row(
                        "SELECT 1 FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' AND (field_type = 'rollup' OR config_json LIKE '%\"rollup\"%') ORDER BY rowid LIMIT 1",
                        rusqlite::params![table_id, key],
                        |_| Ok(()),
                    )
                    .is_ok();
                if is_rollup_col {
                    if let Ok(Some(vj)) = conn.query_row(
                        "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                        rusqlite::params![row_id, key],
                        |r| r.get::<_, Option<String>>(0),
                    ) {
                        obj.insert(key.clone(), serde_json::from_str(&vj).unwrap_or(Value::Null));
                    }
                }
            }
            out_rows.push(Value::Object(obj));
        }
        // Apply AST filters/sort/select.
        if let Some(filters) = ast.get("filters").and_then(|v| v.as_array()) {
            out_rows.retain(|row| filters.iter().all(|f| match_filter(row, f)));
        }
        if let Some(sort) = ast.get("sort").and_then(|v| v.as_array()) {
            sort_rows(&mut out_rows, sort);
        }
        let label_of = |key: &str| -> String {
            col_defs.iter().find(|(k, _)| k == key).map(|(_, l)| l.clone()).unwrap_or_else(|| key.to_string())
        };
        // Explicit `select` lists project exactly those keys. With no
        // `select`, every column key is projected and the row id is carried
        // alongside as the `id` key (outside `columns`) so the editing UI can
        // address rows without mixing the id into the visible columns.
        let explicit_select = ast.get("select").and_then(|v| v.as_array()).is_some();
        let select: Vec<String> = match ast.get("select").and_then(|v| v.as_array()) {
            Some(s) => s.iter().filter_map(|v| v.as_str().map(|x| x.to_string())).collect(),
            None => col_defs.iter().map(|(k, _)| k.clone()).collect(),
        };
        let labels: Vec<String> = select.iter().map(|k| label_of(k)).collect();
        let rows: Vec<Value> = out_rows
            .into_iter()
            .map(|row| {
                let mut o = Map::new();
                if !explicit_select {
                    o.insert("id".into(), row.get("id").cloned().unwrap_or(Value::Null));
                    o.insert("page".into(), row.get("page").cloned().unwrap_or(Value::Null));
                    o.insert("page_icon".into(), row.get("page_icon").cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_image".into(), row.get("page_icon_image").cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_color".into(), row.get("page_icon_color").cloned().unwrap_or(Value::Null));
                }
                for (i, key) in select.iter().enumerate() {
                    o.insert(labels[i].clone(), row.get(key).cloned().unwrap_or(Value::Null));
                }
                Value::Object(o)
            })
            .collect();
        return Ok(json!({"columns": labels, "rows": rows}));
    }

    // doc_ref source: simple SQL over the shadow table.
    query_rows(conn, "SELECT id, title, summary, tags_json FROM doc_ref WHERE active = 1 ORDER BY title")
}

fn match_filter(row: &Value, f: &Value) -> bool {
    let Some(field) = f.get("field").and_then(|v| v.as_str()) else { return true };
    let op = f.get("op").and_then(|v| v.as_str()).unwrap_or("=");
    let cur = row.get(field).cloned().unwrap_or(Value::Null);
    let target = f.get("value").cloned().unwrap_or(Value::Null);
    match op {
        "=" => cur == target,
        "!=" => cur != target,
        "is_null" => cur.is_null(),
        "not_null" => !cur.is_null(),
        "contains" => match cur {
            Value::Array(a) => a.iter().any(|x| x == &target),
            Value::String(s) => target.as_str().map(|t| s.contains(t)).unwrap_or(false),
            _ => false,
        },
        "in" => match target {
            Value::Array(a) => a.iter().any(|x| x == &cur),
            _ => false,
        },
        "not_in" => match target {
            Value::Array(a) => !a.iter().any(|x| x == &cur),
            _ => true,
        },
        _ => true,
    }
}

fn sort_rows(rows: &mut [Value], sort: &[Value]) {
    rows.sort_by(|a, b| {
        for s in sort {
            let Some(field) = s.get("field").and_then(|v| v.as_str()) else { continue };
            let _ = field;
            let av = a.get(field).cloned().unwrap_or(Value::Null);
            let bv = b.get(field).cloned().unwrap_or(Value::Null);
            let ord = compare_values(&av, &bv);
            let ord = if s.get("direction").and_then(|v| v.as_str()) == Some("desc") { ord.reverse() } else { ord };
            if ord != std::cmp::Ordering::Equal {
                return ord;
            }
        }
        std::cmp::Ordering::Equal
    });
}

fn compare_values(a: &Value, b: &Value) -> std::cmp::Ordering {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64().partial_cmp(&y.as_f64()).unwrap_or(std::cmp::Ordering::Equal),
        (Value::String(x), Value::String(y)) => x.cmp(y),
        (Value::Bool(x), Value::Bool(y)) => x.cmp(y),
        (Value::Null, Value::Null) => std::cmp::Ordering::Equal,
        (Value::Null, _) => std::cmp::Ordering::Greater,
        (_, Value::Null) => std::cmp::Ordering::Less,
        _ => a.to_string().cmp(&b.to_string()),
    }
}
