//! Sidebar/library browsing and page file discovery.
use super::*;

/// Inline database blocks embedded in a page, summarized for the sidebar tree
/// (the source database plus its page-local views).
pub(super) fn inline_databases_for_page(sync_root: &Path, rel: &str) -> Value {
    let Ok(text) = fs::read_to_string(sync_root.join("docs").join(rel)) else {
        return Value::Array(Vec::new());
    };
    let (valid, _fm, body) = db::parse_frontmatter_pub(&text);
    if !valid {
        return Value::Array(Vec::new());
    }
    let mut out: Vec<Value> = Vec::new();
    for block in crate::blocks::markdown_to_blocks(&body) {
        if block.ty != crate::blocks::BlockType::InlineDatabase {
            continue;
        }
        let Ok(cfg) = serde_json::from_str::<Value>(&block.text) else { continue };
        let id = cfg.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let table_id = cfg.get("table_id").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_empty() || table_id.is_empty() {
            continue;
        }
        let views: Vec<Value> = cfg
            .get("views")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| {
                        let vid = v.get("id").and_then(|x| x.as_str())?;
                        let name = v.get("name").and_then(|x| x.as_str()).unwrap_or("View");
                        let layout = v.get("layout").and_then(|x| x.as_str()).unwrap_or("table");
                        let icon = v.get("icon").cloned().unwrap_or(Value::Null);
                        Some(json!({"id": vid, "name": name, "layout": layout, "icon": icon}))
                    })
                    .collect()
            })
            .unwrap_or_default();
        out.push(json!({
            "id": id,
            "table_id": table_id,
            "active_view_id": cfg.get("active_view_id").cloned().unwrap_or(Value::Null),
            "views": views,
        }));
    }
    Value::Array(out)
}

/// Root-level sidebar elements: pages (from doc_ref, active only) and
/// databases (live table entities), each with a kind, id, title and path.
pub fn sidebar(sync_root: &Path, conn: &Connection) -> Result<Value, String> {
    let mut elements: Vec<Value> = Vec::new();
    fn icon_fields(props: &Value) -> (Value, Value) {
        let obj = props.as_object();
        let icon = obj.and_then(|m| m.get("icon")).filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        let img = obj.and_then(|m| m.get("icon_image")).filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        (icon, img)
    }
    // Active page per id — includes the winner of a conflict pair (active=1,
    // is_conflict=1); the losing copy is active=0 and therefore excluded.
    let mut stmt = conn
        .prepare("SELECT id, title, path, properties_json FROM doc_ref WHERE active = 1 ORDER BY title COLLATE NOCASE")
        .map_err(|e| e.to_string())?;
    let pages: Vec<Value> = stmt
        .query_map([], |r| {
            let props_json: Option<String> = r.get(3)?;
            let props: Value = props_json
                .as_deref()
                .and_then(|s| serde_json::from_str(s).ok())
                .unwrap_or(Value::Null);
            let (icon, icon_image) = icon_fields(&props);
            let icon_color = props.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
            let favorite = props.get("favorite").and_then(|v| v.as_bool()).unwrap_or(false);
            let locked = props.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
            let parent = props.get("parent").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
            let order = props.get("order").cloned().unwrap_or(Value::Null);
            let section = props.get("section").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
            let view = page_view(props.as_object().unwrap_or(&serde_json::Map::new()));
            let cover = props.get("cover").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
            let cover_pos = props.get("cover_pos").cloned().unwrap_or(Value::Null);
            let inline_databases = inline_databases_for_page(sync_root, &r.get::<_, String>(2)?);
            // Template pages belong to their database's template manager, not
            // the sidebar tree.
            if props.get("template_for").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false) {
                return Ok(Value::Null);
            }
            // ADR-0010: row pages (frontmatter `row: ROW-…`, parent = table)
            // are reached from the table row, not the sidebar tree.
            if props.get("row").and_then(|v| v.as_str()).map(|row| {
                let parent = parent.as_str().unwrap_or("");
                conn.query_row("SELECT 1 FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![parent], |_| Ok(())).is_ok()
                    && conn.query_row("SELECT 1 FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row], |_| Ok(())).is_ok()
            }).unwrap_or(false) {
                return Ok(Value::Null);
            }
            Ok(json!({
                "kind": "page",
                "id": r.get::<_, String>(0)?,
                "title": r.get::<_, Option<String>>(1)?,
                "path": r.get::<_, String>(2)?,
                "icon": icon,
                "icon_image": icon_image,
                "icon_color": icon_color,
                "cover": cover,
                "cover_pos": cover_pos,
                "favorite": favorite,
                "page_type": props.get("page_type").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null),
                "parent_id": parent,
                "order": order,
                "locked": locked,
                "section": section,
                "view": view,
                "inline_databases": inline_databases,
            }))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .filter(|v| !v.is_null())
        .collect();
    elements.extend(pages);

    let mut tstmt = conn
        .prepare("SELECT id, name, icon, icon_image, favorite, parent_id, icon_color, sort_order, cover, cover_pos, locked, density, font, toc, max_width, section, source_table_id FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY name COLLATE NOCASE")
        .map_err(|e| e.to_string())?;
    let dbs: Vec<Value> = tstmt
        .query_map([], |r| {
            let id: String = r.get(0)?;
            // Views of the database (in the persisted tab order) so the sidebar
            // can list them under the database like subpages.
            let views: Vec<Value> = {
                let mut out: Vec<Value> = Vec::new();
                let order = table_view_order(conn, &id);
                let mut rows: Vec<(String, String, Option<String>)> = conn
                    .prepare("SELECT id, name, icon FROM views WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY name COLLATE NOCASE, id")
                    .and_then(|mut st| {
                        st.query_map(rusqlite::params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                            .map(|it| it.filter_map(|r| r.ok()).collect())
                    })
                    .unwrap_or_default();
                rows.sort_by_key(|(vid, _, _)| order.iter().position(|o| o == vid).unwrap_or(usize::MAX));
                for (vid, name, icon) in rows {
                    out.push(json!({"id": vid, "name": name, "icon": icon}));
                }
                out
            };
            Ok(json!({
                "kind": "database",
                "id": id,
                "title": r.get::<_, Option<String>>(1)?,
                "path": Value::Null,
                "icon": r.get::<_, Option<String>>(2)?,
                "icon_image": r.get::<_, Option<String>>(3)?,
                "favorite": r.get::<_, i64>(4)? != 0,
                "parent_id": r.get::<_, Option<String>>(5)?,
                "source_table_id": r.get::<_, Option<String>>(16)?,
                "icon_color": r.get::<_, Option<String>>(6)?,
                "cover": r.get::<_, Option<String>>(8)?,
                "cover_pos": r.get::<_, Option<i64>>(9)?,
                "order": r.get::<_, Option<i64>>(7)?.map(Value::from).unwrap_or(Value::Null),
                "locked": r.get::<_, i64>(10)? != 0,
                "section": r.get::<_, Option<String>>(15)?,
                "views": views,
                "view": {
                    "density": r.get::<_, Option<String>>(11)?.filter(|s| DENSITIES.contains(&s.as_str())).unwrap_or_else(|| "normal".into()),
                    "font": r.get::<_, Option<String>>(12)?.filter(|s| FONTS.contains(&s.as_str())).unwrap_or_else(|| "sans".into()),
                    "toc": r.get::<_, i64>(13)? != 0,
                    "max_width": r.get::<_, Option<i64>>(14)?.filter(|w| *w >= MIN_MAX_WIDTH),
                },
            }))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    elements.extend(dbs);

    // Order: by the element's `order` (missing last), then title.
    elements.sort_by(|a, b| {
        let oa = a.get("order").and_then(|v| v.as_f64()).unwrap_or(f64::MAX);
        let ob = b.get("order").and_then(|v| v.as_f64()).unwrap_or(f64::MAX);
        oa.partial_cmp(&ob)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                let ta = a.get("title").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                let tb = b.get("title").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                ta.cmp(&tb)
            })
    });

    Ok(json!({"elements": elements}))
}

/// Flat Library: every live page and database (row pages excluded) with its
/// parent (Source) and two orphan flags. A parent that is a row page stands
/// for the row's owning database (source and edge).
/// - `parentless`: no parent (`parent` absent/empty, `parent_id` NULL/empty);
/// - `unreferenced`: not reachable from the root sidebar seed (parentless or
///   sectioned elements) through parent edges, page-body `[[id]]` links and
///   live relation edges (row-sourced edges count from the owning database).
pub fn library(conn: &Connection, sync_root: &Path) -> Result<Value, String> {
    use std::collections::{BTreeSet, HashMap};

    struct Cand {
        id: String,
        kind: &'static str,
        title: String,
        parent_id: Option<String>,
        created_at: Value,
        updated_at: Value,
        icon: Value,
        icon_image: Value,
        icon_color: Value,
        favorite: bool,
        section: Option<String>,
        source_table_id: Option<String>,
        /// True when the candidate is a root sidebar element (seed).
        anchored: bool,
    }

    let mut cands: Vec<Cand> = Vec::new();

    // Pages (active winner copies only).
    {
        let mut stmt = conn
            .prepare("SELECT id, title, properties_json FROM doc_ref WHERE active = 1 ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows: Vec<(String, Option<String>, Option<String>)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        for (id, title, props_json) in rows {
            let props: Value = props_json
                .as_deref()
                .and_then(|s| serde_json::from_str(s).ok())
                .unwrap_or(Value::Null);
            let fm = props.as_object().cloned().unwrap_or_default();
            // ADR-0010: row pages belong to their row; not Library candidates.
            if page_row_link(conn, &fm).is_some() {
                continue;
            }
            // Database templates are managed from their database.
            if fm.get("template_for").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false) {
                continue;
            }
            let parent = fm.get("parent").and_then(|v| v.as_str()).map(|s| s.to_string()).filter(|s| !s.is_empty());
            let section = fm.get("section").and_then(|v| v.as_str()).map(|s| s.to_string()).filter(|s| !s.is_empty());
            let anchored = parent.is_none() || section.is_some();
            cands.push(Cand {
                id,
                kind: "page",
                title: title.unwrap_or_default(),
                parent_id: parent,
                created_at: fm.get("created_at").cloned().unwrap_or(Value::Null),
                updated_at: fm.get("updated_at").cloned().unwrap_or(Value::Null),
                icon: fm.get("icon").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null),
                icon_image: fm.get("icon_image").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null),
                icon_color: fm.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null),
                favorite: fm.get("favorite").and_then(|v| v.as_bool()).unwrap_or(false),
                section,
                source_table_id: None,
                anchored,
            });
        }
    }

    // Databases.
    {
        let mut stmt = conn
            .prepare("SELECT id, name, icon, icon_image, icon_color, favorite, parent_id, section, source_table_id FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows: Vec<(String, Option<String>, Option<String>, Option<String>, Option<String>, i64, Option<String>, Option<String>, Option<String>)> = stmt
            .query_map([], |r| {
                Ok((
                    r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?,
                ))
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        for (id, name, icon, icon_image, icon_color, favorite, parent_id, section, source_table_id) in rows {
            let parent = parent_id.filter(|s| !s.is_empty());
            let section = section.filter(|s| !s.is_empty());
            let anchored = parent.is_none() || section.is_some();
            cands.push(Cand {
                id,
                kind: "database",
                title: name.unwrap_or_default(),
                parent_id: parent,
                created_at: Value::Null,
                updated_at: Value::Null,
                icon: icon.map(Value::String).unwrap_or(Value::Null),
                icon_image: icon_image.map(Value::String).unwrap_or(Value::Null),
                icon_color: icon_color.map(Value::String).unwrap_or(Value::Null),
                favorite: favorite != 0,
                section,
                source_table_id: source_table_id.filter(|s| !s.is_empty()),
                anchored,
            });
        }
    }

    let by_id: HashMap<String, usize> = cands.iter().enumerate().map(|(i, c)| (c.id.clone(), i)).collect();

    // A parent that is a row page (not a Library candidate) stands for its
    // owning database: a database nested inside a row page is reachable from
    // that database and its Source is the database.
    let resolve_parent = |p: &str| -> Option<String> {
        if by_id.contains_key(p) {
            return Some(p.to_string());
        }
        let fm = find_page_file(&sync_root.join("docs"), p).map(|(_, _, fm, _)| fm)?;
        page_row_link(conn, &fm).map(|(table_id, _)| table_id).filter(|t| by_id.contains_key(t))
    };

    // Reference edges source -> targets (only candidate endpoints).
    let mut edges: Vec<(String, String)> = Vec::new();
    for c in &cands {
        if let Some(p) = &c.parent_id {
            if let Some(src) = resolve_parent(p) {
                edges.push((src, c.id.clone()));
            }
        }
    }
    if let Ok(mut stmt) = conn.prepare("SELECT from_id, to_id FROM page_links") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
            for (from, to) in rows.flatten() {
                if by_id.contains_key(&from) && by_id.contains_key(&to) {
                    edges.push((from, to));
                }
            }
        }
    }
    if let Ok(mut stmt) = conn.prepare("SELECT from_id, to_id FROM edges WHERE deleted = 0 AND overlay = ''") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
            for (from, to) in rows.flatten() {
                if !by_id.contains_key(&to) {
                    continue;
                }
                let source = if by_id.contains_key(&from) {
                    Some(from)
                } else if from.starts_with("ROW-") {
                    // Row-sourced edge: counts from the row's owning database.
                    conn.query_row(
                        "SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''",
                        rusqlite::params![from],
                        |r| r.get::<_, String>(0),
                    )
                    .ok()
                    .filter(|t| by_id.contains_key(t))
                } else {
                    None
                };
                if let Some(s) = source {
                    edges.push((s, to));
                }
            }
        }
    }

    // Fixpoint: anchored (root sidebar) elements are the seed; unanchored
    // candidates stay unreferenced unless some non-orphan references them.
    let mut orphans: BTreeSet<String> = cands.iter().filter(|c| !c.anchored).map(|c| c.id.clone()).collect();
    if !orphans.is_empty() {
        let mut changed = true;
        while changed {
            changed = false;
            let deps: Vec<String> = orphans.iter().cloned().collect();
            for id in deps {
                if edges.iter().any(|(s, t)| t == &id && !orphans.contains(s)) {
                    orphans.remove(&id);
                    changed = true;
                }
            }
        }
    }

    let mut elements: Vec<Value> = cands
        .iter()
        .map(|c| {
            let (pt, pk) = match c.parent_id.as_ref().and_then(|p| resolve_parent(p)).and_then(|pid| by_id.get(&pid)).map(|i| &cands[*i]) {
                Some(p) => (Value::String(p.title.clone()), Value::String(p.kind.to_string())),
                None => (Value::Null, Value::Null),
            };
            json!({
                "id": c.id,
                "kind": c.kind,
                "title": c.title,
                "parent_id": c.parent_id,
                "parent_title": pt,
                "parent_kind": pk,
                "created_at": c.created_at,
                "updated_at": c.updated_at,
                "parentless": c.parent_id.is_none(),
                "unreferenced": orphans.contains(&c.id),
                "icon": c.icon,
                "icon_image": c.icon_image,
                "icon_color": c.icon_color,
                "favorite": c.favorite,
                "section": c.section,
                "source_table_id": c.source_table_id,
            })
        })
        .collect();
    elements.sort_by(|a, b| {
        let ta = a["title"].as_str().unwrap_or("").to_lowercase();
        let tb = b["title"].as_str().unwrap_or("").to_lowercase();
        ta.cmp(&tb).then_with(|| a["id"].as_str().unwrap_or("").cmp(b["id"].as_str().unwrap_or("")))
    });
    Ok(json!({"elements": elements}))
}

pub(crate) fn find_page_file(docs_dir: &Path, doc_id: &str) -> Option<(String, std::path::PathBuf, serde_json::Map<String, Value>, String)> {
    fn walk(dir: &Path, root: &Path, out: &mut Vec<(String, std::path::PathBuf)>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.filter_map(|e| e.ok()) {
            let p = e.path();
            if p.is_dir() { walk(&p, root, out); }
            else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(rel) = p.strip_prefix(root) { out.push((rel.to_string_lossy().replace('\\', "/"), p.clone())); }
            }
        }
    }
    let mut files = Vec::new();
    walk(docs_dir, docs_dir, &mut files);
    files.sort(); // deterministic: first match wins if duplicates share an id
    for (rel, path) in files {
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let (valid, fm, body) = db::parse_frontmatter_pub(&text);
        if valid && fm.get("id").and_then(|v| v.as_str()) == Some(doc_id) {
            return Some((rel, path, fm, body));
        }
    }
    None
}
