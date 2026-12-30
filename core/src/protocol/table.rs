//! `table` command: table metadata, row reconciliation, views and paging.
use super::query::*;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

pub(super) fn table_command(
    conn: &mut Connection,
    sync_root: &Path,
    args: &Value,
    ai: bool,
    ai_set: Option<&crate::privacy::PrivacySet>,
) -> Result<Value, String> {
    let table_id = args.get("tableId").and_then(|v| v.as_str()).ok_or("table requires args.tableId")?;
    let pset = ai_set.cloned().unwrap_or_else(|| crate::privacy::PrivacySet::compute(conn, sync_root));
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
    let counts = view_row_counts(conn, table_id, &views, if ai { ai_set } else { None })?;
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
