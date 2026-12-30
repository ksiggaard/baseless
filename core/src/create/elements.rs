//! Element deletion and duplication.
use super::*;

/// Delete a page (remove its .md file) or a database (soft `del` op in a segment).
/// Default mode is `"cascade"` (delete the whole subtree) — see
/// `delete_element_mode` for the `"orphan"` variant.
pub fn delete_element(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str) -> Result<Value, String> {
    delete_element_mode(sync_root, conn, kind, id, "cascade")
}

/// Delete an element. `mode`:
/// - `"cascade"` (default): delete the element and all of its descendants;
///   scrub `[[id]]` links to them from other pages.
/// - `"orphan"`: delete only the element; clear the parent of every surviving
///   descendant (pages: `parent` removed, databases: `parent_id` cleared) so
///   they stay in the Library as parentless root elements; locked descendants
///   are left untouched (still pointing at the deleted parent); links to the
///   deleted element/descendants are not scrubbed. Deleting a database still
///   deletes its rows and row pages (they belong to the table).
pub fn delete_element_mode(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, mode: &str) -> Result<Value, String> {
    if mode != "cascade" && mode != "orphan" {
        return Err(format!("unknown delete mode: {mode}"));
    }
    let exists = match kind {
        "page" => find_page_file(&sync_root.join("docs"), id).is_some(),
        "database" => database_exists(conn, id),
        _ => return Err(format!("unknown kind: {kind}")),
    };
    if !exists {
        return Err(format!("{kind} {id} not found"));
    }
    match kind {
        "page" => ensure_page_unlocked(sync_root, id)?,
        "database" => ensure_table_unlocked(conn, id)?,
        _ => {}
    }
    // Refresh the doc index so descendant discovery sees current parents.
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    // Collect the element + all descendants (pages and databases).
    fn collect(conn: &Connection, kind: &str, id: &str, out: &mut Vec<(String, String)>) {
        out.push((kind.to_string(), id.to_string()));
        for (k, cid) in child_elements(conn, id) {
            collect(conn, &k, &cid, out);
        }
    }
    let mut order: Vec<(String, String)> = Vec::new();
    collect(conn, kind, id, &mut order);
    // A locked extension cannot be discarded, including as part of deleting
    // its source database. Check before any writes so deletion is all-or-nothing.
    for (k, eid) in &order {
        if k == "database" && crate::db::table_source_id(conn, eid).is_some() {
            ensure_table_unlocked(conn, eid)?;
        }
    }

    if mode == "orphan" {
        return delete_element_orphan(sync_root, conn, kind, id, &order);
    }
    // Delete leaves first so a failure part-way never orphans children under a
    // deleted parent.
    for (k, eid) in order.iter().rev() {
        match k.as_str() {
            "page" => {
                let docs_dir = sync_root.join("docs");
                if let Some((_rel, path, fm, _body)) = find_page_file(&docs_dir, eid) {
                    // Deleting a row's page clears the row's `page` link (the
                    // row and its cell values stay).
                    if let Some((_tid, rid)) = page_row_link(conn, &fm) {
                        let _ = clear_row_page(sync_root, conn, &rid);
                    }
                    fs::remove_file(&path).map_err(|e| e.to_string())?;
                }
            }
            "database" => {
                if crate::db::table_source_id(conn, eid).is_some() {
                    let ops = extension_discard_ops(sync_root, conn, eid)?;
                    write_and_ingest(sync_root, conn, ops)?;
                } else {
                    write_segment_ops(sync_root, vec![local_op_node(sync_root, eid, "table", "del", json!({}))])?;
                    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
                }
            }
            _ => {}
        }
    }
    // Remove references to the deleted elements (and descendants) from all
    // other pages' bodies so no dangling page links remain.
    let deleted_ids: Vec<String> = order.iter().map(|(_, e)| e.clone()).collect();
    cleanup_links_to_deleted(sync_root, &deleted_ids);
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    // Automatic orphan cleanup with a 24h grace period (assets only referenced
    // by deleted pages/databases become orphans).
    let _ = clean_orphaned_assets(sync_root, conn, 24 * 3600);
    let deleted: Vec<String> = order.iter().map(|(_, e)| e.clone()).collect();
    Ok(json!({"id": id, "deleted": true, "deleted_ids": deleted, "orphaned_ids": []}))
}

/// `delete_element_mode` with `mode = "orphan"`: delete only the target; make
/// every surviving descendant a root Library element (parent cleared) unless
/// it is locked. Row pages are not descendants that get re-parented — a
/// deleted database takes its rows and row pages with it.
pub(super) fn delete_element_orphan(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, order: &[(String, String)]) -> Result<Value, String> {
    // 1. Delete the target element.
    match kind {
        "page" => {
            let docs_dir = sync_root.join("docs");
            if let Some((_rel, path, fm, _body)) = find_page_file(&docs_dir, id) {
                if let Some((_tid, rid)) = page_row_link(conn, &fm) {
                    let _ = clear_row_page(sync_root, conn, &rid);
                }
                fs::remove_file(&path).map_err(|e| e.to_string())?;
            }
        }
        "database" => {
            if crate::db::table_source_id(conn, id).is_some() {
                // Discarding an extension removes only its own state.
                let ops = extension_discard_ops(sync_root, conn, id)?;
                write_and_ingest(sync_root, conn, ops)?;
            } else {
                // A source database's live extensions are discarded with it
                // (even in orphan mode) so no extension metadata/values remain.
                for (ext_id, _name) in live_extensions_of(conn, id) {
                    let ops = extension_discard_ops(sync_root, conn, &ext_id)?;
                    write_and_ingest(sync_root, conn, ops)?;
                }
                // The table's rows and their row pages belong to the table.
                let row_ids: Vec<String> = conn
                    .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
                    .map_err(|e| e.to_string())?
                    .query_map(rusqlite::params![id], |r| r.get::<_, String>(0))
                    .map_err(|e| e.to_string())?
                    .filter_map(|r| r.ok())
                    .collect();
                for rid in row_ids {
                    let _ = delete_row_raw(sync_root, conn, &rid);
                }
                write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, id, "table", "del", json!({}))])?;
            }
        }
        _ => {}
    }
    // 2. Surviving descendants (excluding row pages) become parentless.
    let mut orphaned_ids: Vec<String> = Vec::new();
    for (k, eid) in order.iter().skip(1) {
        match k.as_str() {
            "page" => {
                let docs_dir = sync_root.join("docs");
                let Some((_rel, _path, fm, _body)) = find_page_file(&docs_dir, eid) else { continue };
                // Row pages are database-owned; never re-parent them.
                if page_row_link(conn, &fm).is_some() {
                    continue;
                }
                if fm.get("locked").and_then(|v| v.as_bool()) == Some(true) {
                    continue;
                }
                let title = fm.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let body = _body.clone();
                save_page(sync_root, eid, &title, &body, Some(&json!({"parent": Value::Null})), None)?;
                orphaned_ids.push(eid.clone());
            }
            "database" => {
                if !table_exists_id(conn, eid) {
                    continue;
                }
                if table_is_locked(conn, eid) {
                    continue;
                }
                write_table_fields_segment(sync_root, eid, json!({"parent_id": ""}))?;
                orphaned_ids.push(eid.clone());
            }
            _ => {}
        }
    }
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"id": id, "deleted": true, "deleted_ids": [id], "orphaned_ids": orphaned_ids}))
}

/// Delete a row's op + row page file without lock checks (used when its
/// database is being deleted in orphan mode; the table lock was already
/// checked by the caller).
pub(super) fn delete_row_raw(sync_root: &Path, conn: &mut Connection, row_id: &str) -> Result<(), String> {
    let page_id = row_page_id(conn, row_id);
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, row_id, "row", "del", json!({}))])?;
    if let Some(pid) = &page_id {
        let docs_dir = sync_root.join("docs");
        if let Some((_rel, path, _fm, _body)) = find_page_file(&docs_dir, pid) {
            let _ = fs::remove_file(&path);
        }
    }
    Ok(())
}

/// Duplicate a page (new .md with "Copy of …" title, same properties/body) or
/// a database (new table with the same columns, rows and field values).
/// Rewrite `[[<old id>]]` links in `body` to their mapped new ids.
pub(super) fn remap_page_links(body: &str, map: &std::collections::HashMap<String, String>) -> String {
    let mut out = String::with_capacity(body.len());
    let mut rest = body;
    while let Some(start) = rest.find("[[") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        if let Some(end) = after.find("]]") {
            let id = &after[..end];
            if let Some(new_id) = map.get(id) {
                out.push_str("[[");
                out.push_str(new_id);
                out.push_str("]]");
            } else {
                out.push_str(&rest[start..start + 2 + end + 2]);
            }
            rest = &after[end + 2..];
        } else {
            out.push_str(&rest[start..]);
            rest = "";
        }
    }
    out.push_str(rest);
    out
}

/// Remove `[[id]]` references to any id in `ids` from a markdown body:
/// - a line that is a standalone page-link block (`[[id]]`) is dropped
///   entirely (with its surrounding blank-line gap collapsed);
/// - an inline `[[id]]` inside text is removed, keeping the surrounding text
///   (collapsing the double space it leaves).
pub(super) fn remove_page_links(body: &str, ids: &[String]) -> String {
    if ids.is_empty() {
        return body.to_string();
    }
    let is_target = |id: &str| ids.iter().any(|x| x == id);
    let mut out_lines: Vec<String> = Vec::new();
    for line in body.split('\n') {
        let trimmed = line.trim();
        // Standalone page-link block line: drop the whole line.
        if trimmed.starts_with("[[") && trimmed.ends_with("]]") && trimmed.len() > 4 {
            let id = &trimmed[2..trimmed.len() - 2];
            if !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') && is_target(id) {
                continue;
            }
        }
        // Inline references: remove `[[id]]` occurrences.
        let mut s = line.to_string();
        loop {
            let mut changed = false;
            let mut search_from = 0usize;
            while let Some(rel) = s[search_from..].find("[[") {
                let start = search_from + rel;
                let Some(end_rel) = s[start + 2..].find("]]") else { break };
                let end = start + 2 + end_rel;
                let id = &s[start + 2..end];
                let valid = !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
                if valid && is_target(id) {
                    let before = &s[..start];
                    let after = &s[end + 2..];
                    // Removing an inline reference between two spaces leaves a
                    // double space: keep a single space.
                    let mut after2 = after;
                    if before.ends_with(' ') && after.starts_with(' ') {
                        after2 = after.trim_start_matches(' ');
                    }
                    let joined = format!("{}{}", before, after2);
                    let next_from = before.len();
                    s = joined;
                    changed = true;
                    search_from = next_from;
                } else {
                    search_from = end + 2;
                }
            }
            if !changed { break; }
        }
        // Trim a trailing space introduced by removing a reference at line end.
        let cleaned = s.trim_end().to_string();
        out_lines.push(cleaned);
    }
    // Collapse runs of blank lines produced by dropped standalone link lines
    // into a single blank line, and drop leading/trailing blank lines.
    let mut out: Vec<String> = Vec::new();
    for line in out_lines {
        if line.trim().is_empty() && out.last().map(|l: &String| l.trim().is_empty()).unwrap_or(true) {
            continue;
        }
        out.push(line);
    }
    while out.last().map(|l| l.trim().is_empty()).unwrap_or(false) {
        out.pop();
    }
    if out.is_empty() {
        return String::new();
    }
    let mut result = out.join("\n");
    if body.ends_with('\n') {
        result.push('\n');
    }
    result
}

/// Remove references to the deleted ids from all remaining pages' bodies.
/// Locked pages are left untouched (their content is read-only). Returns the
/// ids of pages that were updated.
pub(super) fn cleanup_links_to_deleted(sync_root: &Path, deleted: &[String]) -> Vec<String> {
    let docs_dir = sync_root.join("docs");
    let mut updated: Vec<String> = Vec::new();
    fn walk(dir: &Path, out: &mut Vec<(String, std::path::PathBuf)>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(&p, out);
            } else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(rel) = p.strip_prefix(dir).or_else(|_| p.strip_prefix(p.parent().unwrap_or(dir))) {
                    let _ = rel;
                }
                out.push((p.to_string_lossy().to_string(), p));
            }
        }
    }
    let mut files: Vec<(String, std::path::PathBuf)> = Vec::new();
    walk(&docs_dir, &mut files);
    files.sort();
    for (_name, path) in files {
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let (valid, fm, old_body) = crate::db::parse_frontmatter_pub(&text);
        if !valid {
            continue;
        }
        let Some(id) = fm.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()) else { continue };
        if deleted.contains(&id) {
            continue;
        }
        // Never write to locked pages.
        if fm.get("locked").and_then(|v| v.as_bool()) == Some(true) {
            continue;
        }
        if !old_body.contains("[[") {
            continue;
        }
        let new_body = remove_page_links(&old_body, deleted);
        if new_body != old_body {
            let title = fm.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            // save_page touches updated_at and re-emits frontmatter; keep it.
            if save_page(sync_root, &id, &title, &new_body, None, None).is_ok() {
                updated.push(id);
            }
        }
    }
    updated
}

/// Children (pages and databases) whose parent_id == `parent`.
pub(super) fn child_elements(conn: &Connection, parent: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    if let Ok(mut stmt) = conn.prepare("SELECT id FROM doc_ref WHERE active = 1") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
            for pid in rows.flatten() {
                let parent_of = page_parent(conn, &pid);
                if parent_of.as_deref() == Some(parent) { out.push(("page".into(), pid)); }
            }
        }
    }
    if let Ok(mut stmt) = conn.prepare("SELECT id FROM tables WHERE deleted = 0 AND overlay = '' AND parent_id = ?1") {
        if let Ok(rows) = stmt.query_map(rusqlite::params![parent], |r| r.get::<_, String>(0)) {
            for tid in rows.flatten() { out.push(("database".into(), tid)); }
        }
    }
    out
}

/// Parent id of a page from doc_ref properties_json.
pub(super) fn page_parent(conn: &Connection, doc_id: &str) -> Option<String> {
    let props: Option<String> = conn
        .query_row("SELECT properties_json FROM doc_ref WHERE id = ?1 AND active = 1", rusqlite::params![doc_id], |r| r.get(0))
        .ok()
        .flatten();
    let v: Value = props.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
    v.get("parent").and_then(|p| p.as_str()).map(|s| s.to_string())
}

/// Duplicate one element (no recursion): returns the new id. Internal links in
/// the copy are rewritten using `map` (already-populated old→new ids).
pub(super) fn duplicate_one(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, map: &std::collections::HashMap<String, String>, parent_override: Option<&str>) -> Result<String, String> {
    // For pages owned by another parent, keep `parent_override` so children land
    // under the duplicated parent.
    let prev_parent = match kind {
        "page" => page_parent(conn, id),
        "database" => conn.query_row("SELECT parent_id FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| r.get::<_, Option<String>>(0)).ok().flatten(),
        _ => None,
    };
    let _ = prev_parent;
    let result = duplicate_one_inner(sync_root, conn, kind, id, parent_override)?;
    let new_id = result["id"].as_str().unwrap_or("").to_string();
    // Remap links inside the fresh copy.
    if kind == "page" && !new_id.is_empty() {
        if let Ok(current) = read_page(sync_root, &new_id) {
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("");
            let remapped = remap_page_links(body, map);
            if remapped != body {
                save_page(sync_root, &new_id, &title, &remapped, None, None)?;
            }
        }
        crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    }
    Ok(new_id)
}

#[allow(clippy::too_many_arguments)]
pub(super) fn duplicate_one_inner(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, parent_override: Option<&str>) -> Result<Value, String> {
    match kind {
        "page" => {
            let docs_dir = sync_root.join("docs");
            let Some((_rel, _path, _fm, _body)) = find_page_file(&docs_dir, id) else {
                return Err(format!("page {id} not found"));
            };
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled");
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("");
            // Carry over the page properties (except identity/timestamps/title).
            let mut props = serde_json::Map::new();
            if let Some(obj) = current.get("properties").and_then(|v| v.as_object()) {
                for (k, v) in obj {
                    // `parent` is passed explicitly via create_page (the original's
                    // parent, or the duplicated parent when recursing). A copy is
                    // never a favorite and doesn't inherit its sibling order.
                    if ["title", "created_at", "updated_at", "created_by", "last_edited_by", "full_width", "parent", "favorite", "order", "locked"].contains(&k.as_str()) { continue; }
                    props.insert(k.clone(), v.clone());
                }
            }
            // Keep the original parent unless the caller (recursive copy) overrides it.
            let parent = parent_override.map(|s| s.to_string()).or_else(|| {
                current.get("properties").and_then(|p| p.get("parent")).and_then(|v| v.as_str()).map(|s| s.to_string())
            }).or_else(|| page_parent(conn, id));
            // Only the duplicate root gets a numbered title; descendants keep theirs.
            let is_root = parent_override.is_none();
            let new_title = if !is_root {
                title.to_string()
            } else {
                let mut titles: Vec<String> = Vec::new();
                if let Ok(mut stmt) = conn.prepare("SELECT title FROM doc_ref WHERE active = 1") {
                    if let Ok(rows) = stmt.query_map([], |r| r.get::<_, Option<String>>(0)) {
                        for t in rows.flatten().flatten() { titles.push(t); }
                    }
                }
                // Include pages not yet indexed (just created).
                let docs_dir = sync_root.join("docs");
                if let Ok(rd) = fs::read_dir(&docs_dir) {
                    for e in rd.flatten() {
                        if let Ok(text) = fs::read_to_string(e.path()) {
                            let (_v, fm, _b) = crate::db::parse_frontmatter_pub(&text);
                            if let Some(t) = fm.get("title").and_then(|v| v.as_str()) { titles.push(t.to_string()); }
                        }
                    }
                }
                next_duplicate_title(&title, titles.iter().map(|s| s.as_str()))
            };
            let created = create_page_inner(sync_root, &new_title, &Value::Object(props), parent.as_deref(), false)?;
            let saved = save_page(sync_root, &created.id, &new_title, body, None, None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": created.id, "path": created.path, "title": saved.get("title").cloned().unwrap_or(Value::Null)}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            let name: String = conn
                .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| r.get(0))
                .unwrap_or_else(|_| "Untitled".into());
            let parent_id: Option<String> = parent_override.map(|s| s.to_string()).or_else(|| conn
                .query_row("SELECT parent_id FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| r.get(0))
                .ok()
                .flatten());
            let new_tid = format!("TBL-{}", rand_hex(6));
            let mut ops: Vec<Value> = Vec::new();
            let mut table_fields = serde_json::Map::new();
            let is_root = parent_override.is_none();
            let new_name = if is_root {
                let mut names: Vec<String> = Vec::new();
                if let Ok(mut stmt) = conn.prepare("SELECT name FROM tables WHERE deleted = 0 AND overlay = ''") {
                    if let Ok(rows) = stmt.query_map([], |r| r.get::<_, Option<String>>(0)) {
                        for t in rows.flatten().flatten() { names.push(t); }
                    }
                }
                next_duplicate_title(&name, names.iter().map(|s| s.as_str()))
            } else {
                name.clone()
            };
            table_fields.insert("name".into(), json!(new_name.clone()));
            table_fields.insert("favorite".into(), json!(false));
            table_fields.insert("locked".into(), json!(false));
            if let Ok(priv_flag) = conn.query_row("SELECT private FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| r.get::<_, i64>(0)) {
                table_fields.insert("private".into(), json!(priv_flag != 0));
            }
            // Keep the original view options on the copy.
            if let Ok((density, font, toc, max_width)) = conn.query_row("SELECT density, font, toc, max_width FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| Ok((r.get::<_, Option<String>>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, i64>(2)?, r.get::<_, Option<i64>>(3)?))) {
                if let Some(d) = density { table_fields.insert("density".into(), json!(d)); }
                if let Some(f) = font { table_fields.insert("font".into(), json!(f)); }
                table_fields.insert("toc".into(), json!(toc != 0));
                if let Some(w) = max_width { table_fields.insert("max_width".into(), json!(w)); }
            }
            if let Some(p) = &parent_id { table_fields.insert("parent_id".into(), json!(p)); }
            ops.push(local_op_node(sync_root, &new_tid, "table", "upsert", Value::Object(table_fields)));

            // Copy columns and remember field types by key.
            let col_rows: Vec<(String, String, Option<String>, String, Option<String>)> = {
                let mut stmt = conn
                    .prepare("SELECT id, key, label, field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
                    .map_err(|e| e.to_string())?;
                let it = stmt.query_map(rusqlite::params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
                    .map_err(|e| e.to_string())?;
                it.filter_map(|r| r.ok()).collect()
            };
            let mut field_types: std::collections::HashMap<String, String> = std::collections::HashMap::new();
            for (cid, key, label, ftype, cfg) in &col_rows {
                let new_cid = format!("COL-{}", rand_hex(6));
                let mut fields = serde_json::Map::new();
                fields.insert("table_id".into(), json!(new_tid));
                fields.insert("key".into(), json!(key));
                if let Some(l) = label { fields.insert("label".into(), json!(l)); }
                fields.insert("field_type".into(), json!(ftype));
                if let Some(c) = cfg { if let Ok(v) = serde_json::from_str::<Value>(c) { fields.insert("config".into(), v); } }
                let _ = cid;
                ops.push(local_op_node(sync_root, &new_cid, "column", "upsert", Value::Object(fields)));
                field_types.insert(key.clone(), ftype.clone());
            }

            // Copy rows with their field values.
            let row_ids: Vec<String> = {
                let mut stmt = conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''").map_err(|e| e.to_string())?;
                let it = stmt.query_map(rusqlite::params![id], |r| r.get(0)).map_err(|e| e.to_string())?;
                it.filter_map(|r| r.ok()).collect()
            };
            for rid in row_ids {
                let new_rid = format!("ROW-{}", rand_hex(6));
                let mut fields = serde_json::Map::new();
                fields.insert("table_id".into(), json!(new_tid));
                // scalars
                {
                    let mut stmt = conn
                        .prepare("SELECT field_key, value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = '' AND deleted = 0")
                        .map_err(|e| e.to_string())?;
                    let it = stmt.query_map(rusqlite::params![rid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))).map_err(|e| e.to_string())?;
                    for (k, v) in it.filter_map(|r| r.ok()) {
                        if let Some(vj) = v {
                            if let Ok(parsed) = serde_json::from_str::<Value>(&vj) {
                                fields.insert(k, parsed);
                            }
                        }
                    }
                }
                // live set elements
                {
                    let mut stmt = conn
                        .prepare("SELECT field_key, value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND tomb_hlc IS NULL")
                        .map_err(|e| e.to_string())?;
                    let it = stmt.query_map(rusqlite::params![rid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))).map_err(|e| e.to_string())?;
                    let mut by_field: std::collections::BTreeMap<String, Vec<String>> = std::collections::BTreeMap::new();
                    for (k, v) in it.filter_map(|r| r.ok()) { by_field.entry(k).or_default().push(v); }
                    for (k, vals) in by_field { fields.insert(k, json!(vals)); }
                }
                ops.push(local_op_node(sync_root, &new_rid, "row", "upsert", Value::Object(fields)));
            }

            write_segment_ops(sync_root, ops)?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": new_tid, "title": new_name}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}


/// Next available "name (N)" title for a duplicate: scans existing page
/// titles / database names for the "name" or "name (N)" pattern.
pub(super) fn next_duplicate_title<'a>(base: &'a str, existing: impl Iterator<Item = &'a str>) -> String {
    let existing: std::collections::HashSet<String> = existing.map(|s| s.to_string()).collect();
    // Already looks like "name (N)"? Bump N from the base name.
    let mut n = 1u32;
    loop {
        let cand = format!("{base} ({n})");
        if !existing.contains(&cand) { return cand; }
        n += 1;
        if n > 9999 { return cand; }
    }
}

/// Duplicate a page or database together with all its descendants (pages and
/// databases), rewiring `[[page-id]]` links inside the copies to the new ids.
pub fn duplicate_element(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str) -> Result<Value, String> {
    // Collect descendants depth-first (parent before children) via the live index.
    fn collect(conn: &Connection, kind: &str, id: &str, out: &mut Vec<(String, String)>) {
        out.push((kind.to_string(), id.to_string()));
        for (k, cid) in child_elements(conn, id) {
            collect(conn, &k, &cid, out);
        }
    }
    let exists = match kind {
        "page" => find_page_file(&sync_root.join("docs"), id).is_some(),
        "database" => database_exists(conn, id),
        _ => return Err(format!("unknown kind: {kind}")),
    };
    if !exists { return Err(format!("{kind} {id} not found")); }

    // Make sure the doc index reflects the files on disk before walking children.
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    let mut order: Vec<(String, String)> = Vec::new();
    collect(conn, kind, id, &mut order);
    let mut map: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    let mut root_result: Option<String> = None;
    for (idx, (k, eid)) in order.iter().enumerate() {
        // Children are attached under the duplicated parent id.
        let parent_override = if idx == 0 {
            None
        } else {
            // Find the original parent id and map it; the original parent is the
            // nearest already-visited ancestor — track via map lookup on parents.
            let parent_of = match k.as_str() {
                "page" => page_parent(conn, eid),
                "database" => conn.query_row("SELECT parent_id FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![eid], |r| r.get::<_, Option<String>>(0)).ok().flatten(),
                _ => None,
            };
            parent_of.and_then(|p| map.get(&p).cloned())
        };
        let new_id = duplicate_one(sync_root, conn, k, eid, &map, parent_override.as_deref())?;
        map.insert(eid.clone(), new_id.clone());
        if idx == 0 { root_result = Some(new_id); }
    }
    // Second pass: all ids are known now — rewrite internal links in every
    // duplicated page body from the ORIGINAL body with the full id map.
    for (old_id, new_id) in map.clone() {
        // Determine the original kind by looking it up in order.
        let is_page = order.iter().any(|(k, id)| id == &old_id && k == "page");
        if !is_page { continue; }
        if let Ok(current) = read_page(sync_root, &new_id) {
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("");
            // Body may already have some remapped ids; re-read from the ORIGINAL
            // source body and remap once for correctness.
            let orig_body = read_page(sync_root, &old_id).ok().and_then(|p| p.get("body").and_then(|v| v.as_str()).map(|s| s.to_string())).unwrap_or_default();
            let remapped = remap_page_links(&orig_body, &map);
            let _ = body;
            if remapped != current.get("body").and_then(|v| v.as_str()).unwrap_or("") {
                save_page(sync_root, &new_id, &title, &remapped, None, None)?;
            } else if orig_body.is_empty() && body.is_empty() {
                let _ = save_page(sync_root, &new_id, &title, body, None, None);
            }
        }
    }
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    let root_id = root_result.ok_or_else(|| "duplicate failed".to_string())?;
    let title = match kind {
        "page" => read_page(sync_root, &root_id).ok().and_then(|p| p.get("title").and_then(|v| v.as_str()).map(|s| s.to_string())).unwrap_or_default(),
        _ => conn.query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![root_id], |r| r.get::<_, String>(0)).unwrap_or_else(|_| "Untitled".into()),
    };
    let path = if kind == "page" {
        conn.query_row("SELECT path FROM doc_ref WHERE id = ?1 AND active = 1", rusqlite::params![root_id], |r| r.get::<_, String>(0)).ok()
    } else { None };
    Ok(json!({"id": root_id, "title": title, "path": path, "children": map.len().saturating_sub(1)}))
}
