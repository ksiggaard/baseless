//! Extension helpers, live-set/value clearing and extension merge.
use super::*;


/// The canonical table that owns rows for `table_id` (the source table for an
/// extension, otherwise the table itself).
pub(super) fn row_owner_table(conn: &Connection, table_id: &str) -> String {
    crate::db::table_source_id(conn, table_id).unwrap_or_else(|| table_id.to_string())
}

pub(super) fn live_set_members(conn: &Connection, row_id: &str, storage_key: &str) -> Vec<String> {
    conn.prepare(
        "SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
    )
    .and_then(|mut st| {
        let it = st.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0))?;
        Ok(it.filter_map(|r| r.ok()).collect())
    })
    .unwrap_or_default()
}

pub(super) fn live_list_items(conn: &Connection, row_id: &str, storage_key: &str) -> Vec<String> {
    conn.prepare(
        "SELECT item_id FROM row_field_list WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0 ORDER BY pos, item_id",
    )
    .and_then(|mut st| {
        let it = st.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0))?;
        Ok(it.filter_map(|r| r.ok()).collect())
    })
    .unwrap_or_default()
}

pub(super) fn live_scalar_value(conn: &Connection, row_id: &str, storage_key: &str) -> Option<Value> {
    conn.query_row(
        "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
        rusqlite::params![row_id, storage_key],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .and_then(|t| serde_json::from_str::<Value>(&t).ok())
}

pub(super) fn column_has_live_value(conn: &Connection, row_id: &str, storage_key: &str, ftype: &str) -> bool {
    match ftype {
        "set" | "edge_ref" => !live_set_members(conn, row_id, storage_key).is_empty(),
        "ordered_list" => !live_list_items(conn, row_id, storage_key).is_empty(),
        _ => live_scalar_value(conn, row_id, storage_key).is_some_and(|v| !v.is_null()),
    }
}

pub(super) fn row_unset_op(node: &str, row_id: &str, fields: Vec<String>) -> Value {
    json!({
        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(), "node_id": node,
        "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": fields,
    })
}

/// Append ops clearing every live value of one (possibly qualified) column.
/// Used before deleting an extension column and when discarding/merging an
/// extension, while the column definition is still resolvable.
pub(super) fn push_column_value_clear_ops(
    sync_root: &Path,
    conn: &Connection,
    source_id: &str,
    storage_key: &str,
    ftype: &str,
    ops: &mut Vec<Value>,
) -> Result<(), String> {
    let row_ids = ordered_row_ids(conn, source_id);
    let node = crate::node::node_id(sync_root)?;
    for rid in row_ids {
        if !column_has_live_value(conn, &rid, storage_key, ftype) {
            continue;
        }
        match ftype {
            "set" | "edge_ref" => {
                ops.push(row_unset_op(&node, &rid, vec![storage_key.to_string()]));
            }
            "ordered_list" => {
                for item in live_list_items(conn, &rid, storage_key) {
                    ops.push(json!({
                        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(), "node_id": node,
                        "entity_id": rid, "entity_type": "row", "op": "remove_element",
                        "field": storage_key, "element": item,
                    }));
                }
            }
            _ => {
                ops.push(row_unset_op(&node, &rid, vec![storage_key.to_string()]));
            }
        }
    }
    Ok(())
}

/// Ops that discard an extension: clear its qualified values (while its
/// columns still resolve), delete its columns and views, then delete the
/// extension table. Source rows, source columns/values and siblings untouched.
pub(super) fn extension_discard_ops(sync_root: &Path, conn: &Connection, ext_id: &str) -> Result<Vec<Value>, String> {
    let Some(source_id) = crate::db::table_source_id(conn, ext_id) else {
        return Err(format!("database {ext_id} is not an extension"));
    };
    let mut ops: Vec<Value> = Vec::new();
    let cols = extension_columns_full(conn, ext_id);
    for (_col_id, key, _label, ftype, _cfg, _so) in &cols {
        let storage = column_storage_key(ext_id, true, key);
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, ftype, &mut ops)?;
    }
    for (col_id, _key, _label, _ftype, _cfg, _so) in &cols {
        ops.push(local_op_node(sync_root, col_id, "column", "del", json!({})));
    }
    let view_ids: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![ext_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for vid in view_ids {
        ops.push(local_op_node(sync_root, &vid, "view", "del", json!({})));
    }
    ops.push(local_op_node(sync_root, ext_id, "table", "del", json!({})));
    Ok(ops)
}

/// Extensions of a source that currently hold at least one live value for a row.
pub(super) fn extensions_with_row_data(conn: &Connection, source_id: &str, row_id: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for (ext_id, name) in live_extensions_of(conn, source_id) {
        let has = extension_columns_full(conn, &ext_id).iter().any(|(_id, key, _label, ftype, _cfg, _so)| {
            let storage = column_storage_key(&ext_id, true, key);
            column_has_live_value(conn, row_id, &storage, ftype)
        });
        if has {
            out.push((ext_id, name));
        }
    }
    out
}

/// Preview or apply merging an extension into its source (ADR-0084).
pub fn merge_extension(sync_root: &Path, conn: &mut Connection, extension_id: &str, dry_run: bool) -> Result<Value, String> {
    let Some(source_id) = crate::db::table_source_id(conn, extension_id) else {
        return Err(format!("database {extension_id} is not an extension"));
    };
    ensure_table_unlocked(conn, extension_id)?;
    ensure_table_unlocked(conn, &source_id)?;
    let ext_cols = live_columns_full(conn, extension_id);
    let src_cols = live_columns_full(conn, &source_id);
    let mut sibling_cols: Vec<(String, String, String)> = Vec::new();
    for (sib_id, _sib_name) in live_extensions_of(conn, &source_id) {
        if sib_id == extension_id { continue; }
        for (_id, key, label, _ft, _cfg, _so) in live_columns_full(conn, &sib_id) {
            sibling_cols.push((sib_id.clone(), key, label));
        }
    }
    let mut conflicts: Vec<Value> = Vec::new();
    for (col_id, key, label, _ft, _cfg, _so) in &ext_cols {
        let norm = norm_column_label(label);
        for (_sid, skey, slabel, _sft, _scfg, _sso) in &src_cols {
            if key == skey || norm == norm_column_label(slabel) {
                conflicts.push(json!({
                    "column_id": col_id, "key": key, "label": label,
                    "conflicts_with": "source", "existing_key": skey, "existing_label": slabel,
                }));
            }
        }
        for (sib_id, skey, slabel) in &sibling_cols {
            if key == skey || norm == norm_column_label(slabel) {
                conflicts.push(json!({
                    "column_id": col_id, "key": key, "label": label,
                    "conflicts_with": "extension", "extension_id": sib_id,
                    "existing_key": skey, "existing_label": slabel,
                }));
            }
        }
    }
    let row_ids = ordered_row_ids(conn, &source_id);
    let mut rows_with_values = 0usize;
    let mut value_count = 0usize;
    for rid in &row_ids {
        let mut had = false;
        for (_col_id, key, _label, ftype, _cfg, _so) in &ext_cols {
            let storage = column_storage_key(extension_id, true, key);
            if column_has_live_value(conn, rid, &storage, ftype) {
                had = true;
                value_count += 1;
            }
        }
        if had { rows_with_values += 1; }
    }
    let columns_json: Vec<Value> = ext_cols
        .iter()
        .map(|(id, key, label, ftype, cfg, sort_order)| {
            json!({
                "id": id, "key": key, "label": label, "field_type": ftype,
                "config": cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()),
                "sort_order": sort_order,
            })
        })
        .collect();
    let preview = json!({
        "extension_id": extension_id,
        "source_table_id": source_id,
        "dry_run": dry_run,
        "can_merge": conflicts.is_empty(),
        "conflicts": conflicts,
        "columns": columns_json,
        "rows_with_values": rows_with_values,
        "values": value_count,
        "row_count": row_ids.len(),
    });
    if dry_run {
        return Ok(preview);
    }
    if !conflicts.is_empty() {
        let first_key = conflicts[0].get("key").and_then(|v| v.as_str()).unwrap_or("");
        return Err(format!("merge conflict: extension column '{}' collides with an existing column", first_key));
    }
    let mut ops: Vec<Value> = Vec::new();
    let ext_has_order = ext_cols.iter().any(|c| c.5.is_some());
    if ext_has_order {
        // Rewrite the whole resulting column order so moved columns stay last.
        let mut ordered: Vec<(String, String, String, String, Option<String>)> = Vec::new();
        for (id, key, label, ftype, cfg, _so) in &src_cols {
            ordered.push((id.clone(), key.clone(), label.clone(), ftype.clone(), cfg.clone()));
        }
        for (id, key, label, ftype, cfg, _so) in &ext_cols {
            ordered.push((id.clone(), key.clone(), label.clone(), ftype.clone(), cfg.clone()));
        }
        for (i, (id, key, label, ftype, cfg)) in ordered.iter().enumerate() {
            let mut fields = serde_json::Map::new();
            fields.insert("table_id".into(), json!(source_id));
            fields.insert("key".into(), json!(key));
            fields.insert("label".into(), json!(label));
            fields.insert("field_type".into(), json!(ftype));
            if let Some(c) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) {
                fields.insert("config".into(), c);
            }
            fields.insert("sort_order".into(), json!(i));
            ops.push(local_op_node(sync_root, id, "column", "upsert", Value::Object(fields)));
        }
    } else {
        for (id, key, label, ftype, cfg, _so) in &ext_cols {
            let mut fields = serde_json::Map::new();
            fields.insert("table_id".into(), json!(source_id));
            fields.insert("key".into(), json!(key));
            fields.insert("label".into(), json!(label));
            fields.insert("field_type".into(), json!(ftype));
            if let Some(c) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) {
                fields.insert("config".into(), c);
            }
            ops.push(local_op_node(sync_root, id, "column", "upsert", Value::Object(fields)));
        }
    }
    // Copy live qualified values into plain source keys.
    for (_col_id, key, _label, ftype, _cfg, _so) in &ext_cols {
        let storage = column_storage_key(extension_id, true, key);
        for rid in &row_ids {
            match ftype.as_str() {
                "set" | "edge_ref" => {
                    for member in live_set_members(conn, rid, &storage) {
                        ops.push(json!({
                            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(),
                            "node_id": crate::node::node_id(sync_root)?,
                            "entity_id": rid, "entity_type": "row", "op": "add_element",
                            "field": key, "element": member,
                        }));
                    }
                }
                "ordered_list" => {
                    for (idx, item) in live_list_items(conn, rid, &storage).into_iter().enumerate() {
                        ops.push(json!({
                            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(),
                            "node_id": crate::node::node_id(sync_root)?,
                            "entity_id": rid, "entity_type": "row", "op": "add_element",
                            "field": key, "element": item, "pos": format!("{:010}", idx),
                        }));
                    }
                }
                _ => {
                    if let Some(v) = live_scalar_value(conn, rid, &storage) {
                        if !v.is_null() {
                            let hlc = hlc_now();
                            let node = crate::node::node_id(sync_root)?;
                            let mut f = serde_json::Map::new();
                            f.insert(key.clone(), v);
                            let mut fh = serde_json::Map::new();
                            fh.insert(key.clone(), json!(hlc));
                            ops.push(json!({
                                "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                                "entity_id": rid, "entity_type": "row", "op": "upsert",
                                "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                            }));
                        }
                    }
                }
            }
        }
        // Tombstone/clear the qualified values while the merged column resolves.
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, ftype, &mut ops)?;
    }
    // Delete the extension's views, then the extension table itself.
    let view_ids: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![extension_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for vid in view_ids {
        ops.push(local_op_node(sync_root, &vid, "view", "del", json!({})));
    }
    ops.push(local_op_node(sync_root, extension_id, "table", "del", json!({})));
    write_and_ingest(sync_root, conn, ops)?;
    let mut out = preview;
    if let Some(o) = out.as_object_mut() {
        o.insert("dry_run".into(), json!(false));
        o.insert("merged".into(), json!(true));
        o.insert("can_merge".into(), json!(true));
    }
    Ok(out)
}
