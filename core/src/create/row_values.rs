//! Button/ID validation, row properties, cells and title sync.
use super::*;

/// Property types a database column can declare via `config.prop_type`
/// (the database-style "Add column" types).
pub const COLUMN_PROPERTY_TYPES: [&str; 17] = [
    "text", "number", "select", "multi_select", "date", "files", "checkbox",
    "url", "email", "phone", "long_text", "relation", "place", "rollup", "formula",
    "button", "id",
];

pub(super) const BUTTON_SIZES: [&str; 3] = ["small", "medium", "large"];
pub(super) const BUTTON_COLORS: [&str; 7] = ["accent", "neutral", "green", "blue", "orange", "red", "purple"];
pub(super) const BUTTON_ACTION_TYPES: [&str; 11] = [
    "open", "dialog", "set", "if", "create_row", "set_props", "query",
    "batch_update", "batch_delete", "append_blocks", "prepend_blocks",
];
pub(super) const BUTTON_FIELD_TYPES: [&str; 8] = ["text", "long_text", "number", "checkbox", "date", "select", "url", "email"];
pub(super) const BUTTON_OPEN_TARGETS: [&str; 3] = ["page", "database", "current_page"];
pub(super) const BUTTON_OPEN_MODES: [&str; 4] = ["navigate", "new_tab", "modal", "side"];
pub(super) const BUTTON_FILTER_OPS: [&str; 10] = ["=", "!=", "contains", "not_contains", ">", ">=", "<", "<=", "is_empty", "is_not_empty"];
pub(super) const BUTTON_BLOCK_TYPES: [&str; 8] = ["paragraph", "h2", "h3", "bullet", "numbered", "todo", "quote", "divider"];

pub(super) fn validate_button_expr(expr: &Value, what: &str) -> Result<(), String> {
    let Some(s) = expr.as_str() else {
        return Err(format!("invalid button {what}: expected a string"));
    };
    if s.trim().is_empty() {
        return Ok(());
    }
    crate::formula::check_syntax(s).map_err(|e| format!("invalid button {what} formula: {e}"))
}

pub(super) fn validate_button_action(action: &Value, depth: usize) -> Result<(), String> {
    if depth > 24 {
        return Err("invalid button action: nesting too deep".into());
    }
    let Some(o) = action.as_object() else {
        return Err("invalid button action: expected an object".into());
    };
    let ty = o.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if !BUTTON_ACTION_TYPES.contains(&ty) {
        return Err(format!("unknown button action type '{ty}'"));
    }
    if let Some(v) = o.get("id") {
        if !v.is_string() && !v.is_null() {
            return Err("invalid button action id: expected a string".into());
        }
    }
    match ty {
        "open" => {
            if let Some(v) = o.get("target") {
                if !v.is_null() && !v.as_str().map(|s| BUTTON_OPEN_TARGETS.contains(&s)).unwrap_or(false) {
                    return Err(format!("invalid button open target '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("mode") {
                if !v.is_null() && !v.as_str().map(|s| BUTTON_OPEN_MODES.contains(&s)).unwrap_or(false) {
                    return Err(format!("invalid button open mode '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("openCurrentPage") {
                if !v.is_null() && !v.is_boolean() {
                    return Err("invalid button openCurrentPage: expected a boolean".into());
                }
            }
            if let Some(v) = o.get("targetId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button targetId: expected a string".into());
                }
            }
        }
        "dialog" => {
            for k in ["title", "description"] {
                if let Some(v) = o.get(k) {
                    if !v.is_null() && !v.is_string() {
                        return Err(format!("invalid button dialog {k}: expected a string"));
                    }
                }
            }
            if let Some(fields) = o.get("fields") {
                let Some(arr) = fields.as_array() else { return Err("invalid button dialog fields: expected an array".into()); };
                for f in arr {
                    let Some(fo) = f.as_object() else { return Err("invalid button dialog field: expected an object".into()); };
                    if let Some(k) = fo.get("key") {
                        if !k.is_string() && !k.is_null() {
                            return Err("invalid button dialog field key: expected a string".into());
                        }
                    }
                    if let Some(ft) = fo.get("type") {
                        if !ft.is_null() && !ft.as_str().map(|s| BUTTON_FIELD_TYPES.contains(&s)).unwrap_or(false) {
                            return Err(format!("unknown button dialog field type '{}'", ft.as_str().unwrap_or("?")));
                        }
                    }
                }
            }
        }
        "set" => {
            if let Some(v) = o.get("name") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button variable name: expected a string".into());
                }
            }
            if let Some(v) = o.get("expr") {
                validate_button_expr(v, "set expression")?;
            }
        }
        "if" => {
            if let Some(v) = o.get("condition") {
                validate_button_expr(v, "condition")?;
            }
            for branch in ["then", "else"] {
                if let Some(v) = o.get(branch) {
                    let Some(arr) = v.as_array() else { return Err(format!("invalid button branch '{branch}': expected an array")); };
                    for a in arr {
                        validate_button_action(a, depth + 1)?;
                    }
                }
            }
        }
        "create_row" | "query" | "batch_update" | "batch_delete" => {
            if let Some(v) = o.get("tableId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button tableId: expected a string".into());
                }
            }
            for list_key in ["fields", "values"] {
                if let Some(v) = o.get(list_key) {
                    let Some(arr) = v.as_array() else { return Err(format!("invalid button {list_key}: expected an array")); };
                    for item in arr {
                        let Some(io) = item.as_object() else { return Err(format!("invalid button {list_key} entry: expected an object")); };
                        if let Some(x) = io.get("key") {
                            if !x.is_null() && !x.is_string() {
                                return Err("invalid button mapping key: expected a string".into());
                            }
                        }
                        if let Some(x) = io.get("expr") {
                            validate_button_expr(x, "mapping expression")?;
                        }
                    }
                }
            }
            if let Some(v) = o.get("filters") {
                let Some(arr) = v.as_array() else { return Err("invalid button filters: expected an array".into()); };
                for item in arr {
                    let Some(fo) = item.as_object() else { return Err("invalid button filter: expected an object".into()); };
                    if let Some(x) = fo.get("field") {
                        if !x.is_null() && !x.is_string() {
                            return Err("invalid button filter field: expected a string".into());
                        }
                    }
                    if let Some(x) = fo.get("op") {
                        if !x.is_null() && !x.as_str().map(|s| BUTTON_FILTER_OPS.contains(&s)).unwrap_or(false) {
                            return Err(format!("invalid button filter op '{}'", x.as_str().unwrap_or("?")));
                        }
                    }
                    if let Some(x) = fo.get("valueExpr") {
                        validate_button_expr(x, "filter value")?;
                    }
                }
            }
            if let Some(x) = o.get("varName") {
                if !x.is_null() && !x.is_string() {
                    return Err("invalid button query varName: expected a string".into());
                }
            }
            if let Some(x) = o.get("displayColumns") {
                if !x.is_null() {
                    let Some(arr) = x.as_array() else { return Err("invalid button displayColumns: expected an array".into()); };
                    if arr.iter().any(|v| !v.is_string()) {
                        return Err("invalid button displayColumns: expected strings".into());
                    }
                }
            }
        }
        "append_blocks" | "prepend_blocks" => {
            if let Some(v) = o.get("target") {
                if !v.is_null() && !matches!(v.as_str(), Some("current") | Some("page")) {
                    return Err(format!("invalid button block target '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("pageId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button pageId: expected a string".into());
                }
            }
            if let Some(v) = o.get("blocks") {
                let Some(arr) = v.as_array() else { return Err("invalid button blocks: expected an array".into()); };
                for item in arr {
                    let Some(bo) = item.as_object() else { return Err("invalid button block: expected an object".into()); };
                    if let Some(bty) = bo.get("type") {
                        if !bty.is_null() && !bty.as_str().map(|s| BUTTON_BLOCK_TYPES.contains(&s)).unwrap_or(false) {
                            return Err(format!("unknown button block type '{}'", bty.as_str().unwrap_or("?")));
                        }
                    }
                    if let Some(t) = bo.get("text") {
                        if !t.is_null() && !t.is_string() {
                            return Err("invalid button block text: expected a string".into());
                        }
                    }
                }
            }
        }
        _ => {}
    }
    Ok(())
}

pub(super) fn validate_button_config(config: &Value) -> Result<(), String> {
    let Some(button) = config.get("button") else { return Ok(()); };
    if button.is_null() {
        return Ok(());
    }
    let Some(o) = button.as_object() else {
        return Err("invalid button config: config.button must be an object".into());
    };
    if let Some(v) = o.get("label") {
        if !v.is_null() && !v.is_string() {
            return Err("invalid button label: expected a string".into());
        }
    }
    if let Some(v) = o.get("size") {
        if !v.is_null() && !v.as_str().map(|s| BUTTON_SIZES.contains(&s)).unwrap_or(false) {
            return Err(format!("invalid button size '{}'", v.as_str().unwrap_or("?")));
        }
    }
    if let Some(v) = o.get("color") {
        if !v.is_null() && !v.as_str().map(|s| BUTTON_COLORS.contains(&s)).unwrap_or(false) {
            return Err(format!("invalid button color '{}'", v.as_str().unwrap_or("?")));
        }
    }
    if let Some(actions) = o.get("actions") {
        let Some(arr) = actions.as_array() else {
            return Err("invalid button actions: expected an array".into());
        };
        for a in arr {
            validate_button_action(a, 0)?;
        }
    }
    Ok(())
}

/// True when a column config declares the generated ID property type.
pub(super) fn is_id_column_config(config: &Value) -> bool {
    config.get("prop_type").and_then(|v| v.as_str()) == Some("id")
}

/// (prefix, suffix) affixes from an ID column config (`config.id`).
pub(super) fn id_affixes_from_config(config: &Value) -> (String, String) {
    let id = config.get("id");
    let prefix = id.and_then(|v| v.get("prefix")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let suffix = id.and_then(|v| v.get("suffix")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    (prefix, suffix)
}

/// Generated, document-stable ID value: affixes around the row id token.
pub(super) fn format_id_value(prefix: &str, suffix: &str, row_id: &str) -> String {
    let token = row_id.strip_prefix("ROW-").unwrap_or(row_id).to_ascii_uppercase();
    format!("{prefix}{token}{suffix}")
}

pub(super) fn validate_id_config(config: &Value) -> Result<(), String> {
    if let Some(id) = config.get("id") {
        if id.is_null() { return Ok(()); }
        let Some(obj) = id.as_object() else {
            return Err("id config must be an object with prefix/suffix".into());
        };
        for key in ["prefix", "suffix"] {
            if let Some(v) = obj.get(key) {
                if !v.is_string() {
                    return Err(format!("id.{key} must be a string"));
                }
            }
        }
    }
    Ok(())
}

pub(super) fn column_config_for_key(conn: &Connection, table_id: &str, key: &str) -> Value {
    conn.query_row(
        "SELECT config_json FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
        rusqlite::params![table_id, key],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .and_then(|c| serde_json::from_str::<Value>(&c).ok())
    .unwrap_or(Value::Null)
}

/// Fill generated IDs for every existing row of a table after an ID column is
/// added or another column is converted to ID.
pub(super) fn backfill_id_column(sync_root: &Path, conn: &mut Connection, table_id: &str, key: &str, config: &Value) -> Result<(), String> {
    let (prefix, suffix) = id_affixes_from_config(config);
    let is_ext = crate::db::table_source_id(conn, table_id).is_some();
    let storage_key = column_storage_key(table_id, is_ext, key);
    let owner = row_owner_table(conn, table_id);
    let row_ids: Vec<String> = conn
        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY rowid")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![owner], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    if row_ids.is_empty() {
        return Ok(());
    }
    let node = crate::node::node_id(sync_root)?;
    let mut ops: Vec<Value> = Vec::new();
    for rid in row_ids {
        let hlc = hlc_now();
        let mut f = serde_json::Map::new();
        f.insert(storage_key.clone(), json!(format_id_value(&prefix, &suffix, &rid)));
        let mut fh = serde_json::Map::new();
        fh.insert(storage_key.clone(), json!(hlc));
        ops.push(json!({
            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
            "entity_id": rid, "entity_type": "row", "op": "upsert",
            "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
        }));
    }
    write_and_ingest(sync_root, conn, ops)?;
    Ok(())
}

/// Validate a column's declared database-style property type (`config.prop_type`)
/// if present: it must be one of COLUMN_PROPERTY_TYPES. The legacy "status"
/// primitive was removed (ADR-0018); new/updated columns must use "select".
pub(super) fn validate_prop_type(config: &Value) -> Result<(), String> {
    if let Some(pt) = config.get("prop_type") {
        if !pt.is_null() {
            let Some(s) = pt.as_str() else { return Err("prop_type must be a string".into()); };
            if s == "status" {
                return Err("unknown prop_type 'status' (status was removed — use select)".into());
            }
            if !COLUMN_PROPERTY_TYPES.contains(&s) {
                return Err(format!("unknown prop_type '{s}'"));
            }
            if s == "button" {
                validate_button_config(config)?;
            }
        }
    }
    Ok(())
}

/// Set a column value on the row backing a page (ADR-0010): row page
/// properties write through to the row cells.
pub fn set_row_property(sync_root: &Path, conn: &mut Connection, page_id: &str, name: &str, value: &Value) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, _path, fm, _body)) = find_page_file(&docs_dir, page_id) else {
        return Err(format!("page {page_id} not found"));
    };
    let Some((_table_id, row_id)) = page_row_link(conn, &fm) else {
        return Err(format!("page {page_id} is not a database row page"));
    };
    set_cell(sync_root, conn, &row_id, name, value)?;
    Ok(json!({"page_id": page_id, "row_id": row_id, "name": name, "value": value}))
}

pub fn delete_row(sync_root: &Path, conn: &mut Connection, row_id: &str) -> Result<Value, String> {
    delete_row_in_table(sync_root, conn, row_id, None, false)
}

/// Delete a row with optional table context (an extension context always warns,
/// as does any source-row delete where the row carries extension data) and an
/// explicit confirmation flag. The canonical source row is deleted once, so all
/// sibling extensions lose it.
pub fn delete_row_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, table_id: Option<&str>, confirm: bool) -> Result<Value, String> {
    let exists: bool = conn
        .query_row("SELECT 1 FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |_| Ok(true))
        .unwrap_or(false);
    if !exists {
        return Err(format!("row {row_id} not found"));
    }
    let row_table_id = table_of_row(conn, row_id).ok_or_else(|| format!("row {row_id} not found"))?;
    let context_table = match table_id {
        Some(tid) => {
            if !table_exists_id(conn, tid) {
                return Err(format!("table {tid} not found"));
            }
            if row_owner_table(conn, tid) != row_table_id {
                return Err(format!("row {row_id} not found in table {tid}"));
            }
            tid.to_string()
        }
        None => row_table_id.clone(),
    };
    let context_is_ext = crate::db::table_source_id(conn, &context_table).is_some();
    ensure_table_context_unlocked(conn, &context_table)?;
    if !context_is_ext {
        // Deleting a shared source row also changes every sibling extension.
        for (ext_id, _name) in live_extensions_of(conn, &row_table_id) {
            ensure_table_unlocked(conn, &ext_id)?;
        }
    }
    let mut exts = extensions_with_row_data(conn, &row_table_id, row_id);
    if context_is_ext && !exts.iter().any(|(id, _)| id == &context_table) {
        let name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![context_table], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        exts.push((context_table.clone(), name));
    }
    let needs_confirmation = context_is_ext || !exts.is_empty();
    if needs_confirmation && !confirm {
        let extensions: Vec<Value> = exts
            .iter()
            .map(|(id, name)| json!({"id": id, "title": name, "name": name}))
            .collect();
        return Ok(json!({
            "needs_confirmation": true,
            "row_id": row_id,
            "table_id": row_table_id,
            "source_table_id": row_table_id,
            "extensions": extensions,
        }));
    }
    let page_id = row_page_id(conn, row_id);
    if let Some(pid) = &page_id {
        // Do not let a locked row page block deleting the row, but respect locks:
        ensure_page_unlocked(sync_root, pid)?;
    }
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, row_id, "row", "del", json!({}))])?;
    if let Some(pid) = &page_id {
        let docs_dir = sync_root.join("docs");
        if let Some((_rel, path, _fm, _body)) = find_page_file(&docs_dir, pid) {
            let _ = fs::remove_file(&path);
            let _ = crate::db::scan_docs(conn, sync_root);
        }
    }
    Ok(json!({"id": row_id, "deleted": true}))
}

/// Set one cell. Scalar-ish columns overwrite via an upsert with `field_hlcs`;
/// set/edge_ref/ordered_list columns replace their member list: members added
/// get `add_element` ops, members dropped get `remove_element` ops.
pub fn set_cell(sync_root: &Path, conn: &mut Connection, row_id: &str, key: &str, value: &Value) -> Result<Value, String> {
    set_cell_in_table(sync_root, conn, row_id, key, value, None)
}

pub fn set_cell_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, key: &str, value: &Value, table_id: Option<&str>) -> Result<Value, String> {
    if is_reserved_column_key(key) {
        return Err(reserved_column_key_error(key));
    }
    let row: Option<(String, String)> = conn
        .query_row("SELECT table_id, overlay FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok();
    let Some((row_table_id, _overlay)) = row else {
        return Err(format!("row {row_id} not found"));
    };
    let context_table = match table_id {
        Some(tid) => {
            if !table_exists_id(conn, tid) {
                return Err(format!("table {tid} not found"));
            }
            if row_owner_table(conn, tid) != row_table_id {
                return Err(format!("row {row_id} not found in table {tid}"));
            }
            tid.to_string()
        }
        None => row_table_id.clone(),
    };
    let source_context = crate::db::table_source_id(conn, &context_table);
    ensure_table_context_unlocked(conn, &context_table)?;
    let _ = ensure_title_column(sync_root, conn, &context_table);
    if is_id_column_config(&column_config_for_key(conn, &context_table, key)) {
        return Err(format!("id column '{key}' is generated automatically and cannot be changed"));
    }
    let (storage_key, ftype): (String, String) = if let Some(source_id) = &source_context {
        let ext_id = &context_table;
        if let Some(ft) = field_type_of(conn, ext_id, key) {
            (column_storage_key(ext_id, true, key), ft)
        } else if field_type_of(conn, source_id, key).is_some() {
            return Err(format!("column '{key}' is inherited from source table {source_id} and is read-only in extension {ext_id}"));
        } else {
            return Err(format!("column '{key}' not found in table {ext_id}"));
        }
    } else {
        match field_type_of(conn, &row_table_id, key) {
            Some(ft) => (key.to_string(), ft),
            None => return Err(format!("column '{key}' not found in table {row_table_id}")),
        }
    };
    // The title column is required: null / empty / whitespace-only is rejected.
    if title_column_key(conn, &context_table).as_deref() == Some(key) {
        let ok = value.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !ok {
            return Err("the title cannot be empty".into());
        }
    }
    ensure_row_page(sync_root, conn, &row_table_id, row_id)?;
    let hlc = hlc_now();
    match ftype.as_str() {
        "set" | "edge_ref" | "ordered_list" => {
            let mut new_members: Vec<String> = match value {
                Value::Null => Vec::new(),
                Value::Array(items) => items.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect(),
                Value::String(s) if !s.is_empty() => vec![s.clone()],
                _ => return Err("set column value must be an array of strings or null".into()),
            };
            // Dedupe while keeping order (before the cardinality check, so a
            // repeated single id is still one item).
            {
                let mut seen: Vec<String> = Vec::new();
                new_members.retain(|m| { if seen.contains(m) { false } else { seen.push(m.clone()); true } });
            }
            // Relation cardinality "one": the cell holds at most a single id.
            // Cardinality only applies to a configured relation (with a
            // target_table); a bare relation block without one keeps the old
            // unlimited behaviour.
            let rel = if ftype == "edge_ref" { relation_block_of(conn, &context_table, key) } else { None };
            let rel_cardinality: &str = rel
                .as_ref()
                .filter(|r| r.get("target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).is_some())
                .and_then(|r| r.get("cardinality").and_then(|v| v.as_str()))
                .unwrap_or("many");
            if rel_cardinality == "one" && new_members.len() > 1 {
                return Err(format!("relation column '{key}' holds a single item"));
            }
            let current: Vec<String> = {
                let mut stmt = conn.prepare(
                    "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
                     AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
                ).map_err(|e| e.to_string())?;
                let it = stmt.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
                it.filter_map(|r| r.ok()).collect()
            };
            // Paired column (relation partner): live edge_ref column on a live table.
            let pair: Option<(String, String)> = rel
                .as_ref()
                .and_then(|r| r.get("paired_column").and_then(|v| v.as_str()))
                .and_then(|pc| column_row(conn, pc))
                .filter(|(pt, _, _, ptype, _, _)| ptype == "edge_ref" && table_exists_id(conn, pt))
                .map(|(pt, pk, _, _, _, _)| (pt, pk));
            // A paired write touches rows of the partner table: it must be
            // unlocked too (otherwise a locked table could be edited via the
            // other side of the relation).
            if let Some((p_table, _)) = &pair {
                ensure_table_unlocked(conn, p_table)?;
            }
            let mut removed: Vec<String> = current.iter().filter(|m| !new_members.contains(m)).cloned().collect();
            let mut added: Vec<String> = new_members.iter().filter(|m| !current.contains(m)).cloned().collect();
            removed.sort();
            added.sort();
            let mut ops: Vec<Value> = Vec::new();
            let node = crate::node::node_id(sync_root)?;
            for m in &removed {
                let link_hlc = hlc_now();
                ops.push(json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": link_hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "remove_element",
                    "field": storage_key, "element": m,
                }));
                if let Some((_, p_key)) = &pair {
                    ops.push(json!({
                        "op_id": format!("op-{}", rand_hex(6)), "hlc": link_hlc, "node_id": node,
                        "entity_id": m, "entity_type": "row", "op": "remove_element",
                        "field": p_key, "element": row_id,
                    }));
                }
            }
            for m in &added {
                let link_hlc = hlc_now();
                ops.push(json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": link_hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "add_element",
                    "field": storage_key, "element": m,
                }));
                if let Some((_, p_key)) = &pair {
                    ops.push(json!({
                        "op_id": format!("op-{}", rand_hex(6)), "hlc": link_hlc, "node_id": node,
                        "entity_id": m, "entity_type": "row", "op": "add_element",
                        "field": p_key, "element": row_id,
                    }));
                }
            }
            if !ops.is_empty() {
                write_and_ingest(sync_root, conn, ops)?;
            }
        }
        _ => {
            // Scalar: a null value unsets the field; anything else is a plain upsert.
            let node = crate::node::node_id(sync_root)?;
            let op = if value.is_null() {
                json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": [storage_key],
                })
            } else {
                let mut f = serde_json::Map::new();
                f.insert(storage_key.clone(), value.clone());
                let mut fh = serde_json::Map::new();
                fh.insert(storage_key.clone(), json!(hlc));
                json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "upsert",
                    "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                })
            };
            write_and_ingest(sync_root, conn, vec![op])?;
            // ADR-0010: the row page's title mirrors the title/name column.
            if title_column_key(conn, &row_table_id).as_deref() == Some(key) && !value.is_null() {
                if let Some(t) = value.as_str() {
                    if let Some(pid) = row_page_id(conn, row_id) {
                        let _ = write_row_page_title(sync_root, conn, &pid, t);
                    }
                }
            }
        }
    }
    Ok(json!({"row_id": row_id, "key": key, "value": value}))
}

/// Rewrite the frontmatter `title` of a page (used for row page titles synced
/// from the row's title column). No-op when the title already matches.
pub(super) fn write_row_page_title(sync_root: &Path, conn: &mut Connection, page_id: &str, title: &str) -> Result<bool, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, path, mut fm, body)) = find_page_file(&docs_dir, page_id) else { return Ok(false) };
    if fm.get("title").and_then(|v| v.as_str()) == Some(title) {
        return Ok(false);
    }
    fm.remove("id");
    fm.remove("updated_at");
    fm.remove("last_edited_by");
    fm.insert("title".into(), Value::String(title.to_string()));
    let content = format!("{}{}", crate::frontmatter::emit(page_id, &fm, DEFAULT_FM_ORDER), body);
    super::pages::write_atomic(&path, content.as_bytes())?;
    let _ = crate::db::set_page_meta(sync_root, page_id, &now_iso(), &current_user());
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(true)
}

/// If the page is a row page and its title changed, write the row's title
/// column cell (used after `save_page`). Returns the title column key when a
/// cell was written.
pub fn sync_row_title_from_page(sync_root: &Path, conn: &mut Connection, props: &serde_json::Map<String, Value>, title: &str) -> Result<Option<String>, String> {
    let Some((table_id, row_id)) = page_row_link(conn, props) else { return Ok(None) };
    let key = match title_column_key(conn, &table_id) {
        Some(key) => key,
        None => match ensure_title_column(sync_root, conn, &table_id)? {
            Some(key) => key,
            None => return Ok(None),
        },
    };
    let cur: Option<String> = row_page_id(conn, &row_id).and_then(|pid| {
        read_page(sync_root, &pid).ok().and_then(|p| p.get("title").and_then(|v| v.as_str()).map(|s| s.to_string()))
    });
    let _ = cur;
    // Compare against the current cell value to avoid redundant writes.
    let current_cell: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
            rusqlite::params![row_id, key],
            |r| r.get::<_, Option<String>>(0),
        )
        .ok()
        .flatten()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v.as_str().map(|s| s.to_string()));
    if current_cell.as_deref() == Some(title) {
        return Ok(None);
    }
    set_cell(sync_root, conn, &row_id, &key, &json!(title))?;
    Ok(Some(key))
}
