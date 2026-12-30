//! Favorites, covers, search, health, move and ordering helpers.
use super::*;

/// Mark/unmark a page or database as a favorite.
pub fn set_favorite(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, favorite: bool) -> Result<Value, String> {
    match kind {
        "page" => {
            let docs_dir = sync_root.join("docs");
            let Some((_rel, _path, _fm, _body)) = find_page_file(&docs_dir, id) else {
                return Err(format!("page {id} not found"));
            };
            ensure_page_unlocked(sync_root, id)?;
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let overrides = json!({"favorite": favorite});
            save_page(sync_root, id, &title, &body, Some(&overrides), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "favorite": favorite}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            write_table_fields_segment(sync_root, id, json!({"favorite": favorite}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "favorite": favorite}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

/// Set (or clear, with null) the cover image path on a page or a database.
pub fn set_cover(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, cover: Option<&str>) -> Result<Value, String> {
    set_cover_with_pos(sync_root, conn, kind, id, cover, None, false)
}

/// Set (or clear) the cover and optionally its vertical position (0..100 %).
/// `pos_given` distinguishes "leave the position as-is" from "clear it".
pub fn set_cover_with_pos(
    sync_root: &Path,
    conn: &mut Connection,
    kind: &str,
    id: &str,
    cover: Option<&str>,
    pos: Option<i64>,
    pos_given: bool,
) -> Result<Value, String> {
    if cover.map(|c| !c.is_empty()).unwrap_or(false) {
        let allowed = crate::workspace::content(sync_root)["allow_cover_images"]
            .as_bool()
            .unwrap_or(true);
        if !allowed {
            return Err("workspace content settings do not allow cover images".into());
        }
    }
    let pos = pos.map(|p| p.clamp(0, 100));
    match kind {
        "page" => {
            let docs_dir = sync_root.join("docs");
            if find_page_file(&docs_dir, id).is_none() {
                return Err(format!("page {id} not found"));
            }
            ensure_page_unlocked(sync_root, id)?;
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let mut overrides = json!({"cover": cover});
            if cover.is_none() {
                // Clearing the cover clears its position too.
                overrides["cover_pos"] = Value::Null;
            } else if pos_given {
                overrides["cover_pos"] = json!(pos);
            }
            save_page(sync_root, id, &title, &body, Some(&overrides), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "cover": cover, "cover_pos": pos}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            let mut fields = json!({"cover": cover});
            if cover.is_none() {
                fields["cover_pos"] = Value::Null;
            } else if pos_given {
                fields["cover_pos"] = json!(pos);
            }
            write_table_fields_segment(sync_root, id, fields)?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "cover": cover, "cover_pos": pos}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
}

// ---------------------------------------------------------------------------
// Full-text search across pages (title + markdown body) and databases
// (name + columns + row values). Used by the Ctrl+P fuzzy finder.
// ---------------------------------------------------------------------------

/// Find the first case-insensitive match of `tok` in `text` and return the
/// byte offset of the match in the ORIGINAL text (char-boundary safe: lowering
/// can change byte lengths for some Unicode chars, so we walk chars).
pub(crate) fn find_ci(text: &str, tok: &str) -> Option<usize> {
    let tok_l = tok.to_lowercase();
    for (byte_idx, _) in text.char_indices() {
        if byte_idx + tok_l.len() > text.len() { break; }
        // Build lowered text starting at this char boundary and compare.
        let tail_l: String = text[byte_idx..].chars().take(tok.chars().count() + 4).flat_map(|c| c.to_lowercase()).collect();
        if tail_l.starts_with(&tok_l) { return Some(byte_idx); }
    }
    None
}

/// Snippet (in characters) around a match; `needle_pos` is always a char
/// boundary in `text` (from `find_ci`).
pub(crate) fn search_snippet(text: &str, needle_pos: usize, token_len: usize) -> String {
    let chars: Vec<char> = text.chars().collect();
    let pos = text[..needle_pos.min(text.len())].chars().count();
    let start = pos.saturating_sub(40);
    let end = (pos + token_len + 40).min(chars.len());
    let mut s = String::new();
    if start > 0 { s.push('…'); }
    s.extend(&chars[start..end]);
    if end < chars.len() { s.push('…'); }
    s.replace('\n', " ")
}

pub fn search_elements(sync_root: &Path, conn: &Connection, query: &str, limit: usize) -> Result<Vec<Value>, String> {
    crate::search::search_elements(sync_root, conn, query, limit)
}

/// Rebuild the search index (`search_docs`) from the workspace; returns
/// `{indexed, pages, databases, text_chars, elapsed_ms}`.
pub fn rebuild_search_index(conn: &Connection, sync_root: &Path) -> Result<Value, String> {
    let st = crate::search::rebuild_search_index(conn, sync_root)?;
    Ok(json!({
        "indexed": st.indexed,
        "pages": st.pages,
        "databases": st.databases,
        "text_chars": st.text_chars,
        "elapsed_ms": st.elapsed_ms,
    }))
}

/// Optimize the SQLite index: ANALYZE + PRAGMA optimize + VACUUM. Only touches
/// the local derived index (safe in a read-only workspace). Returns the size
/// before/after (bytes), elapsed ms and the number of pages reclaimed.
/// Parse an ISO-8601 UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`) to unix seconds.
pub(crate) fn parse_utc_iso(s: &str) -> Option<i64> {
    let b = s.as_bytes();
    if b.len() < 20 {
        return None;
    }
    let num = |range: std::ops::Range<usize>| -> Option<i64> { s.get(range)?.parse().ok() };
    let (y, mo, d, h, mi, sec) = (num(0..4)?, num(5..7)?, num(8..10)?, num(11..13)?, num(14..16)?, num(17..19)?);
    // Days from civil (Howard Hinnant's algorithm).
    let y2 = if mo <= 2 { y - 1 } else { y };
    let era = if y2 >= 0 { y2 } else { y2 - 399 } / 400;
    let yoe = y2 - era * 400;
    let mp = (mo + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Some(days * 86400 + h * 3600 + mi * 60 + sec)
}

/// Health of the local SQLite index: last optimize time, size/free pages,
/// WAL size and a 0–100 "how optimized is it" score with a level
/// (`good` ≥ 80, `ok` ≥ 50, else `messy`) and human-readable issues.
pub fn database_health(conn: &Connection) -> Result<Value, String> {
    let page_count: i64 = conn.query_row("PRAGMA page_count", [], |r| r.get(0)).unwrap_or(0);
    let page_size: i64 = conn.query_row("PRAGMA page_size", [], |r| r.get(0)).unwrap_or(0);
    let free_pages: i64 = conn.query_row("PRAGMA freelist_count", [], |r| r.get(0)).unwrap_or(0);
    let size_bytes = page_count * page_size;
    let free_bytes = free_pages * page_size;
    let free_ratio = if page_count > 0 { free_pages as f64 / page_count as f64 } else { 0.0 };
    let wal_bytes: i64 = conn
        .query_row("PRAGMA database_list", [], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(2)?)))
        .ok()
        .and_then(|(_, path)| {
            let mut total = 0i64;
            for suffix in ["-wal", "-shm"] {
                if let Ok(m) = std::fs::metadata(format!("{path}{suffix}")) {
                    if suffix == "-wal" {
                        total += m.len() as i64;
                    }
                }
            }
            Some(total)
        })
        .unwrap_or(0);
    let last_opt: Option<String> = conn
        .query_row("SELECT value FROM local_meta WHERE key = 'last_optimize_at'", [], |r| r.get(0))
        .ok()
        .flatten();
    let now = db::now_utc();
    let now_secs = parse_utc_iso(&now).unwrap_or(0);
    let days_since: Option<f64> = last_opt.as_deref().and_then(parse_utc_iso).map(|t| ((now_secs - t).max(0) as f64) / 86400.0);

    let mut issues: Vec<String> = Vec::new();
    let mut score: f64 = 100.0;
    match &last_opt {
        None => {
            score -= 35.0;
            issues.push("never optimized".into());
        }
        Some(_) => {
            if let Some(days) = days_since {
                // Slight decay over time (7 days → ~15 pts, 30+ days → ~40 pts).
                let penalty = (days * 2.0).min(40.0);
                score -= penalty;
                if days >= 3.0 {
                    issues.push(format!("last optimized {} day{} ago", days.floor() as i64, if days.floor() == 1.0 { "" } else { "s" }));
                }
            }
        }
    }
    if free_ratio > 0.05 {
        // Up to 45 pts for wasted free pages.
        score -= (free_ratio * 100.0 * 1.5).min(45.0);
        issues.push(format!("{}% free pages ({}) — VACUUM can reclaim them", (free_ratio * 100.0).round() as i64, crate::create::human_bytes(free_bytes)));
    }
    let score = score.clamp(0.0, 100.0).round();
    let level = if score >= 80.0 { "good" } else if score >= 50.0 { "ok" } else { "messy" };
    Ok(json!({
        "last_optimized_at": last_opt,
        "days_since_optimize": days_since.map(|d| (d * 10.0).round() / 10.0),
        "score": score,
        "level": level,
        "issues": issues,
        "size_bytes": size_bytes,
        "page_count": page_count,
        "page_size": page_size,
        "free_bytes": free_bytes,
        "free_pages": free_pages,
        "free_ratio": (free_ratio * 1000.0).round() / 1000.0,
        "wal_bytes": wal_bytes,
    }))
}

pub(crate) fn human_bytes(n: i64) -> String {
    let v = n.max(0) as f64;
    if v < 1024.0 {
        format!("{} B", n.max(0))
    } else if v < 1024.0 * 1024.0 {
        format!("{:.1} KB", v / 1024.0)
    } else {
        format!("{:.1} MB", v / (1024.0 * 1024.0))
    }
}

pub fn optimize_database(conn: &Connection) -> Result<Value, String> {
    let pages_of = |c: &Connection| -> i64 { c.query_row("PRAGMA page_count", [], |r| r.get(0)).unwrap_or(0) };
    let page_size: i64 = conn.query_row("PRAGMA page_size", [], |r| r.get(0)).unwrap_or(0);
    let started = std::time::Instant::now();
    let pages_before = pages_of(conn);
    let before = pages_before * page_size;
    conn.execute_batch("PRAGMA optimize; ANALYZE; VACUUM;").map_err(|e| e.to_string())?;
    let pages_after = pages_of(conn);
    let after = pages_after * page_size;
    let elapsed_ms = started.elapsed().as_millis() as u64;
    let stats_rows = conn.query_row("SELECT COUNT(*) FROM sqlite_stat1", [], |r| r.get::<_, i64>(0)).unwrap_or(0);
    let now = db::now_utc();
    let _ = conn.execute("INSERT INTO local_meta (key, value) VALUES ('last_optimize_at', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value", rusqlite::params![now]);
    Ok(json!({
        "ok": true,
        "before_bytes": before,
        "after_bytes": after,
        "saved_bytes": (before - after).max(0),
        "pages_before": pages_before,
        "pages_after": pages_after,
        "page_size": page_size,
        "analyzed_tables": stats_rows,
        "elapsed_ms": elapsed_ms,
        "last_optimized_at": now,
    }))
}

// ---------------------------------------------------------------------------
// Sidebar move: change an element's parent and sibling order.
// ---------------------------------------------------------------------------

pub(super) fn page_parent_of(sync_root: &Path, doc_id: &str) -> Option<String> {
    let current = read_page(sync_root, doc_id).ok()?;
    current
        .get("properties")
        .and_then(|p| p.get("parent"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
}

pub(super) struct Sibling {
    pub(super) kind: String,
    pub(super) id: String,
    pub(super) title: String,
    pub(super) parent: Option<String>,
    pub(super) order: Option<f64>,
}

pub(super) fn collect_siblings(sync_root: &Path, conn: &Connection) -> Vec<Sibling> {
    let mut out: Vec<Sibling> = Vec::new();
    let page_ids: Vec<String> = conn
        .prepare("SELECT id FROM doc_ref WHERE active = 1")
        .ok()
        .and_then(|mut st| st.query_map([], |r| r.get::<_, String>(0)).ok().map(|it| it.filter_map(|r| r.ok()).collect()))
        .unwrap_or_default();
    for id in page_ids {
        let parent = page_parent_of(sync_root, &id);
        let page = read_page(sync_root, &id).ok();
        let order = page.as_ref().and_then(|p| p.get("properties").and_then(|pr| pr.get("order")).and_then(|o| o.as_f64()));
        let title = page.as_ref().and_then(|p| p.get("title")).and_then(|t| t.as_str()).unwrap_or("").to_string();
        out.push(Sibling { kind: "page".into(), id, title, parent, order });
    }
    let mut stmt = match conn.prepare("SELECT id, name, parent_id, sort_order FROM tables WHERE deleted = 0 AND overlay = ''") {
        Ok(s) => s,
        Err(_) => return out,
    };
    let dbs: Vec<(String, Option<String>, Option<String>, Option<i64>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();
    for (id, name, parent, sort_order) in dbs {
        let parent = parent.filter(|p| !p.is_empty());
        out.push(Sibling { kind: "database".into(), id, title: name.unwrap_or_default(), parent, order: sort_order.map(|v| v as f64) });
    }
    out
}

pub(super) fn sibling_sort_key(s: &Sibling) -> (f64, String, String) {
    (s.order.unwrap_or(1_000_000.0), s.title.to_lowercase(), s.id.clone())
}

/// Move an element: set its parent (`None` = root) and place it at `index`
/// among the destination parent's children. Writes the new order to the
/// destination siblings (and the moved element's parent).
pub fn move_element(
    sync_root: &Path,
    conn: &mut Connection,
    kind: &str,
    id: &str,
    parent_id: Option<&str>,
    index: usize,
) -> Result<Value, String> {
    // Validate the element exists.
    match kind {
        "page" => {
            if find_page_file(&sync_root.join("docs"), id).is_none() {
                return Err(format!("page {id} not found"));
            }
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
        }
        other => return Err(format!("unknown kind: {other}")),
    }
    // Validate parent: must be an existing page and not the element / its descendant.
    if let Some(pid) = parent_id {
        if pid == id {
            return Err("cannot move an element into itself".into());
        }
        if find_page_file(&sync_root.join("docs"), pid).is_none() {
            return Err(format!("parent page {pid} not found"));
        }
        let mut cur = Some(pid.to_string());
        let mut guard = 0;
        while let Some(c) = cur {
            if c == id { return Err("cannot move a page into its own descendant".into()); }
            cur = page_parent_of(sync_root, &c);
            guard += 1;
            if guard > 200 { return Err("parent chain too deep".into()); }
        }
    }

    // Destination siblings (sorted), excluding the moved element itself.
    let mut sibs: Vec<Sibling> = collect_siblings(sync_root, conn)
        .into_iter()
        .filter(|s| s.parent.as_deref() == parent_id && !(s.kind == kind && s.id == id))
        .collect();
    sibs.sort_by(|a, b| sibling_sort_key(a).partial_cmp(&sibling_sort_key(b)).unwrap_or(std::cmp::Ordering::Equal));
    let at = index.min(sibs.len());

    // Write order on destination siblings (pages via frontmatter, databases via a segment).
    for (i, s) in sibs.iter().enumerate() {
        let order = if i < at { i } else { i + 1 };
        match s.kind.as_str() {
            "page" => {
                let cur = read_page(sync_root, &s.id)?;
                let title = cur.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let body = cur.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                save_page(sync_root, &s.id, &title, &body, Some(&json!({"order": order})), None)?;
            }
            "database" => {
                write_table_fields_segment(sync_root, &s.id, json!({"sort_order": order}))?;
            }
            _ => {}
        }
    }
    // Write the moved element: new parent + order.
    match kind {
        "page" => {
            let cur = read_page(sync_root, id)?;
            let title = cur.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = cur.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let overrides = json!({"order": at, "parent": parent_id});
            save_page(sync_root, id, &title, &body, Some(&overrides), None)?;
        }
        "database" => {
            write_table_fields_segment(sync_root, id, json!({"sort_order": at, "parent_id": parent_id.unwrap_or("")}))?;
        }
        _ => {}
    }

    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"id": id, "parent_id": parent_id, "index": at}))
}
