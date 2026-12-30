//! Privacy/lock/section metadata, row pages, title columns and column duplication.
use super::*;


/// True when a page's frontmatter says `private: true`.
pub fn page_is_private(sync_root: &Path, doc_id: &str) -> bool {
    find_page_file(&sync_root.join("docs"), doc_id)
        .and_then(|(_, _, fm, _)| fm.get("private").and_then(|v| v.as_bool()))
        .unwrap_or(false)
}

/// True when a database (table) row says `private = 1`.
pub fn table_is_private(conn: &Connection, table_id: &str) -> bool {
    conn.query_row("SELECT private FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get::<_, i64>(0))
        .map(|v| v != 0)
        .unwrap_or(false)
}

/// Toggle the Private flag (hidden from AI and MCP) on a page (frontmatter
/// `private`) or database (`tables.private`). Like lock, this is metadata and
/// is allowed on locked elements; workspace read-only is enforced upstream.
pub fn set_private(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, private: bool) -> Result<Value, String> {
    match kind {
        "page" => {
            if find_page_file(&sync_root.join("docs"), id).is_none() {
                return Err(format!("page {id} not found"));
            }
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let overrides = if private { json!({"private": true}) } else { json!({"private": null}) };
            save_page_inner(sync_root, id, &title, &body, Some(&overrides), None, true)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "private": private, "private_local": private}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            write_table_fields_segment(sync_root, id, json!({"private": private}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "private": private, "private_local": private}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

/// Toggle the `locked` flag on a page (frontmatter) or database (`tables.locked`
/// via a table upsert op). Allowed even while the element is locked — it is
/// the one mutation a locked element accepts (the workspace read-only gate
/// still applies above it).
pub fn set_locked(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, locked: bool) -> Result<Value, String> {
    match kind {
        "page" => {
            if find_page_file(&sync_root.join("docs"), id).is_none() {
                return Err(format!("page {id} not found"));
            }
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            save_page_inner(sync_root, id, &title, &body, Some(&json!({"locked": locked})), None, true)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "locked": locked}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            write_table_fields_segment(sync_root, id, json!({"locked": locked}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "locked": locked}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

/// Set (or clear with null) the sidebar section of a page (frontmatter
/// `section`) or database (`tables.section`). Validates that the section
/// exists. Locked elements and read-only workspaces are rejected.
pub fn set_element_section(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, section: Option<&str>) -> Result<Value, String> {
    if let Some(sec) = section {
        if !crate::workspace::section_exists(sync_root, sec) {
            return Err(format!("section {sec} not found"));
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
            let ov = json!({"section": match section { Some(s) => json!(s), None => Value::Null }});
            let saved = save_page(sync_root, id, &title, &body, Some(&ov), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "section": saved.get("section").cloned().unwrap_or(Value::Null)}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            write_table_fields_segment(sync_root, id, json!({"section": match section { Some(s) => json!(s), None => Value::Null }}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "section": section}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

/// Delete a custom sidebar section. Pages and databases (not locked) that were
/// in it move back to the Pages category (their `section` is cleared).
pub fn delete_section(sync_root: &Path, conn: &mut Connection, id: &str) -> Result<Value, String> {
    if !crate::workspace::remove_section(sync_root, id)? {
        return Err(format!("section {id} not found"));
    }
    let mut moved = 0usize;
    // Pages: scan docs for pages with this section (skip locked ones).
    let docs_dir = sync_root.join("docs");
    let mut files: Vec<(String, std::path::PathBuf)> = Vec::new();
    fn walk(dir: &Path, root: &Path, out: &mut Vec<(String, std::path::PathBuf)>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(&p, root, out);
            } else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(rel) = p.strip_prefix(root) {
                    out.push((rel.to_string_lossy().replace('\\', "/"), p));
                }
            }
        }
    }
    walk(&docs_dir, &docs_dir, &mut files);
    let mut page_ids: Vec<String> = Vec::new();
    for (_rel, path) in files {
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let (valid, fm, _body) = crate::db::parse_frontmatter_pub(&text);
        if !valid {
            continue;
        }
        if fm.get("section").and_then(|v| v.as_str()) != Some(id) {
            continue;
        }
        if fm.get("locked").and_then(|v| v.as_bool()) == Some(true) {
            continue;
        }
        if let Some(pid) = fm.get("id").and_then(|v| v.as_str()) {
            page_ids.push(pid.to_string());
        }
    }
    for pid in page_ids {
        let Ok(current) = read_page(sync_root, &pid) else { continue };
        let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if save_page(sync_root, &pid, &title, &body, Some(&json!({"section": Value::Null})), None).is_ok() {
            moved += 1;
        }
    }
    // Databases: clear section on unlocked tables that referenced it.
    let dbs: Vec<(String, i64)> = {
        let mut stmt = conn
            .prepare("SELECT id, locked FROM tables WHERE deleted = 0 AND overlay = '' AND section = ?1")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(rusqlite::params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
            .map_err(|e| e.to_string())?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let any_dbs = !dbs.is_empty();
    for (tid, locked) in dbs {
        if locked != 0 {
            continue;
        }
        if write_table_fields_segment(sync_root, &tid, json!({"section": Value::Null})).is_ok() {
            moved += 1;
        }
    }
    if any_dbs {
        let _ = crate::db::ingest_log(conn, sync_root);
    }
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"id": id, "deleted": true, "moved": moved}))
}

/// Make sure a row has a page (ADR-0010). No-op when the row's `page` field
/// points at an existing page; otherwise creates one and links it.
pub fn ensure_row_page(sync_root: &Path, conn: &mut Connection, table_id: &str, row_id: &str) -> Result<Option<String>, String> {
    if let Some(pid) = row_page_id(conn, row_id) {
        if find_page_file(&sync_root.join("docs"), &pid).is_some() {
            return Ok(Some(pid));
        }
    }
    let pid = create_row_page(sync_root, table_id, row_id)?;
    let node = crate::node::node_id(sync_root)?;
    let hlc = hlc_now();
    let mut f = serde_json::Map::new();
    f.insert("page".into(), json!(pid));
    // Legacy rows may have an empty title cell: fill it with the page title.
    if let Some(tkey) = title_column_key(conn, table_id) {
        let cur: Option<String> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
                rusqlite::params![row_id, tkey],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten();
        let empty = cur.and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v.as_str().map(|s| s.trim().is_empty())).unwrap_or(true);
        if empty {
            f.insert(tkey, json!("Untitled"));
        }
    }
    let mut fh = serde_json::Map::new();
    fh.insert("page".into(), json!(hlc));
    let op = json!({
        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
        "entity_id": row_id, "entity_type": "row", "op": "upsert",
        "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
    });
    write_and_ingest(sync_root, conn, vec![op])?;
    Ok(Some(pid))
}

/// The column key that holds a table's row title: `title` or `name`
/// (preferring `title`). Row titles are required (non-nullable).
pub fn title_column_key(conn: &Connection, table_id: &str) -> Option<String> {
    let owner = crate::db::table_source_id(conn, table_id).unwrap_or_else(|| table_id.to_string());
    let table_id = owner.as_str();
    conn.query_row(
        "SELECT key FROM columns WHERE table_id = ?1 AND COALESCE(label, key) = key AND key IN ('title','name') AND deleted = 0 AND overlay = '' ORDER BY CASE key WHEN 'title' THEN 0 ELSE 1 END, rowid LIMIT 1",
        rusqlite::params![table_id],
        |r| r.get(0),
    )
    .ok()
    .or_else(|| {
        conn.query_row(
            "SELECT key FROM columns WHERE table_id = ?1 AND key IN ('title','name') AND deleted = 0 AND overlay = '' ORDER BY CASE key WHEN 'title' THEN 0 ELSE 1 END, rowid LIMIT 1",
            rusqlite::params![table_id],
            |r| r.get(0),
        )
        .ok()
    })
}

/// Make sure a table has its required title column (ADR-0010). If an older
/// client deleted it, restore the same column id/key/label/order from its
/// tombstone (or add the default `title` / `Name` column when none exists).
/// The column is internal bookkeeping for queries; the page file title is the
/// source of truth and is reconciled with the cell on read.
pub fn ensure_title_column(sync_root: &Path, conn: &mut Connection, table_id: &str) -> Result<Option<String>, String> {
    if let Some(source_id) = crate::db::table_source_id(conn, table_id) {
        return ensure_title_column(sync_root, conn, &source_id);
    }
    if let Some(key) = title_column_key(conn, table_id) {
        return Ok(Some(key));
    }
    if crate::workspace::is_readonly(sync_root) {
        return Ok(None);
    }
    let locked: i64 = conn
        .query_row("SELECT locked FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .unwrap_or(0);
    if locked != 0 || !table_exists_id(conn, table_id) {
        return Ok(None);
    }
    let tombstone: Option<(String, String, String, Option<i64>)> = conn
        .query_row(
            "SELECT id, key, COALESCE(label, key), sort_order FROM columns
             WHERE table_id = ?1 AND key IN ('title','name') AND deleted = 1 AND overlay = ''
             ORDER BY CASE key WHEN 'title' THEN 0 ELSE 1 END, rowid DESC LIMIT 1",
            rusqlite::params![table_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .ok();
    let (col_id, key, label, sort_order) = match tombstone {
        Some((id, key, label, sort_order)) => (id, key, label, sort_order),
        None => (format!("COL-{}", rand_hex(6)), "title".to_string(), "Name".to_string(), None),
    };
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    fields.insert("label".into(), json!(label));
    fields.insert("field_type".into(), json!("scalar"));
    if let Some(so) = sort_order {
        fields.insert("sort_order".into(), json!(so));
    }
    let op = local_op_node(sync_root, &col_id, "column", "upsert", Value::Object(fields));
    write_and_ingest(sync_root, conn, vec![op])?;
    Ok(Some(key))
}

/// Duplicate a column: new key `<key>_copy` (uniquified), label `<label> copy`,
/// same field_type/config (minus visibility), and copy the current cells' values.
pub fn duplicate_column(sync_root: &Path, conn: &mut Connection, column_id: &str, with_data: bool) -> Result<Value, String> {
    let Some((table_id, key, old_label, field_type, old_config, _sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_context_unlocked(conn, &table_id)?;
    let is_extension = crate::db::table_source_id(conn, &table_id).is_some();
    let effective = effective_columns(conn, &table_id);
    let existing: Vec<String> = effective.iter().map(|c| c.key.clone()).collect();
    let existing_labels: Vec<String> = effective.iter().map(|c| c.label.clone()).collect();
    let mut new_key = format!("{key}_copy");
    let base_label = if old_label.is_empty() { format!("{key} copy") } else { format!("{old_label} copy") };
    let mut label = base_label.clone();
    let mut i = 2;
    while existing.iter().any(|k| k == &new_key) {
        new_key = format!("{key}_copy_{i}");
        // Keep the label in step with the key suffix and unique (row values
        // are addressed by column label, so duplicate labels would collide).
        label = format!("{base_label} {i}");
        i += 1;
    }
    let mut j = 2;
    while existing_labels.iter().any(|l| l == &label) {
        label = format!("{base_label} {j}");
        j += 1;
    }
    let cfg: Option<Value> = old_config
        .as_deref()
        .and_then(|c| serde_json::from_str::<Value>(c).ok())
        .map(|mut v| {
            if let Some(o) = v.as_object_mut() {
                o.remove("show");
                // A duplicate is an unpaired relation to the same target.
                if let Some(rel) = o.get_mut("relation").and_then(|r| r.as_object_mut()) {
                    rel.remove("paired_column");
                }
            }
            v
        });
    let created = add_column(sync_root, conn, &table_id, &new_key, Some(&label), Some(&field_type), cfg.as_ref(), &json!({"_allow_stale_relation": true}))?;
    if !with_data {
        return Ok(json!({"id": created["id"].clone(), "key": new_key, "label": label, "columnId": created["id"], "with_data": false}));
    }
    // Copy cell values (scalar + set) from the source column for every row.
    // All copied cells go into ONE segment (an op per value) instead of one
    // segment + full ingest per cell, so duplicating a column on a large
    // table is fast.
    let row_table_id = row_owner_table(conn, &table_id);
    let old_storage_key = column_storage_key(&table_id, is_extension, &key);
    let new_storage_key = column_storage_key(&table_id, is_extension, &new_key);
    let row_ids: Vec<String> = conn
        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![row_table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    let node = crate::node::node_id(sync_root)?;
    let mut ops: Vec<Value> = Vec::new();
    for rid in row_ids {
        let scalar: Option<Value> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
                rusqlite::params![rid, old_storage_key],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok());
        if let Some(v) = scalar {
            if !v.is_null() {
                let hlc = hlc_now();
                let mut f = serde_json::Map::new();
                f.insert(new_storage_key.clone(), v);
                let mut fh = serde_json::Map::new();
                fh.insert(new_storage_key.clone(), json!(hlc));
                ops.push(json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": rid, "entity_type": "row", "op": "upsert",
                    "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                }));
            }
            continue;
        }
        let vals: Vec<String> = conn
            .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
            .and_then(|mut st| {
                let it = st.query_map(rusqlite::params![rid, old_storage_key], |r| r.get::<_, String>(0))?;
                Ok(it.filter_map(|r| r.ok()).collect())
            })
            .unwrap_or_default();
        for m in vals {
            let hlc = hlc_now();
            ops.push(json!({
                "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                "entity_id": rid, "entity_type": "row", "op": "add_element",
                "field": new_storage_key, "element": m,
            }));
        }
    }
    if !ops.is_empty() {
        write_and_ingest(sync_root, conn, ops)?;
    }
    Ok(json!({"id": created["id"].clone(), "key": new_key, "label": label, "columnId": created["id"], "with_data": true}))
}
