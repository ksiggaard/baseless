//! Page locking/hash/read/save, assets, segments and icons.
use super::*;

/// Write a workspace document atomically via a same-directory temp file +
/// rename so a crash or concurrent reader never sees a partial page.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let tmp = path.with_extension(format!("tmp-{}", rand_hex(6)));
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    if let Ok(f) = fs::File::open(&tmp) { let _ = f.sync_all(); }
    fs::rename(&tmp, path).map_err(|e| { let _ = fs::remove_file(&tmp); e.to_string() })?;
    Ok(())
}


/// True when a page's frontmatter says `locked: true`.
pub fn page_is_locked(sync_root: &Path, doc_id: &str) -> bool {
    find_page_file(&sync_root.join("docs"), doc_id)
        .and_then(|(_, _, fm, _)| fm.get("locked").and_then(|v| v.as_bool()))
        .unwrap_or(false)
}

/// True when a database (table) row says `locked = 1`.
pub fn table_is_locked(conn: &Connection, table_id: &str) -> bool {
    conn.query_row("SELECT locked FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get::<_, i64>(0))
        .map(|v| v != 0)
        .unwrap_or(false)
}

pub(super) fn locked_err(kind: &str, id: &str) -> String {
    format!("{kind} {id} is locked: unlock it first")
}

pub(super) fn ensure_page_unlocked(sync_root: &Path, doc_id: &str) -> Result<(), String> {
    if page_is_locked(sync_root, doc_id) {
        return Err(locked_err("page", doc_id));
    }
    Ok(())
}

pub(super) fn ensure_table_unlocked(conn: &Connection, table_id: &str) -> Result<(), String> {
    if table_is_locked(conn, table_id) {
        return Err(locked_err("database", table_id));
    }
    Ok(())
}

pub(super) fn table_of_row(conn: &Connection, row_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get(0)).ok()
}

pub(super) fn table_of_column(conn: &Connection, column_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM columns WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![column_id], |r| r.get(0)).ok()
}

pub(super) fn hash_bytes(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

pub(super) fn file_content_hash(path: &Path) -> String {
    fs::read(path).map(|b| hash_bytes(&b)).unwrap_or_default()
}

/// Current on-disk content hash for a page (the optimistic-concurrency token).
pub fn page_content_hash(sync_root: &Path, doc_id: &str) -> Result<String, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, path, _fm, _body)) = find_page_file(&docs_dir, doc_id) else {
        return Err(format!("page {doc_id} not found"));
    };
    Ok(file_content_hash(&path))
}

/// Read a page for the editor: its frontmatter (as a JSON map), its body
/// markdown, and its path relative to docs/.
pub fn read_page(sync_root: &Path, doc_id: &str) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((rel, path, fm, body)) = find_page_file(&docs_dir, doc_id) else {
        return Err(format!("page {doc_id} not found"));
    };
    let content_hash = file_content_hash(&path);
    let mut props = fm.clone();
    props.remove("id");
    let local_meta = crate::db::read_page_meta(sync_root);
    crate::db::apply_page_meta(sync_root, doc_id, &path, &local_meta, &mut props);
    let blocks: Vec<Value> = crate::blocks::markdown_to_blocks(&body).iter().map(crate::blocks::block_to_json).collect();
    let locked = fm.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
    let private = fm.get("private").and_then(|v| v.as_bool()).unwrap_or(false);
    let view = page_view(&fm);
    let section = fm.get("section").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
    Ok(json!({
        "id": doc_id,
        "path": rel,
        "title": fm.get("title").cloned().unwrap_or(Value::Null),
        "properties": Value::Object(props),
        "body": body,
        "blocks": blocks,
        "locked": locked,
        "private": private,
        "private_local": private,
        "section": section,
        "view": view,
        "content_hash": content_hash,
    }))
}

/// Save a page: rewrite its `.md` file with the new title and body (and
/// optional property overrides merged over the existing frontmatter).
/// `id` and `created_at` are preserved; `updated_at` is refreshed; profile
/// defaults (`created_by`, `last_edited_by`) are kept/refreshed. Body is stored verbatim.
pub fn save_page(sync_root: &Path, doc_id: &str, title: &str, body: &str, overrides: Option<&Value>, blocks: Option<&Value>) -> Result<Value, String> {
    save_page_inner(sync_root, doc_id, title, body, overrides, blocks, false)
}

pub fn save_page_inner(sync_root: &Path, doc_id: &str, title: &str, body: &str, overrides: Option<&Value>, blocks: Option<&Value>, bypass_lock: bool) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((rel, path, fm, _old_body)) = find_page_file(&docs_dir, doc_id) else {
        return Err(format!("page {doc_id} not found"));
    };
    if !bypass_lock && fm.get("locked").and_then(|v| v.as_bool()) == Some(true) {
        return Err(locked_err("page", doc_id));
    }
    // If the caller sent blocks (the editor model), serialize them to markdown
    // and store that as the body. Plain `body` remains the fallback.
    let rendered_body: String = if let Some(bl) = blocks.and_then(|v| v.as_array()) {
        let parsed: Vec<crate::blocks::Block> = bl.iter().filter_map(crate::blocks::block_from_json).collect();
        crate::blocks::blocks_to_markdown(&parsed)
    } else {
        body.to_string()
    };
    let body = rendered_body.as_str();
    let now = now_iso();
    let user = current_user();
    let mut props = fm.clone();
    props.remove("id");
    props.remove("updated_at");
    props.remove("last_edited_by");
    if !title.is_empty() {
        props.insert("title".into(), Value::String(title.to_string()));
    }
    if !props.contains_key("created_at") {
        props.insert("created_at".into(), Value::String(now.clone()));
    }
    if !props.contains_key("created_by") {
        props.insert("created_by".into(), Value::String(user.clone()));
    }
    if let Some(obj) = overrides.and_then(|v| v.as_object()) {
        for (k, v) in obj {
            if k == "id" || k == "created_at" || k == "updated_at" || k == "last_edited_by" { continue; }
            // A null override removes the property (e.g. clearing an icon).
            if v.is_null() {
                props.remove(k);
            } else {
                props.insert(k.clone(), v.clone());
            }
        }
    }

    // Deterministic frontmatter order: id, title, created_at, updated_at,
    // created_by, last_edited_by, rest.
    // Body follows the closing `---\n` verbatim (no extra blank line), matching
    // the parser's body offset so a read→save round-trip is byte-stable.
    let content = format!("{}{}", crate::frontmatter::emit(doc_id, &props, DEFAULT_FM_ORDER), body);
    write_atomic(&path, content.as_bytes())?;
    let content_hash = hash_bytes(content.as_bytes());
    crate::db::set_page_meta(sync_root, doc_id, &now, &user)?;

    let blocks: Vec<Value> = crate::blocks::markdown_to_blocks(body).iter().map(crate::blocks::block_to_json).collect();
    let locked = props.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
    let private = props.get("private").and_then(|v| v.as_bool()).unwrap_or(false);
    let view = page_view(&props);
    let section = props.get("section").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
    let mut out_props = props.clone();
    out_props.insert("updated_at".into(), Value::String(now));
    out_props.insert("last_edited_by".into(), Value::String(user));
    Ok(json!({
        "id": doc_id,
        "path": rel,
        "title": props.get("title").cloned().unwrap_or(Value::Null),
        "properties": Value::Object(out_props),
        "body": body,
        "blocks": blocks,
        "locked": locked,
        "private": private,
        "private_local": private,
        "section": section,
        "view": view,
        "content_hash": content_hash,
    }))
}

// ---------------------------------------------------------------------------
// Icons: every page / database can carry an emoji icon or an image icon.
// Images are content-addressed under attachments/<aa>/<sha256>_<safe-name>.
// ---------------------------------------------------------------------------

pub(super) fn safe_filename(name: &str) -> String {
    let base = Path::new(name).file_name().and_then(|s| s.to_str()).unwrap_or("image");
    let cleaned: String = base
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    if cleaned.is_empty() { "image".into() } else { cleaned }
}

/// Store image bytes as a content-addressed attachment and return its path
/// relative to the sync root (`attachments/<prefix>/<sha256>_<name>`).
pub fn store_attachment(sync_root: &Path, bytes: &[u8], filename: &str) -> Result<String, String> {
    if !crate::workspace::file_format_allowed(sync_root, filename) {
        return Err(format!(
            "workspace content settings do not allow {} files",
            crate::workspace::file_format_of(filename)
        ));
    }
    let mut h = Sha256::new();
    h.update(bytes);
    let sha = format!("{:x}", h.finalize());
    let prefix = &sha[..2];
    let rel = format!("attachments/{prefix}/{sha}_{}", safe_filename(filename));
    let full = sync_root.join(&rel);
    if let Some(parent) = full.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if !full.exists() {
        fs::write(&full, bytes).map_err(|e| e.to_string())?;
    }
    Ok(rel)
}

/// Store arbitrary file bytes as a content-addressed asset in the central
/// `assets/` media folder and return the path relative to the sync root
/// (`assets/<prefix>/<sha256><ext>`). Same bytes always map to the same path
/// (dedupe by content; extension from the name). The original filename is
/// recorded in `workspace.json` `media.names` for the media library UI.
pub fn store_asset(sync_root: &Path, bytes: &[u8], filename: &str) -> Result<String, String> {
    if !crate::workspace::file_format_allowed(sync_root, filename) {
        return Err(format!(
            "workspace content settings do not allow {} files",
            crate::workspace::file_format_of(filename)
        ));
    }
    let mut h = Sha256::new();
    h.update(bytes);
    let sha = format!("{:x}", h.finalize());
    let prefix = &sha[..2];
    let safe = safe_filename(filename);
    let ext = Path::new(&safe).extension().and_then(|s| s.to_str()).unwrap_or("");
    let ext = if ext.is_empty() { String::new() } else { format!(".{ext}") };
    let rel = format!("assets/{prefix}/{sha}{ext}");
    let full = sync_root.join(&rel);
    if let Some(parent) = full.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if !full.exists() {
        fs::write(&full, bytes).map_err(|e| e.to_string())?;
    }
    crate::workspace::remember_media_name(sync_root, &rel, filename);
    Ok(rel)
}

/// Delete `assets/` files that are not referenced anywhere in the current
/// workspace (pages, database covers/icons, workspace icon) and whose mtime is
/// older than `grace_secs`. Returns removed relative paths.
pub fn clean_orphaned_assets(sync_root: &Path, conn: &Connection, grace_secs: u64) -> Result<Vec<String>, String> {
    use std::time::SystemTime;
    let assets_dir = sync_root.join("assets");
    if !assets_dir.exists() {
        return Ok(Vec::new());
    }
    let referenced = crate::media::referenced_media_paths(conn, sync_root);
    let now = SystemTime::now();
    let mut removed = Vec::new();
    fn walk(dir: &Path, root: &Path, sync_root: &Path, referenced: &std::collections::HashSet<String>, now: SystemTime, grace_secs: u64, removed: &mut Vec<String>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(&p, root, sync_root, referenced, now, grace_secs, removed);
                continue;
            }
            let Ok(rel) = p.strip_prefix(root) else { continue };
            let rel = rel.to_string_lossy().replace('\\', "/");
            if referenced.contains(&rel) {
                continue;
            }
            // Grace period: skip files modified within the last `grace_secs`.
            if grace_secs > 0 {
                if let Ok(meta) = fs::metadata(&p) {
                    if let Ok(mtime) = meta.modified() {
                        if let Ok(age) = now.duration_since(mtime) {
                            if age.as_secs() < grace_secs {
                                continue;
                            }
                        }
                    }
                }
            }
            if fs::remove_file(&p).is_ok() {
                crate::workspace::forget_media_name(sync_root, &rel);
                removed.push(rel);
            }
        }
    }
    walk(&assets_dir, sync_root, sync_root, &referenced, now, grace_secs, &mut removed);
    Ok(removed)
}

/// Append a segment of ops and immediately ingest it into the index.
pub fn write_and_ingest(sync_root: &Path, conn: &mut Connection, ops: Vec<Value>) -> Result<crate::db::IngestStats, String> {
    let dirty_ops = ops.clone();
    write_segment_ops(sync_root, ops)?;
    let stats = crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    // Defer search reindexing: queue only the search documents affected by
    // these ops and let the next search refresh just those docs.
    crate::db::mark_search_docs_for_ops(conn, &dirty_ops);
    Ok(stats)
}

/// Write a checksummed segment containing the given ops (one per line). The
/// segment is chained to this node's previous head (`prev_segment_ids`) and
/// heads.json is updated atomically afterwards.
/// Monotonic segment filename timestamp (ms since epoch), strictly increasing
/// per process even for rapid consecutive writes.
pub(super) fn next_segment_ts() -> u128 {
    use std::sync::atomic::{AtomicU64, Ordering};
    static LAST: AtomicU64 = AtomicU64::new(0);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let mut last = LAST.load(Ordering::Relaxed);
    loop {
        let next = if now > last { now } else { last + 1 };
        match LAST.compare_exchange_weak(last, next, Ordering::SeqCst, Ordering::Relaxed) {
            Ok(_) => return next as u128,
            Err(cur) => last = cur,
        }
    }
}

pub fn write_segment_ops_returning(sync_root: &Path, ops: Vec<Value>) -> Result<String, String> {
    let log_dir = sync_root.join("log");
    fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
    let node = crate::node::node_id(sync_root)?;
    let now = now_iso();
    let body = ops
        .iter()
        .map(|o| serde_json::to_string(o).map_err(|e| e.to_string()))
        .collect::<Result<Vec<_>, _>>()?
        .join("\n");
    let mut h = Sha256::new();
    h.update(body.as_bytes());
    let sha = format!("{:x}", h.finalize());
    let prev = crate::node::read_heads(sync_root).get(&node).cloned();
    let prev_ids: Vec<String> = prev.iter().cloned().collect();
    let segment_id = format!("seg-{}", rand_hex(6));
    let header = json!({
        "segment_id": segment_id,
        "origin_node": node,
        "created_at": now,
        "prev_segment_ids": prev_ids,
        "sha256": sha
    });
    // Filename timestamp is milliseconds since epoch (`<ts_ms>-<node>-<rand>`).
    // Segment filenames sort lexicographically and ingest replays them in
    // filename order, so the timestamp must be strictly increasing within the
    // process: two segments written in the same millisecond would otherwise
    // replay in random-suffix order and break last-writer-wins.
    let ts_ms = next_segment_ts();
    let filename = format!("{ts_ms}-{node}-{}.ndjson", rand_hex(3));
    fs::write(log_dir.join(&filename), format!("{}\n{}", header, body)).map_err(|e| e.to_string())?;
    crate::node::set_head(sync_root, &node, &segment_id)?;
    Ok(filename)
}

pub fn write_segment_ops(sync_root: &Path, ops: Vec<Value>) -> Result<(), String> {
    write_segment_ops_returning(sync_root, ops).map(|_| ())
}

pub fn local_op_node(sync_root: &Path, entity_id: &str, entity_type: &str, op_kind: &str, fields: Value) -> Value {
    let node = crate::node::node_id(sync_root).unwrap_or_else(|_| "local".into());
    json!({
        "op_id": format!("op-{}", rand_hex(6)),
        "hlc": hlc_now(),
        "node_id": node,
        "entity_id": entity_id,
        "entity_type": entity_type,
        "op": op_kind,
        "fields": fields,
    })
}

pub(super) fn write_table_fields_segment(sync_root: &Path, entity_id: &str, fields: Value) -> Result<(), String> {
    write_segment_ops(sync_root, vec![local_op_node(sync_root, entity_id, "table", "upsert", fields)])
}

/// Set (or clear, with null) an icon on a page or a database.
/// `icon` = emoji string (null clears); `image_base64` = image bytes (stored in
/// the central `assets/` media folder); `image_path` reuses an existing media
/// library file. Returns the stored icon fields.
pub fn set_icon(
    sync_root: &Path,
    conn: &mut Connection,
    kind: &str,
    id: &str,
    icon: Option<&Value>,
    image_base64: Option<&str>,
    filename: Option<&str>,
    icon_color: Option<&Value>,
    image_path: Option<&str>,
) -> Result<Value, String> {
    use base64::Engine;
    let policy = crate::workspace::content(sync_root);
    let allow = |key: &str| policy.get(key).and_then(|v| v.as_bool()).unwrap_or(true);
    let existing_image = if let Some(raw) = image_path {
        if !allow("allow_icon_images") {
            return Err("workspace content settings do not allow image icons".into());
        }
        let rel = crate::media::normalize_media_path(raw).ok_or_else(|| "invalid media path for icon".to_string())?;
        if !crate::workspace::file_format_allowed(sync_root, &rel) {
            return Err(format!(
                "workspace content settings do not allow {} files",
                crate::workspace::file_format_of(&rel)
            ));
        }
        Some(rel)
    } else {
        None
    };
    if existing_image.is_none() && image_base64.is_some() {
        if !allow("allow_icon_images") {
            return Err("workspace content settings do not allow image icons".into());
        }
        let name = filename.unwrap_or("icon.png");
        if !crate::workspace::file_format_allowed(sync_root, name) {
            return Err(format!(
                "workspace content settings do not allow {} files",
                crate::workspace::file_format_of(name)
            ));
        }
    }
    if existing_image.is_none() && image_base64.is_none() {
        if let Some(v) = icon {
            if let Some(s) = v.as_str() {
                if !s.starts_with("material:") && !allow("allow_emojis") {
                    return Err("workspace content settings do not allow emoji icons".into());
                }
            }
            if !allow("allow_icon_colors")
                && icon_color.and_then(|c| c.as_str()).map(|c| !c.is_empty()).unwrap_or(false)
            {
                return Err("workspace content settings do not allow colored icons".into());
            }
        } else if !allow("allow_icon_colors")
            && icon_color.and_then(|c| c.as_str()).map(|c| !c.is_empty()).unwrap_or(false)
        {
            return Err("workspace content settings do not allow colored icons".into());
        }
    }
    let mut props: serde_json::Map<String, Value> = serde_json::Map::new();

    if let Some(rel) = existing_image {
        props.insert("icon_image".into(), Value::String(rel));
        props.insert("icon".into(), Value::Null);
        props.insert("icon_color".into(), Value::Null);
    } else if let Some(img_b64) = image_base64 {
        let bytes = base64::engine::general_purpose::STANDARD.decode(img_b64).map_err(|e| format!("bad base64: {e}"))?;
        let rel = store_asset(sync_root, &bytes, filename.unwrap_or("icon.png"))?;
        props.insert("icon_image".into(), Value::String(rel));
        props.insert("icon".into(), Value::Null); // an image icon replaces the emoji
        props.insert("icon_color".into(), Value::Null); // images aren't tinted
    } else if let Some(v) = icon {
        if v.is_null() {
            props.insert("icon".into(), Value::Null);
            props.insert("icon_color".into(), Value::Null);
        } else if let Some(s) = v.as_str() {
            props.insert("icon".into(), Value::String(s.to_string()));
            props.insert("icon_image".into(), Value::Null); // an emoji / material icon replaces an image icon
            // Icon colour: a palette name (validated) or null for the default.
            match icon_color.and_then(|c| c.as_str()) {
                Some(c) if ICON_COLORS.contains(&c) => { props.insert("icon_color".into(), Value::String(c.to_string())); }
                _ => { props.insert("icon_color".into(), Value::Null); }
            }
        } else {
            return Err("icon must be a string or null".into());
        }
    } else if let Some(c) = icon_color {
        // Re-colouring without changing the icon.
        match c.as_str() {
            Some(name) if ICON_COLORS.contains(&name) => { props.insert("icon_color".into(), Value::String(name.to_string())); }
            _ => { props.insert("icon_color".into(), Value::Null); }
        }
    }

    match kind {
        "page" => {
            ensure_page_unlocked(sync_root, id)?;
            // Reuse the page save path: merge the icon properties into frontmatter.
            let docs_dir = sync_root.join("docs");
            let Some((_rel, _path, _fm, _body)) = find_page_file(&docs_dir, id) else {
                return Err(format!("page {id} not found"));
            };
            let overrides = Value::Object(props);
            // Keep the title unchanged: read_page gives current title.
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let saved = save_page(sync_root, id, &title, &body, Some(&overrides), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            let p = saved.get("properties").cloned().unwrap_or(json!({}));
            Ok(json!({"id": id, "icon": p.get("icon").cloned().unwrap_or(Value::Null), "icon_image": p.get("icon_image").cloned().unwrap_or(Value::Null), "icon_color": p.get("icon_color").cloned().unwrap_or(Value::Null)}))
        }
        "database" => {
            let exists: bool = conn
                .query_row("SELECT 1 FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![id], |_| Ok(true))
                .unwrap_or(false);
            if !exists {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            write_table_fields_segment(sync_root, id, Value::Object(props))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            let (icon_v, img_v, color_v): (Option<String>, Option<String>, Option<String>) = conn
                .query_row("SELECT icon, icon_image, icon_color FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .unwrap_or((None, None, None));
            Ok(json!({"id": id, "icon": icon_v.map(Value::String).unwrap_or(Value::Null), "icon_image": img_v.map(Value::String).unwrap_or(Value::Null), "icon_color": color_v.map(Value::String).unwrap_or(Value::Null)}))
        }
        "workspace" => {
            // Workspace icon lives in workspace.json (same fields as pages/databases).
            let m = crate::workspace::set_icon_fields(sync_root, &props)?;
            Ok(json!({"id": "", "icon": m.icon, "icon_image": m.icon_image, "icon_color": m.icon_color}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

/// The ten palette colours that can tint an icon (same names as highlight).
pub const ICON_COLORS: [&str; 10] = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];

pub(super) fn database_exists(conn: &Connection, id: &str) -> bool {
    conn.query_row("SELECT 1 FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![id], |_| Ok(true)).unwrap_or(false)
}

/// Rename a page (frontmatter title) or a database (table name, new segment).
pub fn rename_element(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, title: &str) -> Result<Value, String> {
    if title.trim().is_empty() {
        return Err("title is required".into());
    }
    match kind {
        "page" => {
            let docs_dir = sync_root.join("docs");
            let Some((_rel, _path, _fm, _body)) = find_page_file(&docs_dir, id) else {
                return Err(format!("page {id} not found"));
            };
            ensure_page_unlocked(sync_root, id)?;
            let current = read_page(sync_root, id)?;
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("");
            let saved = save_page(sync_root, id, title, body, None, None)?;
            // ADR-0010: renaming a row page updates the row's title column too.
            if let Some(props) = saved.get("properties").and_then(|v| v.as_object()) {
                let t = saved.get("title").and_then(|v| v.as_str()).unwrap_or("");
                if !t.is_empty() {
                    let _ = sync_row_title_from_page(sync_root, conn, props, t);
                }
            }
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "title": saved.get("title").cloned().unwrap_or(Value::Null)}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            write_table_fields_segment(sync_root, id, json!({"name": title}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "title": title}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}
