//! Saved view CRUD and per-view option updates.
use super::*;

pub fn upsert_view(sync_root: &Path, conn: &mut Connection, id: Option<&str>, table_id: Option<&str>, name: Option<&str>, filter: Option<&Value>, visible_columns: Option<&Value>, sort: Option<&Value>, group_by: Option<&Value>, hidden_groups: Option<&Value>, hide_ungrouped: Option<bool>, group_order: Option<&Value>, icon: Option<&Value>, layout: Option<&str>, list_items: Option<&Value>, hidden_columns: Option<&Value>, board: Option<&Value>, calendar: Option<&Value>, dashboard: Option<&Value>, timeline: Option<&Value>, row_formatting: Option<&Value>, summaries: Option<&Value>, open_mode: Option<Option<&str>>) -> Result<Value, String> {
    let existing: Option<(String, String, String, String)> = id.and_then(|vid| {
        conn.query_row("SELECT table_id, name, query_json, layout FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| {
            Ok((r.get::<_, Option<String>>(0)?.unwrap_or_default(), r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?))
        })
        .ok()
    });
    let view_id = match id {
        Some(vid) => {
            if vid.is_empty() {
                return Err("upsert_view: empty id".into());
            }
            vid.to_string()
        }
        None => format!("VIEW-{}", rand_hex(8)),
    };
    let tid = match (&existing, table_id) {
        (Some((owner, _, _, _)), Some(given)) if given != owner => {
            return Err(format!("view {view_id} belongs to table {owner}"));
        }
        (Some((owner, _, _, _)), _) => owner.clone(),
        (None, Some(given)) if !given.is_empty() => given.to_string(),
        (None, Some(_)) => return Err("upsert_view requires args.tableId".into()),
        (None, _) => return Err("upsert_view requires args.tableId".into()),
    };
    if !database_exists(conn, &tid) {
        return Err(format!("database {tid} not found"));
    }
    ensure_table_unlocked(conn, &tid)?;

    if existing.is_none() && id.is_some() {
        // Updating a missing/deleted view: reject rather than resurrect under a stale id.
        return Err(format!("view {view_id} not found"));
    }

    let prev_name = existing.as_ref().map(|(_, n, _, _)| n.clone());
    let prev_layout = existing.as_ref().map(|(_, _, _, l)| l.clone());
    let prev_query: Option<Value> = existing
        .as_ref()
        .and_then(|(_, _, qj, _)| serde_json::from_str::<Value>(qj).ok());
    let prev_filter = prev_query.as_ref().and_then(|q| q.pointer("/ast/filter")).cloned();
    let prev_visible = prev_query.as_ref().and_then(|q| q.pointer("/ast/select")).cloned();
    let prev_hidden_columns = prev_query.as_ref().and_then(|q| q.pointer("/ast/hidden_columns")).cloned();
    let prev_sort = prev_query.as_ref().and_then(|q| q.pointer("/ast/sort")).cloned();
    let prev_group_by = prev_query.as_ref().and_then(|q| q.pointer("/ast/group_by")).cloned();
    let prev_list_items = prev_query.as_ref().and_then(|q| q.pointer("/ast/list_items")).cloned();
    let prev_board = prev_query.as_ref().and_then(|q| q.pointer("/ast/board")).cloned();
    let prev_calendar = prev_query.as_ref().and_then(|q| q.pointer("/ast/calendar")).cloned();
    let prev_dashboard = prev_query.as_ref().and_then(|q| q.pointer("/ast/dashboard")).cloned();
    let prev_timeline = prev_query.as_ref().and_then(|q| q.pointer("/ast/timeline")).cloned();
    let prev_row_formatting = prev_query.as_ref().and_then(|q| q.pointer("/ast/row_formatting")).cloned();
    let prev_summaries = prev_query.as_ref().and_then(|q| q.pointer("/ast/summaries")).cloned();
    let prev_open_mode = prev_query.as_ref().and_then(|q| q.pointer("/ast/open_mode")).and_then(|v| v.as_str()).map(|s| s.to_string());

    let name_final = match name {
        Some(n) => {
            if n.trim().is_empty() {
                return Err("view name is required".into());
            }
            n.to_string()
        }
        None => prev_name.clone().ok_or("view name is required")?,
    };
    let filter_final: Value = match filter {
        Some(f) => {
            crate::filters::validate_filter(f)?;
            f.clone()
        }
        None => prev_filter.unwrap_or_else(|| json!({"combinator": "and", "children": []})),
    };
    let visible_final: Option<Value> = match visible_columns {
        Some(v) if v.is_null() => None,
        Some(v) => match v.as_array() {
            Some(arr) => {
                let cols: Vec<Value> = arr.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect();
                if cols.is_empty() { None } else { Some(Value::Array(cols)) }
            }
            None => return Err("visible_columns must be an array".into()),
        },
        None => prev_visible.clone().filter(|v| v.as_array().map(|a| !a.is_empty()).unwrap_or(false)),
    };
    // hidden_columns: the hidden keys in their list order (the visible keys
    // are `visible_columns`; the divider is their boundary). Absent keeps;
    // null/[] clears.
    let hidden_columns_final: Vec<Value> = match hidden_columns {
        Some(v) if v.is_null() => Vec::new(),
        Some(v) => match v.as_array() {
            Some(arr) => {
                let mut out: Vec<Value> = Vec::new();
                for x in arr {
                    let k = x.as_str().ok_or("hidden_columns must be an array of column keys")?;
                    if !out.iter().any(|o| o.as_str() == Some(k)) { out.push(json!(k)); }
                }
                // A column cannot be both visible and hidden: visible wins.
                if let Some(vis) = visible_final.as_ref().and_then(|v| v.as_array()) {
                    out.retain(|k| !vis.iter().any(|v| v.as_str() == k.as_str()));
                }
                out
            }
            None => return Err("hidden_columns must be an array of column keys".into()),
        },
        None => prev_hidden_columns.as_ref().and_then(|v| v.as_array()).cloned().unwrap_or_default()
            .into_iter()
            .filter(|k| visible_final.as_ref().and_then(|v| v.as_array()).map(|vis| !vis.iter().any(|v| v == k)).unwrap_or(true))
            .collect(),
    };
    let sort_final: Option<Value> = match sort {
        Some(v) if v.is_null() => None,
        Some(v) => {
            validate_view_sort(v)?;
            Some(v.clone())
        }
        None => prev_sort.clone().filter(|v| v.is_array()),
    };

    // Group display (ADR-0017 §7): hidden_groups: [key], hide_ungrouped: bool,
    // group_order: [key]. Absent = keep previous; null/[] clears.
    let validate_key_list = |v: &Value, name: &str| -> Result<Vec<String>, String> {
        let Some(arr) = v.as_array() else { return Err(format!("{name} must be an array of strings")); };
        let mut out = Vec::new();
        for x in arr {
            match x.as_str() {
                Some(s) => out.push(s.to_string()),
                None => return Err(format!("{name} must be an array of strings")),
            }
        }
        Ok(out)
    };
    let prev_hidden = prev_query.as_ref().and_then(|q| q.pointer("/ast/hidden_groups")).and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect::<Vec<_>>());
    let prev_hide_ungrouped = prev_query.as_ref().and_then(|q| q.pointer("/ast/hide_ungrouped")).and_then(|v| v.as_bool());
    let prev_group_order = prev_query.as_ref().and_then(|q| q.pointer("/ast/group_order")).and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect::<Vec<_>>());
    // icon: absent = keep; null/"" = clear; string (material:name or emoji) = set.
    let prev_icon: Option<String> = id.and_then(|vid| {
        conn.query_row("SELECT icon FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| r.get::<_, Option<String>>(0)).ok().flatten()
    });
    let icon_final: Option<String> = match icon {
        Some(Value::Null) => None,
        Some(v) => match v.as_str() {
            Some(s) if s.trim().is_empty() => None,
            Some(s) => Some(s.to_string()),
            None => return Err("view icon must be a string or null".into()),
        },
        None => prev_icon.clone().filter(|s| !s.is_empty()),
    };
    let hidden_groups_final: Vec<Value> = match hidden_groups {
        Some(Value::Null) => Vec::new(),
        Some(v) => validate_key_list(v, "hidden_groups")?.into_iter().map(|s| json!(s)).collect(),
        None => prev_hidden.clone().unwrap_or_default(),
    };
    let hide_ungrouped_final: bool = hide_ungrouped.unwrap_or(prev_hide_ungrouped.unwrap_or(false));
    let group_order_final: Vec<Value> = match group_order {
        Some(Value::Null) => Vec::new(),
        Some(v) => validate_key_list(v, "group_order")?.into_iter().map(|s| json!(s)).collect(),
        None => prev_group_order.clone().unwrap_or_default(),
    };

    let group_by_final: Option<Value> = match group_by {
        Some(v) if v.is_null() => None,
        Some(v) => {
            crate::filters::validate_group_by(v)?;
            Some(v.clone())
        }
        None => prev_group_by.filter(|v| v.is_object()),
    };
    let layout_final: String = match layout {
        Some(l) => {
            if !VIEW_LAYOUTS.contains(&l) {
                return Err(format!("unknown view layout '{l}' (expected table|list|board|calendar|dashboard|timeline)"));
            }
            l.to_string()
        }
        None => prev_layout.clone().filter(|l| VIEW_LAYOUTS.contains(&l.as_str())).unwrap_or_else(|| "table".into()),
    };
    // Board config (ADR-0018): absent keeps; null clears; object replaces.
    let board_final: Option<Value> = match board {
        Some(Value::Null) => None,
        Some(v) => {
            validate_board_config(v)?;
            Some(v.clone())
        }
        None => prev_board.filter(|v| v.is_object()),
    };
    let calendar_final: Option<Value> = match calendar {
        Some(Value::Null) => None,
        Some(v) => {
            validate_calendar_config(v)?;
            Some(v.clone())
        }
        None => prev_calendar.filter(|v| v.is_object()),
    };
    let dashboard_final: Option<Value> = match dashboard {
        Some(Value::Null) => None,
        Some(v) => {
            validate_dashboard_config(v)?;
            Some(v.clone())
        }
        None => prev_dashboard.filter(|v| v.is_object()),
    };
    let timeline_final: Option<Value> = match timeline {
        Some(Value::Null) => None,
        Some(v) => {
            validate_timeline_config(v)?;
            Some(v.clone())
        }
        None => prev_timeline.filter(|v| v.is_object()),
    };
    let row_formatting_final: Option<Value> = match row_formatting {
        Some(Value::Null) => None,
        Some(v) => {
            validate_row_formatting_config(v)?;
            Some(v.clone())
        }
        None => prev_row_formatting.filter(|v| v.is_object()),
    };
    let summaries_final: Option<Value> = match summaries {
        Some(Value::Null) => None,
        Some(v) => {
            validate_summaries_config(v)?;
            Some(v.clone())
        }
        None => prev_summaries.filter(|v| v.is_object()),
    };
    let list_items_final: Option<Value> = match list_items {
        Some(Value::Null) => None,
        Some(v) => {
            validate_list_items(v)?;
            Some(v.clone())
        }
        None => prev_list_items.filter(|v| v.is_array()),
    };
    let open_mode_final: Option<String> = match open_mode {
        Some(Some(m)) => {
            if !VIEW_OPEN_MODES.contains(&m) {
                return Err(format!("unknown open_mode '{m}' (expected page|modal|panel)"));
            }
            Some(m.to_string())
        }
        Some(None) => None,
        None => prev_open_mode.filter(|m| VIEW_OPEN_MODES.contains(&m.as_str())),
    };
    let mut ast = serde_json::Map::new();
    ast.insert("source".into(), json!({"kind": "table", "table_id": tid}));
    ast.insert("filter".into(), filter_final.clone());
    if let Some(cols) = &visible_final {
        ast.insert("select".into(), cols.clone());
    }
    if !hidden_columns_final.is_empty() {
        ast.insert("hidden_columns".into(), Value::Array(hidden_columns_final.clone()));
    }
    if let Some(s) = &sort_final {
        ast.insert("sort".into(), s.clone());
    }
    if let Some(g) = &group_by_final {
        ast.insert("group_by".into(), g.clone());
    }
    if !hidden_groups_final.is_empty() {
        ast.insert("hidden_groups".into(), Value::Array(hidden_groups_final.clone()));
    }
    if hide_ungrouped_final {
        ast.insert("hide_ungrouped".into(), Value::Bool(true));
    }
    if !group_order_final.is_empty() {
        ast.insert("group_order".into(), Value::Array(group_order_final.clone()));
    }
    if let Some(li) = &list_items_final {
        ast.insert("list_items".into(), li.clone());
    }
    if let Some(b) = &board_final {
        ast.insert("board".into(), b.clone());
    }
    if let Some(c) = &calendar_final {
        ast.insert("calendar".into(), c.clone());
    }
    if let Some(d) = &dashboard_final {
        ast.insert("dashboard".into(), d.clone());
    }
    if let Some(t) = &timeline_final {
        ast.insert("timeline".into(), t.clone());
    }
    if let Some(rf) = &row_formatting_final {
        ast.insert("row_formatting".into(), rf.clone());
    }
    if let Some(sm) = &summaries_final {
        ast.insert("summaries".into(), sm.clone());
    }
    if let Some(m) = &open_mode_final {
        ast.insert("open_mode".into(), json!(m));
    }
    let query = json!({"ast": Value::Object(ast)});
    let mut fields = serde_json::Map::new();
    fields.insert("name".into(), json!(name_final));
    fields.insert("layout".into(), json!(layout_final));
    fields.insert("table_id".into(), json!(tid));
    fields.insert("query".into(), query);
    // Always written: null clears, absent keeps (db.rs knows the difference).
    match &icon_final {
        Some(i) => fields.insert("icon".into(), json!(i)),
        None => fields.insert("icon".into(), Value::Null),
    };
    if let Some(cols) = &visible_final {
        fields.insert("visible_columns".into(), cols.clone());
    } else {
        // Explicit null clears a previous projection on the SQL mirror.
        fields.insert("visible_columns".into(), Value::Null);
    }
    let op = local_op_node(sync_root, &view_id, "view", "upsert", Value::Object(fields));
    write_segment_ops(sync_root, vec![op])?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;

    Ok(json!({
        "id": view_id, "table_id": tid, "name": name_final,
        "filter": filter_final,
        "visible_columns": visible_final.unwrap_or(Value::Null),
        "hidden_columns": Value::Array(hidden_columns_final),
        "sort": sort_final.unwrap_or(Value::Null),
        "group_by": group_by_final.unwrap_or(Value::Null),
        "hidden_groups": Value::Array(hidden_groups_final),
        "hide_ungrouped": hide_ungrouped_final,
        "group_order": Value::Array(group_order_final),
        "icon": match &icon_final { Some(i) => json!(i), None => Value::Null },
        "layout": layout_final,
        "list_items": list_items_final.unwrap_or(Value::Null),
        "board": board_final.unwrap_or(Value::Null),
        "calendar": calendar_final.unwrap_or(Value::Null),
        "dashboard": dashboard_final.unwrap_or(Value::Null),
        "timeline": timeline_final.unwrap_or(Value::Null),
        "row_formatting": row_formatting_final.unwrap_or(Value::Null),
        "summaries": summaries_final.unwrap_or(Value::Null),
        "open_mode": match &open_mode_final { Some(m) => json!(m), None => Value::Null },
    }))
}

/// Soft-delete a saved view. If it was its table's active view, the active
/// view is cleared in the same segment. Respects the table's lock.
pub fn delete_view(sync_root: &Path, conn: &mut Connection, id: &str) -> Result<Value, String> {
    let tid: String = conn
        .query_row("SELECT table_id FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![id], |r| r.get::<_, Option<String>>(0))
        .ok()
        .flatten()
        .filter(|t| !t.is_empty())
        .ok_or_else(|| format!("view {id} not found"))?;
    if !database_exists(conn, &tid) {
        return Err(format!("database {tid} not found"));
    }
    ensure_table_unlocked(conn, &tid)?;
    let active_id: Option<String> = conn
        .query_row("SELECT active_view_id FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![tid], |r| r.get(0))
        .ok()
        .flatten();
    let mut ops = Vec::new();
    if active_id.as_deref() == Some(id) {
        ops.push(local_op_node(sync_root, &tid, "table", "upsert", json!({"active_view_id": null})));
    }
    ops.push(local_op_node(sync_root, id, "view", "del", json!({})));
    write_segment_ops(sync_root, ops)?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"deleted": id}))
}

/// Select the active view of a database (null/"" = all rows). Persisted as a
/// `table` field in the op-log; respects lock/readonly.
pub fn set_view(sync_root: &Path, conn: &mut Connection, table_id: &str, view_id: Option<&str>) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let view_id = view_id.filter(|s| !s.is_empty() && *s != ACTIVE_VIEW_ALL);
    if let Some(vid) = view_id {
        let owner: Option<String> = conn
            .query_row("SELECT table_id FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| r.get(0))
            .ok()
            .flatten();
        match owner.as_deref() {
            None => return Err(format!("view {vid} not found")),
            Some(o) if o != table_id => return Err(format!("view {vid} does not belong to table {table_id}")),
            Some(_) => {}
        }
    }
    // Explicit "All rows" is stored as a sentinel so it is distinct from
    // "never chosen" (which defaults to the first tab).
    let stored = view_id.unwrap_or(ACTIVE_VIEW_ALL);
    write_table_fields_segment(sync_root, table_id, json!({"active_view_id": stored}))?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    let resolved = active_view_id(conn, table_id);
    Ok(json!({"active_view_id": resolved}))
}

/// Persist the tab order of a database's saved views (`ids`: view ids in
/// display order; unknown ids ignored, omitted live views keep name order
/// after the listed ones).
pub fn reorder_views(sync_root: &Path, conn: &mut Connection, table_id: &str, ids: &[String]) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let mut out: Vec<String> = Vec::new();
    for id in ids {
        if !out.contains(id) && view_is_live(conn, table_id, id) {
            out.push(id.clone());
        }
    }
    write_table_fields_segment(sync_root, table_id, json!({"view_order": out}))?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"ids": out}))
}

/// Minimum allowed per-view manual max width (px). There is no upper limit.
pub const MIN_MAX_WIDTH: i64 = 320;

/// Set per-view layout options on a page (frontmatter) or database (table op).
/// Only the provided fields are updated; values are validated. Respects locks.
pub fn set_view_options(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, density: Option<&str>, font: Option<&str>, toc: Option<bool>, max_width: Option<Option<i64>>, row_limit: Option<Option<i64>>, view_tabs_position: Option<&str>, view_tabs_visibility: Option<&str>, hide_all_rows: Option<bool>, show_view_counts: Option<bool>, layout: Option<&str>, list_items: Option<&Value>, board: Option<&Value>, calendar: Option<&Value>, dashboard: Option<&Value>, timeline: Option<&Value>, row_formatting: Option<&Value>, summaries: Option<&Value>, page_layout: Option<&Value>, open_mode: Option<Option<&str>>) -> Result<Value, String> {
    if let Some(l) = layout {
        if !VIEW_LAYOUTS.contains(&l) {
            return Err(format!("unknown layout '{l}' (expected table|list|board|calendar|dashboard|timeline)"));
        }
    }
    if let Some(b) = board {
        if !b.is_null() {
            validate_board_config(b)?;
        }
    }
    if let Some(c) = calendar {
        if !c.is_null() {
            validate_calendar_config(c)?;
        }
    }
    if let Some(d) = dashboard {
        if !d.is_null() {
            validate_dashboard_config(d)?;
        }
    }
    if let Some(tl) = timeline {
        if !tl.is_null() {
            validate_timeline_config(tl)?;
        }
    }
    if let Some(rf) = row_formatting {
        if !rf.is_null() {
            validate_row_formatting_config(rf)?;
        }
    }
    if let Some(sm) = summaries {
        if !sm.is_null() {
            validate_summaries_config(sm)?;
        }
    }
    if let Some(pl) = page_layout {
        if !pl.is_null() {
            validate_page_layout_config(pl)?;
        }
    }
    if let Some(li) = list_items {
        if !li.is_null() {
            validate_list_items(li)?;
        }
    }
    if let Some(Some(n)) = row_limit {
        if n <= 0 {
            return Err(format!("invalid row_limit '{n}' (expected a positive integer or null)"));
        }
    }
    if let Some(p) = view_tabs_position {
        if !VIEW_TABS_POSITIONS.contains(&p) {
            return Err(format!("invalid view_tabs_position '{p}' (expected left|top)"));
        }
    }
    if let Some(v) = view_tabs_visibility {
        if !VIEW_TABS_VISIBILITIES.contains(&v) {
            return Err(format!("invalid view_tabs_visibility '{v}' (expected visible|auto|hidden)"));
        }
    }
    if let Some(Some(m)) = open_mode {
        if !VIEW_OPEN_MODES.contains(&m) {
            return Err(format!("invalid open_mode '{m}' (expected page|modal|panel)"));
        }
    }
    if let Some(d) = density {
        if !DENSITIES.contains(&d) {
            return Err(format!("invalid density '{d}' (expected compact|normal|comfy)"));
        }
    }
    if let Some(f) = font {
        if !FONTS.contains(&f) {
            return Err(format!("invalid font '{f}' (expected sans|serif|mono)"));
        }
    }
    if let Some(Some(w)) = max_width {
        if w < MIN_MAX_WIDTH {
            return Err(format!("invalid max_width '{w}' (minimum {MIN_MAX_WIDTH} px)"));
        }
    }
    match kind {
        "page" => {
            if find_page_file(&sync_root.join("docs"), id).is_none() {
                return Err(format!("page {id} not found"));
            }
            ensure_page_unlocked(sync_root, id)?;
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let mut ov = serde_json::Map::new();
            if let Some(d) = density { ov.insert("density".into(), json!(d)); }
            if let Some(f) = font { ov.insert("font".into(), json!(f)); }
            if let Some(t) = toc { ov.insert("toc".into(), json!(t)); }
            if let Some(mw) = max_width { ov.insert("max_width".into(), match mw { Some(w) => json!(w), None => Value::Null }); }
            let saved = save_page(sync_root, id, &title, &body, Some(&Value::Object(ov)), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(saved.get("view").cloned().unwrap_or_else(|| page_view(&serde_json::Map::new())))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            let mut fields = serde_json::Map::new();
            if let Some(d) = density { fields.insert("density".into(), json!(d)); }
            if let Some(f) = font { fields.insert("font".into(), json!(f)); }
            if let Some(t) = toc { fields.insert("toc".into(), json!(t)); }
            if let Some(mw) = max_width { fields.insert("max_width".into(), match mw { Some(w) => json!(w), None => Value::Null }); }
            if let Some(rl) = row_limit { fields.insert("row_limit".into(), match rl { Some(n) => json!(n), None => Value::Null }); }
            if let Some(p) = view_tabs_position { fields.insert("view_tabs_position".into(), json!(p)); }
            if let Some(v) = view_tabs_visibility { fields.insert("view_tabs_visibility".into(), json!(v)); }
            if let Some(h) = hide_all_rows { fields.insert("hide_all_rows".into(), json!(h)); }
            if let Some(sv) = show_view_counts { fields.insert("show_view_counts".into(), json!(sv)); }
            if let Some(l) = layout { fields.insert("layout".into(), json!(l)); }
            if let Some(li) = list_items { fields.insert("list_items".into(), if li.is_null() { Value::Null } else { li.clone() }); }
            if let Some(bd) = board { fields.insert("board".into(), if bd.is_null() { Value::Null } else { bd.clone() }); }
            if let Some(cal) = calendar { fields.insert("calendar".into(), if cal.is_null() { Value::Null } else { cal.clone() }); }
            if let Some(d) = dashboard { fields.insert("dashboard".into(), if d.is_null() { Value::Null } else { d.clone() }); }
            if let Some(tl) = timeline { fields.insert("timeline".into(), if tl.is_null() { Value::Null } else { tl.clone() }); }
            if let Some(rf) = row_formatting { fields.insert("row_formatting".into(), if rf.is_null() { Value::Null } else { rf.clone() }); }
            if let Some(sm) = summaries { fields.insert("summaries".into(), if sm.is_null() { Value::Null } else { sm.clone() }); }
            if let Some(pl) = page_layout { fields.insert("page_layout".into(), if pl.is_null() { Value::Null } else { pl.clone() }); }
            if let Some(om) = open_mode { fields.insert("open_mode".into(), match om { Some(m) => json!(m), None => Value::Null }); }
            if !fields.is_empty() {
                write_table_fields_segment(sync_root, id, Value::Object(fields))?;
                crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            }
            Ok(table_view(conn, id))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}
