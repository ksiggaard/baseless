//! Query, view rendering and AST evaluation helpers for the protocol layer.
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

/// Column definitions of a table for editing UI (id/key/label/type/config).
pub(super) fn table_column_defs(conn: &Connection, table_id: &str) -> Result<Value, String> {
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

pub(super) fn query_rows(conn: &Connection, sql: &str) -> Result<Value, String> {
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
pub(super) fn view_row_counts(conn: &Connection, table_id: &str, views: &[Value], exclude_private: Option<&crate::privacy::PrivacySet>) -> Result<std::collections::HashMap<String, usize>, String> {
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
pub(super) fn collect_filter_field_keys(filter: &Value, out: &mut Vec<String>) {
    if let Some(field) = filter.get("field").and_then(|v| v.as_str()) {
        if !field.is_empty() { out.push(field.to_string()); }
    }
    if let Some(children) = filter.get("children").and_then(|v| v.as_array()) {
        for child in children { collect_filter_field_keys(child, out); }
    }
}

/// Collect column keys referenced by a dashboard config: chart roles, metric
/// fields, and widget filter fields.
pub(super) fn collect_dashboard_field_keys(dashboard: &Value, out: &mut Vec<String>) {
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
pub(super) fn collect_timeline_field_keys(timeline: &Value, out: &mut Vec<String>) {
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
pub(super) fn collect_date_column_keys(conn: &Connection, table_id: &str, out: &mut Vec<String>) {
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
pub(super) fn collect_row_formatting_field_keys(rf: &Value, out: &mut Vec<String>) {
    let Some(rules) = rf.get("rules").and_then(|v| v.as_array()) else { return; };
    for rule in rules {
        if let Some(filter) = rule.get("filter") {
            collect_filter_field_keys(filter, out);
        }
    }
}

/// Live views in the normalized shape used by `views` and `table.views`:
/// `{id, table_id, name, layout, filter, visible_columns, sort, dashboard, query}`.
pub(super) fn list_views(conn: &Connection, table_id: Option<&str>) -> Result<Vec<Value>, String> {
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
pub(super) fn render_view(conn: &Connection, view_id: &str) -> Result<Value, String> {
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

pub(super) fn project_columns(result: &Value, visible: &[String], defs: &[(String, String)]) -> Value {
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
pub(super) fn resolve_ref_titles_batch(conn: &Connection, ids: &HashSet<String>) -> HashMap<String, String> {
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

pub(super) fn execute_ast(conn: &Connection, ast: &Value, _active_overlays: &[String]) -> Result<Value, String> {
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
        // Row metadata lives in a reserved internal namespace while rows are
        // assembled: a column keyed `id` (e.g. an ID property) or `page` must
        // not overwrite the real row id/page before label-keyed projection.
        let meta_id = crate::row_model::row_meta_key("id");
        let meta_page = crate::row_model::row_meta_key("page");
        let meta_page_icon = crate::row_model::row_meta_key("page_icon");
        let meta_page_icon_image = crate::row_model::row_meta_key("page_icon_image");
        let meta_page_icon_color = crate::row_model::row_meta_key("page_icon_color");
        let meta_page_cover = crate::row_model::row_meta_key("page_cover");
        let mut out_rows: Vec<Value> = Vec::new();
        for row_id in &row_ids {
            let mut obj = Map::new();
            obj.insert(meta_id.clone(), Value::String(row_id.clone()));
            let row_scalars = scalars.get(row_id);
            // ADR-0010: every row references a page (row field `page`, hidden from columns).
            let page_id = row_scalars
                .and_then(|m| m.get("page"))
                .and_then(|v| v.as_ref())
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            if let Some(pid) = page_id {
                obj.insert(meta_page.clone(), Value::String(pid.clone()));
                let pv = doc_props.get(&pid).cloned().unwrap_or(Value::Null);
                obj.insert(meta_page_icon.clone(), pv.get("icon").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(meta_page_icon_image.clone(), pv.get("icon_image").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(meta_page_icon_color.clone(), pv.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
                obj.insert(meta_page_cover.clone(), pv.get("cover").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null));
            } else {
                obj.insert(meta_page.clone(), Value::Null);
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
                    o.insert("id".into(), row.get(&meta_id).cloned().unwrap_or(Value::Null));
                    o.insert("page".into(), row.get(&meta_page).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon".into(), row.get(&meta_page_icon).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_image".into(), row.get(&meta_page_icon_image).cloned().unwrap_or(Value::Null));
                    o.insert("page_icon_color".into(), row.get(&meta_page_icon_color).cloned().unwrap_or(Value::Null));
                    o.insert("page_cover".into(), row.get(&meta_page_cover).cloned().unwrap_or(Value::Null));
                }
                Value::Object(o)
            })
            .collect();
        return Ok(json!({"columns": labels, "rows": rows}));
    }

    // doc_ref source: simple SQL over the shadow table.
    query_rows(conn, "SELECT id, title, summary, tags_json FROM doc_ref WHERE active = 1 ORDER BY title")
}

pub(super) fn match_filter(row: &Value, f: &Value) -> bool {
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

pub(super) fn sort_rows(rows: &mut [Value], sort: &[Value]) {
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

pub(super) fn compare_values(a: &Value, b: &Value) -> std::cmp::Ordering {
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
