//! Docs scanner and page-link extraction.
use super::*;

// ---------------------------------------------------------------------------
// Docs scanner: docs/*.md -> doc_ref
// ---------------------------------------------------------------------------

pub struct DocScanStats {
    pub indexed: usize,
    pub conflicts: usize,
}

pub fn parse_frontmatter_pub(text: &str) -> (bool, serde_json::Map<String, serde_json::Value>, String) {
    crate::frontmatter::parse(text)
}

/// Extract `[[<id>]]` page-link targets from a markdown body. Ids are
/// alphanumeric with `-`/`_` (the same rule as `remove_page_links`); deduped,
/// first-seen order. Malformed openings are skipped.
pub fn extract_page_links(body: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut rest = body;
    while let Some(start) = rest.find("[[") {
        let after = &rest[start + 2..];
        let Some(end) = after.find("]]") else { break };
        let id = after[..end].trim();
        if !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
            let owned = id.to_string();
            if !out.contains(&owned) {
                out.push(owned);
            }
        }
        rest = &after[end + 2..];
    }
    out
}

pub fn scan_docs(conn: &mut Connection, sync_root: &Path) -> rusqlite::Result<DocScanStats> {
    let docs_dir = sync_root.join("docs");
    let mut files: Vec<(String, std::path::PathBuf)> = Vec::new();
    fn walk(dir: &Path, root: &Path, out: &mut Vec<(String, std::path::PathBuf)>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.filter_map(|e| e.ok()) {
            let p = e.path();
            if p.is_dir() {
                walk(&p, root, out);
            } else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(rel) = p.strip_prefix(root) {
                    out.push((rel.to_string_lossy().replace('\\', "/"), p.clone()));
                }
            }
        }
    }
    walk(&docs_dir, &docs_dir, &mut files);
    files.sort();

    struct Doc {
        id: String,
        rel: String,
        title: String,
        summary: String,
        tags: serde_json::Value,
        fm: serde_json::Value,
        properties: serde_json::Value,
        mtime: String,
        updated_at: Option<String>,
        valid: bool,
        body_links: Vec<String>,
        content_hash: String,
    }
    let mut docs: Vec<Doc> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    let local_meta = read_page_meta(sync_root);
    for (rel, path) in &files {
        let Ok(bytes) = fs::read(path) else { continue };
        let text = String::from_utf8_lossy(&bytes).to_string();
        let content_hash = sha256_hex(&bytes);
        let (valid, mut fm, body) = crate::frontmatter::parse(&text);
        let id = fm.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if id.is_empty() {
            continue;
        }
        apply_page_meta(sync_root, &id, path, &local_meta, &mut fm);
        let body_links = extract_page_links(&body);
        let mtime = fs::metadata(path)
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs().to_string())
            .unwrap_or_default();
        let title = fm
            .get("title")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| {
                std::path::Path::new(rel)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(rel)
                    .to_string()
            });
        let summary = fm.get("summary").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let tags = fm.get("tags").cloned().unwrap_or(serde_json::Value::Array(vec![]));
        let updated_at = fm.get("updated_at").and_then(|v| v.as_str()).map(|s| s.to_string());
        // Generic page properties = every frontmatter key that isn't structural
        // (`id` is identity; `title`/`summary`/`tags` have their own columns and
        // are also exposed in the properties map for uniform page rendering).
        let mut properties = fm.clone();
        properties.remove("id");
        seen.push(rel.clone());
        docs.push(Doc { id, rel: rel.clone(), title, summary, tags, fm: serde_json::Value::Object(fm), properties: serde_json::Value::Object(properties), mtime, updated_at, valid, body_links, content_hash });
    }

    // Group by id.
    let mut groups: std::collections::BTreeMap<String, Vec<Doc>> = std::collections::BTreeMap::new();
    for d in docs {
        groups.entry(d.id.clone()).or_default().push(d);
    }

    let tx = conn.transaction()?;
    let mut dirty_pages: HashSet<String> = HashSet::new();
    // Existing rows map (id, path) -> (content_hash, active) for change detection.
    let mut existing_meta: HashMap<(String, String), (Option<String>, i64)> = HashMap::new();
    let existing: Vec<(String, String)> = {
        let mut stmt = tx.prepare("SELECT id, path, content_hash, active FROM doc_ref")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, i64>(3)?)))?;
        rows.filter_map(|r| r.ok()).map(|(id, path, hash, active)| {
            existing_meta.insert((id.clone(), path.clone()), (hash, active));
            (id, path)
        }).collect()
    };
    for (id, path) in existing {
        if !seen.contains(&path) {
            tx.execute("DELETE FROM doc_ref WHERE id = ?1 AND path = ?2", params![id, path])?;
            dirty_pages.insert(id);
        }
    }
    tx.execute("DELETE FROM page_links", [])?;

    let mut conflicts = 0usize;
    for (id, mut group) in groups {
        let is_conflict = if group.len() > 1 { conflicts += 1; 1 } else { 0 };
        // Winner: valid frontmatter first, then highest updated_at (missing last),
        // then newest mtime, then lexicographically smallest path.
        let winner_idx = group
            .iter()
            .enumerate()
            .max_by(|(_, a), (_, b)| {
                let ka = (a.valid, a.updated_at.clone().unwrap_or_default(), a.mtime.clone());
                let kb = (b.valid, b.updated_at.clone().unwrap_or_default(), b.mtime.clone());
                ka.cmp(&kb).then_with(|| b.rel.cmp(&a.rel)) // smaller rel wins
            })
            .map(|(i, _)| i)
            .unwrap_or(0);
        for (i, d) in group.iter_mut().enumerate() {
            let active = if i == winner_idx { 1 } else { 0 };
            let prev = existing_meta.get(&(d.id.clone(), d.rel.clone()));
            let changed = match prev {
                None => true,
                Some((hash, old_active)) => hash.as_deref() != Some(d.content_hash.as_str()) || *old_active != active,
            };
            if changed { dirty_pages.insert(d.id.clone()); }

            tx.execute(
                "INSERT INTO doc_ref (id, path, title, summary, tags_json, frontmatter_json, mtime, is_conflict, active, updated_at, properties_json, content_hash)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
                 ON CONFLICT(id, path) DO UPDATE SET title = excluded.title, summary = excluded.summary, tags_json = excluded.tags_json,
                   frontmatter_json = excluded.frontmatter_json, mtime = excluded.mtime, is_conflict = excluded.is_conflict,
                   active = excluded.active, updated_at = excluded.updated_at, properties_json = excluded.properties_json,
                   content_hash = excluded.content_hash",
                params![d.id, d.rel, d.title, d.summary, d.tags.to_string(), d.fm.to_string(), d.mtime, is_conflict, active, d.updated_at, d.properties.to_string(), d.content_hash],
            )?;
        }
        // Derived body links: only the winner copy's links count.
        tx.execute("DELETE FROM page_links WHERE from_id = ?1", params![id])?;
        for to_id in &group[winner_idx].body_links {
            tx.execute("INSERT OR IGNORE INTO page_links (from_id, to_id) VALUES (?1, ?2)", params![id, to_id])?;
        }
    }
    // Refresh page refs from the freshly upserted doc_ref rows: the active
    // (winner) copy of each page is the one a relation resolves to.
    tx.execute("DELETE FROM refs WHERE kind = 'page' AND overlay = ''", [])?;
    {
        let mut stmt = tx.prepare("SELECT id, title, active FROM doc_ref")?;
        let rows: Vec<(String, Option<String>, i64)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .filter_map(|r| r.ok())
            .collect();
        for (id, title, active) in rows {
            if active == 1 {
                // Winner row: one ref per id.
                tx.execute(
                    "INSERT INTO refs (entity_id, overlay, kind, table_id, title, active, deleted) VALUES (?1,'','page',NULL,?2,1,0)
                     ON CONFLICT(entity_id, overlay) DO UPDATE SET title = excluded.title, active = 1, deleted = 0",
                    params![id, title],
                )?;
            }
        }
    }
    tx.commit()?;
    // Queue only the pages whose file content/active state actually changed;
    // searches refresh just those documents instead of rebuilding everything.
    for id in dirty_pages {
        mark_search_doc_dirty(conn, "page", &id);
    }
    Ok(DocScanStats { indexed: seen.len(), conflicts })
}
