//! NDJSON request/response protocol between shell and core.
//! The shell writes one JSON request per line to stdin; the core replies
//! with one JSON response line per request on stdout.
use crate::db;
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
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
    matches!(cmd, "workspace_info" | "workspace_set_name" | "workspace_set_regional" | "workspace_set_mcp" | "workspace_set_mcp_writes" | "workspace_set_content" | "workspace_set_media" | "workspace_set_home" | "workspace_check" | "workspace_stats" | "workspace_migrate" | "set_workspace_readonly" | "set_author" | "optimize_database" | "rebuild_search_index")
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
        "table" => {
            let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("table requires args.tableId")?;
            let pset = ai_set.clone().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
            if ai && pset.table_private(table_id) {
                return Err(format!("table {table_id} not found"));
            }
            let row: Option<(Option<String>, Option<String>, Option<String>, Option<String>, Option<i64>, Option<String>)> = conn
                .query_row("SELECT name, icon, icon_image, cover, cover_pos, icon_color FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))
                .ok();
            let Some((name, icon, icon_image, cover, cover_pos, icon_color)) = row else {
                return Err(format!("table {table_id} not found"));
            };
            let source_table_id = crate::db::table_source_id(conn, table_id);
            let row_table_id = source_table_id.clone().unwrap_or_else(|| table_id.to_string());
            // Heal databases missing their required title column (legacy tables
            // or a title column deleted by an older client): restore it from its
            // tombstone/default so the table title and page title stay linked.
            // For an extension this redirects to the source table.
            if !crate::workspace::is_readonly(sync_root) {
                let _ = crate::create::ensure_title_column(sync_root, conn, table_id);
            }
            // Reconcile every row's title cell with its page file title (the
            // page title is the source of truth). Batched: load title/page cells
            // and page titles up front, and only repair actual mismatches.
            let tlocked: i64 = conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).unwrap_or(0);
            let source_locked = source_table_id.as_deref().map(|s| crate::create::table_is_locked(conn, s)).unwrap_or(false);
            if tlocked == 0 && !source_locked && !crate::workspace::is_readonly(sync_root) {
                if let Some(tkey) = crate::create::title_column_key(conn, table_id) {
                    let rows_meta: Vec<(String, Option<String>, Option<String>)> = conn
                        .prepare(
                            "SELECT r.id, s.value_json, p.value_json
                             FROM rows r
                             LEFT JOIN row_field_scalar s ON s.row_id = r.id AND s.overlay = r.overlay AND s.field_key = ?2 AND s.deleted = 0
                             LEFT JOIN row_field_scalar p ON p.row_id = r.id AND p.overlay = r.overlay AND p.field_key = 'page' AND p.deleted = 0
                             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = ''",
                        )
                        .and_then(|mut st| {
                            let it = st.query_map(rusqlite::params![row_table_id, tkey], |r| {
                                Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, Option<String>>(2)?))
                            })?;
                            Ok(it.filter_map(|r| r.ok()).collect())
                        })
                        .unwrap_or_default();
                    let mut page_ids: Vec<String> = Vec::new();
                    let mut parsed_rows: Vec<(String, Option<String>, Option<String>)> = Vec::with_capacity(rows_meta.len());
                    for (rid, cur_raw, page_raw) in rows_meta {
                        let cur = cur_raw
                            .as_deref()
                            .and_then(|t| serde_json::from_str::<Value>(t).ok())
                            .and_then(|v| v.as_str().map(|x| x.to_string()))
                            .filter(|t| !t.trim().is_empty());
                        let page_id = page_raw
                            .as_deref()
                            .and_then(|t| serde_json::from_str::<Value>(t).ok())
                            .and_then(|v| v.as_str().map(|x| x.to_string()));
                        if let Some(pid) = &page_id {
                            page_ids.push(pid.clone());
                        }
                        parsed_rows.push((rid, cur, page_id));
                    }
                    let mut page_titles: HashMap<String, (bool, Option<String>)> = HashMap::new();
                    for chunk in page_ids.chunks(400) {
                        let ph = vec!["?"; chunk.len()].join(",");
                        let sql = format!("SELECT id, title FROM doc_ref WHERE active = 1 AND id IN ({ph})");
                        if let Ok(mut stmt) = conn.prepare(&sql) {
                            if let Ok(rows) = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
                                Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
                            }) {
                                for (pid, title) in rows.flatten() {
                                    let ttl = title.filter(|t| !t.trim().is_empty());
                                    page_titles.insert(pid, (true, ttl));
                                }
                            }
                        }
                    }
                    for (rid, cur, page_id) in parsed_rows {
                        let (page_exists, page_ttl) = page_id
                            .as_ref()
                            .and_then(|pid| page_titles.get(pid))
                            .cloned()
                            .unwrap_or((false, None));
                        let page_title = page_ttl.filter(|t| !t.trim().is_empty());
                        if let Some(ptitle) = page_title {
                            // Page file title is the source of truth: repair a stale/empty cell.
                            if cur.as_deref() != Some(ptitle.as_str()) {
                                let _ = crate::create::set_cell(sync_root, conn, &rid, &tkey, &json!(ptitle));
                            }
                        } else if let Some(ctitle) = cur {
                            // Page exists but its title is empty: repair the page file.
                            // If the page was deleted, keep the link lazy until a write
                            // recreates it (existing row-without-page behaviour).
                            if page_exists {
                                let _ = crate::create::set_cell(sync_root, conn, &rid, &tkey, &json!(ctitle));
                            }
                        } else {
                            // Legacy row with no title anywhere: default both to Untitled.
                            let _ = crate::create::set_cell(sync_root, conn, &rid, &tkey, &json!("Untitled"));
                        }
                    }
                }
            }
            // Saved views of this database, the persisted active one, and the
            // view/filter this response applies (ADR-0017). The renderer asks
            // for raw: true and filters locally; API callers get the active
            // view applied unless they pass viewId/filter themselves.
            let views = list_views(conn, Some(table_id))?;
            let active_view_id = crate::create::active_view_id(conn, table_id);
            let raw = args.get("raw").and_then(|v| v.as_bool()).unwrap_or(false);
            let has_view_arg = args.as_object().map(|o| o.contains_key("viewId")).unwrap_or(false);
            let requested_view = args.get("viewId").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
            let mut selected_view: Option<Value> = None;
            if !raw {
                if let Some(vid) = requested_view {
                    let v = views.iter().find(|v| v["id"] == vid).cloned();
                    match v {
                        Some(v) => selected_view = Some(v),
                        None => {
                            let exists_other: bool = conn
                                .query_row("SELECT table_id FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| r.get::<_, Option<String>>(0))
                                .ok()
                                .flatten()
                                .map(|o| o != table_id)
                                .unwrap_or(false);
                            if exists_other {
                                return Err(format!("view {vid} does not belong to table {table_id}"));
                            }
                            return Err(format!("view {vid} not found"));
                        }
                    }
                } else if !has_view_arg {
                    // No viewId argument: apply the persisted active view.
                    // An explicit `viewId: null`/"" asks for All rows for this
                    // call (used by read-only/locked session view switching).
                    if let Some(aid) = active_view_id.as_deref() {
                        selected_view = views.iter().find(|v| v["id"] == aid).cloned();
                    }
                }
            }
            // No explicit projection: execute_ast projects the row id first
            // (as "id") then every column key (labelled), so editing UI has
            // stable row ids; renderTable skips the `id` column in display.
            let mut ast = json!({"source": {"kind": "table", "table_id": table_id}});
            if let Some(v) = &selected_view {
                if let Some(filter) = v.get("filter").filter(|f| !crate::filters::is_empty_group(f)) {
                    ast["filter"] = filter.clone();
                }
                if let Some(cols) = v.get("visible_columns").and_then(|c| c.as_array()).filter(|c| !c.is_empty()) {
                    // The projection must also carry columns needed by the
                    // active layout's card/list config even when hidden in
                    // the table grid (e.g. a board card property).
                    let mut projection = cols.clone();
                    let mut add_key = |key: &str| {
                        if !key.is_empty() && !projection.iter().any(|x| x.as_str() == Some(key)) {
                            projection.push(json!(key));
                        }
                    };
                    if let Some(items) = v.get("list_items").and_then(|x| x.as_array()) {
                        for it in items {
                            if it.get("kind").and_then(|k| k.as_str()) == Some("column") {
                                if let Some(key) = it.get("key").and_then(|k| k.as_str()) { add_key(key); }
                            }
                        }
                    }
                    if let Some(key) = v.pointer("/board/by").and_then(|x| x.as_str()) {
                        add_key(key);
                    }
                    if let Some(props) = v.pointer("/board/properties").and_then(|x| x.as_array()) {
                        for key in props {
                            if let Some(key) = key.as_str() { add_key(key); }
                        }
                    }
                    if let Some(dates) = v.pointer("/calendar/dates").and_then(|x| x.as_array()) {
                        for key in dates {
                            if let Some(key) = key.as_str() { add_key(key); }
                        }
                    }
                    if let Some(props) = v.pointer("/calendar/properties").and_then(|x| x.as_array()) {
                        for key in props {
                            if let Some(key) = key.as_str() { add_key(key); }
                        }
                    }
                    if let Some(dash) = v.get("dashboard").filter(|d| d.is_object()) {
                        let mut keys = Vec::new();
                        collect_dashboard_field_keys(dash, &mut keys);
                        for key in keys { add_key(&key); }
                    }
                    if let Some(tl) = v.get("timeline").filter(|t| t.is_object()) {
                        let mut keys = Vec::new();
                        collect_timeline_field_keys(tl, &mut keys);
                        for key in keys { add_key(&key); }
                        if v.get("layout").and_then(|l| l.as_str()) == Some("timeline") {
                            if let Some(field) = v.pointer("/group_by/field").and_then(|f| f.as_str()) {
                                add_key(field);
                            }
                        }
                    }
                    if let Some(rf) = v.get("row_formatting").filter(|r| r.is_object()) {
                        let mut keys = Vec::new();
                        collect_row_formatting_field_keys(rf, &mut keys);
                        for key in keys { add_key(&key); }
                    }
                    // The renderer re-applies the view/temp filter, sort and
                    // group locally on label-keyed rows; carry those columns
                    // even if hidden from the visible column set.
                    if let Some(filter) = v.get("filter").filter(|f| f.is_object()) {
                        let mut keys = Vec::new();
                        collect_filter_field_keys(filter, &mut keys);
                        for key in keys { add_key(&key); }
                    }
                    if let Some(sort) = v.get("sort").and_then(|s| s.as_array()) {
                        for s in sort {
                            if let Some(key) = s.get("field").and_then(|f| f.as_str()) { add_key(key); }
                        }
                    }
                    if let Some(field) = v.pointer("/group_by/field").and_then(|f| f.as_str()) {
                        add_key(field);
                    }
                    // Calendar with no explicit dates and timeline with no
                    // explicit start both default to the table's date fields;
                    // carry all of them so hidden date columns still render.
                    let layout = v.get("layout").and_then(|l| l.as_str()).unwrap_or("");
                    let calendar_all_dates = layout == "calendar"
                        && !v.pointer("/calendar/dates").and_then(|d| d.as_array()).map(|a| !a.is_empty()).unwrap_or(false);
                    let timeline_default_start = layout == "timeline"
                        && v.pointer("/timeline/start").and_then(|s| s.as_str()).map(|s| s.trim().is_empty()).unwrap_or(true);
                    if calendar_all_dates || timeline_default_start {
                        let mut keys = Vec::new();
                        collect_date_column_keys(conn, table_id, &mut keys);
                        for key in keys { add_key(&key); }
                    }
                    if let Some(tkey) = crate::create::title_column_key(conn, table_id) {
                        add_key(&tkey);
                    }
                    ast["select"] = Value::Array(projection);
                }
                if let Some(sort) = v.get("sort").filter(|s| s.is_array()) {
                    ast["sort"] = sort.clone();
                }
                if let Some(g) = v.get("group_by").filter(|g| g.is_object()) {
                    ast["group_by"] = g.clone();
                }
            }
            if let Some(filter) = args.get("filter").filter(|f| f.is_object()) {
                ast["filter"] = filter.clone();
            }
            if let Some(sort) = args.get("sort").filter(|s| s.is_array()) {
                ast["sort"] = sort.clone();
            }
            let group_by_arg = args.get("group_by").filter(|g| g.is_object());
            if let Some(g) = group_by_arg {
                ast["group_by"] = g.clone();
            }
            let result = execute_ast(conn, &ast, &[])?;
            let mut out = result.as_object().cloned().unwrap_or_default();
            let defs_for_privacy = table_column_defs(conn, table_id)?;
            if ai {
                crate::privacy::filter_table_result(conn, table_id, &mut out, &defs_for_privacy, &pset);
            } else if let Some(rows) = out.get_mut("rows").and_then(|r| r.as_array_mut()) {
                crate::privacy::annotate_table_rows(rows, &pset.pages, &pset.rows);
            }
            // ---- Paging (ADR-0017 §8): limit/offset apply to the displayed
            // set (after the view's filter + sort + group by), in display order.
            let db_limit = crate::create::table_row_limit(conn, table_id);
            let arg_limit: Option<i64> = match args.get("limit") {
                Some(v) if !v.is_null() => {
                    let n = v.as_i64().ok_or("table limit must be a positive integer")?;
                    if n <= 0 { return Err(format!("invalid table limit '{n}' (expected a positive integer)")); }
                    Some(n)
                }
                _ => None,
            };
            if let Some(l) = args.get("offset").filter(|v| !v.is_null()) {
                let n = l.as_i64().ok_or("table offset must be a non-negative integer")?;
                if n < 0 { return Err(format!("invalid table offset '{n}' (expected a non-negative integer)")); }
            }
            let offset: usize = args.get("offset").and_then(|v| v.as_i64()).unwrap_or(0).max(0) as usize;
            let ignore_row_limit = args.get("ignore_row_limit").and_then(|v| v.as_bool()).unwrap_or(false);
            let effective_limit: Option<i64> = if raw || ignore_row_limit { arg_limit } else { arg_limit.or(db_limit) };
            let _ = raw;
            let all_rows: Vec<Value> = out.get("rows").and_then(|r| r.as_array()).cloned().unwrap_or_default();
            let total = all_rows.len();
            let page_end: usize = match effective_limit {
                Some(l) => offset.saturating_add(l as usize).min(total),
                None => total,
            };
            let page_start = offset.min(total);
            let paged_rows: Vec<Value> = all_rows[page_start..page_end].to_vec();
            let has_more = page_end < total;
            // Group-by of the applied view (or args.group_by): sub-tables per
            // distinct/bucketed value. Groups are computed from the full
            // filtered/sorted row set (counts + display settings are honest),
            // then the page slice is applied to the groups in display order.
            if let Some(g) = ast.get("group_by").filter(|g| g.is_object()) {
                // Rows returned by execute_ast are label-keyed: map the
                // group_by field key → column label.
                let defs: Vec<(String, String)> = table_column_defs(conn, table_id)?
                    .as_array()
                    .map(|a| a.iter().map(|c| (c["key"].as_str().unwrap_or("").to_string(), c["label"].as_str().unwrap_or("").to_string())).collect())
                    .unwrap_or_default();
                let groups = crate::filters::group_rows(&all_rows, g, &defs);
                // Group display: the selected view's saved settings, overridden
                // by explicit args (temporary session state from the renderer).
                let mut display = selected_view.clone().unwrap_or_else(|| json!({}));
                if let Some(h) = args.get("hidden_groups").filter(|v| v.is_array()) {
                    display["hidden_groups"] = h.clone();
                }
                if let Some(u) = args.get("hide_ungrouped").and_then(|v| v.as_bool()) {
                    display["hide_ungrouped"] = json!(u);
                }
                if let Some(o) = args.get("group_order").filter(|v| v.is_array()) {
                    display["group_order"] = o.clone();
                }
                // Full groups with display settings applied (order + hidden).
                let displayed = crate::filters::apply_group_display(groups, &display);
                // group_counts lists every group (incl. hidden) with its full count.
                let group_counts: Vec<Value> = displayed
                    .iter()
                    .map(|grp| json!({
                        "key": grp.get("key").cloned().unwrap_or(Value::Null),
                        "label": grp.get("label").cloned().unwrap_or(Value::Null),
                        "total_rows": grp.get("rows").and_then(|r| r.as_array()).map(|a| a.len()).unwrap_or(0),
                        "hidden": grp.get("hidden").cloned().unwrap_or(json!(false)),
                    }))
                    .collect();
                out.insert("group_counts".into(), Value::Array(group_counts));
                // Apply the row window (offset..end) across the visible groups in order.
                let mut cursor = 0usize; // rows consumed in the visible (non-hidden) display order
                let mut page_groups: Vec<Value> = Vec::new();
                for mut grp in displayed {
                    let full_count = grp.get("rows").and_then(|r| r.as_array()).map(|a| a.len()).unwrap_or(0);
                    let start = cursor;
                    let end = cursor + full_count;
                    cursor = end;
                    if grp.get("hidden").and_then(|h| h.as_bool()).unwrap_or(false) {
                        continue;
                    }
                    let lo = page_start.max(start);
                    let hi = page_end.min(end);
                    if lo >= hi {
                        continue;
                    }
                    let rows_here: Vec<Value> = grp["rows"].as_array().cloned().unwrap_or_default()[lo - start..hi - start].to_vec();
                    grp["rows"] = Value::Array(rows_here);
                    grp["total_rows"] = json!(full_count);
                    page_groups.push(grp);
                }
                out.insert("groups".into(), Value::Array(page_groups));
                out.insert("rows".into(), Value::Array(all_rows.iter().skip(page_start).take(page_end - page_start).cloned().collect()));
            } else {
                out.insert("rows".into(), Value::Array(paged_rows));
            }
            out.insert("total".into(), json!(total));
            out.insert("loaded".into(), json!(page_end.saturating_sub(page_start)));
            out.insert("has_more".into(), json!(has_more));
            out.insert("row_limit".into(), json!(db_limit));
            let tv = crate::create::table_view(conn, table_id);
            out.insert("view_tabs_position".into(), tv.get("view_tabs_position").cloned().unwrap_or(json!("left")));
            out.insert("view_tabs_visibility".into(), tv.get("view_tabs_visibility").cloned().unwrap_or(json!("visible")));
            out.insert("hide_all_rows".into(), tv.get("hide_all_rows").cloned().unwrap_or(json!(false)));
            out.insert("show_view_counts".into(), tv.get("show_view_counts").cloned().unwrap_or(json!(true)));
            // Layout: the active/selected view's layout, else the database's
            // own layout (the "All rows" tab).
            let layout = selected_view
                .as_ref()
                .and_then(|v| v.get("layout").and_then(|l| l.as_str()))
                .filter(|l| crate::create::VIEW_LAYOUTS.contains(l))
                .map(|l| l.to_string())
                .unwrap_or_else(|| tv.get("layout").and_then(|l| l.as_str()).unwrap_or("table").to_string());
            out.insert("layout".into(), json!(layout));
            let list_items = selected_view
                .as_ref()
                .and_then(|v| v.get("list_items"))
                .filter(|v| v.is_array())
                .cloned()
                .or_else(|| tv.get("list_items").filter(|v| v.is_array()).cloned())
                .unwrap_or(Value::Null);
            out.insert("list_items".into(), list_items);
            // Board config: the selected view's own board config when a view
            // is active (never the database's All-rows config), else the
            // database's own (All rows).
            let board = match selected_view.as_ref() {
                Some(v) => v.get("board").filter(|b| b.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("board").filter(|b| b.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("board".into(), board);
            // Calendar config: selected view's own config when a view is
            // active, else the database's All rows config.
            let calendar = match selected_view.as_ref() {
                Some(v) => v.get("calendar").filter(|c| c.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("calendar").filter(|c| c.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("calendar".into(), calendar);
            // Dashboard config: selected view's own config when a view is
            // active (never the database's All rows config), else the
            // database's own (All rows).
            let dashboard = match selected_view.as_ref() {
                Some(v) => v.get("dashboard").filter(|d| d.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("dashboard").filter(|d| d.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("dashboard".into(), dashboard);
            // Timeline config: selected view's own config when a view is
            // active (never the database's All rows config), else the
            // database's own (All rows).
            let timeline = match selected_view.as_ref() {
                Some(v) => v.get("timeline").filter(|t| t.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("timeline").filter(|t| t.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("timeline".into(), timeline);
            // Row conditional formatting: selected view's own config when a
            // view is active (never the database's All rows config), else
            // the database's own (All rows).
            let row_formatting = match selected_view.as_ref() {
                Some(v) => v.get("row_formatting").filter(|r| r.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("row_formatting").filter(|r| r.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("row_formatting".into(), row_formatting);
            // Table footer column summaries: selected view's own config when a
            // view is active, else the database's All pages config.
            let summaries = match selected_view.as_ref() {
                Some(v) => v.get("summaries").filter(|s| s.is_object()).cloned().unwrap_or(Value::Null),
                None => tv.get("summaries").filter(|s| s.is_object()).cloned().unwrap_or(Value::Null),
            };
            out.insert("summaries".into(), summaries);
            out.insert("page_layout".into(), tv.get("page_layout").cloned().unwrap_or(Value::Null));
            // Open mode: the selected view's own mode when set, else the
            // database-level (All rows) setting, else unset (renderer default).
            let open_mode = selected_view
                .as_ref()
                .and_then(|v| v.get("open_mode").and_then(|m| m.as_str()))
                .filter(|m| crate::create::VIEW_OPEN_MODES.contains(m))
                .map(|m| m.to_string())
                .or_else(|| tv.get("open_mode").and_then(|m| m.as_str()).filter(|m| crate::create::VIEW_OPEN_MODES.contains(m)).map(|m| m.to_string()));
            out.insert("open_mode".into(), json!(open_mode));
            out.insert("id".into(), json!(table_id));
            out.insert("source_table_id".into(), json!(source_table_id));
            out.insert("name".into(), json!(name));
            out.insert("icon".into(), json!(icon));
            out.insert("icon_image".into(), json!(icon_image));
            out.insert("icon_color".into(), json!(icon_color));
            out.insert("cover".into(), json!(cover));
            out.insert("cover_pos".into(), json!(cover_pos));
            let locked: i64 = conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).unwrap_or(0);
            out.insert("locked".into(), json!(locked != 0));
            out.insert("private".into(), json!(pset.table_private(table_id)));
            out.insert("private_local".into(), json!(pset.table_local(table_id)));
            let section: Option<String> = conn.query_row("SELECT section FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0)).ok().flatten();
            out.insert("section".into(), json!(section));
            out.insert("view".into(), crate::create::table_view(conn, table_id));
            out.insert("column_defs".into(), table_column_defs(conn, table_id)?);
            // Per-view row counts: every view's count is the number of table
            // rows matching that view's filter (independent of the active
            // view / paging). Evaluate all rows once and apply each filter.
            let counts = view_row_counts(conn, table_id, &views, if ai { ai_set.as_ref() } else { None })?;
            let views_with_counts: Vec<Value> = views
                .into_iter()
                .map(|mut v| {
                    let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
                    let c = counts.get(&id).copied().unwrap_or(0);
                    v["count"] = json!(c);
                    v
                })
                .collect();
            out.insert("all_rows_count".into(), json!(counts.get("__all__").copied().unwrap_or(0)));
            out.insert("views".into(), Value::Array(views_with_counts));
            let mut templates = crate::create::list_templates(conn, table_id)?;
            if ai {
                templates.retain(|t| {
                    let tid = t.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    !pset.page_private(tid)
                });
            }
            out.insert("templates".into(), json!(templates));
            out.insert("active_view_id".into(), json!(active_view_id));
            out.insert("ancestors".into(), json!(crate::create::ancestor_chain(sync_root, conn, "database", table_id)));
            Ok(Value::Object(out))
        }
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
                "last_client": m.last_client, "allow_mcp": m.allow_mcp, "allow_mcp_writes": m.allow_mcp_writes, "schema_version": m.schema_version, "icon": m.icon, "icon_color": m.icon_color, "icon_image": m.icon_image,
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

/// Column definitions of a table for editing UI (id/key/label/type/config).
fn table_column_defs(conn: &Connection, table_id: &str) -> Result<Value, String> {
    let defs: Vec<Value> = crate::create::effective_columns(conn, table_id)
        .into_iter()
        .map(|c| {
            let mut cfg_val = c.config_json.as_deref().and_then(|s| serde_json::from_str::<Value>(s).ok());
            if let Some(cv) = cfg_val.as_mut() {
                if cv.get("prop_type").and_then(|v| v.as_str()) == Some("status") {
                    if let Some(o) = cv.as_object_mut() { o.insert("prop_type".into(), json!("select")); }
                }
            }
            json!({
                "id": c.id, "key": c.key, "label": c.label, "field_type": c.field_type,
                "config": cfg_val,
                "sort_order": c.sort_order,
                "read_only": c.read_only,
                "inherited": c.inherited,
            })
        })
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

/// Row counts for the table's views (id → count) plus `"__all__"` for the
/// whole table (no filter). All rows are materialised once (no projection or
/// sort) and each view's filter is evaluated over the key-named rows.
fn view_row_counts(conn: &Connection, table_id: &str, views: &[Value], exclude_private: Option<&crate::privacy::PrivacySet>) -> Result<std::collections::HashMap<String, usize>, String> {
    let mut counts: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    let ast = json!({"source": {"kind": "table", "table_id": table_id}});
    let result = execute_ast(conn, &ast, &[])?;
    let mut rows: Vec<Value> = result.get("rows").and_then(|r| r.as_array()).cloned().unwrap_or_default();
    if let Some(set) = exclude_private {
        rows.retain(|row| {
            let rid = row.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let pid = row.get("page").and_then(|v| v.as_str()).unwrap_or("");
            !(set.rows.contains(rid) || set.pages.contains(pid))
        });
    }
    // Rows are label-keyed; maps_filter expects column-key fields + known keys.
    let defs: Vec<(String, String)> = table_column_defs(conn, table_id)?
        .as_array()
        .map(|a| a.iter().map(|c| (c["key"].as_str().unwrap_or("").to_string(), c["label"].as_str().unwrap_or("").to_string())).collect())
        .unwrap_or_default();
    let known: std::collections::HashSet<String> = defs.iter().map(|(k, _)| k.clone()).collect();
    let keyed: Vec<Value> = rows
        .iter()
        .map(|row| {
            let mut o = serde_json::Map::new();
            for (k, label) in &defs {
                let v = row.get(label).or_else(|| row.get(k)).cloned().unwrap_or(Value::Null);
                o.insert(k.clone(), v);
            }
            Value::Object(o)
        })
        .collect();
    counts.insert("__all__".to_string(), keyed.len());
    for v in views {
        let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
        let filter = v.get("filter").cloned().unwrap_or(Value::Null);
        let n = if filter.is_object() && !crate::filters::is_empty_group(&filter) {
            keyed.iter().filter(|row| crate::filters::matches_filter(row, &filter, &known)).count()
        } else {
            keyed.len()
        };
        counts.insert(id, n);
    }
    Ok(counts)
}

/// Collect field-key strings referenced by a filter group tree (nested
/// `children` included). Non-string/missing fields are ignored.
fn collect_filter_field_keys(filter: &Value, out: &mut Vec<String>) {
    if let Some(field) = filter.get("field").and_then(|v| v.as_str()) {
        if !field.is_empty() { out.push(field.to_string()); }
    }
    if let Some(children) = filter.get("children").and_then(|v| v.as_array()) {
        for child in children { collect_filter_field_keys(child, out); }
    }
}

/// Collect column keys referenced by a dashboard config: chart roles, metric
/// fields, and widget filter fields.
fn collect_dashboard_field_keys(dashboard: &Value, out: &mut Vec<String>) {
    let Some(widgets) = dashboard.get("widgets").and_then(|v| v.as_array()) else { return; };
    for w in widgets {
        if let Some(filter) = w.get("filter") { collect_filter_field_keys(filter, out); }
        match w.get("kind").and_then(|k| k.as_str()) {
            Some("chart") => {
                for key in ["x", "y", "value2", "size", "groupBy"] {
                    if let Some(v) = w.get(key).and_then(|v| v.as_str()) {
                        if !v.is_empty() { out.push(v.to_string()); }
                    }
                }
            }
            Some("metric") => {
                if let Some(v) = w.get("field").and_then(|v| v.as_str()) {
                    if !v.is_empty() { out.push(v.to_string()); }
                }
            }
            _ => {}
        }
    }
}

/// Collect column keys referenced by a timeline config (start, end, color_by,
/// properties).
fn collect_timeline_field_keys(timeline: &Value, out: &mut Vec<String>) {
    for key in ["start", "end", "color_by"] {
        if let Some(v) = timeline.get(key).and_then(|v| v.as_str()) {
            if !v.is_empty() { out.push(v.to_string()); }
        }
    }
    if let Some(props) = timeline.get("properties").and_then(|v| v.as_array()) {
        for p in props {
            if let Some(v) = p.as_str() {
                if !v.is_empty() { out.push(v.to_string()); }
            }
        }
    }
}

/// Collect column keys whose property type is a calendar date/time field.
fn collect_date_column_keys(conn: &Connection, table_id: &str, out: &mut Vec<String>) {
    let Ok(defs) = table_column_defs(conn, table_id) else { return; };
    let Some(arr) = defs.as_array() else { return; };
    for c in arr {
        let pt = c.pointer("/config/prop_type").and_then(|v| v.as_str()).unwrap_or("");
        if matches!(pt, "date" | "created_time" | "last_edited_time") {
            if let Some(key) = c.get("key").and_then(|v| v.as_str()) {
                if !key.is_empty() { out.push(key.to_string()); }
            }
        }
    }
}

/// Collect column keys referenced by row_formatting rule filters.
fn collect_row_formatting_field_keys(rf: &Value, out: &mut Vec<String>) {
    let Some(rules) = rf.get("rules").and_then(|v| v.as_array()) else { return; };
    for rule in rules {
        if let Some(filter) = rule.get("filter") {
            collect_filter_field_keys(filter, out);
        }
    }
}

/// Live views in the normalized shape used by `views` and `table.views`:
/// `{id, table_id, name, layout, filter, visible_columns, sort, dashboard, query}`.
fn list_views(conn: &Connection, table_id: Option<&str>) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, layout, query_json, visible_columns_json, table_id, icon FROM views WHERE deleted = 0 AND overlay = '' ORDER BY name, id")
        .map_err(|e| e.to_string())?;
    let raw: Vec<(String, String, String, String, Option<String>, Option<String>, Option<String>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut out = Vec::new();
    let order: Vec<String> = table_id.map(|t| crate::create::table_view_order(conn, t)).unwrap_or_default();
    for (id, name, layout, query_json, visible_json, tid, icon) in raw {
        if let Some(want) = table_id {
            if tid.as_deref() != Some(want) {
                continue;
            }
        }
        let query: Value = serde_json::from_str(&query_json).unwrap_or(Value::Null);
        let ast = query.get("ast");
        let filter = ast
            .and_then(|a| a.get("filter"))
            .filter(|f| f.is_object())
            .cloned()
            .unwrap_or_else(|| json!({"combinator": "and", "children": []}));
        let visible_columns: Option<Value> = visible_json
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .filter(|v| v.as_array().map(|a| !a.is_empty()).unwrap_or(false))
            .or_else(|| ast.and_then(|a| a.get("select")).filter(|v| v.as_array().map(|a| !a.is_empty()).unwrap_or(false)).cloned());
        let sort = ast.and_then(|a| a.get("sort")).filter(|v| v.is_array()).cloned();
        let group_by = ast.and_then(|a| a.get("group_by")).filter(|v| v.is_object()).cloned();
        let hidden_groups: Vec<Value> = ast.and_then(|a| a.get("hidden_groups")).and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let hidden_columns: Vec<Value> = ast.and_then(|a| a.get("hidden_columns")).and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let hide_ungrouped = ast.and_then(|a| a.get("hide_ungrouped")).and_then(|v| v.as_bool()).unwrap_or(false);
        let group_order: Vec<Value> = ast.and_then(|a| a.get("group_order")).and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let list_items = ast.and_then(|a| a.get("list_items")).filter(|v| v.is_array()).cloned();
        let board = ast.and_then(|a| a.get("board")).filter(|v| v.is_object()).cloned();
        let calendar = ast.and_then(|a| a.get("calendar")).filter(|v| v.is_object()).cloned();
        let dashboard = ast.and_then(|a| a.get("dashboard")).filter(|v| v.is_object()).cloned();
        let timeline = ast.and_then(|a| a.get("timeline")).filter(|v| v.is_object()).cloned();
        let row_formatting = ast.and_then(|a| a.get("row_formatting")).filter(|v| v.is_object()).cloned();
        let summaries = ast.and_then(|a| a.get("summaries")).filter(|v| v.is_object()).cloned();
        let open_mode = ast
            .and_then(|a| a.get("open_mode").and_then(|v| v.as_str()))
            .filter(|m| crate::create::VIEW_OPEN_MODES.contains(m))
            .map(|m| json!(m))
            .unwrap_or(Value::Null);
        out.push(json!({
            "id": id, "table_id": tid, "name": name, "layout": layout,
            "filter": filter, "visible_columns": visible_columns,
            "hidden_columns": hidden_columns, "sort": sort,
            "group_by": group_by,
            "hidden_groups": hidden_groups, "hide_ungrouped": hide_ungrouped, "group_order": group_order,
            "icon": icon,
            "list_items": list_items,
            "board": board,
            "calendar": calendar,
            "dashboard": dashboard,
            "timeline": timeline,
            "row_formatting": row_formatting,
            "summaries": summaries,
            "open_mode": open_mode,
            "query": query,
        }));
    }
    // Persisted tab order first (ids in `view_order`), then the name order.
    if !order.is_empty() {
        let rank = |v: &Value| -> usize {
            let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("");
            order.iter().position(|o| o == id).unwrap_or(usize::MAX)
        };
        out.sort_by_key(rank);
    }
    Ok(out)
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

    // visible_columns stores column keys; rows are label-keyed, so map each
    // key to its column label before projecting.
    let visible: Option<Vec<String>> = visible_json.and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok());
    let table_id = query.pointer("/ast/source/table_id").and_then(|v| v.as_str()).unwrap_or("");
    let defs: Vec<(String, String)> = if table_id.is_empty() {
        Vec::new()
    } else {
        table_column_defs(conn, table_id)?
            .as_array()
            .map(|a| a.iter().map(|c| (c["key"].as_str().unwrap_or("").to_string(), c["label"].as_str().unwrap_or("").to_string())).collect())
            .unwrap_or_default()
    };
    let result = match visible {
        Some(vc) if !vc.is_empty() => project_columns(&result, &vc, &defs),
        _ => result,
    };

    Ok(json!({
        "id": view_id, "name": name, "layout": layout, "active_overlays": active_overlays,
        "columns": result.get("columns").cloned().unwrap_or(json!([])),
        "rows": result.get("rows").cloned().unwrap_or(json!([])),
    }))
}

fn project_columns(result: &Value, visible: &[String], defs: &[(String, String)]) -> Value {
    let rows = result.get("rows").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let selected: Vec<(String, String)> = visible
        .iter()
        .map(|key| {
            let label = defs
                .iter()
                .find(|(k, _)| k == key)
                .map(|(_, l)| l.clone())
                .filter(|l| !l.is_empty())
                .unwrap_or_else(|| key.clone());
            (key.clone(), label)
        })
        .collect();
    let columns: Vec<String> = selected.iter().map(|(_, label)| label.clone()).collect();
    let projected: Vec<Value> = rows
        .iter()
        .map(|row| {
            let mut obj = Map::new();
            for (key, label) in &selected {
                let v = row.get(label).or_else(|| row.get(key)).cloned().unwrap_or(Value::Null);
                obj.insert(label.clone(), v);
            }
            Value::Object(obj)
        })
        .collect();
    json!({"columns": columns, "rows": projected})
}

/// Minimal AST executor for a single-table source: filter → sort → select.
/// (Join/group_by/aggregates come next; SQL is the escape hatch meanwhile.)
/// Resolve a batch of reference ids to display titles (same rules as
/// `db::resolve_ref_title`: active refs only, row titles prefer the row's
/// title/name/first scalar field, falling back to the refs title then raw id).
fn resolve_ref_titles_batch(conn: &Connection, ids: &HashSet<String>) -> HashMap<String, String> {
    let mut out = HashMap::new();
    if ids.is_empty() {
        return out;
    }
    let all: Vec<String> = ids.iter().cloned().collect();
    let mut ref_rows: HashMap<String, (String, Option<String>, i64, i64)> = HashMap::new();
    for chunk in all.chunks(400) {
        let ph = vec!["?"; chunk.len()].join(",");
        let sql = format!("SELECT entity_id, kind, title, active, deleted FROM refs WHERE overlay = '' AND entity_id IN ({ph})");
        if let Ok(mut stmt) = conn.prepare(&sql) {
            if let Ok(rows) = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, i64>(3)?, r.get::<_, i64>(4)?))
            }) {
                for (id, kind, title, active, deleted) in rows.flatten() {
                    ref_rows.insert(id, (kind, title, active, deleted));
                }
            }
        }
    }
    let row_ids: Vec<String> = ref_rows
        .iter()
        .filter(|(_, (kind, _title, active, deleted))| kind == "row" && *active != 0 && *deleted == 0)
        .map(|(id, _)| id.clone())
        .collect();
    let mut row_titles: HashMap<String, String> = HashMap::new();
    if !row_ids.is_empty() {
        let mut row_tables: HashMap<String, String> = HashMap::new();
        for chunk in row_ids.chunks(400) {
            let ph = vec!["?"; chunk.len()].join(",");
            let sql = format!("SELECT id, table_id FROM rows WHERE overlay = '' AND deleted = 0 AND id IN ({ph})");
            if let Ok(mut stmt) = conn.prepare(&sql) {
                if let Ok(rows) = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
                }) {
                    for (id, tid) in rows.flatten() {
                        row_tables.insert(id, tid);
                    }
                }
            }
        }
        let mut table_candidates: HashMap<String, Vec<String>> = HashMap::new();
        let tables: HashSet<String> = row_tables.values().cloned().collect();
        for tid in &tables {
            let mut cands: Vec<String> = vec!["title".into(), "name".into()];
            let mut non_scalar: HashSet<String> = HashSet::new();
            if let Ok(mut stmt) = conn.prepare(
                "SELECT key, field_type FROM columns WHERE table_id = ?1 AND overlay = '' AND deleted = 0 ORDER BY (sort_order IS NULL), sort_order, rowid",
            ) {
                if let Ok(rows) = stmt.query_map(rusqlite::params![tid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
                    for (k, ft) in rows.flatten() {
                        if matches!(ft.as_str(), "set" | "edge_ref" | "ordered_list") {
                            non_scalar.insert(k);
                        } else if !cands.contains(&k) {
                            cands.push(k);
                        }
                    }
                }
            }
            cands.retain(|k| !non_scalar.contains(k));
            table_candidates.insert(tid.clone(), cands);
        }
        let mut target_scalars: HashMap<String, HashMap<String, Value>> = HashMap::new();
        for chunk in row_ids.chunks(400) {
            let ph = vec!["?"; chunk.len()].join(",");
            let sql = format!("SELECT row_id, field_key, value_json FROM row_field_scalar WHERE overlay = '' AND deleted = 0 AND row_id IN ({ph})");
            if let Ok(mut stmt) = conn.prepare(&sql) {
                if let Ok(rows) = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?))
                }) {
                    for (rid, key, raw) in rows.flatten() {
                        if let Some(raw) = raw {
                            let v = serde_json::from_str::<Value>(&raw).unwrap_or(Value::Null);
                            target_scalars.entry(rid).or_default().insert(key, v);
                        }
                    }
                }
            }
        }
        for rid in &row_ids {
            if let Some(tid) = row_tables.get(rid) {
                if let Some(cands) = table_candidates.get(tid) {
                    let sm = target_scalars.get(rid);
                    for key in cands {
                        if let Some(Value::String(s)) = sm.and_then(|m| m.get(key)) {
                            if !s.is_empty() {
                                row_titles.insert(rid.clone(), s.clone());
                                break;
                            }
                        }
                    }
                }
            }
        }
    }
    for (id, (kind, title, active, deleted)) in ref_rows {
        if active == 0 || deleted != 0 {
            continue;
        }
        if kind == "row" {
            if let Some(t) = row_titles.get(&id) {
                out.insert(id, t.clone());
                continue;
            }
        }
        if let Some(t) = title.filter(|t| !t.is_empty()) {
            out.insert(id, t);
        } else if kind == "row" {
            out.insert(id.clone(), id);
        }
    }
    out
}

fn execute_ast(conn: &Connection, ast: &Value, _active_overlays: &[String]) -> Result<Value, String> {
    let source = ast.get("source").ok_or("ast requires source")?;
    let kind = source.get("kind").and_then(|v| v.as_str()).unwrap_or("table");
    let (table, table_id) = match kind {
        "table" => ("rows", source.get("table_id").and_then(|v| v.as_str()).ok_or("source.table_id")?),
        "doc_ref" => ("doc_ref", ""),
        other => return Err(format!("source kind not yet supported: {other}")),
    };

    // For table sources, assemble rows in Rust from the normalized tables.
    if table == "rows" {
        let effective = crate::create::effective_columns(conn, table_id);
        let row_table_id = crate::db::table_source_id(conn, table_id).unwrap_or_else(|| table_id.to_string());
        let col_defs: Vec<(String, String)> = effective.iter().map(|c| (c.key.clone(), c.label.clone())).collect();
        // Rows in custom row order (`position` row-field, then insertion order).
        let row_ids: Vec<String> = crate::create::ordered_row_ids(conn, &row_table_id);

        // ---- Batched row hydration ------------------------------------------
        // Load all field values for the table's rows up front (instead of
        // preparing ≳ columns queries per row). This keeps large table loads
        // proportional to the data size, not to rows × columns.
        let mut scalars: HashMap<String, HashMap<String, Option<Value>>> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT s.row_id, s.field_key, s.value_json, s.deleted
             FROM row_field_scalar s
             JOIN rows r ON r.id = s.row_id AND r.overlay = s.overlay
             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = '' AND s.overlay = ''",
        ) {
            if let Ok(rows) = stmt.query_map(rusqlite::params![row_table_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, i64>(3)?))
            }) {
                for (rid, key, raw, deleted) in rows.flatten() {
                    let value = if deleted != 0 {
                        None
                    } else {
                        raw.map(|t| serde_json::from_str::<Value>(&t).unwrap_or(Value::Null))
                    };
                    scalars.entry(rid).or_default().insert(key, value);
                }
            }
        }
        let mut sets: HashMap<String, HashMap<String, Vec<String>>> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT s.row_id, s.field_key, s.value
             FROM row_field_set s
             JOIN rows r ON r.id = s.row_id AND r.overlay = s.overlay
             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = '' AND s.overlay = ''
               AND (s.tomb_hlc IS NULL OR s.add_hlc > s.tomb_hlc OR (s.add_hlc = s.tomb_hlc AND s.add_node > s.tomb_node))
             ORDER BY s.row_id, s.field_key, s.value",
        ) {
            if let Ok(rows) = stmt.query_map(rusqlite::params![row_table_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))
            }) {
                for (rid, key, value) in rows.flatten() {
                    sets.entry(rid).or_default().entry(key).or_default().push(value);
                }
            }
        }
        let mut lists: HashMap<String, HashMap<String, Vec<String>>> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT l.row_id, l.field_key, l.item_id
             FROM row_field_list l
             JOIN rows r ON r.id = l.row_id AND r.overlay = l.overlay
             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = '' AND l.overlay = '' AND l.deleted = 0
             ORDER BY l.row_id, l.field_key, l.pos, l.item_id",
        ) {
            if let Ok(rows) = stmt.query_map(rusqlite::params![row_table_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))
            }) {
                for (rid, key, item) in rows.flatten() {
                    lists.entry(rid).or_default().entry(key).or_default().push(item);
                }
            }
        }
        let mut rollup_values: HashMap<String, HashMap<String, Value>> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT f.row_id, f.field_key, f.value_json
             FROM row_field_rollup f
             JOIN rows r ON r.id = f.row_id AND r.overlay = f.overlay
             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = '' AND f.overlay = ''",
        ) {
            if let Ok(rows) = stmt.query_map(rusqlite::params![row_table_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?))
            }) {
                for (rid, key, raw) in rows.flatten() {
                    if let Some(raw) = raw {
                        let v = serde_json::from_str::<Value>(&raw).unwrap_or(Value::Null);
                        rollup_values.entry(rid).or_default().insert(key, v);
                    }
                }
            }
        }
        let mut formula_values: HashMap<String, HashMap<String, Value>> = HashMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT f.row_id, f.field_key, f.value_json
             FROM row_field_formula f
             JOIN rows r ON r.id = f.row_id AND r.overlay = f.overlay
             WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = '' AND f.overlay = ''",
        ) {
            if let Ok(rows) = stmt.query_map(rusqlite::params![row_table_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?))
            }) {
                for (rid, key, raw) in rows.flatten() {
                    if let Some(raw) = raw {
                        let v = serde_json::from_str::<Value>(&raw).unwrap_or(Value::Null);
                        formula_values.entry(rid).or_default().insert(key, v);
                    }
                }
            }
        }

        // Row pages + frontmatter props (icons/covers) in one batch.
        let mut page_ids: Vec<String> = Vec::new();
        let mut seen_pages: HashSet<String> = HashSet::new();
        for rid in &row_ids {
            if let Some(Some(Value::String(pid))) = scalars.get(rid).and_then(|m| m.get("page")) {
                if seen_pages.insert(pid.clone()) {
                    page_ids.push(pid.clone());
                }
            }
        }
        let mut doc_props: HashMap<String, Value> = HashMap::new();
        for chunk in page_ids.chunks(400) {
            let ph = vec!["?"; chunk.len()].join(",");
            let sql = format!("SELECT id, properties_json FROM doc_ref WHERE active = 1 AND id IN ({ph})");
            if let Ok(mut stmt) = conn.prepare(&sql) {
                if let Ok(rows) = stmt.query_map(rusqlite::params_from_iter(chunk.iter()), |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
                }) {
                    for (pid, raw) in rows.flatten() {
                        let v = raw.as_deref().and_then(|t| serde_json::from_str::<Value>(t).ok()).unwrap_or(Value::Null);
                        doc_props.insert(pid, v);
                    }
                }
            }
        }

        // Resolve relation target ids -> display titles in one batch.
        let edge_storage: HashSet<String> = effective
            .iter()
            .filter(|c| c.field_type == "edge_ref")
            .map(|c| c.storage_key.clone())
            .collect();
        let mut edge_ids: HashSet<String> = HashSet::new();
        for rmap in sets.values() {
            for (field, vals) in rmap {
                if edge_storage.contains(field) {
                    for v in vals {
                        edge_ids.insert(v.clone());
                    }
                }
            }
        }
        let resolved_refs = resolve_ref_titles_batch(conn, &edge_ids);

        let col_meta: Vec<(String, String, String, Option<String>)> = effective
            .iter()
            .map(|c| (c.key.clone(), c.storage_key.clone(), c.field_type.clone(), c.config_json.clone()))
            .collect();
        // Row metadata must never share keys with user columns in the working
        // row map: a column keyed `id` (e.g. an ID property) or `page` would
        // otherwise overwrite the real row id/page before final projection,
        // breaking row addressing (board drag, set_cell, move_row). The
        // `__ext__/` prefix is reserved and cannot be a column key.
        const META_ID: &str = "__ext__/row_meta/id";
        const META_PAGE: &str = "__ext__/row_meta/page";
        const META_PAGE_ICON: &str = "__ext__/row_meta/page_icon";
        const META_PAGE_ICON_IMAGE: &str = "__ext__/row_meta/page_icon_image";
        const META_PAGE_ICON_COLOR: &str = "__ext__/row_meta/page_icon_color";
        const META_PAGE_COVER: &str = "__ext__/row_meta/page_cover";
        let mut out_rows: Vec<Value> = Vec::new();
        for row_id in &row_ids {
            let mut obj = Map::new();
            obj.insert(META_ID.into(), Value::String(row_id.clone()));
            let row_scalars = scalars.get(row_id);
            // ADR-0010: every row references a page (row field `page`, hidden from columns).
            let page_id = row_scalars
                .and_then(|m| m.get("page"))
                .and_then(|v| v.as_ref())
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            if let Some(pid) = page_id {
                obj.insert(META_PAGE.into(), Value::String(pid.clone()));
                let pv = doc_props.get(&pid).cloned().unwrap_or(Value::Null);
                obj.insert(META_PAGE_ICON.into(), pv.get("icon").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(META_PAGE_ICON_IMAGE.into(), pv.get("icon_image").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(META_PAGE_ICON_COLOR.into(), pv.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(META_PAGE_COVER.into(), pv.get("cover").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
            } else {
                obj.insert(META_PAGE.into(), Value::Null);
            }
            for (key, storage, field_type, config_json) in &col_meta {
                if let Some(vopt) = row_scalars.and_then(|m| m.get(storage)) {
                    if let Some(v) = vopt {
                        obj.insert(key.clone(), v.clone());
                    }
                    continue;
                }
                if field_type == "ordered_list" {
                    if let Some(vals) = lists.get(row_id).and_then(|m| m.get(storage)) {
                        if !vals.is_empty() {
                            obj.insert(key.clone(), json!(vals));
                            continue;
                        }
                    }
                }
                if let Some(vals) = sets.get(row_id).and_then(|m| m.get(storage)) {
                    if !vals.is_empty() {
                        if field_type == "edge_ref" {
                            let resolved: Vec<String> = vals
                                .iter()
                                .map(|id| resolved_refs.get(id).cloned().unwrap_or_else(|| id.clone()))
                                .collect();
                            obj.insert(key.clone(), json!(resolved));
                        } else {
                            obj.insert(key.clone(), json!(vals));
                        }
                        continue;
                    }
                }
                let is_rollup_col = field_type == "rollup"
                    || config_json.as_deref().map(|c| c.contains("\"rollup\"")).unwrap_or(false);
                if is_rollup_col {
                    if let Some(v) = rollup_values.get(row_id).and_then(|m| m.get(storage)) {
                        obj.insert(key.clone(), v.clone());
                    }
                }
                let is_formula_col = field_type == "formula"
                    || config_json.as_deref().map(|c| c.contains("\"formula\"")).unwrap_or(false);
                if is_formula_col {
                    if let Some(v) = formula_values.get(row_id).and_then(|m| m.get(storage)) {
                        obj.insert(key.clone(), v.clone());
                    }
                }
            }
            out_rows.push(Value::Object(obj));
        }

        // Apply AST filters/sort/select. `filter` is a group tree (ADR-0017);
        // `filters` is the legacy implicit-AND array (both may be present).
        let known_fields: std::collections::HashSet<String> = col_defs.iter().map(|(k, _)| k.clone()).collect();
        if let Some(filter) = ast.get("filter").filter(|v| v.is_object()) {
            out_rows.retain(|row| crate::filters::matches_filter(row, filter, &known_fields));
        }
        if let Some(filters) = ast.get("filters").and_then(|v| v.as_array()) {
            let legacy = json!({"combinator": "and", "children": filters});
            out_rows.retain(|row| crate::filters::matches_filter(row, &legacy, &known_fields));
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
        // A view's visible-columns projection is a display filter for the
        // editing UI: row metadata (id/page/page_icon*) stays on every row.
        let keep_row_meta = explicit_select;
        let select: Vec<String> = match ast.get("select").and_then(|v| v.as_array()) {
            Some(s) => s.iter().filter_map(|v| v.as_str().map(|x| x.to_string())).collect(),
            None => col_defs.iter().map(|(k, _)| k.clone()).collect(),
        };
        let labels: Vec<String> = select.iter().map(|k| label_of(k)).collect();
        let rows: Vec<Value> = out_rows
            .into_iter()
            .map(|row| {
                let mut o = Map::new();
                for (i, key) in select.iter().enumerate() {
                    o.insert(labels[i].clone(), row.get(key).cloned().unwrap_or(Value::Null));
                }
                if !explicit_select || keep_row_meta {
                    // Insert metadata last so a column label matching a
                    // metadata key can never shadow the real row id/page.
                    o.insert("id".into(), row.get(META_ID).cloned().unwrap_or(Value::Null));
                    o.insert("page".into(), row.get(META_PAGE).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon".into(), row.get(META_PAGE_ICON).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_image".into(), row.get(META_PAGE_ICON_IMAGE).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_color".into(), row.get(META_PAGE_ICON_COLOR).cloned().unwrap_or(Value::Null));
                    o.insert("page_cover".into(), row.get(META_PAGE_COVER).cloned().unwrap_or(Value::Null));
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
