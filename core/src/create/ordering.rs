//! Row/column ordering, option colors, ancestors and date config.
use super::*;

/// Row ids of a table in custom row order: rows with a numeric `position`
/// row-field first (ascending), then rows without a position in insertion
/// order (rowid).
pub fn ordered_row_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    // One query loads every row and its optional `position` field (previously
    // this ran one scalar query per row, which dominated large table loads).
    let mut stmt = match conn.prepare(
        "SELECT r.id, r.rowid, s.value_json
         FROM rows r
         LEFT JOIN row_field_scalar s
           ON s.row_id = r.id AND s.overlay = r.overlay AND s.field_key = 'position' AND s.deleted = 0
         WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = ''
         ORDER BY r.rowid",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let base: Vec<(String, i64, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, Option<String>>(2)?)))
        .map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();
    let mut with_pos: Vec<(f64, i64, String)> = Vec::new();
    let mut no_pos: Vec<(i64, String)> = Vec::new();
    for (id, rid, pos_raw) in base {
        let pos: Option<f64> = pos_raw
            .and_then(|t| serde_json::from_str::<Value>(&t).ok())
            .and_then(|v| v.as_f64());
        match pos {
            Some(p) => with_pos.push((p, rid, id)),
            None => no_pos.push((rid, id)),
        }
    }
    with_pos.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal).then(a.1.cmp(&b.1)));
    no_pos.sort_by_key(|x| x.0);
    let mut out: Vec<String> = with_pos.into_iter().map(|x| x.2).collect();
    out.extend(no_pos.into_iter().map(|x| x.1));
    out
}

/// Move a row to `index` in the table's custom row order. Rewrites the
/// sequential `position` row-field for every row whose position changed
/// (one op per row, single segment).
pub fn move_row(sync_root: &Path, conn: &mut Connection, row_id: &str, index: usize) -> Result<Value, String> {
    move_row_in_table(sync_root, conn, row_id, index, None)
}

/// Move a row in the shared source row order; `table_id` may be an extension
/// context for the lock check.
pub fn move_row_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, index: usize, context_table: Option<&str>) -> Result<Value, String> {
    let table_id: Option<String> = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get(0))
        .ok();
    let Some(table_id) = table_id else {
        return Err(format!("row {row_id} not found"));
    };
    if let Some(tid) = context_table {
        if !table_exists_id(conn, tid) {
            return Err(format!("table {tid} not found"));
        }
        if row_owner_table(conn, tid) != table_id {
            return Err(format!("row {row_id} not found in table {tid}"));
        }
        ensure_table_context_unlocked(conn, tid)?;
    } else {
        ensure_table_unlocked(conn, &table_id)?;
    }
    ensure_table_unlocked(conn, &table_id)?;
    let mut ids = ordered_row_ids(conn, &table_id);
    let Some(cur) = ids.iter().position(|x| x == row_id) else {
        return Err(format!("row {row_id} not found"));
    };
    ids.remove(cur);
    let at = index.min(ids.len());
    ids.insert(at, row_id.to_string());
    let node = crate::node::node_id(sync_root)?;
    let mut ops: Vec<Value> = Vec::new();
    for (i, rid) in ids.iter().enumerate() {
        let cur_pos: Option<f64> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = 'position' AND overlay = '' AND deleted = 0",
                rusqlite::params![rid],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok())
            .and_then(|v| v.as_f64());
        if cur_pos == Some(i as f64) {
            continue;
        }
        let hlc = hlc_now();
        let mut f = serde_json::Map::new();
        f.insert("position".into(), json!(i));
        let mut fh = serde_json::Map::new();
        fh.insert("position".into(), json!(hlc));
        ops.push(json!({
            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
            "entity_id": rid, "entity_type": "row", "op": "upsert",
            "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
        }));
    }
    if !ops.is_empty() {
        write_and_ingest(sync_root, conn, ops)?;
    }
    Ok(json!({"row_id": row_id, "table_id": table_id, "index": at}))
}

// ---- Column option lists (select / multi-select options) -------------------
// Options live on the column's config: `config.options = [{name, color}]`
// (array order = display order). Colors come from OPTION_COLORS.

pub const OPTION_COLORS: [&str; 9] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

pub(super) fn option_color_for(name: &str) -> &'static str {
    let mut h: u32 = 0;
    for b in name.bytes() {
        h = h.wrapping_mul(31).wrapping_add(b as u32);
    }
    OPTION_COLORS[(h as usize) % OPTION_COLORS.len()]
}

/// Default color for a newly added option: first unused palette color, or if
/// every color is already used, the least-used color (first in palette order
/// on ties). Duplicate colors are allowed.
pub(super) fn next_option_color(options: &[Value]) -> &'static str {
    let mut counts = [0usize; OPTION_COLORS.len()];
    for o in options {
        if let Some(c) = o.get("color").and_then(|v| v.as_str()) {
            if let Some(i) = OPTION_COLORS.iter().position(|x| *x == c) {
                counts[i] += 1;
            }
        }
    }
    let mut best = 0usize;
    for i in 1..OPTION_COLORS.len() {
        if counts[i] < counts[best] { best = i; }
    }
    OPTION_COLORS[best]
}

pub(super) fn column_config(conn: &Connection, table_id: &str, key: &str) -> Value {
    let raw: Option<String> = conn
        .query_row(
            "SELECT config_json FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
            rusqlite::params![table_id, key],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    raw.and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or_else(|| json!({}))
}

pub(super) fn column_options_of(cfg: &Value) -> Vec<Value> {
    cfg.get("options")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|o| {
                    let name = o.get("name").and_then(|n| n.as_str())?;
                    let color = o.get("color").and_then(|c| c.as_str()).filter(|c| OPTION_COLORS.contains(c)).unwrap_or_else(|| option_color_for(name));
                    Some(json!({"name": name, "color": color}))
                })
                .collect()
        })
        .unwrap_or_default()
}

pub(super) fn write_column_options(sync_root: &Path, conn: &mut Connection, column_id: &str, table_id: &str, key: &str, old_cfg: &Value, options: &[Value], sort_order: Option<i64>) -> Result<(), String> {
    let mut cfg = old_cfg.as_object().cloned().unwrap_or_default();
    cfg.insert("options".into(), Value::Array(options.to_vec()));
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    if let Some(so) = sort_order { fields.insert("sort_order".into(), json!(so)); }
    let label: String = conn.query_row("SELECT COALESCE(label, key) FROM columns WHERE id = ?1 AND overlay = ''", rusqlite::params![column_id], |r| r.get(0)).unwrap_or_else(|_| key.to_string());
    fields.insert("label".into(), json!(label));
    let ftype: String = conn.query_row("SELECT field_type FROM columns WHERE id = ?1 AND overlay = ''", rusqlite::params![column_id], |r| r.get(0)).unwrap_or_else(|_| "scalar".into());
    fields.insert("field_type".into(), json!(ftype));
    fields.insert("config".into(), Value::Object(cfg));
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, column_id, "column", "upsert", Value::Object(fields))])?;
    Ok(())
}

pub(super) fn current_cell_members(conn: &Connection, row_id: &str, key: &str) -> Vec<String> {
    let mut stmt = match conn.prepare(
        "SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    stmt.query_map(rusqlite::params![row_id, key], |r| r.get::<_, String>(0))
        .map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default()
}

pub(super) fn current_scalar_value(conn: &Connection, row_id: &str, key: &str) -> Option<Value> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
            rusqlite::params![row_id, key],
            |r| r.get::<_, Option<String>>(0),
        )
        .ok()
        .flatten();
    raw.and_then(|t| serde_json::from_str::<Value>(&t).ok())
}

pub(super) fn table_row_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY rowid")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Add an option to a column's option list (rejects duplicates).
pub fn add_column_option(sync_root: &Path, conn: &mut Connection, column_id: &str, name: &str, color: Option<&str>) -> Result<Value, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("option name is required".into());
    }
    let Some((table_id, key, _label, _ftype, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let cfg = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or_else(|| json!({}));
    if let Some(c) = color {
        if !OPTION_COLORS.contains(&c) {
            return Err(format!("invalid color '{c}' (expected one of {})", OPTION_COLORS.join("|")));
        }
    }
    let mut options = column_options_of(&cfg);
    if options.iter().any(|o| o["name"].as_str() == Some(name)) {
        return Err(format!("option '{name}' already exists"));
    }
    let color = color.map(|c| c.to_string()).unwrap_or_else(|| next_option_color(&options).to_string());
    options.push(json!({"name": name, "color": color}));
    write_column_options(sync_root, conn, column_id, &table_id, &key, &cfg, &options, sort_order)?;
    Ok(json!({"options": options}))
}

/// Rename an option and rename it in every row that uses it.
pub fn rename_column_option(sync_root: &Path, conn: &mut Connection, column_id: &str, from: &str, to: &str) -> Result<Value, String> {
    let to = to.trim();
    if to.is_empty() {
        return Err("option name is required".into());
    }
    let Some((table_id, key, _label, ftype, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let cfg = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or_else(|| json!({}));
    let mut options = column_options_of(&cfg);
    let Some(idx) = options.iter().position(|o| o["name"].as_str() == Some(from)) else {
        return Err(format!("option '{from}' not found"));
    };
    if from != to && options.iter().any(|o| o["name"].as_str() == Some(to)) {
        return Err(format!("option '{to}' already exists"));
    }
    options[idx]["name"] = json!(to);
    write_column_options(sync_root, conn, column_id, &table_id, &key, &cfg, &options, sort_order)?;
    // Cascade to every row that has the old option.
    let mut affected = 0usize;
    for rid in table_row_ids(conn, &table_id) {
        if ftype == "set" || ftype == "edge_ref" || ftype == "ordered_list" {
            let cur = current_cell_members(conn, &rid, &key);
            if cur.iter().any(|m| m == from) {
                let mut next: Vec<String> = Vec::new();
                for m in &cur {
                    let v = if m == from { to.to_string() } else { m.clone() };
                    if !next.contains(&v) { next.push(v); }
                }
                set_cell_in_table(sync_root, conn, &rid, &key, &json!(next), Some(&table_id))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(from) {
            set_cell_in_table(sync_root, conn, &rid, &key, &json!(to), Some(&table_id))?;
            affected += 1;
        }
    }
    Ok(json!({"renamed": affected, "options": options}))
}

/// Delete an option from the column's list and from every row that uses it.
pub fn delete_column_option(sync_root: &Path, conn: &mut Connection, column_id: &str, name: &str) -> Result<Value, String> {
    let Some((table_id, key, _label, ftype, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let cfg = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or_else(|| json!({}));
    let mut options = column_options_of(&cfg);
    let before = options.len();
    options.retain(|o| o["name"].as_str() != Some(name));
    if options.len() == before {
        return Err(format!("option '{name}' not found"));
    }
    write_column_options(sync_root, conn, column_id, &table_id, &key, &cfg, &options, sort_order)?;
    let mut affected = 0usize;
    for rid in table_row_ids(conn, &table_id) {
        if ftype == "set" || ftype == "edge_ref" || ftype == "ordered_list" {
            let cur = current_cell_members(conn, &rid, &key);
            if cur.iter().any(|m| m == name) {
                let next: Vec<String> = cur.into_iter().filter(|m| m != name).collect();
                set_cell_in_table(sync_root, conn, &rid, &key, &json!(next), Some(&table_id))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(name) {
            set_cell_in_table(sync_root, conn, &rid, &key, &Value::Null, Some(&table_id))?;
            affected += 1;
        }
    }
    Ok(json!({"affected": affected, "options": options}))
}

/// Set the background color of an option.
pub fn set_column_option_color(sync_root: &Path, conn: &mut Connection, column_id: &str, name: &str, color: &str) -> Result<Value, String> {
    if !OPTION_COLORS.contains(&color) {
        return Err(format!("invalid color '{color}' (expected one of {})", OPTION_COLORS.join("|")));
    }
    let Some((table_id, key, _label, _ftype, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let cfg = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or_else(|| json!({}));
    let mut options = column_options_of(&cfg);
    let Some(idx) = options.iter().position(|o| o["name"].as_str() == Some(name)) else {
        return Err(format!("option '{name}' not found"));
    };
    options[idx]["color"] = json!(color);
    write_column_options(sync_root, conn, column_id, &table_id, &key, &cfg, &options, sort_order)?;
    Ok(json!({"options": options}))
}

/// Reorder the option list to the given name order (unknown names ignored,
/// options not listed keep their relative order after the listed ones).
pub fn reorder_column_options(sync_root: &Path, conn: &mut Connection, column_id: &str, names: &[String]) -> Result<Value, String> {
    let Some((table_id, key, _label, _ftype, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let cfg = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or_else(|| json!({}));
    let options = column_options_of(&cfg);
    let mut out: Vec<Value> = Vec::new();
    let mut used: Vec<String> = Vec::new();
    for n in names {
        if !used.contains(n) {
            if let Some(o) = options.iter().find(|o| o["name"].as_str() == Some(n.as_str())) {
                out.push(o.clone());
                used.push(n.clone());
            }
        }
    }
    for o in &options {
        let n = o["name"].as_str().unwrap_or("");
        if !used.iter().any(|u| u == n) {
            out.push(o.clone());
        }
    }
    write_column_options(sync_root, conn, column_id, &table_id, &key, &cfg, &out, sort_order)?;
    Ok(json!({"options": out}))
}

/// Reorder a table's columns: given column ids come first in that order
/// (unknown ids ignored, duplicates dropped); unlisted columns keep their
/// relative order after them. Writes `sort_order` on every column op.
pub fn reorder_columns(sync_root: &Path, conn: &mut Connection, table_id: &str, ids: &[String]) -> Result<Value, String> {
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_context_unlocked(conn, table_id)?;
    let current: Vec<(String, String, String, String, Option<String>, Option<i64>)> = {
        let mut stmt = conn
            .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json, sort_order FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))
            .map_err(|e| e.to_string())?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let mut ordered: Vec<(String, String, String, String, Option<String>, Option<i64>)> = Vec::new();
    let mut used: Vec<String> = Vec::new();
    for id in ids {
        if used.contains(id) { continue; }
        if let Some(c) = current.iter().find(|c| &c.0 == id) {
            ordered.push(c.clone());
            used.push(id.clone());
        }
    }
    for c in &current {
        if !used.contains(&c.0) { ordered.push(c.clone()); }
    }
    let mut ops: Vec<Value> = Vec::new();
    for (i, (cid, key, label, ftype, cfg, old_so)) in ordered.iter().enumerate() {
        if *old_so == Some(i as i64) { continue; }
        let mut fields = serde_json::Map::new();
        fields.insert("table_id".into(), json!(table_id));
        fields.insert("key".into(), json!(key));
        fields.insert("label".into(), json!(label));
        fields.insert("field_type".into(), json!(ftype));
        if let Some(c) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) {
            fields.insert("config".into(), c);
        }
        fields.insert("sort_order".into(), json!(i));
        ops.push(local_op_node(sync_root, cid, "column", "upsert", Value::Object(fields)));
    }
    if !ops.is_empty() {
        write_and_ingest(sync_root, conn, ops)?;
    }
    let order: Vec<String> = ordered.iter().map(|c| c.0.clone()).collect();
    Ok(json!({"ids": order}))
}

/// Ancestor breadcrumb chain of a page or database, root-first: walks
/// `parent` (pages/row pages: `parent` frontmatter — a page id or a table id)
/// and `parent_id` (databases) up to the root. Handles row pages (hidden from
/// the sidebar) and databases nested in pages; cycle-safe. Each entry is
/// `{kind, id, title, icon, icon_image, icon_color}`.
pub fn ancestor_chain(sync_root: &Path, conn: &Connection, kind: &str, id: &str) -> Vec<Value> {
    fn page_parent(sync_root: &Path, page_id: &str) -> Option<(serde_json::Map<String, Value>, Option<String>)> {
        let docs_dir = sync_root.join("docs");
        let (_, _, fm, _) = find_page_file(&docs_dir, page_id)?;
        let parent = fm.get("parent").and_then(|v| v.as_str()).map(|s| s.to_string()).filter(|s| !s.is_empty());
        Some((fm, parent))
    }
    fn table_row(conn: &Connection, table_id: &str) -> Option<(String, Value, Value, Value, Option<String>)> {
        conn.query_row(
            "SELECT COALESCE(name, 'Untitled'), icon, icon_image, icon_color, parent_id FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''",
            rusqlite::params![table_id],
            |r| Ok((
                r.get::<_, String>(0)?,
                r.get::<_, Option<String>>(1)?.map(Value::String).unwrap_or(Value::Null),
                r.get::<_, Option<String>>(2)?.map(Value::String).unwrap_or(Value::Null),
                r.get::<_, Option<String>>(3)?.map(Value::String).unwrap_or(Value::Null),
                r.get::<_, Option<String>>(4)?,
            )),
        )
        .ok()
    }
    // Starting parent of the element itself.
    let mut cur: Option<String> = match kind {
        "database" => table_row(conn, id).and_then(|t| t.4),
        _ => page_parent(sync_root, id).and_then(|(_, p)| p),
    };
    let mut seen: Vec<String> = vec![id.to_string()];
    let mut out: Vec<Value> = Vec::new();
    let mut guard = 0;
    while let Some(pid) = cur {
        guard += 1;
        if guard > 100 || seen.contains(&pid) { break; }
        seen.push(pid.clone());
        if let Some((name, icon, icon_image, icon_color, parent)) = table_row(conn, &pid) {
            out.push(json!({"kind": "database", "id": pid, "title": name,
                "icon": icon, "icon_image": icon_image, "icon_color": icon_color}));
            cur = parent;
        } else if let Some((fm, parent)) = page_parent(sync_root, &pid) {
            let title = fm.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled").to_string();
            let field = |k: &str| fm.get(k).filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
            out.push(json!({"kind": "page", "id": pid, "title": title,
                "icon": field("icon"), "icon_image": field("icon_image"), "icon_color": field("icon_color")}));
            cur = parent;
        } else {
            break;
        }
    }
    out.reverse();
    out
}

// ---- Date property options -------------------------------------------------
// Columns of type `date` can carry `config.date = {format, default, value, dynamic}`:
//   format: "date" (YYYY-MM-DD, default) | "datetime" (YYYY-MM-DDTHH:MM) | "range" (start/end)
//   default: "none" (default) | "static" (value) | "dynamic" (relative to today)

pub const DATE_FORMATS: [&str; 3] = ["date", "datetime", "range"];
pub const DATE_DYNAMICS: [&str; 6] = ["today", "tomorrow", "yesterday", "in_1_week", "in_1_month", "in_1_year"];

pub(super) fn valid_date_only(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b[..4].iter().all(|c| c.is_ascii_digit()) && b[5..7].iter().all(|c| c.is_ascii_digit()) && b[8..].iter().all(|c| c.is_ascii_digit())
}
pub(super) fn valid_datetime(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 16 || b[10] != b'T' || b[13] != b':' { return false; }
    valid_date_only(&s[..10]) && b[11..13].iter().all(|c| c.is_ascii_digit()) && b[14..].iter().all(|c| c.is_ascii_digit())
}
/// A stored date value is valid for the given format.
pub fn valid_date_value(format: &str, v: &str) -> bool {
    match format {
        "datetime" => valid_datetime(v),
        "range" => {
            let Some((a, b)) = v.split_once('/') else { return false };
            (a.is_empty() || valid_date_only(a)) && (b.is_empty() || valid_date_only(b)) && !(a.is_empty() && b.is_empty())
        }
        _ => valid_date_only(v),
    }
}

/// Validate a `config.date` object (if present). Returns the normalized
/// (format, default, value, dynamic).
pub fn validate_date_config(cfg: &Value) -> Result<(), String> {
    let Some(d) = cfg.get("date") else { return Ok(()) };
    if d.is_null() { return Ok(()); }
    let Some(obj) = d.as_object() else { return Err("date config must be an object".into()); };
    let format = obj.get("format").and_then(|v| v.as_str()).unwrap_or("date");
    if !DATE_FORMATS.contains(&format) { return Err(format!("invalid date format '{format}' (expected {})", DATE_FORMATS.join("|"))); }
    // Optional display style: friendly (default) | iso | pattern (custom tokens).
    let display = obj.get("display").and_then(|v| v.as_str()).unwrap_or("friendly");
    if !["friendly", "iso", "pattern"].contains(&display) {
        return Err(format!("invalid date display '{display}' (expected friendly|iso|pattern)"));
    }
    if display == "pattern" {
        let pat = obj.get("pattern").and_then(|v| v.as_str()).unwrap_or("");
        if pat.trim().is_empty() { return Err("custom date display requires a pattern".into()); }
    }
    // Optional recurrence: { every: 1..=9999, unit: day|week|month|year }.
    if let Some(rec) = obj.get("recurrence") {
        if !rec.is_null() {
            let Some(robj) = rec.as_object() else { return Err("date recurrence must be an object".into()); };
            let unit = robj.get("unit").and_then(|v| v.as_str()).unwrap_or("");
            if !["day", "week", "month", "year"].contains(&unit) {
                return Err(format!("invalid date recurrence unit '{unit}' (expected day|week|month|year)"));
            }
            let every = robj.get("every").and_then(|v| v.as_u64()).unwrap_or(0);
            if !(1..=9999).contains(&every) {
                return Err("date recurrence every must be an integer between 1 and 9999".into());
            }
        }
    }
    let def = obj.get("default").and_then(|v| v.as_str()).unwrap_or("none");
    match def {
        "none" => {}
        "static" => {
            let v = obj.get("value").and_then(|v| v.as_str()).unwrap_or("");
            if v.is_empty() { return Err("static date default requires a value".into()); }
            if !valid_date_value(format, v) { return Err(format!("invalid static date '{v}' for format {format}")); }
        }
        "dynamic" => {
            let tok = obj.get("dynamic").and_then(|v| v.as_str()).unwrap_or("");
            if !DATE_DYNAMICS.contains(&tok) { return Err(format!("invalid dynamic date '{tok}' (expected {})", DATE_DYNAMICS.join("|"))); }
        }
        other => return Err(format!("invalid date default '{other}' (expected none|static|dynamic)")),
    }
    Ok(())
}

/// Resolve a date column's default at unix time `now_secs` (UTC) → the cell
/// value to set on a new row, or None when there is no default.
pub fn resolve_date_default_at(cfg: &Value, now_secs: i64) -> Option<String> {
    let d = cfg.get("date")?.as_object()?;
    let format = d.get("format").and_then(|v| v.as_str()).unwrap_or("date");
    match d.get("default").and_then(|v| v.as_str()).unwrap_or("none") {
        "static" => d.get("value").and_then(|v| v.as_str()).filter(|v| !v.is_empty()).map(|s| s.to_string()),
        "dynamic" => {
            let tok = d.get("dynamic").and_then(|v| v.as_str()).unwrap_or("today");
            let (days, use_now_time) = match tok {
                "tomorrow" => (1, false),
                "yesterday" => (-1, false),
                "in_1_week" => (7, false),
                "in_1_month" => (30, false),
                "in_1_year" => (365, false),
                _ => (0, true), // today
            };
            let secs = now_secs + days * 86400;
            let (y, mo, da, h, mi, _s) = crate::db::civil_from_unix_pub(secs);
            let date = format!("{y:04}-{mo:02}-{da:02}");
            match format {
                "datetime" => {
                    if use_now_time {
                        Some(format!("{date}T{h:02}:{mi:02}"))
                    } else {
                        Some(format!("{date}T00:00"))
                    }
                }
                "range" => Some(format!("{date}/")),
                _ => Some(date),
            }
        }
        _ => None,
    }
}

pub fn resolve_date_default(cfg: &Value) -> Option<String> {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    resolve_date_default_at(cfg, secs)
}

/// Date-column keys of a table with their resolved defaults (for `add_row`).
pub(super) fn table_date_defaults(conn: &Connection, table_id: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for col in effective_columns(conn, table_id) {
        let Some(cfgv) = col.config_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) else { continue };
        if cfgv.get("prop_type").and_then(|v| v.as_str()) != Some("date") { continue; }
        if let Some(v) = resolve_date_default(&cfgv) { out.push((col.key, v)); }
    }
    out
}

