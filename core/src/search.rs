//! Search index (`search_docs` + FTS5 companion `search_fts`) and query
//! evaluation.
//!
//! `search_docs` caches the searchable text for every page (body + row-page
//! property values) and every database (name + columns + row values) in
//! SQLite. `search_fts` is an external-content FTS5 trigram index kept in sync
//! by triggers, so body/title searches retrieve candidate docs quickly while
//! preserving substring matching. Mutations queue only the affected docs in
//! `search_dirty_docs` and the next search refreshes just those docs.
use crate::create::{page_row_link, read_page, row_properties};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

/// One indexed searchable entry.
pub struct SearchDoc {
    pub kind: String,
    pub id: String,
    pub title: String,
    pub body: String,
    pub icon: Option<String>,
    pub icon_image: Option<String>,
    pub icon_color: Option<String>,
    pub path: Option<String>,
    pub parent_id: Option<String>,
    pub parent_title: Option<String>,
}

type DocRow = (String, String, String, String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>);

/// Remove ` ```baseless-drawing ` fences (and their compressed payloads) from
/// body text before indexing, so drawing blobs never match queries or appear
/// in result snippets/previews.
fn strip_drawing_payloads(body: &str) -> String {
    let mut out = String::with_capacity(body.len());
    let mut in_drawing = false;
    for line in body.split_inclusive('\n') {
        let trimmed = line.trim();
        if !in_drawing && (trimmed == "```baseless-drawing" || trimmed.starts_with("```baseless-drawing ")) {
            in_drawing = true;
            continue;
        }
        if in_drawing {
            if trimmed == "```" {
                in_drawing = false;
            }
            continue;
        }
        out.push_str(line);
    }
    out
}

fn page_doc(conn: &Connection, sync_root: &Path, id: &str) -> Option<SearchDoc> {
    let (title, path, props_json): (Option<String>, String, Option<String>) = conn
        .query_row(
            "SELECT title, path, properties_json FROM doc_ref WHERE id = ?1 AND active = 1 LIMIT 1",
            rusqlite::params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok()?;
    let title = title.unwrap_or_default();
    let raw = fs::read_to_string(sync_root.join("docs").join(&path)).unwrap_or_default();
    let (_valid, fm, body) = crate::db::parse_frontmatter_pub(&raw);
    // Database template pages are managed from their database, not search.
    if fm.get("template_for").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false) {
        return None;
    }
    let mut extra = String::new();
    if let Some((table_id, row_id)) = page_row_link(conn, &fm) {
        if let Ok(props) = row_properties(conn, &table_id, &row_id) {
            for p in props {
                let label = p["label"].as_str().unwrap_or("");
                let name = p["name"].as_str().unwrap_or("");
                if name == "title" || name == "name" {
                    continue;
                }
                let v = &p["value"];
                let text = match v {
                    Value::Null => String::new(),
                    Value::String(s) => s.clone(),
                    Value::Array(a) => a.iter().filter_map(|x| x.as_str()).collect::<Vec<_>>().join(", "),
                    other => other.to_string(),
                };
                if !text.trim().is_empty() {
                    extra.push_str(&format!("{label}: {text}\n"));
                }
            }
        }
    }
    let body = strip_drawing_payloads(&body);
    let search_text = if extra.is_empty() { body } else { format!("{body}\n{extra}") };
    let props: Value = props_json.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
    let icon = props.get("icon").and_then(|v| v.as_str()).map(|s| s.to_string());
    let icon_image = props.get("icon_image").and_then(|v| v.as_str()).map(|s| s.to_string());
    let icon_color = props.get("icon_color").and_then(|v| v.as_str()).map(|s| s.to_string());
    let parent_id = fm.get("parent").and_then(|v| v.as_str()).map(|s| s.to_string());
    let parent_title = parent_id.as_ref().and_then(|pid| {
        conn.query_row("SELECT COALESCE(name, '') FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![pid], |r| r.get::<_, String>(0))
            .ok()
            .or_else(|| read_page(sync_root, pid).ok().and_then(|p| p.get("title").and_then(|t| t.as_str()).map(|s| s.to_string())))
    });
    Some(SearchDoc {
        kind: "page".into(),
        id: id.to_string(),
        title,
        body: search_text,
        icon,
        icon_image,
        icon_color,
        path: Some(path),
        parent_id,
        parent_title,
    })
}

fn database_doc(conn: &Connection, id: &str, privacy: &crate::privacy::PrivacySet) -> Option<SearchDoc> {
    let (name, icon, icon_image, icon_color): (Option<String>, Option<String>, Option<String>, Option<String>) = conn
        .query_row(
            "SELECT name, icon, icon_image, icon_color FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''",
            rusqlite::params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .ok()?;
    let name = name.unwrap_or_default();
    let mut text = name.clone();
    if let Ok(mut cs) = conn.prepare("SELECT key, label FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''") {
        if let Ok(rows) = cs.query_map(rusqlite::params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (k, l) in rows.flatten() {
                text.push('\n');
                text.push_str(&k);
                if let Some(l) = l {
                    text.push(' ');
                    text.push_str(&l);
                }
            }
        }
    }
    if let Ok(mut rs) = conn.prepare("SELECT row_id, value_json FROM row_field_scalar WHERE row_id IN (SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '') AND deleted = 0 AND overlay = ''") {
        if let Ok(vals) = rs.query_map(rusqlite::params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (row_id, v) in vals.flatten() {
                if privacy.rows.contains(&row_id) { continue; }
                if let Some(v) = v {
                    text.push('\n');
                    text.push_str(&v);
                }
            }
        }
    }
    if let Ok(mut ss) = conn.prepare("SELECT row_id, value FROM row_field_set WHERE row_id IN (SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '') AND tomb_hlc IS NULL AND overlay = ''") {
        if let Ok(vals) = ss.query_map(rusqlite::params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
            for (row_id, v) in vals.flatten() {
                if privacy.rows.contains(&row_id) { continue; }
                text.push('\n');
                text.push_str(&v);
            }
        }
    }
    Some(SearchDoc {
        kind: "database".into(),
        id: id.to_string(),
        title: name,
        body: text,
        icon,
        icon_image,
        icon_color,
        path: None,
        parent_id: None,
        parent_title: None,
    })
}

/// Build the searchable text for every page and database from the workspace.
pub fn collect_search_docs(conn: &Connection, sync_root: &Path) -> Vec<SearchDoc> {
    let mut docs: Vec<SearchDoc> = Vec::new();
    let privacy = crate::privacy::PrivacySet::compute(conn, sync_root);

    let page_ids: Vec<String> = conn
        .prepare("SELECT DISTINCT id FROM doc_ref WHERE active = 1")
        .and_then(|mut st| {
            st.query_map([], |r| r.get::<_, String>(0))
                .map(|it| it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for id in page_ids {
        if let Some(d) = page_doc(conn, sync_root, &id) {
            docs.push(d);
        }
    }

    let table_ids: Vec<String> = conn
        .prepare("SELECT id FROM tables WHERE deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            st.query_map([], |r| r.get::<_, String>(0))
                .map(|it| it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for id in table_ids {
        if let Some(d) = database_doc(conn, &id, &privacy) {
            docs.push(d);
        }
    }
    docs
}

/// Result of rebuilding the search index.
pub struct SearchIndexStats {
    pub indexed: usize,
    pub pages: usize,
    pub databases: usize,
    /// Total characters of indexed searchable text.
    pub text_chars: usize,
    pub elapsed_ms: u64,
}

fn insert_search_doc(conn: &Connection, d: &SearchDoc) -> rusqlite::Result<usize> {
    conn.execute(
        "INSERT INTO search_docs (kind, entity_id, title, body, icon, icon_image, icon_color, path, parent_id, parent_title) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        rusqlite::params![d.kind, d.id, d.title, d.body, d.icon, d.icon_image, d.icon_color, d.path, d.parent_id, d.parent_title],
    )
}

/// Rebuild the `search_docs` cache table from the workspace.
pub fn rebuild_search_index(conn: &Connection, sync_root: &Path) -> Result<SearchIndexStats, String> {
    let started = std::time::Instant::now();
    let docs = collect_search_docs(conn, sync_root);
    let pages = docs.iter().filter(|d| d.kind == "page").count();
    let databases = docs.len() - pages;
    let text_chars: usize = docs.iter().map(|d| d.body.chars().count()).sum();
    conn.execute("DELETE FROM search_docs", []).map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    {
        for d in &docs {
            insert_search_doc(&tx, d).map_err(|e| e.to_string())?;
        }
        tx.execute("DELETE FROM search_dirty_docs", []).map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    crate::db::clear_search_dirty(conn);
    // Make sure the FTS companion exactly mirrors the rebuilt content table
    // (covers existing indexes created before the FTS table existed).
    let _ = conn.execute_batch("INSERT INTO search_fts(search_fts) VALUES('rebuild'); INSERT OR REPLACE INTO local_meta (key, value) VALUES ('search_fts_v1', '1');");
    Ok(SearchIndexStats { indexed: docs.len(), pages, databases, text_chars, elapsed_ms: started.elapsed().as_millis() as u64 })
}

/// True when the search index has not been built yet.
fn index_is_empty(conn: &Connection) -> bool {
    conn.query_row("SELECT COUNT(*) FROM search_docs", [], |r| r.get::<_, i64>(0)).unwrap_or(0) == 0
}

/// Refresh only the queued dirty documents (or rebuild fully when requested).
fn refresh_search_index(sync_root: &Path, conn: &Connection) -> Result<(), String> {
    if index_is_empty(conn) || crate::db::search_is_dirty(conn) {
        rebuild_search_index(conn, sync_root)?;
        return Ok(());
    }
    let dirty: Vec<(String, String)> = conn
        .prepare("SELECT kind, entity_id FROM search_dirty_docs")
        .and_then(|mut st| {
            st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
                .map(|it| it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    if dirty.is_empty() {
        return Ok(());
    }
    let privacy = crate::privacy::PrivacySet::compute(conn, sync_root);
    let mut updates: Vec<(String, String, Option<SearchDoc>)> = Vec::with_capacity(dirty.len());
    for (kind, id) in dirty {
        let doc = match kind.as_str() {
            "page" => page_doc(conn, sync_root, &id),
            "database" => database_doc(conn, &id, &privacy),
            _ => None,
        };
        updates.push((kind, id, doc));
    }
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for (kind, id, doc) in updates {
        tx.execute("DELETE FROM search_docs WHERE kind = ?1 AND entity_id = ?2", rusqlite::params![kind, id])
            .map_err(|e| e.to_string())?;
        if let Some(d) = &doc {
            insert_search_doc(&tx, d).map_err(|e| e.to_string())?;
        }
        tx.execute("DELETE FROM search_dirty_docs WHERE kind = ?1 AND entity_id = ?2", rusqlite::params![kind, id])
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn query_all_docs(conn: &Connection) -> Result<Vec<DocRow>, String> {
    conn.prepare("SELECT kind, entity_id, title, body, icon, icon_image, icon_color, path, parent_id, parent_title FROM search_docs")
        .and_then(|mut st| {
            st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?, r.get(9)?)))
                .map(|it| it.filter_map(|r| r.ok()).collect())
        })
        .map_err(|e| e.to_string())
}

fn query_fts_docs(conn: &Connection, tokens: &[&str]) -> Option<Vec<DocRow>> {
    let terms: Vec<String> = tokens
        .iter()
        .filter(|t| t.chars().count() >= 3)
        .map(|t| format!("\"{}\"", t.replace('"', "\"\"")))
        .collect();
    if terms.is_empty() {
        return None;
    }
    let match_expr = terms.join(" ");
    conn.prepare("SELECT d.kind, d.entity_id, d.title, d.body, d.icon, d.icon_image, d.icon_color, d.path, d.parent_id, d.parent_title FROM search_docs d JOIN search_fts ON search_fts.rowid = d.rowid WHERE search_fts MATCH ?1")
        .and_then(|mut st| {
            st.query_map(rusqlite::params![match_expr], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?, r.get(9)?)))
                .map(|it| it.filter_map(|r| r.ok()).collect())
        })
        .ok()
}

/// Search the indexed docs: every token must appear in title or body
/// (substring, case-insensitive). Title hits score higher; results sorted by
/// score then title. Refreshes dirty docs (or rebuilds lazily when empty).
pub fn search_elements(sync_root: &Path, conn: &Connection, query: &str, limit: usize) -> Result<Vec<Value>, String> {
    search_elements_filtered(sync_root, conn, query, limit, None)
}

pub fn search_elements_filtered(sync_root: &Path, conn: &Connection, query: &str, limit: usize, exclude: Option<&crate::privacy::PrivacySet>) -> Result<Vec<Value>, String> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    refresh_search_index(sync_root, conn)?;
    let tokens: Vec<&str> = q.split_whitespace().collect();
    let find_in = |hay: &str, tok: &str| -> Option<usize> { crate::create::find_ci(hay, tok) };
    let mut hits: Vec<(i64, Value)> = Vec::new();
    let docs = query_fts_docs(conn, &tokens).unwrap_or_else(|| query_all_docs(conn).unwrap_or_default());

    for (kind, id, title, body, icon, icon_image, icon_color, path, parent_id, parent_title) in docs {
        if let Some(set) = exclude {
            if !crate::privacy::filter_search_hit(&kind, &id, set) {
                continue;
            }
        }
        let title_l = title.to_lowercase();
        let body_l = body.to_lowercase();
        let mut ok = true;
        let mut score: i64 = 0;
        let mut snippet = String::new();
        for tok in &tokens {
            if kind == "database" {
                if !body_l.contains(tok) {
                    ok = false;
                    break;
                }
                if title_l.contains(tok) {
                    let pos = title_l.find(tok).unwrap();
                    score += 100;
                    if pos == 0 || title_l[..pos].chars().last().map(|c| !c.is_alphanumeric()).unwrap_or(true) {
                        score += 20;
                    }
                } else if let Some(pos) = find_in(&body, tok) {
                    let count = body_l.matches(*tok).count() as i64;
                    score += 5 * count;
                    score += (10 - (pos as i64 / 10)).max(0);
                    if snippet.is_empty() {
                        snippet = crate::create::search_snippet(&body, pos, tok.len());
                    }
                }
                continue;
            }
            // Pages.
            let in_title = title_l.contains(tok);
            let pos_body = find_in(&body, tok);
            if !in_title && pos_body.is_none() {
                ok = false;
                break;
            }
            if in_title {
                let pos = title_l.find(tok).unwrap();
                score += 100;
                if pos == 0 || title_l[..pos].chars().last().map(|c| !c.is_alphanumeric()).unwrap_or(true) {
                    score += 20;
                }
            }
            if let Some(pos) = pos_body {
                let count = body_l.matches(*tok).count() as i64;
                score += 5 * count;
                score += (10 - (pos as i64 / 10)).max(0);
                if snippet.is_empty() {
                    snippet = crate::create::search_snippet(&body, pos, tok.len());
                }
            }
        }
        if !ok {
            continue;
        }
        let j = |v: Option<String>| v.map(Value::String).unwrap_or(Value::Null);
        if kind == "database" {
            hits.push((score, json!({
                "kind": "database", "id": id, "title": title, "icon": j(icon), "icon_image": j(icon_image), "icon_color": j(icon_color),
                "path": Value::Null, "snippet": snippet, "score": score,
            })));
        } else {
            hits.push((score, json!({
                "kind": "page", "id": id, "title": title, "icon": j(icon), "icon_image": j(icon_image), "icon_color": j(icon_color),
                "path": j(path), "snippet": snippet, "score": score,
                "parent_id": j(parent_id), "parent_title": j(parent_title),
            })));
        }
    }
    hits.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1["title"].as_str().unwrap_or("").to_lowercase().cmp(&b.1["title"].as_str().unwrap_or("").to_lowercase())));
    Ok(hits.into_iter().take(limit.max(1)).map(|(_, v)| v).collect())
}
