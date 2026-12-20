//! Write path: create pages (docs/*.md) and databases (log segments).
//! This is the first mutation path in the app; it keeps the on-disk format
//! rules: pages are markdown with YAML frontmatter, databases are immutable
//! checksummed NDJSON segments.
use crate::db;
use rusqlite::Connection;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

const RESERVED_FRONTMATTER: &[&str] = &["id", "title", "summary", "tags", "created_at", "updated_at", "created_by", "last_edited_by"];
const DEFAULT_FM_ORDER: &[&str] = &["title", "created_at", "updated_at", "created_by", "last_edited_by"];

/// The local user name recorded as created_by / last_edited_by.
fn current_user() -> String {
    std::env::var("USER").or_else(|_| std::env::var("USERNAME")).unwrap_or_else(|_| "local".into())
}

fn rand_hex(n: usize) -> String {
    // 8 random bytes from /dev/urandom; fall back to time-based hex.
    let mut bytes = vec![0u8; n];
    if let Ok(mut f) = fs::File::open("/dev/urandom") {
        use std::io::Read;
        let _ = f.read_exact(&mut bytes);
    } else {
        let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0) as u64;
        for (i, b) in bytes.iter_mut().enumerate() {
            *b = ((t >> (i * 7)) & 0xff) as u8;
        }
    }
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn now_iso() -> String {
    db::now_utc()
}

/// HLC timestamp with millisecond precision and a strictly increasing counter
/// (process-global), so two ops written in the same millisecond (e.g. create
/// then delete) still order correctly.
fn hlc_now() -> String {
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};
    static COUNTER: AtomicU32 = AtomicU32::new(0);
    let ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let secs = ms / 1000;
    let millis = ms % 1000;
    let c = COUNTER.fetch_add(1, Ordering::Relaxed) % 10000;
    let base = db::now_utc_for(secs as i64);
    let with_ms = base.trim_end_matches('Z').to_string() + &format!(".{millis:03}Z");
    format!("{with_ms}-{c:04}-local")
}

pub struct Created {
    pub id: String,
    pub path: String,
}

/// Create a page: a `.md` file under `docs/` with frontmatter carrying the
/// default properties (title, created_at, updated_at, created_by, last_edited_by) plus any custom
/// ones. Returns the stable id and the path relative to `docs/`.
pub fn create_page(sync_root: &Path, title: &str, custom: &Value, parent_id: Option<&str>) -> Result<Created, String> {
    create_page_inner(sync_root, title, custom, parent_id, true)
}

/// Like `create_page`, but `validate_parent = false` skips the "parent must be
/// an existing page" check (used when a parent is known to exist as a
/// database or was just duplicated).
fn create_page_inner(sync_root: &Path, title: &str, custom: &Value, parent_id: Option<&str>, validate_parent: bool) -> Result<Created, String> {
    if title.trim().is_empty() {
        return Err("title is required".into());
    }
    let docs_dir = sync_root.join("docs");
    fs::create_dir_all(&docs_dir).map_err(|e| e.to_string())?;
    if validate_parent {
        if let Some(pid) = parent_id {
            if find_page_file(&docs_dir, pid).is_none() {
                return Err(format!("parent page {pid} not found"));
            }
        }
    }

    let id = format!("DOC-{}", rand_hex(6));
    let now = now_iso();
    let user = current_user();

    // File name is the stable id: it never changes when the title is edited.
    let rel = format!("{id}.md");
    if docs_dir.join(&rel).exists() {
        return Err(format!("page file {rel} already exists"));
    }

    // Order: id, title, defaults, then custom properties.
    let mut props: serde_json::Map<String, Value> = serde_json::Map::new();
    props.insert("title".into(), Value::String(title.to_string()));
    props.insert("created_at".into(), Value::String(now.clone()));
    props.insert("updated_at".into(), Value::String(now));
    props.insert("created_by".into(), Value::String(user.clone()));
    props.insert("last_edited_by".into(), Value::String(user));
    if let Some(pid) = parent_id {
        props.insert("parent".into(), Value::String(pid.to_string()));
    }
    if let Some(obj) = custom.as_object() {
        for (k, v) in obj {
            if RESERVED_FRONTMATTER.contains(&k.as_str()) {
                continue;
            }
            props.insert(k.clone(), v.clone());
        }
    }
    let content = format!(
        "{}\n",
        crate::frontmatter::emit(&id, &props, DEFAULT_FM_ORDER)
            .trim_end_matches('\n')
            // trailing newline after closing `---` delimits the empty body
            .to_string()
    );
    fs::write(docs_dir.join(&rel), content).map_err(|e| e.to_string())?;

    Ok(Created { id, path: rel })
}

/// Create a database: a `table` entity written as a fresh immutable segment.
/// The segment header includes the checksum so ingest accepts it unmodified.
pub fn create_database(sync_root: &Path, title: &str, parent_id: Option<&str>) -> Result<Created, String> {
    if title.trim().is_empty() {
        return Err("title is required".into());
    }
    let docs_dir = sync_root.join("docs");
    if let Some(pid) = parent_id {
        if find_page_file(&docs_dir, pid).is_none() {
            return Err(format!("parent page {pid} not found"));
        }
    }
    let id = format!("TBL-{}", rand_hex(6));
    let mut fields = serde_json::Map::new();
    fields.insert("name".into(), json!(title));
    fields.insert("description".into(), json!(""));
    if let Some(pid) = parent_id {
        fields.insert("parent_id".into(), json!(pid));
    }
    let op = local_op_node(sync_root, &id, "table", "upsert", Value::Object(fields));
    // Every database starts with a required title column (`title`, first column).
    let col_id = format!("COL-{}", rand_hex(6));
    let mut col_fields = serde_json::Map::new();
    col_fields.insert("table_id".into(), json!(id));
    col_fields.insert("key".into(), json!("title"));
    col_fields.insert("label".into(), json!("Name"));
    col_fields.insert("field_type".into(), json!("scalar"));
    let col_op = local_op_node(sync_root, &col_id, "column", "upsert", Value::Object(col_fields));
    let filename = write_segment_ops_returning(sync_root, vec![op, col_op])?;
    Ok(Created { id, path: format!("log/{filename}") })
}

/// Root-level sidebar elements: pages (from doc_ref, active only) and
/// databases (live table entities), each with a kind, id, title and path.
pub fn sidebar(conn: &Connection) -> Result<Value, String> {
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
                "parent_id": parent,
                "order": order,
                "locked": locked,
                "section": section,
                "view": view,
            }))
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .filter(|v| !v.is_null())
        .collect();
    elements.extend(pages);

    let mut tstmt = conn
        .prepare("SELECT id, name, icon, icon_image, favorite, parent_id, icon_color, sort_order, cover, cover_pos, locked, density, font, toc, max_width, section FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY name COLLATE NOCASE")
        .map_err(|e| e.to_string())?;
    let dbs: Vec<Value> = tstmt
        .query_map([], |r| {
            Ok(json!({
                "kind": "database",
                "id": r.get::<_, String>(0)?,
                "title": r.get::<_, Option<String>>(1)?,
                "path": Value::Null,
                "icon": r.get::<_, Option<String>>(2)?,
                "icon_image": r.get::<_, Option<String>>(3)?,
                "favorite": r.get::<_, i64>(4)? != 0,
                "parent_id": r.get::<_, Option<String>>(5)?,
                "icon_color": r.get::<_, Option<String>>(6)?,
                "cover": r.get::<_, Option<String>>(8)?,
                "cover_pos": r.get::<_, Option<i64>>(9)?,
                "order": r.get::<_, Option<i64>>(7)?.map(Value::from).unwrap_or(Value::Null),
                "locked": r.get::<_, i64>(10)? != 0,
                "section": r.get::<_, Option<String>>(15)?,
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
                anchored,
            });
        }
    }

    // Databases.
    {
        let mut stmt = conn
            .prepare("SELECT id, name, icon, icon_image, icon_color, favorite, parent_id, section FROM tables WHERE deleted = 0 AND overlay = '' ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows: Vec<(String, Option<String>, Option<String>, Option<String>, Option<String>, i64, Option<String>, Option<String>)> = stmt
            .query_map([], |r| {
                Ok((
                    r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?,
                ))
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
        for (id, name, icon, icon_image, icon_color, favorite, parent_id, section) in rows {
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

fn find_page_file(docs_dir: &Path, doc_id: &str) -> Option<(String, std::path::PathBuf, serde_json::Map<String, Value>, String)> {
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

/// Valid layout option values.
pub const DENSITIES: [&str; 3] = ["compact", "normal", "comfy"];
pub const FONTS: [&str; 3] = ["sans", "serif", "mono"];

/// View options of a page from its frontmatter map (defaults normal/sans/toc on).
pub fn page_view(fm: &serde_json::Map<String, Value>) -> Value {
    let density = fm.get("density").and_then(|v| v.as_str()).filter(|s| DENSITIES.contains(s)).unwrap_or("normal");
    let font = fm.get("font").and_then(|v| v.as_str()).filter(|s| FONTS.contains(s)).unwrap_or("sans");
    let toc = fm.get("toc").and_then(|v| v.as_bool()).unwrap_or(true);
    let max_width = fm.get("max_width").and_then(|v| v.as_i64()).filter(|w| *w >= MIN_MAX_WIDTH);
    json!({"density": density, "font": font, "toc": toc, "max_width": max_width})
}

/// View options of a database from its `tables` row (defaults normal/sans/toc on).
pub fn table_view(conn: &Connection, table_id: &str) -> Value {
    let row: Option<(Option<String>, Option<String>, i64, Option<i64>)> = conn
        .query_row("SELECT density, font, toc, max_width FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .ok();
    let (density, font, toc, max_width) = row.unwrap_or((None, None, 1, None));
    let density = density.as_deref().filter(|s| DENSITIES.contains(s)).unwrap_or("normal");
    let font = font.as_deref().filter(|s| FONTS.contains(s)).unwrap_or("sans");
    let max_width = max_width.filter(|w| *w >= MIN_MAX_WIDTH);
    json!({"density": density, "font": font, "toc": toc != 0, "max_width": max_width})
}

/// Minimum allowed per-view manual max width (px). There is no upper limit.
pub const MIN_MAX_WIDTH: i64 = 320;

/// Set per-view layout options on a page (frontmatter) or database (table op).
/// Only the provided fields are updated; values are validated. Respects locks.
pub fn set_view_options(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, density: Option<&str>, font: Option<&str>, toc: Option<bool>, max_width: Option<Option<i64>>) -> Result<Value, String> {
    if let Some(d) = density {
        if !DENSITIES.contains(&d) {
            return Err(format!("invalid density '{d}' (expected compact|normal|comfy)"));
        }
    }
    if let Some(f) = font {
        if !FONTS.contains(&f) {
            return Err(format!("invalid font '{f}' (expected sans|serif|mono)"));
        }
    }
    if let Some(Some(w)) = max_width {
        if w < MIN_MAX_WIDTH {
            return Err(format!("invalid max_width '{w}' (minimum {MIN_MAX_WIDTH} px)"));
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
            let mut ov = serde_json::Map::new();
            if let Some(d) = density { ov.insert("density".into(), json!(d)); }
            if let Some(f) = font { ov.insert("font".into(), json!(f)); }
            if let Some(t) = toc { ov.insert("toc".into(), json!(t)); }
            if let Some(mw) = max_width { ov.insert("max_width".into(), match mw { Some(w) => json!(w), None => Value::Null }); }
            let saved = save_page(sync_root, id, &title, &body, Some(&Value::Object(ov)), None)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(saved.get("view").cloned().unwrap_or_else(|| page_view(&serde_json::Map::new())))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            ensure_table_unlocked(conn, id)?;
            let mut fields = serde_json::Map::new();
            if let Some(d) = density { fields.insert("density".into(), json!(d)); }
            if let Some(f) = font { fields.insert("font".into(), json!(f)); }
            if let Some(t) = toc { fields.insert("toc".into(), json!(t)); }
            if let Some(mw) = max_width { fields.insert("max_width".into(), match mw { Some(w) => json!(w), None => Value::Null }); }
            if !fields.is_empty() {
                write_table_fields_segment(sync_root, id, Value::Object(fields))?;
                crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            }
            Ok(table_view(conn, id))
        }
        other => Err(format!("unknown kind: {other}")),
    }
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

fn locked_err(kind: &str, id: &str) -> String {
    format!("{kind} {id} is locked: unlock it first")
}

fn ensure_page_unlocked(sync_root: &Path, doc_id: &str) -> Result<(), String> {
    if page_is_locked(sync_root, doc_id) {
        return Err(locked_err("page", doc_id));
    }
    Ok(())
}

fn ensure_table_unlocked(conn: &Connection, table_id: &str) -> Result<(), String> {
    if table_is_locked(conn, table_id) {
        return Err(locked_err("database", table_id));
    }
    Ok(())
}

fn table_of_row(conn: &Connection, row_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get(0)).ok()
}

fn table_of_column(conn: &Connection, column_id: &str) -> Option<String> {
    conn.query_row("SELECT table_id FROM columns WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![column_id], |r| r.get(0)).ok()
}

/// Read a page for the editor: its frontmatter (as a JSON map), its body
/// markdown, and its path relative to docs/.
pub fn read_page(sync_root: &Path, doc_id: &str) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((rel, _path, fm, body)) = find_page_file(&docs_dir, doc_id) else {
        return Err(format!("page {doc_id} not found"));
    };
    let mut props = fm.clone();
    props.remove("id");
    let blocks: Vec<Value> = crate::blocks::markdown_to_blocks(&body).iter().map(crate::blocks::block_to_json).collect();
    let locked = fm.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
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
        "section": section,
        "view": view,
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
    if !title.is_empty() {
        props.insert("title".into(), Value::String(title.to_string()));
    }
    props.insert("updated_at".into(), Value::String(now.clone()));
    if !props.contains_key("created_at") {
        props.insert("created_at".into(), Value::String(now.clone()));
    }
    if !props.contains_key("created_by") {
        props.insert("created_by".into(), Value::String(user.clone()));
    }
    props.insert("last_edited_by".into(), Value::String(user));
    if let Some(obj) = overrides.and_then(|v| v.as_object()) {
        for (k, v) in obj {
            if k == "id" || k == "created_at" || k == "updated_at" { continue; }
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
    fs::write(&path, content).map_err(|e| e.to_string())?;

    let blocks: Vec<Value> = crate::blocks::markdown_to_blocks(body).iter().map(crate::blocks::block_to_json).collect();
    let locked = props.get("locked").and_then(|v| v.as_bool()).unwrap_or(false);
    let view = page_view(&props);
    let section = props.get("section").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
    Ok(json!({
        "id": doc_id,
        "path": rel,
        "title": props.get("title").cloned().unwrap_or(Value::Null),
        "properties": Value::Object(props),
        "body": body,
        "blocks": blocks,
        "locked": locked,
        "section": section,
        "view": view,
    }))
}

// ---------------------------------------------------------------------------
// Icons: every page / database can carry an emoji icon or an image icon.
// Images are content-addressed under attachments/<aa>/<sha256>_<safe-name>.
// ---------------------------------------------------------------------------

fn safe_filename(name: &str) -> String {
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

/// Store arbitrary file bytes as a content-addressed asset and return its path
/// relative to the sync root (`assets/<prefix>/<sha256><ext>`). Same bytes
/// always map to the same path (dedupe by content; extension from the name).
pub fn store_asset(sync_root: &Path, bytes: &[u8], filename: &str) -> Result<String, String> {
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
    Ok(rel)
}

/// Delete `assets/` files that are not referenced by any `docs/` markdown file
/// and whose mtime is older than `grace_secs`. Returns removed relative paths.
pub fn clean_orphaned_assets(sync_root: &Path, conn: &Connection, grace_secs: u64) -> Result<Vec<String>, String> {
    use std::time::SystemTime;
    let assets_dir = sync_root.join("assets");
    if !assets_dir.exists() {
        return Ok(Vec::new());
    }
    // Collect all markdown text under docs/ (recursively).
    fn collect_md(dir: &Path, out: &mut String) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                collect_md(&p, out);
            } else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(s) = fs::read_to_string(&p) {
                    out.push_str(&s);
                    out.push('\n');
                }
            }
        }
    }
    let mut docs_text = String::new();
    collect_md(&sync_root.join("docs"), &mut docs_text);
    // Database covers live in `tables.cover` (not in docs/): include them too.
    if let Ok(mut stmt) = conn.prepare("SELECT cover FROM tables WHERE cover IS NOT NULL AND cover <> ''") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
            for c in rows.flatten() {
                docs_text.push_str(&c);
                docs_text.push('\n');
            }
        }
    }

    let now = SystemTime::now();
    let mut removed = Vec::new();
    fn walk(dir: &Path, root: &Path, docs_text: &str, now: SystemTime, grace_secs: u64, removed: &mut Vec<String>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                walk(&p, root, docs_text, now, grace_secs, removed);
                continue;
            }
            let Ok(rel) = p.strip_prefix(root) else { continue };
            let rel = rel.to_string_lossy().replace('\\', "/");
            if docs_text.contains(&rel) {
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
                removed.push(rel);
            }
        }
    }
    walk(&assets_dir, sync_root, &docs_text, now, grace_secs, &mut removed);
    Ok(removed)
}

/// Append a segment of ops and immediately ingest it into the index.
pub fn write_and_ingest(sync_root: &Path, conn: &mut Connection, ops: Vec<Value>) -> Result<crate::db::IngestStats, String> {
    write_segment_ops(sync_root, ops)?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())
}

/// Write a checksummed segment containing the given ops (one per line). The
/// segment is chained to this node's previous head (`prev_segment_ids`) and
/// heads.json is updated atomically afterwards.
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
    let ts_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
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

fn write_table_fields_segment(sync_root: &Path, entity_id: &str, fields: Value) -> Result<(), String> {
    write_segment_ops(sync_root, vec![local_op_node(sync_root, entity_id, "table", "upsert", fields)])
}

/// Set (or clear, with null) an icon on a page or a database.
/// `icon` = emoji string (null clears); `image_base64` = image bytes (stored as
/// a content-addressed attachment). Returns the stored icon fields.
pub fn set_icon(
    sync_root: &Path,
    conn: &mut Connection,
    kind: &str,
    id: &str,
    icon: Option<&Value>,
    image_base64: Option<&str>,
    filename: Option<&str>,
    icon_color: Option<&Value>,
) -> Result<Value, String> {
    use base64::Engine;
    let mut props: serde_json::Map<String, Value> = serde_json::Map::new();

    if let Some(img_b64) = image_base64 {
        let bytes = base64::engine::general_purpose::STANDARD.decode(img_b64).map_err(|e| format!("bad base64: {e}"))?;
        let rel = store_attachment(sync_root, &bytes, filename.unwrap_or("icon.png"))?;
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

fn database_exists(conn: &Connection, id: &str) -> bool {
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
                write_segment_ops(sync_root, vec![local_op_node(sync_root, eid, "table", "del", json!({}))])?;
                crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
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
fn delete_element_orphan(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, order: &[(String, String)]) -> Result<Value, String> {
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
fn delete_row_raw(sync_root: &Path, conn: &mut Connection, row_id: &str) -> Result<(), String> {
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
fn remap_page_links(body: &str, map: &std::collections::HashMap<String, String>) -> String {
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
fn remove_page_links(body: &str, ids: &[String]) -> String {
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
fn cleanup_links_to_deleted(sync_root: &Path, deleted: &[String]) -> Vec<String> {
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
fn child_elements(conn: &Connection, parent: &str) -> Vec<(String, String)> {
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
fn page_parent(conn: &Connection, doc_id: &str) -> Option<String> {
    let props: Option<String> = conn
        .query_row("SELECT properties_json FROM doc_ref WHERE id = ?1 AND active = 1", rusqlite::params![doc_id], |r| r.get(0))
        .ok()
        .flatten();
    let v: Value = props.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
    v.get("parent").and_then(|p| p.as_str()).map(|s| s.to_string())
}

/// Duplicate one element (no recursion): returns the new id. Internal links in
/// the copy are rewritten using `map` (already-populated old→new ids).
fn duplicate_one(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, map: &std::collections::HashMap<String, String>, parent_override: Option<&str>) -> Result<String, String> {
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
fn duplicate_one_inner(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, parent_override: Option<&str>) -> Result<Value, String> {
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
fn next_duplicate_title<'a>(base: &'a str, existing: impl Iterator<Item = &'a str>) -> String {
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
fn find_ci(text: &str, tok: &str) -> Option<usize> {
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
fn search_snippet(text: &str, needle_pos: usize, token_len: usize) -> String {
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
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    let tokens: Vec<&str> = q.split_whitespace().collect();
    // Split query into (text, byte offset of first match) per token.
    let find_in = |hay: &str, tok: &str| -> Option<usize> { find_ci(hay, tok) };
    let mut hits: Vec<(i64, Value)> = Vec::new();

    // Pages: doc_ref active rows + body from disk.
    let mut stmt = conn
        .prepare("SELECT id, title, path, properties_json FROM doc_ref WHERE active = 1")
        .map_err(|e| e.to_string())?;
    let pages: Vec<(String, Option<String>, String, Option<String>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    for (id, title, path, props_json) in pages {
        let title = title.unwrap_or_default();
        let raw = fs::read_to_string(sync_root.join("docs").join(&path)).unwrap_or_default();
        // Search the markdown body only — never the raw frontmatter (which
        // would leak ids/internal keys into results and snippets).
        let (_valid, fm, body) = crate::db::parse_frontmatter_pub(&raw);
        // Row pages: the database columns/cells are their properties — include
        // them in the searchable text (and a readable snippet) too.
        let mut extra = String::new();
        if let Some((table_id, row_id)) = page_row_link(conn, &fm) {
            if let Ok(props) = row_properties(conn, &table_id, &row_id) {
                for p in props {
                    let label = p["label"].as_str().unwrap_or("");
                    let name = p["name"].as_str().unwrap_or("");
                    if name == "title" || name == "name" { continue; }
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
        let search_text = if extra.is_empty() { body.clone() } else { format!("{body}\n{extra}") };
        let body = search_text;
        let title_l = title.to_lowercase();
        let body_l = body.to_lowercase();
        // Every token must appear in title or body.
        let mut ok = true;
        let mut score: i64 = 0;
        let mut snippet = String::new();
        for tok in &tokens {
            let in_title = title_l.contains(tok);
            let pos_body = find_in(&body, tok);
            if !in_title && pos_body.is_none() { ok = false; break; }
            if in_title {
                let pos = title_l.find(tok).unwrap();
                score += 100;
                if pos == 0 || title_l[..pos].chars().last().map(|c| !c.is_alphanumeric()).unwrap_or(true) { score += 20; }
            }
            if let Some(pos) = pos_body {
                let count = body_l.matches(*tok).count() as i64;
                score += 5 * count;
                score += (10 - (pos as i64 / 10)).max(0);
                if snippet.is_empty() { snippet = search_snippet(&body, pos, tok.len()); }
            }
        }
        if !ok { continue; }
        let props: Value = props_json.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
        let icon = props.get("icon").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        let icon_image = props.get("icon_image").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        let icon_color = props.get("icon_color").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        // Parent (page title or database name) so the finder can show where a
        // row page lives.
        let parent_id = fm.get("parent").filter(|v| v.is_string()).cloned().unwrap_or(Value::Null);
        let parent_title: Value = match parent_id.as_str() {
            None => Value::Null,
            Some(pid) => {
                let pt: Option<String> = conn
                    .query_row("SELECT COALESCE(name, '') FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![pid], |r| r.get(0))
                    .ok()
                    .or_else(|| read_page(sync_root, pid).ok().and_then(|p| p.get("title").and_then(|t| t.as_str()).map(|s| s.to_string())));
                pt.map(Value::String).unwrap_or(Value::Null)
            }
        };
        hits.push((score, json!({
            "kind": "page", "id": id, "title": title, "icon": icon, "icon_image": icon_image, "icon_color": icon_color,
            "path": path, "snippet": snippet, "score": score,
            "parent_id": parent_id, "parent_title": parent_title,
        })));
    }

    // Databases: name + columns + row scalar/set values.
    let mut tstmt = conn
        .prepare("SELECT id, name, icon, icon_image, icon_color FROM tables WHERE deleted = 0 AND overlay = ''")
        .map_err(|e| e.to_string())?;
    let tables: Vec<(String, Option<String>, Option<String>, Option<String>, Option<String>)> = tstmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    for (id, name, icon, icon_image, icon_color) in tables {
        let name = name.unwrap_or_default();
        let mut text = name.clone();
        // Columns
        if let Ok(mut cs) = conn.prepare("SELECT key, label FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''") {
            if let Ok(rows) = cs.query_map(rusqlite::params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                for (k, l) in rows.flatten() {
                    text.push('\n'); text.push_str(&k);
                    if let Some(l) = l { text.push(' '); text.push_str(&l); }
                }
            }
        }
        // Row values
        if let Ok(mut rs) = conn.prepare("SELECT value_json FROM row_field_scalar WHERE row_id IN (SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '') AND deleted = 0 AND overlay = ''") {
            if let Ok(vals) = rs.query_map(rusqlite::params![id], |r| r.get::<_, Option<String>>(0)) {
                for v in vals.flatten().flatten() {
                    text.push('\n'); text.push_str(&v);
                }
            }
        }
        if let Ok(mut ss) = conn.prepare("SELECT value FROM row_field_set WHERE row_id IN (SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '') AND tomb_hlc IS NULL AND overlay = ''") {
            if let Ok(vals) = ss.query_map(rusqlite::params![id], |r| r.get::<_, String>(0)) {
                for v in vals.flatten() {
                    text.push('\n'); text.push_str(&v);
                }
            }
        }
        let text_l = text.to_lowercase();
        let name_l = name.to_lowercase();
        let mut ok = true;
        let mut score: i64 = 0;
        let mut snippet = String::new();
        for tok in &tokens {
            if !text_l.contains(tok) { ok = false; break; }
            if name_l.contains(tok) {
                let pos = name_l.find(tok).unwrap();
                score += 100;
                if pos == 0 || name_l[..pos].chars().last().map(|c| !c.is_alphanumeric()).unwrap_or(true) { score += 20; }
            } else if let Some(pos) = find_in(&text, tok) {
                let count = text_l.matches(*tok).count() as i64;
                score += 5 * count;
                score += (10 - (pos as i64 / 10)).max(0);
                if snippet.is_empty() { snippet = search_snippet(&text, pos, tok.len()); }
            }
        }
        if !ok { continue; }
        hits.push((score, json!({
            "kind": "database", "id": id, "title": name, "icon": icon, "icon_image": icon_image, "icon_color": icon_color,
            "path": Value::Null, "snippet": snippet, "score": score,
        })));
    }

    hits.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1["title"].as_str().unwrap_or("").to_lowercase().cmp(&b.1["title"].as_str().unwrap_or("").to_lowercase())));
    Ok(hits.into_iter().take(limit.max(1)).map(|(_, v)| v).collect())
}

// ---------------------------------------------------------------------------
// Sidebar move: change an element's parent and sibling order.
// ---------------------------------------------------------------------------

fn page_parent_of(sync_root: &Path, doc_id: &str) -> Option<String> {
    let current = read_page(sync_root, doc_id).ok()?;
    current
        .get("properties")
        .and_then(|p| p.get("parent"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
}

struct Sibling {
    kind: String,
    id: String,
    title: String,
    parent: Option<String>,
    order: Option<f64>,
}

fn collect_siblings(sync_root: &Path, conn: &Connection) -> Vec<Sibling> {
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

fn sibling_sort_key(s: &Sibling) -> (f64, String, String) {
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

// ---------------------------------------------------------------------------
// Database mutation commands: columns, rows, cells. Each is a short op
// segment appended to `log/` and ingested immediately.
// ---------------------------------------------------------------------------

fn table_exists_id(conn: &Connection, table_id: &str) -> bool {
    conn.query_row("SELECT 1 FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |_| Ok(true)).unwrap_or(false)
}

fn column_row(conn: &Connection, column_id: &str) -> Option<(String, String, String, String, Option<String>, Option<i64>)> {
    conn.query_row(
        "SELECT table_id, key, COALESCE(label, key), field_type, config_json, sort_order FROM columns WHERE id = ?1 AND deleted = 0 AND overlay = ''",
        rusqlite::params![column_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
    )
    .ok()
}

fn field_type_of(conn: &Connection, table_id: &str, key: &str) -> Option<String> {
    conn.query_row(
        "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
        rusqlite::params![table_id, key],
        |r| r.get(0),
    )
    .ok()
}

/// Column key derived from a label, unique against `existing` keys
/// (mirrors the renderer's `columnKeyFor`): lowercase, non-alphanumerics to
/// `_`, trimmed, fallback `prop`, then `_2`, `_3`, … on collision.
pub fn column_key_for(name: &str, existing: &[String]) -> String {
    let mut base: String = String::new();
    for ch in name.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            base.push(ch);
        } else if !base.ends_with('_') {
            base.push('_');
        }
    }
    let base = base.trim_matches('_').to_string();
    let mut base = if base.is_empty() { "prop".to_string() } else { base };
    let taken = |k: &str| existing.iter().any(|e| e.eq_ignore_ascii_case(k));
    if !taken(&base) {
        return base;
    }
    let first = base.clone();
    let mut i = 2;
    loop {
        base = format!("{first}_{i}");
        if !taken(&base) {
            return base;
        }
        i += 1;
    }
}

/// Validate the `relation` block of a column config (if any). Legacy
/// `{prop_type: "relation"}` without a `relation` block is accepted.
pub fn validate_relation_config(cfg: &Value, table_id: &str, _self_column_id: Option<&str>, conn: &Connection) -> Result<(), String> {
    let Some(rel) = cfg.get("relation") else { return Ok(()) };
    if rel.is_null() {
        return Ok(());
    }
    if !rel.is_object() {
        return Err("relation config must be an object".into());
    }
    let cardinality = rel.get("cardinality").and_then(|v| v.as_str()).unwrap_or("many");
    if cardinality != "one" && cardinality != "many" {
        return Err(format!("invalid relation cardinality '{cardinality}' (expected one|many)"));
    }
    // A target table that no longer resolves (deleted database) is inert:
    // existing columns whose target was deleted stay editable (rename,
    // re-target, change type, duplicate). A *new* relation (no self column)
    // must name a live target table.
    if let Some(tt) = rel.get("target_table") {
        let Some(tt) = tt.as_str().filter(|s| !s.is_empty()) else {
            return Err("relation target_table must be a table id".into());
        };
        if !table_exists_id(conn, tt) && _self_column_id.is_none() {
            return Err(format!("relation target_table {tt} not found"));
        }
    }
    if let Some(pair) = rel.get("paired_column") {
        let Some(pair) = pair.as_str().filter(|s| !s.is_empty()) else {
            return Err("relation paired_column must be a column id".into());
        };
        if rel.get("target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).is_none() {
            return Err("relation paired_column requires a target_table".into());
        }
        if _self_column_id == Some(pair) {
            return Err("a relation column cannot be paired with itself".into());
        }
        let Some((p_table, _p_key, _p_label, p_type, p_cfg, _)) = column_row(conn, pair) else {
            // A partner column that no longer exists (deleted database or
            // column) is inert: keep editing the column, the pair is gone.
            return Ok(());
        };
        let _ = p_table;
        if p_type != "edge_ref" {
            return Err(format!("relation paired column {pair} must be a relation (edge_ref) column"));
        }
        let pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or(Value::Null);
        if let Some(prev) = pcfg.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            if Some(prev) != _self_column_id {
                return Err(format!("relation column {pair} is already paired with {prev}"));
            }
        }
        if let Some(back) = pcfg.pointer("/relation/target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            if back != table_id {
                return Err(format!("relation paired column {pair} targets table {back}, not {table_id}"));
            }
        }
    }
    Ok(())
}

/// Validate a column's `rollup` config block (if any). Legacy inbound
/// configs without direction/display/prop_type are accepted.
pub fn validate_rollup_config(cfg: &Value, table_id: &str, conn: &Connection) -> Result<(), String> {
    let Some(r) = cfg.get("rollup") else { return Ok(()) };
    if r.is_null() {
        return Ok(());
    }
    if !r.is_object() {
        return Err("rollup config must be an object".into());
    }
    let relation = r.get("relation").and_then(|v| v.as_str()).unwrap_or("").trim();
    if relation.is_empty() {
        return Err("rollup relation is required".into());
    }
    let aggregate = r.get("aggregate").and_then(|v| v.as_str()).unwrap_or("list");
    if !["list", "count", "sum", "min", "max", "avg"].contains(&aggregate) {
        return Err(format!("unknown rollup aggregate '{aggregate}'"));
    }
    let display = r.get("display").and_then(|v| v.as_str()).unwrap_or("inline");
    if display != "inline" && display != "lines" {
        return Err(format!("unknown rollup display '{display}'"));
    }
    let direction = r.get("direction").and_then(|v| v.as_str()).unwrap_or("");
    if !direction.is_empty() && direction != "forward" && direction != "inbound" {
        return Err(format!("unknown rollup direction '{direction}'"));
    }
    let target_field = r.get("target_field").and_then(|v| v.as_str()).unwrap_or("").trim();
    if aggregate != "count" && target_field.is_empty() {
        return Err("rollup target_field is required".into());
    }
    // A forward rollup naming a local column that is not a relation is
    // rejected. A missing local column (deleted relation or legacy inbound
    // config) is accepted and inert — an existing column must stay editable.
    let local_type = field_type_of(conn, table_id, relation);
    if let Some(t) = local_type.as_deref() {
        let forward = direction == "forward" || direction.is_empty();
        if forward && t != "edge_ref" {
            return Err("rollup relation column must be a relation".into());
        }
    }
    Ok(())
}

/// The `relation` config block of the column `(table_id, key)`, if any.
fn relation_block_of(conn: &Connection, table_id: &str, key: &str) -> Option<Value> {
    let cfg: Option<String> = conn
        .query_row(
            "SELECT config_json FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
            rusqlite::params![table_id, key],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    let v: Value = serde_json::from_str(&cfg?).ok()?;
    let rel = v.get("relation")?.clone();
    rel.is_object().then_some(rel)
}

/// Existing column keys of a table (live columns only).
fn table_column_keys(conn: &Connection, table_id: &str) -> Vec<String> {
    conn.prepare("SELECT key FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Build the config for a reverse (paired) column: relation to `source_table`,
/// `cardinality`, paired to `forward_id`, `prop_type: relation`.
fn reverse_relation_config(target_table: &str, cardinality: &str, forward_id: &str) -> Value {
    json!({
        "prop_type": "relation",
        "relation": { "target_table": target_table, "cardinality": cardinality, "paired_column": forward_id }
    })
}

pub fn add_column(sync_root: &Path, conn: &mut Connection, table_id: &str, key: &str, label: Option<&str>, field_type: Option<&str>, config: Option<&Value>, opts: &Value) -> Result<Value, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("column key is required".into());
    }
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let dup: bool = conn
        .query_row("SELECT 1 FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id, key], |_| Ok(true))
        .unwrap_or(false);
    if dup {
        return Err(format!("column '{key}' already exists in table {table_id}"));
    }
    let ftype = field_type.unwrap_or("scalar");
    let allow_stale = opts.get("_allow_stale_relation").and_then(|v| v.as_bool()).unwrap_or(false);
    if let Some(c) = config {
        validate_date_config(c)?;
        validate_rollup_config(c, table_id, conn)?;
        if allow_stale {
            // Internal: duplicating a column whose relation target database
            // was deleted keeps the copy valid (stale target is inert).
            validate_relation_config(c, table_id, Some("__duplicate__"), conn)?;
        } else {
            validate_relation_config(c, table_id, None, conn)?;
        }
    }
    let id = format!("COL-{}", rand_hex(6));
    let create_reverse = opts.get("create_reverse_column").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut fwd_config = config.cloned();
    let mut reverse: Option<(String, String, String, String, Value)> = None; // (col_id, table_id, key, label, config)
    if create_reverse {
        let target = config
            .and_then(|c| c.pointer("/relation/target_table"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or("create_reverse_column requires config.relation.target_table")?;
        if !table_exists_id(conn, target) {
            return Err(format!("relation target_table {target} not found"));
        }
        if ftype != "edge_ref" {
            return Err("create_reverse_column requires an edge_ref column".into());
        }
        ensure_table_unlocked(conn, target)?;
        let source_name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        let rev_label = opts
            .get("reverse_label")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or(&source_name)
            .to_string();
        let mut existing = table_column_keys(conn, target);
        // A self-relation adds the reverse column to the same table, so the
        // forward key (about to be written) must count for collision suffixing.
        if target == table_id && !existing.iter().any(|k| k == key) {
            existing.push(key.to_string());
        }
        let rev_key = opts
            .get("reverse_key")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|k| column_key_for(k, &existing))
            .unwrap_or_else(|| column_key_for(&rev_label, &existing));
        let rev_card = opts
            .get("reverse_cardinality")
            .and_then(|v| v.as_str())
            .filter(|c| *c == "one" || *c == "many")
            .unwrap_or("many")
            .to_string();
        let rev_id = format!("COL-{}", rand_hex(6));
        let rev_cfg = reverse_relation_config(table_id, &rev_card, &id);
        // Forward config now carries the pair pointer.
        let mut fc = fwd_config.take().unwrap_or_else(|| json!({}));
        if let Some(o) = fc.as_object_mut() {
            o.entry("prop_type".to_string()).or_insert(json!("relation"));
            let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
            if let Some(ro) = rel.as_object_mut() {
                ro.insert("paired_column".into(), json!(rev_id));
            }
        }
        fwd_config = Some(fc);
        reverse = Some((rev_id, target.to_string(), rev_key, rev_label, rev_cfg));
    }

    let mut ops: Vec<Value> = Vec::new();
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    if let Some(l) = label.filter(|l| !l.is_empty()) {
        fields.insert("label".into(), json!(l));
    }
    fields.insert("field_type".into(), json!(ftype));
    if let Some(c) = &fwd_config {
        fields.insert("config".into(), c.clone());
    }
    ops.push(local_op_node(sync_root, &id, "column", "upsert", Value::Object(fields)));
    let reverse_out = if let Some((rev_id, rev_table, rev_key, rev_label, rev_cfg)) = reverse {
        let mut rf = serde_json::Map::new();
        rf.insert("table_id".into(), json!(rev_table));
        rf.insert("key".into(), json!(rev_key));
        rf.insert("label".into(), json!(rev_label));
        rf.insert("field_type".into(), json!("edge_ref"));
        rf.insert("config".into(), rev_cfg);
        ops.push(local_op_node(sync_root, &rev_id, "column", "upsert", Value::Object(rf)));
        Some((rev_id, rev_table, rev_key))
    } else {
        None
    };
    write_and_ingest(sync_root, conn, ops)?;
    let reverse_json = match reverse_out {
        Some((rid, rt, rk)) => json!({"id": rid, "table_id": rt, "key": rk}),
        None => Value::Null,
    };
    Ok(json!({"id": id, "table_id": table_id, "key": key, "reverse": reverse_json}))
}

pub fn update_column(sync_root: &Path, conn: &mut Connection, column_id: &str, label: Option<&str>, field_type: Option<&str>, config: Option<&Value>, opts: &Value) -> Result<Value, String> {
    let Some((table_id, key, old_label, old_type, old_config, sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let new_type = field_type.unwrap_or(&old_type);
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    if let Some(so) = sort_order { fields.insert("sort_order".into(), json!(so)); }
    let new_label = label.map(|s| s.to_string()).unwrap_or(old_label);
    fields.insert("label".into(), json!(new_label));
    fields.insert("field_type".into(), json!(new_type));
    let mut ops: Vec<Value> = Vec::new();
    let old_cfg_val: Value = old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()).unwrap_or(Value::Null);
    let old_pair = old_cfg_val.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string());

    let mut new_cfg_val: Option<Value> = None;
    if let Some(c) = config {
        if c.is_null() {
            fields.insert("config".into(), Value::Null);
        } else {
            // Type changed away from edge_ref: the relation block is dropped
            // (and the old partner unlinked below) so no stale pair survives.
            let mut cfg = c.clone();
            if new_type != "edge_ref" {
                if let Some(o) = cfg.as_object_mut() {
                    o.remove("relation");
                    if o.get("prop_type").and_then(|v| v.as_str()) == Some("relation") {
                        o.remove("prop_type");
                    }
                }
            }
            validate_date_config(&cfg)?;
            validate_relation_config(&cfg, &table_id, Some(column_id), conn)?;
            validate_rollup_config(&cfg, &table_id, conn)?;
            fields.insert("config".into(), cfg.clone());
            new_cfg_val = Some(cfg);
        }
    } else if let Some(oc) = old_config.clone() {
        if let Ok(v) = serde_json::from_str::<Value>(&oc) {
            fields.insert("config".into(), v.clone());
            new_cfg_val = Some(v);
        }
    }

    // Changing the target table while the old pairing is still in place is
    // rejected: the partner's back-pointer would point at a stale target.
    let old_target = old_cfg_val.pointer("/relation/target_table").and_then(|v| v.as_str()).unwrap_or("");
    let new_target = new_cfg_val
        .as_ref()
        .and_then(|c| c.pointer("/relation/target_table"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let new_pair = new_cfg_val
        .as_ref()
        .and_then(|c| c.pointer("/relation/paired_column"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    if let Some(op) = &old_pair {
        // Only a live partner can be re-targeted against; when the partner
        // (or its table) was deleted the old pair is already inert.
        let partner_alive = column_row(conn, op).is_some();
        if partner_alive && new_pair.as_deref() == Some(op.as_str()) && old_target != new_target {
            return Err("unpair the relation before changing its target database".into());
        }
    }
    if let Some(op) = &old_pair {
        if new_pair.as_deref() != Some(op.as_str()) {
            if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, op) {
                ensure_table_unlocked(conn, &p_table)?;
                let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
                if let Some(o) = pcfg.as_object_mut() {
                    if let Some(rel) = o.get_mut("relation").and_then(|r| r.as_object_mut()) {
                        rel.remove("paired_column");
                    }
                }
                let mut pf = serde_json::Map::new();
                pf.insert("table_id".into(), json!(p_table));
                pf.insert("key".into(), json!(p_key));
                pf.insert("label".into(), json!(p_label));
                pf.insert("field_type".into(), json!(p_type));
                if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
                pf.insert("config".into(), pcfg);
                ops.push(local_op_node(sync_root, op, "column", "upsert", Value::Object(pf)));
            }
        }
    }

    // Pair: when the new config names a partner, that partner gets its own
    // pair pointer + target back to this column's table.
    if let Some(pair) = &new_pair {
        if old_pair.as_deref() != Some(pair.as_str()) {
            if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, pair) {
                ensure_table_unlocked(conn, &p_table)?;
                let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
                if let Some(o) = pcfg.as_object_mut() {
                    o.entry("prop_type".to_string()).or_insert(json!("relation"));
                    let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
                    if let Some(ro) = rel.as_object_mut() {
                        ro.insert("paired_column".into(), json!(column_id));
                        ro.insert("target_table".into(), json!(table_id));
                        if !ro.contains_key("cardinality") {
                            ro.insert("cardinality".into(), json!("many"));
                        }
                    }
                }
                let mut pf = serde_json::Map::new();
                pf.insert("table_id".into(), json!(p_table));
                pf.insert("key".into(), json!(p_key));
                pf.insert("label".into(), json!(p_label));
                pf.insert("field_type".into(), json!(p_type));
                if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
                pf.insert("config".into(), pcfg);
                ops.push(local_op_node(sync_root, pair, "column", "upsert", Value::Object(pf)));
            }
        }
    }

    // Create a reverse column on an existing relation column (optionally
    // picking the target table from `config.relation.target_table`).
    let create_reverse = opts.get("create_reverse_column").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut reverse_json = Value::Null;
    if create_reverse && new_pair.is_none() && new_type == "edge_ref" {
        let cfg_ref = new_cfg_val.as_ref().ok_or("create_reverse_column requires a relation config")?;
        let target = cfg_ref
            .pointer("/relation/target_table")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .ok_or("create_reverse_column requires config.relation.target_table")?;
        if !table_exists_id(conn, target) {
            return Err(format!("relation target_table {target} not found"));
        }
        ensure_table_unlocked(conn, target)?;
        let source_name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        let rev_label = opts
            .get("reverse_label")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or(&source_name)
            .to_string();
        let mut existing = table_column_keys(conn, target);
        if target == table_id && !existing.iter().any(|k| k == &key) {
            existing.push(key.clone());
        }
        let rev_key = opts
            .get("reverse_key")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|k| column_key_for(k, &existing))
            .unwrap_or_else(|| column_key_for(&rev_label, &existing));
        let rev_card = opts
            .get("reverse_cardinality")
            .and_then(|v| v.as_str())
            .filter(|c| *c == "one" || *c == "many")
            .unwrap_or("many")
            .to_string();
        let rev_id = format!("COL-{}", rand_hex(6));
        let rev_cfg = reverse_relation_config(&table_id, &rev_card, column_id);
        // Forward config gets the pair pointer before it is written.
        let mut fc = cfg_ref.clone();
        if let Some(o) = fc.as_object_mut() {
            o.entry("prop_type".to_string()).or_insert(json!("relation"));
            let rel = o.entry("relation".to_string()).or_insert_with(|| json!({}));
            if let Some(ro) = rel.as_object_mut() {
                ro.insert("paired_column".into(), json!(rev_id));
            }
        }
        fields.insert("config".into(), fc);
        let mut rf = serde_json::Map::new();
        rf.insert("table_id".into(), json!(target));
        rf.insert("key".into(), json!(rev_key));
        rf.insert("label".into(), json!(rev_label));
        rf.insert("field_type".into(), json!("edge_ref"));
        rf.insert("config".into(), rev_cfg);
        ops.push(local_op_node(sync_root, &rev_id, "column", "upsert", Value::Object(rf)));
        reverse_json = json!({"id": rev_id, "table_id": target, "key": rev_key});
    }

    // Refresh row ref titles for rows of this table in case the label changed
    // nothing about keys; rollup recompute happens on ingest.
    let this_op = local_op_node(sync_root, column_id, "column", "upsert", Value::Object(fields));
    ops.insert(0, this_op);
    write_and_ingest(sync_root, conn, ops)?;
    Ok(json!({"id": column_id, "reverse": reverse_json}))
}

pub fn delete_column(sync_root: &Path, conn: &mut Connection, column_id: &str) -> Result<Value, String> {
    let Some((_table_id, _key, _label, _ftype, old_config, _)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    if let Some(tid) = table_of_column(conn, column_id) {
        ensure_table_unlocked(conn, &tid)?;
    }
    let mut ops: Vec<Value> = Vec::new();
    // A paired relation column unlinks its partner in the same segment (the
    // partner keeps its target_table; only the back-pointer goes).
    let old_cfg_val: Value = old_config.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or(Value::Null);
    if let Some(pair) = old_cfg_val.pointer("/relation/paired_column").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
        if let Some((p_table, p_key, p_label, p_type, p_cfg, p_sort)) = column_row(conn, pair) {
            ensure_table_unlocked(conn, &p_table)?;
            let mut pcfg: Value = p_cfg.as_deref().and_then(|c| serde_json::from_str(c).ok()).unwrap_or_else(|| json!({}));
            if let Some(o) = pcfg.as_object_mut() {
                if let Some(rel) = o.get_mut("relation").and_then(|r| r.as_object_mut()) {
                    rel.remove("paired_column");
                }
            }
            let mut pf = serde_json::Map::new();
            pf.insert("table_id".into(), json!(p_table));
            pf.insert("key".into(), json!(p_key));
            pf.insert("label".into(), json!(p_label));
            pf.insert("field_type".into(), json!(p_type));
            if let Some(so) = p_sort { pf.insert("sort_order".into(), json!(so)); }
            pf.insert("config".into(), pcfg);
            ops.push(local_op_node(sync_root, pair, "column", "upsert", Value::Object(pf)));
        }
    }
    ops.insert(0, local_op_node(sync_root, column_id, "column", "del", json!({})));
    write_and_ingest(sync_root, conn, ops)?;
    Ok(json!({"id": column_id, "deleted": true}))
}

pub fn add_row(sync_root: &Path, conn: &mut Connection, table_id: &str, fields: Option<&Value>) -> Result<Value, String> {
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let id = format!("ROW-{}", rand_hex(6));
    // ADR-0010: every row references a page (hidden from the sidebar tree).
    let page_id = create_row_page(sync_root, table_id, &id)?;
    let mut f = fields.and_then(|v| v.as_object()).cloned().unwrap_or_default();
    f.insert("table_id".into(), json!(table_id));
    f.insert("page".into(), json!(page_id));
    // Row titles are required: default the title column to "Untitled" (the
    // page title) when the caller did not provide a non-empty one.
    if let Some(tkey) = title_column_key(conn, table_id) {
        let provided = f.get(&tkey).and_then(|v| v.as_str()).map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !provided {
            f.insert(tkey, json!("Untitled"));
        }
    }
    // Date columns with a default (static or dynamic relative to today) fill
    // new rows unless an explicit value was provided.
    for (key, dv) in table_date_defaults(conn, table_id) {
        if !f.contains_key(&key) {
            f.insert(key, json!(dv));
        }
    }
    let title_at_creation: Option<String> = title_column_key(conn, table_id)
        .and_then(|tkey| f.get(&tkey).and_then(|v| v.as_str()).map(|s| s.to_string()))
        .filter(|t| !t.trim().is_empty());
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, &id, "row", "upsert", Value::Object(f))])?;
    // The row page's title mirrors the title column (including a title given
    // at creation time).
    if let Some(t) = title_at_creation {
        let _ = write_row_page_title(sync_root, conn, &page_id, &t);
    }
    // Index the new row page so it is immediately searchable/openable.
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(json!({"id": id, "table_id": table_id, "page": page_id}))
}

/// Create the page backing a database row (frontmatter: parent = table id,
/// row = row id). The page id is a regular DOC id; the sidebar hides pages
/// whose parent is a table.
pub fn create_row_page(sync_root: &Path, table_id: &str, row_id: &str) -> Result<String, String> {
    let title = conn_table_name(sync_root, table_id).unwrap_or_else(|| "Untitled".into());
    let _ = title;
    let created = create_page_inner(sync_root, "Untitled", &json!({"row": row_id}), Some(table_id), false)?;
    Ok(created.id)
}

fn conn_table_name(_sync_root: &Path, _table_id: &str) -> Option<String> { None }

/// The page that backs a row, if any (row field `page`). Reads the scalar
/// directly from the read model; also recognises legacy pages whose
/// frontmatter has `parent: <table>` + `row: <row>`.
pub fn row_page_id(conn: &Connection, row_id: &str) -> Option<String> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = 'page' AND overlay = '' AND deleted = 0",
            rusqlite::params![row_id],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    raw.and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v.as_str().map(|s| s.to_string()))
}

/// Clear the `page` link on a row (used when its page is deleted).
pub fn clear_row_page(sync_root: &Path, conn: &mut Connection, row_id: &str) -> Result<(), String> {
    let node = crate::node::node_id(sync_root)?;
    let hlc = hlc_now();
    let op = json!({
        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
        "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": ["page"],
    });
    write_and_ingest(sync_root, conn, vec![op])?;
    Ok(())
}

/// The table + row that a page belongs to: frontmatter `row` + `parent`
/// (parent must be a live table).
pub fn page_row_link(conn: &Connection, fm: &serde_json::Map<String, Value>) -> Option<(String, String)> {
    let row_id = fm.get("row").and_then(|v| v.as_str())?.to_string();
    let table_id = fm.get("parent").and_then(|v| v.as_str())?.to_string();
    let live: bool = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get::<_, String>(0))
        .map(|t| t == table_id)
        .unwrap_or(false);
    if !live { return None; }
    Some((table_id, row_id))
}

/// Typed property entries for a row page: the database's columns in order,
/// with the row's current cell values. Property names are column keys; labels
/// are the column labels. Mapping of field types to property types:
/// scalar → inferred from the value (number → number, bool → checkbox, text),
/// set/edge_ref/ordered_list → multi_select, rollup → inferred from value.
pub fn row_properties(conn: &Connection, table_id: &str, row_id: &str) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let cols: Vec<(String, String, String, String, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut out: Vec<Value> = Vec::new();
    for (col_id, key, label, ftype, cfg_json) in cols {
        let cfg_val: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        // A column's Notion-style property type comes from `config.prop_type`
        // when present (set by "Add column"); otherwise it is inferred.
        let cfg_ptype: Option<String> = cfg_val
            .as_ref()
            .and_then(|v| v.get("prop_type").and_then(|x| x.as_str()).map(|s| s.to_string()))
            .filter(|s| COLUMN_PROPERTY_TYPES.contains(&s.as_str()));
        // Column visibility (`config.show`): always | empty | hidden.
        let show: String = cfg_val
            .as_ref()
            .and_then(|v| v.get("show").and_then(|x| x.as_str()))
            .filter(|s| ["always", "empty", "hidden"].contains(s))
            .unwrap_or("always")
            .to_string();
        // Scalar value?
        let scalar: Option<(Option<String>, i64)> = conn
            .query_row(
                "SELECT value_json, deleted FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = ''",
                rusqlite::params![row_id, key],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .ok();
        let mut value: Value = Value::Null;
        let mut has_scalar = false;
        if let Some((v, deleted)) = scalar {
            if deleted == 0 {
                if let Some(t) = v {
                    value = serde_json::from_str(&t).unwrap_or(Value::Null);
                }
                has_scalar = true;
            }
        }
        if !has_scalar {
            let mut sset = conn
                .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
                .map_err(|e| e.to_string())?;
            let vals: Vec<String> = sset
                .query_map(rusqlite::params![row_id, key], |r| r.get(0))
                .map_err(|e| e.to_string())?
                .filter_map(|r| r.ok())
                .collect();
            if !vals.is_empty() {
                value = json!(vals);
            } else if ftype == "rollup" {
                if let Ok(Some(vj)) = conn.query_row(
                    "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get::<_, Option<String>>(0),
                ) {
                    value = serde_json::from_str(&vj).unwrap_or(Value::Null);
                }
            }
        }
        // A relation column (`edge_ref` + `prop_type: "relation"`, or an
        // `edge_ref` with a `relation` config block) is exposed as type
        // "relation" with its raw member ids in `value` and resolved display
        // titles in `titles` (raw id fallback for dangling targets).
        let is_relation = ftype == "edge_ref"
            && (cfg_ptype.as_deref() == Some("relation")
                || cfg_val.as_ref().map(|c| c.get("relation").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false));
        // A rollup column (field_type rollup or a config.rollup block on a
        // legacy scalar column) is exposed as type "rollup" with the computed
        // value from the read model.
        let is_rollup = ftype == "rollup"
            || cfg_val.as_ref().map(|c| c.get("rollup").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false);
        let ptype: &str = if is_rollup {
            "rollup"
        } else if is_relation {
            "relation"
        } else {
            match &cfg_ptype {
                Some(p) => p.as_str(),
                None => match ftype.as_str() {
                    "set" | "edge_ref" | "ordered_list" => "multi_select",
                    _ => match &value {
                        Value::Number(_) => "number",
                        Value::Bool(_) => "checkbox",
                        Value::Array(_) => "multi_select",
                        _ => "text",
                    },
                },
            }
        };
        let v = if ptype == "rollup" {
            // The computed value only lives in the read model.
            let computed: Option<String> = conn
                .query_row(
                    "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get(0),
                )
                .ok()
                .flatten();
            computed.and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
        } else if value.is_null() {
            match ptype {
                "multi_select" | "person" | "files" | "relation" => json!([]),
                "number" => Value::Null,
                "checkbox" => json!(false),
                _ => json!(""),
            }
        } else {
            value
        };
        let mut entry = json!({
            "id": col_id, "name": key, "label": label, "type": ptype, "value": v,
            "field_type": ftype, "config": cfg_val.unwrap_or(Value::Null), "show": show,
        });
        if ptype == "relation" {
            let titles: Vec<String> = entry["value"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .map(|x| {
                            let id = x.as_str().unwrap_or("");
                            crate::db::resolve_ref_title(conn, id, "").unwrap_or_else(|| id.to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            entry["titles"] = json!(titles);
        }
        out.push(entry);
    }
    Ok(out)
}

/// Property types a database column can declare via `config.prop_type`
/// (the Notion-style "Add column" types).
pub const COLUMN_PROPERTY_TYPES: [&str; 16] = [
    "text", "number", "select", "multi_select", "status", "date", "person", "files", "checkbox",
    "url", "email", "phone", "long_text", "relation", "place", "rollup",
];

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
    let exists: bool = conn
        .query_row("SELECT 1 FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |_| Ok(true))
        .unwrap_or(false);
    if !exists {
        return Err(format!("row {row_id} not found"));
    }
    let page_id = row_page_id(conn, row_id);
    if let Some(tid) = table_of_row(conn, row_id) {
        ensure_table_unlocked(conn, &tid)?;
    }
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
    let row: Option<(String, String)> = conn
        .query_row("SELECT table_id, overlay FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok();
    let Some((table_id, _overlay)) = row else {
        return Err(format!("row {row_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let Some(ftype) = field_type_of(conn, &table_id, key) else {
        return Err(format!("column '{key}' not found in table {table_id}"));
    };
    // The title column is required: null / empty / whitespace-only is rejected.
    if title_column_key(conn, &table_id).as_deref() == Some(key) {
        let ok = value.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !ok {
            return Err("the title cannot be empty".into());
        }
    }
    ensure_row_page(sync_root, conn, &table_id, row_id)?;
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
            let rel = if ftype == "edge_ref" { relation_block_of(conn, &table_id, key) } else { None };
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
                let it = stmt.query_map(rusqlite::params![row_id, key], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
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
                    "field": key, "element": m,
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
                    "field": key, "element": m,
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
                    "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": [key],
                })
            } else {
                let mut f = serde_json::Map::new();
                f.insert(key.to_string(), value.clone());
                let mut fh = serde_json::Map::new();
                fh.insert(key.to_string(), json!(hlc));
                json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "upsert",
                    "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                })
            };
            write_and_ingest(sync_root, conn, vec![op])?;
            // ADR-0010: the row page's title mirrors the title/name column.
            if (key == "title" || key == "name") && !value.is_null() {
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
fn write_row_page_title(sync_root: &Path, conn: &mut Connection, page_id: &str, title: &str) -> Result<bool, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, path, mut fm, body)) = find_page_file(&docs_dir, page_id) else { return Ok(false) };
    if fm.get("title").and_then(|v| v.as_str()) == Some(title) {
        return Ok(false);
    }
    fm.remove("id");
    fm.insert("title".into(), Value::String(title.to_string()));
    let content = format!("{}{}", crate::frontmatter::emit(page_id, &fm, DEFAULT_FM_ORDER), body);
    fs::write(&path, content).map_err(|e| e.to_string())?;
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(true)
}

/// If the page is a row page and its title changed, write the row's title
/// column cell (used after `save_page`). Returns the title column key when a
/// cell was written.
pub fn sync_row_title_from_page(sync_root: &Path, conn: &mut Connection, props: &serde_json::Map<String, Value>, title: &str) -> Result<Option<String>, String> {
    let Some((table_id, row_id)) = page_row_link(conn, props) else { return Ok(None) };
    let key: Option<String> = conn
        .query_row(
            "SELECT key FROM columns WHERE table_id = ?1 AND key IN ('title','name') AND deleted = 0 AND overlay = '' ORDER BY CASE key WHEN 'title' THEN 0 ELSE 1 END, rowid LIMIT 1",
            rusqlite::params![table_id],
            |r| r.get(0),
        )
        .ok();
    let Some(key) = key else { return Ok(None) };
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

/// Duplicate a column: new key `<key>_copy` (uniquified), label `<label> copy`,
/// same field_type/config (minus visibility), and copy the current cells' values.
pub fn duplicate_column(sync_root: &Path, conn: &mut Connection, column_id: &str) -> Result<Value, String> {
    let Some((table_id, key, old_label, field_type, old_config, _sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_unlocked(conn, &table_id)?;
    let existing: Vec<String> = conn
        .prepare("SELECT key FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    let mut new_key = format!("{key}_copy");
    let mut i = 2;
    while existing.iter().any(|k| k == &new_key) {
        new_key = format!("{key}_copy_{i}");
        i += 1;
    }
    let label = if old_label.is_empty() { format!("{key} copy") } else { format!("{old_label} copy") };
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
    // Copy cell values (scalar + set) from the source column for every row.
    let row_ids: Vec<String> = conn
        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for rid in row_ids {
        let scalar: Option<Value> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
                rusqlite::params![rid, key],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok());
        if let Some(v) = scalar {
            if !v.is_null() {
                let _ = set_cell(sync_root, conn, &rid, &new_key, &v);
            }
            continue;
        }
        let vals: Vec<Value> = conn
            .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
            .and_then(|mut st| {
                let it = st.query_map(rusqlite::params![rid, key], |r| r.get::<_, String>(0))?;
                Ok(it.filter_map(|r| r.ok()).map(Value::String).collect())
            })
            .unwrap_or_default();
        if !vals.is_empty() {
            let _ = set_cell(sync_root, conn, &rid, &new_key, &Value::Array(vals));
        }
    }
    Ok(json!({"id": created["id"].clone(), "key": new_key, "label": label, "columnId": created["id"]}))
}

/// Row ids of a table in custom row order: rows with a numeric `position`
/// row-field first (ascending), then rows without a position in insertion
/// order (rowid).
pub fn ordered_row_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    let mut stmt = match conn.prepare("SELECT id, rowid FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY rowid") {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let base: Vec<(String, i64)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
        .map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();
    let mut with_pos: Vec<(f64, i64, String)> = Vec::new();
    let mut no_pos: Vec<(i64, String)> = Vec::new();
    for (id, rid) in base {
        let pos: Option<f64> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = 'position' AND overlay = '' AND deleted = 0",
                rusqlite::params![id],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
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
    let table_id: Option<String> = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get(0))
        .ok();
    let Some(table_id) = table_id else {
        return Err(format!("row {row_id} not found"));
    };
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

// ---- Column option lists (Notion-style select / multi-select options) ------
// Options live on the column's config: `config.options = [{name, color}]`
// (array order = display order). Colors come from OPTION_COLORS.

pub const OPTION_COLORS: [&str; 9] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

fn option_color_for(name: &str) -> &'static str {
    let mut h: u32 = 0;
    for b in name.bytes() {
        h = h.wrapping_mul(31).wrapping_add(b as u32);
    }
    OPTION_COLORS[(h as usize) % OPTION_COLORS.len()]
}

fn column_config(conn: &Connection, table_id: &str, key: &str) -> Value {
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

fn column_options_of(cfg: &Value) -> Vec<Value> {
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

fn write_column_options(sync_root: &Path, conn: &mut Connection, column_id: &str, table_id: &str, key: &str, old_cfg: &Value, options: &[Value], sort_order: Option<i64>) -> Result<(), String> {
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

fn current_cell_members(conn: &Connection, row_id: &str, key: &str) -> Vec<String> {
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

fn current_scalar_value(conn: &Connection, row_id: &str, key: &str) -> Option<Value> {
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

fn table_row_ids(conn: &Connection, table_id: &str) -> Vec<String> {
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
    let color = color.unwrap_or_else(|| option_color_for(name));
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
                set_cell(sync_root, conn, &rid, &key, &json!(next))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(from) {
            set_cell(sync_root, conn, &rid, &key, &json!(to))?;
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
                set_cell(sync_root, conn, &rid, &key, &json!(next))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(name) {
            set_cell(sync_root, conn, &rid, &key, &Value::Null)?;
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
    ensure_table_unlocked(conn, table_id)?;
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

fn valid_date_only(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b[..4].iter().all(|c| c.is_ascii_digit()) && b[5..7].iter().all(|c| c.is_ascii_digit()) && b[8..].iter().all(|c| c.is_ascii_digit())
}
fn valid_datetime(s: &str) -> bool {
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
fn table_date_defaults(conn: &Connection, table_id: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let Ok(mut stmt) = conn.prepare("SELECT key, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid") else { return out };
    let Ok(rows) = stmt.query_map(rusqlite::params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) else { return out };
    for (key, cfg) in rows.flatten() {
        let Some(cfgv) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) else { continue };
        if cfgv.get("prop_type").and_then(|v| v.as_str()) != Some("date") { continue; }
        if let Some(v) = resolve_date_default(&cfgv) { out.push((key, v)); }
    }
    out
}

