//! SQLite materializer. The index is a disposable read model rebuilt from
//! `log/` segments + `docs/*.md`; this module owns the schema and ingest.
//!
//! Overlays: every table carries an `overlay` column (composite primary key
//! `(id, overlay)`) so branching can be added without a migration. Only the
//! default `overlay = ''` is active today — reads filter `overlay = ''` and
//! the protocol rejects non-empty overlays on writes. Threading an overlay
//! through reads is deferred until overlays are actually built.
use rusqlite::{params, Connection};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

pub const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS applied_segments (
  segment_id TEXT PRIMARY KEY,
  origin_node TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  op_count INTEGER NOT NULL DEFAULT 0,
  applied_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS applied_segment_files (
  path TEXT PRIMARY KEY,
  segment_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quarantine (
  path TEXT PRIMARY KEY,
  segment_id TEXT,
  reason TEXT NOT NULL,
  first_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entity_state (
  entity_id TEXT NOT NULL,
  overlay TEXT NOT NULL DEFAULT '',
  entity_type TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  last_hlc TEXT NOT NULL,
  last_node TEXT NOT NULL,
  PRIMARY KEY (entity_id, overlay)
);
CREATE TABLE IF NOT EXISTS tables (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', name TEXT, description TEXT,
  icon TEXT, icon_image TEXT, icon_color TEXT, favorite INTEGER NOT NULL DEFAULT 0, parent_id TEXT, sort_order INTEGER, cover TEXT, cover_pos INTEGER, locked INTEGER NOT NULL DEFAULT 0, private INTEGER NOT NULL DEFAULT 0, density TEXT, font TEXT, toc INTEGER NOT NULL DEFAULT 1, max_width INTEGER, row_limit INTEGER, view_tabs_position TEXT, view_tabs_visibility TEXT, hide_all_rows INTEGER NOT NULL DEFAULT 0, show_view_counts INTEGER NOT NULL DEFAULT 1, layout TEXT, list_items_json TEXT, view_order_json TEXT, section TEXT, board_json TEXT, open_mode TEXT, calendar_json TEXT, dashboard_json TEXT, timeline_json TEXT, row_formatting_json TEXT, page_layout_json TEXT, summaries_json TEXT, source_table_id TEXT,
  deleted INTEGER NOT NULL DEFAULT 0, active_view_id TEXT, PRIMARY KEY (id, overlay)
);
CREATE TABLE IF NOT EXISTS columns (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', table_id TEXT NOT NULL, key TEXT NOT NULL,
  label TEXT, field_type TEXT NOT NULL, config_json TEXT, sort_order INTEGER, deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, overlay)
);
CREATE TABLE IF NOT EXISTS rows (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', table_id TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, overlay)
);
CREATE TABLE IF NOT EXISTS edges (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', from_id TEXT NOT NULL, to_id TEXT NOT NULL,
  relation TEXT NOT NULL, meta_json TEXT, deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, overlay)
);
CREATE INDEX IF NOT EXISTS idx_edges_from ON edges (from_id, relation, overlay);
CREATE INDEX IF NOT EXISTS idx_edges_to ON edges (to_id, relation, overlay);
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', filename TEXT NOT NULL,
  relative_path TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, overlay)
);
CREATE TABLE IF NOT EXISTS views (
  id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, layout TEXT NOT NULL,
  query_json TEXT NOT NULL, visible_columns_json TEXT, active_overlays_json TEXT,
  table_id TEXT, icon TEXT, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, overlay)
);
CREATE TABLE IF NOT EXISTS row_field_scalar (
  row_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', field_key TEXT NOT NULL,
  value_json TEXT, hlc TEXT NOT NULL, node_id TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (row_id, overlay, field_key)
);
CREATE TABLE IF NOT EXISTS row_field_set (
  row_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', field_key TEXT NOT NULL, value TEXT NOT NULL,
  add_hlc TEXT NOT NULL, add_node TEXT NOT NULL, tomb_hlc TEXT, tomb_node TEXT,
  PRIMARY KEY (row_id, overlay, field_key, value)
);
CREATE INDEX IF NOT EXISTS idx_rfset_live ON row_field_set (field_key, value, overlay) WHERE tomb_hlc IS NULL;
CREATE TABLE IF NOT EXISTS row_field_list (
  row_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', field_key TEXT NOT NULL, item_id TEXT NOT NULL,
  pos TEXT NOT NULL, hlc TEXT NOT NULL, node_id TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (row_id, overlay, field_key, item_id)
);
CREATE INDEX IF NOT EXISTS idx_rflist_order ON row_field_list (row_id, overlay, field_key, pos) WHERE deleted = 0;
CREATE TABLE IF NOT EXISTS doc_ref (
  id TEXT NOT NULL, path TEXT NOT NULL, title TEXT, summary TEXT, tags_json TEXT,
  frontmatter_json TEXT, mtime TEXT NOT NULL, is_conflict INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 0, updated_at TEXT, properties_json TEXT, content_hash TEXT,
  PRIMARY KEY (id, path)
);
CREATE INDEX IF NOT EXISTS idx_docref_active ON doc_ref (id, active);
CREATE TABLE IF NOT EXISTS refs (
  entity_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '',
  entity_type TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('page','row')),
  table_id TEXT, title TEXT,
  active INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0,
  last_hlc TEXT NOT NULL DEFAULT '', last_node TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (entity_id, overlay)
);
CREATE INDEX IF NOT EXISTS idx_refs_active ON refs (kind, active);
CREATE TABLE IF NOT EXISTS page_links (
  from_id TEXT NOT NULL, to_id TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE TABLE IF NOT EXISTS local_meta (
  key TEXT PRIMARY KEY, value TEXT
);
CREATE TABLE IF NOT EXISTS search_docs (
  kind TEXT NOT NULL, entity_id TEXT NOT NULL, title TEXT, body TEXT,
  icon TEXT, icon_image TEXT, icon_color TEXT, path TEXT,
  parent_id TEXT, parent_title TEXT,
  PRIMARY KEY (kind, entity_id)
);
CREATE TABLE IF NOT EXISTS search_dirty_docs (
  kind TEXT NOT NULL, entity_id TEXT NOT NULL,
  PRIMARY KEY (kind, entity_id)
);
CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(
  title, body, content='search_docs', content_rowid='rowid', tokenize='trigram'
);
CREATE TRIGGER IF NOT EXISTS search_docs_ai AFTER INSERT ON search_docs BEGIN
  INSERT INTO search_fts(rowid, title, body) VALUES (new.rowid, new.title, new.body);
END;
CREATE TRIGGER IF NOT EXISTS search_docs_ad AFTER DELETE ON search_docs BEGIN
  INSERT INTO search_fts(search_fts, rowid, title, body) VALUES ('delete', old.rowid, old.title, old.body);
END;
CREATE TRIGGER IF NOT EXISTS search_docs_au AFTER UPDATE ON search_docs BEGIN
  INSERT INTO search_fts(search_fts, rowid, title, body) VALUES ('delete', old.rowid, old.title, old.body);
  INSERT INTO search_fts(rowid, title, body) VALUES (new.rowid, new.title, new.body);
END;
CREATE INDEX IF NOT EXISTS idx_rows_table ON rows (table_id, deleted);
CREATE INDEX IF NOT EXISTS idx_columns_table ON columns (table_id, deleted);
CREATE INDEX IF NOT EXISTS idx_docref_title ON doc_ref (title);
CREATE TABLE IF NOT EXISTS row_field_rollup (
  row_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', field_key TEXT NOT NULL,
  value_json TEXT, computed_at TEXT NOT NULL,
  PRIMARY KEY (row_id, overlay, field_key)
);
CREATE TABLE IF NOT EXISTS row_field_formula (
  row_id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', field_key TEXT NOT NULL,
  value_json TEXT, computed_at TEXT NOT NULL,
  PRIMARY KEY (row_id, overlay, field_key)
);
"#;

/// The table a view's QueryDef targets: `ast.source.table_id`, or "".
fn query_table_id(query_json: &str) -> Option<String> {
    let q: serde_json::Value = serde_json::from_str(query_json).ok()?;
    let tid = q.get("ast")?.get("source")?.get("table_id")?.as_str()?;
    if tid.is_empty() { None } else { Some(tid.to_string()) }
}

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    // Migration: older indexes keyed applied_segments by sha256 and lack
    // op_count; rebuild it keyed by segment_id before SCHEMA runs.
    let legacy_applied: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('applied_segments') WHERE name = 'sha256' AND pk = 1")?
        .exists([])?;
    if legacy_applied {
        conn.execute_batch(
            "ALTER TABLE applied_segments RENAME TO applied_segments_old;
             CREATE TABLE applied_segments (
               segment_id TEXT PRIMARY KEY,
               origin_node TEXT NOT NULL,
               sha256 TEXT NOT NULL,
               op_count INTEGER NOT NULL DEFAULT 0,
               applied_at TEXT NOT NULL
             );
             INSERT OR IGNORE INTO applied_segments (segment_id, origin_node, sha256, op_count, applied_at)
               SELECT segment_id, origin_node, sha256, 0, applied_at FROM applied_segments_old;
             DROP TABLE applied_segments_old;",
        )?;
    }
    conn.execute_batch(SCHEMA)?;
    // Migration: older indexes predate the generic properties map.
    let has_props: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('doc_ref') WHERE name = 'properties_json'")?
        .exists([])?;
    if !has_props {
        conn.execute_batch("ALTER TABLE doc_ref ADD COLUMN properties_json TEXT")?;
    }
    let has_hash: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('doc_ref') WHERE name = 'content_hash'")?
        .exists([])?;
    if !has_hash {
        conn.execute_batch("ALTER TABLE doc_ref ADD COLUMN content_hash TEXT")?;
    }
    // One-time population of the FTS5 companion index for existing caches.
    let fts_ready: bool = conn
        .query_row("SELECT value FROM local_meta WHERE key = 'search_fts_v1'", [], |r| r.get::<_, String>(0))
        .map(|v| v == "1")
        .unwrap_or(false);
    if !fts_ready {
        let _ = conn.execute_batch("INSERT INTO search_fts(search_fts) VALUES('rebuild'); INSERT OR REPLACE INTO local_meta (key, value) VALUES ('search_fts_v1', '1');");
    }
    // Migration: older indexes predate entity icons.
    for col in ["icon", "icon_image", "icon_color", "cover"] {
        let has: bool = conn
            .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = ?1")?
            .exists([col])?;
        if !has {
            conn.execute_batch(&format!("ALTER TABLE tables ADD COLUMN {col} TEXT"))?;
        }
    }
    let has_cover_pos: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'cover_pos'")?
        .exists([])?;
    if !has_cover_pos {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN cover_pos INTEGER")?;
    }
    let has_fav: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'favorite'")?
        .exists([])?;
    if !has_fav {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0")?;
    }
    let has_parent: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'parent_id'")?
        .exists([])?;
    if !has_parent {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN parent_id TEXT")?;
    }
    let has_sort: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'sort_order'")?
        .exists([])?;
    if !has_sort {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN sort_order INTEGER")?;
    }
    let has_locked: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'locked'")?
        .exists([])?;
    if !has_locked {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN locked INTEGER NOT NULL DEFAULT 0")?;
    }
    let has_private: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'private'")?
        .exists([])?;
    if !has_private {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN private INTEGER NOT NULL DEFAULT 0")?;
    }
    // View options (density / font / toc) added later; defaults normal/sans/on.
    for col in ["density", "font"] {
        let has: bool = conn
            .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = ?1")?
            .exists([col])?;
        if !has {
            conn.execute_batch(&format!("ALTER TABLE tables ADD COLUMN {col} TEXT"))?;
        }
    }
    let has_toc: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'toc'")?
        .exists([])?;
    if !has_toc {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN toc INTEGER NOT NULL DEFAULT 1")?;
    }
    let has_max_width: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'max_width'")?
        .exists([])?;
    if !has_max_width {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN max_width INTEGER")?;
    }
    let has_row_limit: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'row_limit'")?
        .exists([])?;
    if !has_row_limit {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN row_limit INTEGER")?;
    }
    for col in ["view_tabs_position", "view_tabs_visibility", "view_order_json"] {
        let has: bool = conn
            .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = ?1")?
            .exists([col])?;
        if !has {
            conn.execute_batch(&format!("ALTER TABLE tables ADD COLUMN {col} TEXT"))?;
        }
    }
    let has_section: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'section'")?
        .exists([])?;
    if !has_section {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN section TEXT")?;
    }
    let has_col_sort: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('columns') WHERE name = 'sort_order'")?
        .exists([])?;
    if !has_col_sort {
        conn.execute_batch("ALTER TABLE columns ADD COLUMN sort_order INTEGER")?;
    }
    let has_active_view: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'active_view_id'")?
        .exists([])?;
    if !has_active_view {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN active_view_id TEXT")?;
    }
    let has_view_table: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('views') WHERE name = 'table_id'")?
        .exists([])?;
    if !has_view_table {
        conn.execute_batch("ALTER TABLE views ADD COLUMN table_id TEXT")?;
    }
    let has_hide_all: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'hide_all_rows'")?
        .exists([])?;
    if !has_hide_all {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN hide_all_rows INTEGER NOT NULL DEFAULT 0")?;
    }
    let has_layout: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'layout'")?
        .exists([])?;
    if !has_layout {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN layout TEXT")?;
    }
    let has_list_items: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'list_items_json'")?
        .exists([])?;
    if !has_list_items {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN list_items_json TEXT")?;
    }
    let has_board_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'board_json'")?
        .exists([])?;
    if !has_board_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN board_json TEXT")?;
    }
    let has_calendar_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'calendar_json'")?
        .exists([])?;
    if !has_calendar_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN calendar_json TEXT")?;
    }
    let has_dashboard_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'dashboard_json'")?
        .exists([])?;
    if !has_dashboard_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN dashboard_json TEXT")?;
    }
    let has_timeline_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'timeline_json'")?
        .exists([])?;
    if !has_timeline_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN timeline_json TEXT")?;
    }
    let has_row_formatting_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'row_formatting_json'")?
        .exists([])?;
    if !has_row_formatting_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN row_formatting_json TEXT")?;
    }
    let has_page_layout_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'page_layout_json'")?
        .exists([])?;
    if !has_page_layout_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN page_layout_json TEXT")?;
    }
    let has_summaries_json: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'summaries_json'")?
        .exists([])?;
    if !has_summaries_json {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN summaries_json TEXT")?;
    }
    let has_show_counts: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'show_view_counts'")?
        .exists([])?;
    if !has_show_counts {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN show_view_counts INTEGER NOT NULL DEFAULT 1")?;
    }
    let has_open_mode: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'open_mode'")?
        .exists([])?;
    if !has_open_mode {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN open_mode TEXT")?;
    }
    let has_source_table_id: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('tables') WHERE name = 'source_table_id'")?
        .exists([])?;
    if !has_source_table_id {
        conn.execute_batch("ALTER TABLE tables ADD COLUMN source_table_id TEXT")?;
    }
    let has_view_icon: bool = conn
        .prepare("SELECT 1 FROM pragma_table_info('views') WHERE name = 'icon'")?
        .exists([])?;
    if !has_view_icon {
        conn.execute_batch("ALTER TABLE views ADD COLUMN icon TEXT")?;
    }
    // Backfill legacy views (written before views carried a table_id) from
    // their query's table source.
    let backfill = conn
        .prepare("SELECT id, overlay, query_json FROM views WHERE table_id IS NULL AND deleted = 0")
        .and_then(|mut st| {
            st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))
                .map(|it| it.filter_map(|r| r.ok()).collect::<Vec<_>>())
        });
    if let Ok(legacy) = backfill {
        for (id, overlay, qj) in legacy {
            if let Some(tid) = query_table_id(&qj) {
                let _ = conn.execute("UPDATE views SET table_id = ?1 WHERE id = ?2 AND overlay = ?3", rusqlite::params![tid, id, overlay]);
            }
        }
    }
    register_functions(&conn)?;
    Ok(conn)
}

/// SQLite user functions for the SQL escape hatch:
/// - `jd(text)` unwraps a JSON-encoded scalar (`"Alpha"` -> `Alpha`, `42` -> `42`, `null` -> NULL)
pub fn register_functions(conn: &Connection) -> rusqlite::Result<()> {
    use rusqlite::functions::FunctionFlags;
    conn.create_scalar_function("jd", 1, FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC, |ctx| {
        let raw: Option<String> = ctx.get(0)?;
        let Some(raw) = raw else { return Ok(rusqlite::types::Value::Null) };
        let v: serde_json::Value = serde_json::from_str(&raw).unwrap_or(serde_json::Value::Null);
        Ok(match v {
            serde_json::Value::Null => rusqlite::types::Value::Null,
            serde_json::Value::String(s) => rusqlite::types::Value::Text(s),
            serde_json::Value::Number(n) => n
                .as_i64()
                .map(rusqlite::types::Value::Integer)
                .or_else(|| n.as_f64().map(rusqlite::types::Value::Real))
                .unwrap_or(rusqlite::types::Value::Null),
            other => rusqlite::types::Value::Text(other.to_string()),
        })
    })?;
    Ok(())
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

pub fn now_utc() -> String {
    // Coarse UTC ISO-8601; fine for index bookkeeping.
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    now_utc_for(secs as i64)
}

/// Format unix seconds as UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`).
pub fn now_utc_for(secs: i64) -> String {
    let (y, mo, d, h, mi, s) = civil_from_unix(secs);
    format!("{y:04}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z")
}

// ---- Local (per-install) volatile page metadata -------------------------
// `updated_at` and `last_edited_by` change on every save, so keeping them in
// synced `docs/*.md` frontmatter creates merge conflicts on almost any
// concurrent edit. They live in `<workspace>/.baseless/page-meta.json`
// instead (never committed/synced); stable `created_at`/`created_by` stay in
// frontmatter. Legacy frontmatter fields and file mtime are read fallbacks.

fn page_meta_path(sync_root: &Path) -> std::path::PathBuf {
    sync_root.join(".baseless").join("page-meta.json")
}

pub fn read_page_meta(sync_root: &Path) -> serde_json::Map<String, serde_json::Value> {
    fs::read_to_string(page_meta_path(sync_root))
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}

fn write_page_meta(sync_root: &Path, map: &serde_json::Map<String, serde_json::Value>) -> Result<(), String> {
    let dir = sync_root.join(".baseless");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("page-meta.json");
    let tmp = path.with_extension(format!("tmp-{}", crate::node::random_hex(4)));
    let text = serde_json::to_string_pretty(&serde_json::Value::Object(map.clone())).map_err(|e| e.to_string())?;
    fs::write(&tmp, format!("{text}\n")).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

pub fn set_page_meta(sync_root: &Path, id: &str, updated_at: &str, last_edited_by: &str) -> Result<(), String> {
    let mut map = read_page_meta(sync_root);
    map.insert(id.to_string(), serde_json::json!({
        "updated_at": updated_at,
        "last_edited_by": last_edited_by,
    }));
    write_page_meta(sync_root, &map)
}

pub fn merge_page_meta(sync_root: &Path, id: &str, updated_at: Option<&str>, last_edited_by: Option<&str>) -> Result<(), String> {
    let mut map = read_page_meta(sync_root);
    let entry = map.entry(id.to_string()).or_insert_with(|| serde_json::json!({}));
    if let Some(obj) = entry.as_object_mut() {
        if let Some(u) = updated_at { obj.insert("updated_at".into(), serde_json::Value::String(u.to_string())); }
        if let Some(e) = last_edited_by { obj.insert("last_edited_by".into(), serde_json::Value::String(e.to_string())); }
    }
    write_page_meta(sync_root, &map)
}

fn file_mtime_iso(path: &Path) -> Option<String> {
    let secs = fs::metadata(path).ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs() as i64;
    Some(now_utc_for(secs))
}

/// Merge derived/local volatile metadata into a page's property map.
pub fn apply_page_meta(sync_root: &Path, id: &str, path: &Path, meta: &serde_json::Map<String, serde_json::Value>, fm: &mut serde_json::Map<String, serde_json::Value>) {
    let _ = sync_root;
    let entry = meta.get(id).and_then(|v| v.as_object());
    let updated = entry
        .and_then(|e| e.get("updated_at"))
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .or_else(|| fm.get("updated_at").and_then(|v| v.as_str()).map(str::to_string))
        .or_else(|| file_mtime_iso(path));
    if let Some(u) = updated {
        fm.insert("updated_at".into(), serde_json::Value::String(u));
    } else {
        fm.remove("updated_at");
    }
    let edited = entry
        .and_then(|e| e.get("last_edited_by"))
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .or_else(|| fm.get("last_edited_by").and_then(|v| v.as_str()).map(str::to_string));
    if let Some(e) = edited {
        fm.insert("last_edited_by".into(), serde_json::Value::String(e));
    } else {
        fm.remove("last_edited_by");
    }
}

pub fn civil_from_unix_pub(secs: i64) -> (i64, i64, i64, i64, i64, i64) { civil_from_unix(secs) }
fn civil_from_unix(secs: i64) -> (i64, i64, i64, i64, i64, i64) {
    let days = secs.div_euclid(86400);
    let rem = secs.rem_euclid(86400);
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    (y, m, d, rem / 3600, (rem % 3600) / 60, rem % 60)
}

pub struct IngestStats {
    pub applied: usize,
    pub skipped: usize,
    pub quarantined: usize,
}

/// Ingest every `*.ndjson` segment under `<sync_root>/log`, verifying each
/// segment's checksum, skipping already-applied ones, quarantining failures.
pub fn ingest_log(conn: &mut Connection, sync_root: &Path) -> rusqlite::Result<IngestStats> {
    let log_dir = sync_root.join("log");
    let mut files: Vec<_> = match fs::read_dir(&log_dir) {
        Ok(rd) => rd
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("ndjson"))
            .collect(),
        Err(_) => Vec::new(),
    };
    files.sort();

    // Filenames remembered as already applied let repeated ingests skip reading
    // every historical segment (large logs/many rows would otherwise re-read
    // the whole log directory on every mutation).
    let applied_files: std::collections::HashSet<String> = conn
        .prepare("SELECT path FROM applied_segment_files")
        .and_then(|mut st| {
            let rows = st.query_map([], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    let mut stats = IngestStats { applied: 0, skipped: 0, quarantined: 0 };
    for path in files {
        let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
        if applied_files.contains(&fname) {
            stats.skipped += 1;
            continue;
        }
        let bytes = match fs::read(&path) {
            Ok(b) => b,
            Err(_) => continue,
        };
        let text = String::from_utf8_lossy(&bytes);
        let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
        if lines.is_empty() {
            quarantine(conn, &path, None, "parse_or_apply_error:empty segment")?;
            stats.quarantined += 1;
            continue;
        }
        let header: serde_json::Value = match serde_json::from_str(lines[0]) {
            Ok(v) => v,
            Err(e) => {
                quarantine(conn, &path, None, &format!("parse_or_apply_error:{e}"))?;
                stats.quarantined += 1;
                continue;
            }
        };
        let segment_id = header.get("segment_id").and_then(|v| v.as_str()).unwrap_or("<unknown>").to_string();
        let origin_node = header.get("origin_node").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let created_at = header.get("created_at").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let body = lines[1..].join("\n");
        let actual = sha256_hex(body.as_bytes());
        let expected = header.get("sha256").and_then(|v| v.as_str()).unwrap_or("");
        if actual != expected {
            quarantine(conn, &path, Some(&segment_id), "checksum_mismatch")?;
            stats.quarantined += 1;
            continue;
        }
        // Dedupe by segment_id: identical sha -> already applied (skip);
        // same segment_id with a different body/sha -> conflicting copy
        // (quarantine, do not apply).
        let existing_sha: Option<String> = conn
            .query_row("SELECT sha256 FROM applied_segments WHERE segment_id = ?1", params![segment_id], |r| r.get(0))
            .ok();
        match existing_sha {
            Some(sha) if sha == actual => {
                let _ = conn.execute(
                    "INSERT OR REPLACE INTO applied_segment_files (path, segment_id) VALUES (?1, ?2)",
                    params![fname, segment_id],
                );
                stats.skipped += 1;
                continue;
            }
            Some(_) => {
                eprintln!("baseless-core: warning: segment_id {segment_id} already applied with a different sha256; quarantining {}", path.display());
                quarantine(conn, &path, Some(&segment_id), "segment_id_conflict:different sha256")?;
                stats.quarantined += 1;
                continue;
            }
            None => {}
        }

        // Parse all ops first so a malformed op quarantines the whole segment.
        let mut ops: Vec<serde_json::Value> = Vec::new();
        let mut parse_err = None;
        for line in &lines[1..] {
            match serde_json::from_str::<serde_json::Value>(line) {
                Ok(v) => ops.push(v),
                Err(e) => {
                    parse_err = Some(e.to_string());
                    break;
                }
            }
        }
        if let Some(e) = parse_err {
            quarantine(conn, &path, Some(&segment_id), &format!("parse_or_apply_error:{e}"))?;
            stats.quarantined += 1;
            continue;
        }

        let tx = conn.transaction()?;
        for op in &ops {
            apply_op(&tx, op)?;
            apply_row_fields(&tx, op)?;
        }
        // Recompute only the rollup/formula tables whose inputs actually
        // changed (column-definition ops still trigger a full pass).
        recompute_dependents_for_ops(&tx, &ops)?;
        tx.execute(
            "INSERT OR REPLACE INTO applied_segments (segment_id, origin_node, sha256, op_count, applied_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![segment_id, origin_node, actual, ops.len() as i64, now_utc()],
        )?;
        tx.execute(
            "INSERT OR REPLACE INTO applied_segment_files (path, segment_id) VALUES (?1, ?2)",
            params![fname, segment_id],
        )?;
        let _ = created_at;
        tx.commit()?;
        stats.applied += 1;
    }
    Ok(stats)
}

fn add_changed_name(set: &mut HashSet<String>, raw: &str) {
    let key = raw.trim().to_lowercase();
    if !key.is_empty() {
        set.insert(key);
    }
}

fn expr_mentions_any(expr: &str, names: &HashSet<String>) -> bool {
    let e = expr.to_lowercase();
    for name in names {
        if name.len() >= 2 {
            if e.contains(name) {
                return true;
            }
        } else if e.split(|c: char| !(c.is_alphanumeric() || c == '_')).any(|t| t == name) {
            return true;
        }
    }
    false
}

fn collect_rollup_specs(conn: &Connection) -> HashMap<String, Vec<(String, String)>> {
    let mut out: HashMap<String, Vec<(String, String)>> = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT table_id, config_json FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (tid, cfg) in rows.flatten() {
                let Some(r) = cfg.as_deref().and_then(|c| serde_json::from_str::<serde_json::Value>(c).ok()).and_then(|v| v.get("rollup").cloned()) else { continue };
                if !r.is_object() { continue; }
                let relation = r.get("relation").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let target = r.get("target_field").and_then(|v| v.as_str()).unwrap_or("").to_string();
                out.entry(tid).or_default().push((relation, target));
            }
        }
    }
    out
}

fn collect_formula_tables(conn: &Connection) -> HashMap<String, Vec<String>> {
    let mut out: HashMap<String, Vec<String>> = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT table_id, config_json FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
            for (tid, cfg) in rows.flatten() {
                let Some(v) = cfg.as_deref().and_then(|c| serde_json::from_str::<serde_json::Value>(c).ok()) else { continue };
                let is_formula = v.get("prop_type").and_then(|p| p.as_str()) == Some("formula") || v.get("formula").map(|f| f.is_object()).unwrap_or(false);
                if !is_formula { continue; }
                if let Some(expr) = v.pointer("/formula/expr").and_then(|e| e.as_str()) {
                    if !expr.trim().is_empty() {
                        out.entry(tid).or_default().push(expr.to_string());
                    }
                }
            }
        }
    }
    out
}

fn recompute_dependents_for_ops(conn: &Connection, ops: &[serde_json::Value]) -> rusqlite::Result<()> {
    let mut touched_tables: HashSet<String> = HashSet::new();
    let mut forced_tables: HashSet<String> = HashSet::new();
    let mut changed_names: HashSet<String> = HashSet::new();
    let mut wildcard = false;
    let mut had_row_op = false;
    for op in ops {
        let etype = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
        if etype == "column" {
            wildcard = true;
            continue;
        }
        if etype != "row" {
            continue;
        }
        had_row_op = true;
        let kind = op.get("op").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "del" {
            wildcard = true;
            continue;
        }
        let eid = op.get("entity_id").and_then(|v| v.as_str()).unwrap_or("");
        let tid = op
            .get("fields")
            .and_then(|f| f.get("table_id"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ''", params![eid], |r| r.get(0)).ok());
        if let Some(tid) = tid {
            touched_tables.insert(tid.clone());
            if op.get("fields").and_then(|f| f.get("table_id")).is_some() {
                // New-row upsert: the new row itself needs computed values.
                forced_tables.insert(tid);
            }
        }
        let mut keys: Vec<String> = Vec::new();
        if let Some(obj) = op.get("fields").and_then(|v| v.as_object()) {
            keys.extend(obj.keys().cloned());
        }
        if let Some(arr) = op.get("fields").and_then(|v| v.as_array()) {
            for v in arr {
                if let Some(s) = v.as_str() {
                    keys.push(s.to_string());
                }
            }
        }
        if let Some(f) = op.get("field").and_then(|v| v.as_str()) {
            keys.push(f.to_string());
        }
        for k in keys {
            if k == "table_id" || k == "page" {
                continue;
            }
            add_changed_name(&mut changed_names, &k);
            if let Some(rest) = k.strip_prefix("__ext__/") {
                if let Some((_, local)) = rest.split_once('/') {
                    add_changed_name(&mut changed_names, local);
                }
            }
        }
    }
    if !had_row_op && !wildcard {
        return Ok(());
    }
    // Resolve column labels too: formulas may reference the label rather than key.
    if !changed_names.is_empty() {
        let before: HashSet<String> = changed_names.clone();
        if let Ok(mut stmt) = conn.prepare("SELECT key, label FROM columns WHERE overlay = '' AND deleted = 0") {
            if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))) {
                for (key, label) in rows.flatten() {
                    if before.contains(&key.to_lowercase()) {
                        if let Some(l) = label {
                            add_changed_name(&mut changed_names, &l);
                        }
                    }
                }
            }
        }
    }
    let rollups = collect_rollup_specs(conn);
    let formulas = collect_formula_tables(conn);
    if rollups.is_empty() && formulas.is_empty() {
        return Ok(());
    }
    let has_name = |name: &str| !name.is_empty() && changed_names.contains(&name.to_lowercase());
    let mut rollup_affected: HashSet<String> = HashSet::new();
    for (tid, specs) in &rollups {
        if wildcard {
            rollup_affected.insert(tid.clone());
            continue;
        }
        let forced_here = forced_tables.contains(tid) && touched_tables.contains(tid);
        for (relation, target) in specs {
            if has_name(relation) || has_name(target) || forced_here {
                rollup_affected.insert(tid.clone());
                break;
            }
        }
    }
    for tid in &rollup_affected {
        recompute_rollups_for_table(conn, tid)?;
    }
    let mut formula_affected: HashSet<String> = HashSet::new();
    if wildcard {
        for tid in formulas.keys() {
            formula_affected.insert(tid.clone());
        }
    } else {
        for tid in &rollup_affected {
            if formulas.contains_key(tid) {
                formula_affected.insert(tid.clone());
            }
        }
        for tid in &forced_tables {
            if formulas.contains_key(tid) {
                formula_affected.insert(tid.clone());
            }
        }
        if !changed_names.is_empty() {
            for (tid, exprs) in &formulas {
                if exprs.iter().any(|expr| expr_mentions_any(expr, &changed_names)) {
                    formula_affected.insert(tid.clone());
                }
            }
        }
    }
    if !formula_affected.is_empty() {
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);
        let mut tids: Vec<String> = formula_affected.into_iter().collect();
        tids.sort();
        for tid in tids {
            crate::formula::recompute_formulas_for_table(conn, &tid, now_ms)?;
        }
    }
    Ok(())
}

fn quarantine(conn: &Connection, path: &Path, segment_id: Option<&str>, reason: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO quarantine (path, segment_id, reason, first_seen_at) VALUES (?1, ?2, ?3, ?4)",
        params![path.to_string_lossy().to_string(), segment_id, reason, now_utc()],
    )?;
    Ok(())
}

fn gt(a: &str, an: &str, b: &str, bn: &str) -> bool {
    if a != b { a > b } else { an > bn }
}

fn s(v: &serde_json::Value, key: &str) -> String {
    v.get(key).and_then(|x| x.as_str()).unwrap_or("").to_string()
}

/// Apply one op idempotently and commutatively against the SQLite index.
pub fn apply_op(conn: &Connection, op: &serde_json::Value) -> rusqlite::Result<()> {
    let overlay = op.get("overlay").and_then(|v| v.as_str()).unwrap_or("");
    let entity_id = s(op, "entity_id");
    let entity_type = s(op, "entity_type");
    let kind = s(op, "op");
    let hlc = s(op, "hlc");
    let node = s(op, "node_id");

    // entity_state: LWW bookkeeping (deleted flag + last write).
    let existing: Option<(i64, String, String)> = conn
        .query_row(
            "SELECT deleted, last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2",
            params![entity_id, overlay],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();
    let wins = match &existing {
        None => true,
        Some((_, h, n)) => gt(&hlc, &node, h, n),
    };
    if kind == "del" {
        if wins {
            conn.execute(
                "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node)
                 VALUES (?1, ?2, ?3, 1, ?4, ?5)
                 ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 1, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
                params![entity_id, overlay, entity_type, hlc, node],
            )?;
            match entity_type.as_str() {
                "table" => { conn.execute("UPDATE tables SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "column" => { conn.execute("UPDATE columns SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "row" => {
                    conn.execute("UPDATE rows SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?;
                    conn.execute("UPDATE refs SET deleted = 1, active = 0 WHERE entity_id = ?1 AND overlay = ?2 AND kind = 'row'", params![entity_id, overlay])?;
                }
                "edge" => { conn.execute("UPDATE edges SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "attachment" => { conn.execute("UPDATE attachments SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                "view" => { conn.execute("UPDATE views SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay])?; }
                _ => {}
            }
        }
        return Ok(());
    }

    if wins {
        conn.execute(
            "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node)
             VALUES (?1, ?2, ?3, 0, ?4, ?5)
             ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
            params![entity_id, overlay, entity_type, hlc, node],
        )?;
    }

    // Entity shells (created on first upsert; fields applied below).
    if kind == "upsert" {
        if let Some(fields) = op.get("fields").and_then(|v| v.as_object()) {
            match entity_type.as_str() {
                "table" => {
                    let favorite: Option<i64> = fields.get("favorite").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let sort_order: Option<i64> = fields.get("sort_order").and_then(|v| v.as_i64());
                    // An explicit empty-string parent_id clears the parent (null can't be set via COALESCE).
                    let parent_field = fields.get("parent_id").and_then(|v| v.as_str());
                    let parent_value: Option<&str> = match parent_field {
                        Some("") => None,
                        Some(p) => Some(p),
                        None => None,
                    };
                    let clears_parent = parent_field == Some("");
                    // Explicit null cover (or absent field with `"cover": null`) clears it: an
                    // upsert carrying the `cover` key with null writes NULL, otherwise COALESCE keeps.
                    let cover_field = fields.get("cover");
                    let clears_cover = cover_field == Some(&serde_json::Value::Null);
                    let cover_pos_field = fields.get("cover_pos");
                    let clears_cover_pos = cover_pos_field == Some(&serde_json::Value::Null);
                    let cover_pos: Option<i64> = cover_pos_field.and_then(|v| v.as_i64());
                    let locked: Option<i64> = fields.get("locked").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let private: Option<i64> = fields.get("private").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let density: Option<&str> = fields.get("density").and_then(|v| v.as_str());
                    let font: Option<&str> = fields.get("font").and_then(|v| v.as_str());
                    let toc: Option<i64> = fields.get("toc").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    // max_width: absent = keep; null = clear; number = set.
                    let max_width_field = fields.get("max_width");
                    let clears_max_width = max_width_field == Some(&serde_json::Value::Null);
                    let max_width: Option<i64> = max_width_field.and_then(|v| v.as_i64());
                    // row_limit: absent = keep; null = clear (unlimited); number = set.
                    let row_limit_field = fields.get("row_limit");
                    let clears_row_limit = row_limit_field == Some(&serde_json::Value::Null);
                    let row_limit: Option<i64> = row_limit_field.and_then(|v| v.as_i64());
                    let view_tabs_position: Option<&str> = fields.get("view_tabs_position").and_then(|v| v.as_str());
                    let view_tabs_visibility: Option<&str> = fields.get("view_tabs_visibility").and_then(|v| v.as_str());
                    // section: absent = keep; null = clear; string = set.
                    let section_field = fields.get("section");
                    let clears_section = section_field == Some(&serde_json::Value::Null);
                    let section: Option<&str> = section_field.and_then(|v| v.as_str());
                    // active_view_id: absent = keep; null or "" = clear; string = set.
                    let active_view_field = fields.get("active_view_id");
                    let clears_active_view = active_view_field == Some(&serde_json::Value::Null)
                        || active_view_field.and_then(|v| v.as_str()) == Some("");
                    let active_view: Option<&str> = active_view_field.and_then(|v| v.as_str()).filter(|s| !s.is_empty());
                    // hide_all_rows: absent = keep; bool = set.
                    let hide_all_rows: Option<i64> = fields.get("hide_all_rows").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let show_view_counts: Option<i64> = fields.get("show_view_counts").and_then(|v| v.as_bool()).map(|b| if b { 1 } else { 0 });
                    let layout: Option<&str> = fields.get("layout").and_then(|v| v.as_str());
                    let list_items_field = fields.get("list_items");
                    let clears_list_items = list_items_field == Some(&serde_json::Value::Null);
                    let list_items_json: Option<String> = list_items_field.filter(|v| v.is_array()).map(|v| v.to_string());
                    let board_field = fields.get("board");
                    let clears_board = board_field == Some(&serde_json::Value::Null);
                    let board_json: Option<String> = board_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let calendar_field = fields.get("calendar");
                    let clears_calendar = calendar_field == Some(&serde_json::Value::Null);
                    let calendar_json: Option<String> = calendar_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let dashboard_field = fields.get("dashboard");
                    let clears_dashboard = dashboard_field == Some(&serde_json::Value::Null);
                    let dashboard_json: Option<String> = dashboard_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let timeline_field = fields.get("timeline");
                    let clears_timeline = timeline_field == Some(&serde_json::Value::Null);
                    let timeline_json: Option<String> = timeline_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let row_formatting_field = fields.get("row_formatting");
                    let clears_row_formatting = row_formatting_field == Some(&serde_json::Value::Null);
                    let row_formatting_json: Option<String> = row_formatting_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let page_layout_field = fields.get("page_layout");
                    let clears_page_layout = page_layout_field == Some(&serde_json::Value::Null);
                    let page_layout_json: Option<String> = page_layout_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let summaries_field = fields.get("summaries");
                    let clears_summaries = summaries_field == Some(&serde_json::Value::Null);
                    let summaries_json: Option<String> = summaries_field.filter(|v| v.is_object()).map(|v| v.to_string());
                    let open_mode_field = fields.get("open_mode");
                    let clears_open_mode = open_mode_field == Some(&serde_json::Value::Null);
                    let open_mode: Option<&str> = open_mode_field.and_then(|v| v.as_str());
                    // source_table_id binds an extension to its source database.
                    let source_field = fields.get("source_table_id");
                    let clears_source = source_field == Some(&serde_json::Value::Null)
                        || source_field.and_then(|v| v.as_str()) == Some("");
                    let source_value: Option<&str> = source_field.and_then(|v| v.as_str()).filter(|s| !s.is_empty());
                    // view_order: absent = keep; null = clear; array = set (JSON text).
                    let view_order_field = fields.get("view_order");
                    let clears_view_order = view_order_field == Some(&serde_json::Value::Null);
                    let view_order_json: Option<String> = view_order_field.filter(|v| v.is_array()).map(|v| v.to_string());
                    conn.execute(
                        "INSERT INTO tables (id, overlay, name, description, icon, icon_image, icon_color, favorite, parent_id, sort_order, cover, cover_pos, locked, private, density, font, toc, max_width, row_limit, view_tabs_position, view_tabs_visibility, hide_all_rows, show_view_counts, layout, list_items_json, board_json, open_mode, view_order_json, section, active_view_id, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json, source_table_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,?9,COALESCE(?7,0),?8,?10,?12,?14,COALESCE(?16,0),COALESCE(?39,0),?17,?18,COALESCE(?19,1),?20,?26,?28,?29,COALESCE(?30,0),COALESCE(?33,1),?34,?35,?37,?40,?31,?22,?24,?42,?44,?46,?48,?50,?54,?52,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET name = COALESCE(excluded.name, tables.name), description = COALESCE(excluded.description, tables.description), icon = COALESCE(excluded.icon, tables.icon), icon_image = COALESCE(excluded.icon_image, tables.icon_image), icon_color = COALESCE(excluded.icon_color, tables.icon_color), favorite = COALESCE(?7, tables.favorite), parent_id = CASE WHEN ?11 THEN NULL ELSE COALESCE(excluded.parent_id, tables.parent_id) END, sort_order = COALESCE(?10, tables.sort_order), cover = CASE WHEN ?13 THEN NULL ELSE COALESCE(excluded.cover, tables.cover) END, cover_pos = CASE WHEN ?15 THEN NULL ELSE COALESCE(excluded.cover_pos, tables.cover_pos) END, locked = COALESCE(?16, tables.locked), private = COALESCE(?39, tables.private), density = COALESCE(?17, tables.density), font = COALESCE(?18, tables.font), toc = COALESCE(?19, tables.toc), max_width = CASE WHEN ?21 THEN NULL ELSE COALESCE(?20, tables.max_width) END, row_limit = CASE WHEN ?27 THEN NULL ELSE COALESCE(?26, tables.row_limit) END, view_tabs_position = COALESCE(?28, tables.view_tabs_position), view_tabs_visibility = COALESCE(?29, tables.view_tabs_visibility), hide_all_rows = COALESCE(?30, tables.hide_all_rows), show_view_counts = COALESCE(?33, tables.show_view_counts), layout = COALESCE(?34, tables.layout), list_items_json = CASE WHEN ?36 THEN NULL ELSE COALESCE(?35, tables.list_items_json) END, board_json = CASE WHEN ?38 THEN NULL ELSE COALESCE(?37, tables.board_json) END, open_mode = CASE WHEN ?41 THEN NULL ELSE COALESCE(?40, tables.open_mode) END, view_order_json = CASE WHEN ?32 THEN NULL ELSE COALESCE(?31, tables.view_order_json) END, section = CASE WHEN ?23 THEN NULL ELSE COALESCE(?22, tables.section) END, active_view_id = CASE WHEN ?25 THEN NULL ELSE COALESCE(?24, tables.active_view_id) END, calendar_json = CASE WHEN ?43 THEN NULL ELSE COALESCE(?42, tables.calendar_json) END, dashboard_json = CASE WHEN ?45 THEN NULL ELSE COALESCE(?44, tables.dashboard_json) END, timeline_json = CASE WHEN ?47 THEN NULL ELSE COALESCE(?46, tables.timeline_json) END, row_formatting_json = CASE WHEN ?49 THEN NULL ELSE COALESCE(?48, tables.row_formatting_json) END, page_layout_json = CASE WHEN ?51 THEN NULL ELSE COALESCE(?50, tables.page_layout_json) END, summaries_json = CASE WHEN ?55 THEN NULL ELSE COALESCE(?54, tables.summaries_json) END, source_table_id = CASE WHEN ?53 THEN NULL ELSE COALESCE(?52, tables.source_table_id) END, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("name").and_then(|v| v.as_str()),
                            fields.get("description").and_then(|v| v.as_str()),
                            fields.get("icon").and_then(|v| v.as_str()),
                            fields.get("icon_image").and_then(|v| v.as_str()),
                            favorite,
                            parent_value,
                            fields.get("icon_color").and_then(|v| v.as_str()),
                            sort_order,
                            clears_parent,
                            cover_field.and_then(|v| v.as_str()),
                            clears_cover,
                            cover_pos,
                            clears_cover_pos,
                            locked,
                            density,
                            font,
                            toc,
                            max_width,
                            clears_max_width,
                            section,
                            clears_section,
                            active_view,
                            clears_active_view,
                            row_limit,
                            clears_row_limit,
                            view_tabs_position,
                            view_tabs_visibility,
                            hide_all_rows,
                            view_order_json,
                            clears_view_order,
                            show_view_counts,
                            layout,
                            list_items_json,
                            clears_list_items,
                            board_json,
                            clears_board,
                            private,
                            open_mode,
                            clears_open_mode,
                            calendar_json,
                            clears_calendar,
                            dashboard_json,
                            clears_dashboard,
                            timeline_json,
                            clears_timeline,
                            row_formatting_json,
                            clears_row_formatting,
                            page_layout_json,
                            clears_page_layout,
                            source_value,
                            clears_source,
                            summaries_json,
                            clears_summaries],
                    )?;
                }
                "column" => {
                    // Column schema fields are LWW by (hlc,node) — only the winner writes the definition.
                    let cur: Option<(String, String)> = conn
                        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
                        .ok();
                    let is_winner = cur.map(|(h, n)| h == hlc && n == node).unwrap_or(true);
                    if is_winner {
                        conn.execute(
                            "INSERT INTO columns (id, overlay, table_id, key, label, field_type, config_json, sort_order, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,0)
                             ON CONFLICT(id, overlay) DO UPDATE SET table_id = excluded.table_id, key = excluded.key, label = excluded.label, field_type = excluded.field_type, config_json = excluded.config_json, sort_order = excluded.sort_order, deleted = 0",
                            params![
                                entity_id, overlay,
                                fields.get("table_id").and_then(|v| v.as_str()).unwrap_or(""),
                                fields.get("key").and_then(|v| v.as_str()).unwrap_or(""),
                                fields.get("label").and_then(|v| v.as_str()),
                                fields.get("field_type").and_then(|v| v.as_str()).unwrap_or("scalar"),
                                fields.get("config").map(|v| v.to_string()),
                                fields.get("sort_order").and_then(|v| v.as_i64()),
                            ],
                        )?;
                    }
                }
                "row" => {
                    conn.execute(
                        "INSERT INTO rows (id, overlay, table_id, deleted) VALUES (?1,?2,?3,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET table_id = COALESCE(NULLIF(excluded.table_id,''), rows.table_id), deleted = 0",
                        params![entity_id, overlay, fields.get("table_id").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                    upsert_row_ref(conn, &entity_id, overlay, Some(fields))?;
                }
                "edge" => {
                    conn.execute(
                        "INSERT INTO edges (id, overlay, from_id, to_id, relation, deleted) VALUES (?1,?2,?3,?4,?5,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET from_id = COALESCE(NULLIF(excluded.from_id,''), edges.from_id), to_id = COALESCE(NULLIF(excluded.to_id,''), edges.to_id), relation = COALESCE(NULLIF(excluded.relation,''), edges.relation), deleted = 0",
                        params![entity_id, overlay,
                            fields.get("from_id").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("to_id").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("relation").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                }
                "attachment" => {
                    conn.execute(
                        "INSERT INTO attachments (id, overlay, filename, relative_path, mime_type, size_bytes, sha256, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET filename = excluded.filename, relative_path = excluded.relative_path, mime_type = excluded.mime_type, size_bytes = excluded.size_bytes, sha256 = excluded.sha256, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("filename").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("relative_path").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("mime_type").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("size_bytes").and_then(|v| v.as_i64()).unwrap_or(0),
                            fields.get("sha256").and_then(|v| v.as_str()).unwrap_or("")],
                    )?;
                }
                "view" => {
                    let query_json = fields.get("query").map(|v| v.to_string()).unwrap_or_else(|| "{}".into());
                    let table_id: Option<String> = fields
                        .get("table_id")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                        .or_else(|| query_table_id(&query_json));
                    // icon: absent = keep; explicit null = clear; string = set.
                    let icon_field = fields.get("icon");
                    let clears_icon = icon_field == Some(&serde_json::Value::Null);
                    let icon: Option<&str> = icon_field.and_then(|v| v.as_str());
                    conn.execute(
                        "INSERT INTO views (id, overlay, name, layout, query_json, visible_columns_json, active_overlays_json, table_id, icon, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,0)
                         ON CONFLICT(id, overlay) DO UPDATE SET name = excluded.name, layout = excluded.layout, query_json = excluded.query_json, visible_columns_json = excluded.visible_columns_json, active_overlays_json = excluded.active_overlays_json, table_id = COALESCE(NULLIF(excluded.table_id,''), views.table_id), icon = CASE WHEN ?10 THEN NULL ELSE COALESCE(?9, views.icon) END, deleted = 0",
                        params![entity_id, overlay,
                            fields.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                            fields.get("layout").and_then(|v| v.as_str()).unwrap_or("table"),
                            query_json,
                            fields.get("visible_columns").map(|v| v.to_string()),
                            fields.get("active_overlays").map(|v| v.to_string()),
                            table_id,
                            icon,
                            clears_icon],
                    )?;
                }
                _ => {}
            }
        }
    }
    Ok(())
}

/// Split a qualified extension field key `__ext__/<ext_id>/<local_key>`.
pub fn parse_ext_key(key: &str) -> Option<(&str, &str)> {
    let rest = key.strip_prefix("__ext__/")?;
    let (ext, local) = rest.split_once('/')?;
    if ext.is_empty() || local.is_empty() {
        None
    } else {
        Some((ext, local))
    }
}

/// The live source table id of an extension table, if `table_id` is an extension.
pub fn table_source_id(conn: &Connection, table_id: &str) -> Option<String> {
    conn.query_row(
        "SELECT source_table_id FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''",
        params![table_id],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .filter(|s| !s.is_empty())
}

/// Resolve a row-field key's column type. Qualified extension keys look up the
/// extension's own column first (live, then tombstoned so leftover values can
/// still be unset), then fall back to the source table column of the same local
/// key (used after a merge moves the column definition onto the source).
fn resolve_row_field_type(conn: &Connection, row_table_id: &str, key: &str, overlay: &str) -> Option<String> {
    if let Some((ext_id, local_key)) = parse_ext_key(key) {
        let live: Option<String> = conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                params![ext_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
        if live.is_some() {
            return live;
        }
        let any: Option<String> = conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 ORDER BY deleted, rowid LIMIT 1",
                params![ext_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
        if any.is_some() {
            return any;
        }
        return conn
            .query_row(
                "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                params![row_table_id, local_key, overlay],
                |r| r.get(0),
            )
            .ok();
    }
    conn.query_row(
        "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
        params![row_table_id, key, overlay],
        |r| r.get(0),
    )
    .ok()
}

/// Apply row field values for an upsert (`row` entities only). Field types are
/// resolved from the row's table_id via `columns`. This is the SQL mirror of
/// the reducer's `applyOp` upsert branch.
pub fn apply_row_fields(conn: &Connection, op: &serde_json::Value) -> rusqlite::Result<()> {
    let kind = op.get("op").and_then(|v| v.as_str()).unwrap_or("");
    let entity_type = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
    if entity_type != "row" {
        return Ok(());
    }
    let overlay = op.get("overlay").and_then(|v| v.as_str()).unwrap_or("");
    let entity_id = s(op, "entity_id");
    let hlc = s(op, "hlc");
    let node = s(op, "node_id");

    let table_id: String = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| r.get(0))
        .unwrap_or_default();

    match kind {
        "upsert" => {
            let Some(fields) = op.get("fields").and_then(|v| v.as_object()) else { return Ok(()) };
            let field_hlcs = op.get("field_hlcs").and_then(|v| v.as_object());
            for (key, value) in fields {
                if key == "table_id" { continue; }
                let f_hlc = field_hlcs.and_then(|m| m.get(key)).and_then(|v| v.as_str()).unwrap_or(&hlc);
                // Field-type resolution must be order-independent: segments may
                // arrive with row ops before the column definitions. An array
                // value without a matching definition is a set. `columns` has
                // no per-row HLC, so the first (stable rowid) definition wins.
                let field_type: Option<String> = resolve_row_field_type(conn, &table_id, key, overlay);
                let field_type: String = field_type
                    .unwrap_or_else(|| if value.is_array() { "set".into() } else { "scalar".into() });
                match field_type.as_str() {
                    "set" | "edge_ref" => {
                        if let Some(items) = value.as_array() {
                            for item in items {
                                if let Some(v) = item.as_str() {
                                    apply_set_add(conn, &entity_id, overlay, key, v, f_hlc, &node)?;
                                    if field_type == "edge_ref" {
                                        apply_edge_add(conn, &entity_id, overlay, key, v, &f_hlc, &node)?;
                                    }
                                }
                            }
                        }
                    }
                    _ => {
                        apply_scalar_write(conn, &entity_id, overlay, key, value, f_hlc, &node)?;
                        if key == "title" || key == "name" {
                            if let Some(s) = value.as_str() {
                                if !s.is_empty() {
                                    conn.execute(
                                        "UPDATE refs SET title = ?1 WHERE entity_id = ?2 AND overlay = ?3 AND kind = 'row'",
                                        params![s, entity_id, overlay],
                                    )?;
                                }
                            }
                        }
                    }
                }
            }
        }
        "unset" => {
            let Some(fields) = op.get("fields").and_then(|v| v.as_array()) else { return Ok(()) };
            for f in fields {
                let Some(key) = f.as_str() else { continue };
                let field_type: String = resolve_row_field_type(conn, &table_id, key, overlay)
                    .unwrap_or_else(|| "scalar".into());
                match field_type.as_str() {
                    "set" | "edge_ref" => {
                        let mut stmt = conn.prepare(
                            "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND tomb_hlc IS NULL",
                        )?;
                        let live: Vec<String> = stmt
                            .query_map(params![entity_id, overlay, key], |r| r.get(0))?
                            .filter_map(|r| r.ok())
                            .collect();
                        for v in live {
                            apply_set_tombstone(conn, &entity_id, overlay, key, &v, &hlc, &node)?;
                            if field_type == "edge_ref" {
                                apply_edge_del(conn, &entity_id, overlay, key, &v, &hlc, &node)?;
                            }
                        }
                    }
                    _ => {
                        let cur: Option<(String, String)> = conn
                            .query_row(
                                "SELECT hlc, node_id FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3",
                                params![entity_id, overlay, key],
                                |r| Ok((r.get(0)?, r.get(1)?)),
                            )
                            .ok();
                        if cur.map(|(h, n)| gt(&hlc, &node, &h, &n)).unwrap_or(true) {
                            conn.execute(
                                "INSERT INTO row_field_scalar (row_id, overlay, field_key, value_json, hlc, node_id, deleted) VALUES (?1,?2,?3,NULL,?4,?5,1)
                                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = NULL, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 1",
                                params![entity_id, overlay, key, hlc, node],
                            )?;
                        }
                    }
                }
            }
        }
        "add_element" => {
            let key = s(op, "field");
            let element = s(op, "element");
            let field_type: String = resolve_row_field_type(conn, &table_id, &key, overlay)
                .unwrap_or_else(|| "set".into());
            if field_type == "ordered_list" {
                let pos = s(op, "pos");
                conn.execute(
                    "INSERT INTO row_field_list (row_id, overlay, field_key, item_id, pos, hlc, node_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,0)
                     ON CONFLICT(row_id, overlay, field_key, item_id) DO UPDATE SET pos = excluded.pos, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 0",
                    params![entity_id, overlay, key, element, pos, hlc, node],
                )?;
            } else {
                apply_set_add(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                if field_type == "edge_ref" {
                    apply_edge_add(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                }
            }
        }
        "remove_element" => {
            let key = s(op, "field");
            let element = s(op, "element");
            let field_type: String = resolve_row_field_type(conn, &table_id, &key, overlay)
                .unwrap_or_else(|| "set".into());
            if field_type == "ordered_list" {
                conn.execute(
                    "UPDATE row_field_list SET deleted = 1 WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND item_id = ?4 AND (hlc < ?5 OR (hlc = ?5 AND node_id < ?6))",
                    params![entity_id, overlay, key, element, hlc, node],
                )?;
            } else {
                apply_set_tombstone(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                if field_type == "edge_ref" {
                    apply_edge_del(conn, &entity_id, overlay, &key, &element, &hlc, &node)?;
                }
            }
        }
        _ => {}
    }
    Ok(())
}

/// Deterministic edge id for a row field pointing at `target` (idempotent: a
/// replayed segment upserts the same edge row).
pub fn edge_id(row_id: &str, field_key: &str, target: &str) -> String {
    format!("EDGE-{row_id}-{field_key}-{target}")
}

fn apply_edge_add(conn: &Connection, row_id: &str, overlay: &str, field: &str, target: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let id = edge_id(row_id, field, target);
    let cur: Option<(String, String, i64)> = conn
        .query_row("SELECT last_hlc, last_node, deleted FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![id, overlay], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .ok();
    let wins = cur.as_ref().map(|(h, n, _)| gt(hlc, node, h, n)).unwrap_or(true);
    if !wins { return Ok(()); }
    conn.execute(
        "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node) VALUES (?1,?2,'edge',0,?3,?4)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![id, overlay, hlc, node],
    )?;
    conn.execute(
        "INSERT INTO edges (id, overlay, from_id, to_id, relation, deleted) VALUES (?1,?2,?3,?4,?5,0)
         ON CONFLICT(id, overlay) DO UPDATE SET from_id = excluded.from_id, to_id = excluded.to_id, relation = excluded.relation, deleted = 0",
        params![id, overlay, row_id, target, field],
    )?;
    Ok(())
}

fn apply_edge_del(conn: &Connection, row_id: &str, overlay: &str, field: &str, target: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let id = edge_id(row_id, field, target);
    let cur: Option<(String, String)> = conn
        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok();
    let wins = cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true);
    if !wins { return Ok(()); }
    conn.execute(
        "INSERT INTO entity_state (entity_id, overlay, entity_type, deleted, last_hlc, last_node) VALUES (?1,?2,'edge',1,?3,?4)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET deleted = 1, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![id, overlay, hlc, node],
    )?;
    conn.execute("UPDATE edges SET deleted = 1 WHERE id = ?1 AND overlay = ?2", params![id, overlay])?;
    Ok(())
}

/// Best-effort title for a row ref: the row's `title`-ish scalar field
/// (`title`, else `name`), falling back to its id. Column definitions are
/// looked up per the row's table so a set/edge_ref column is never chosen.
fn row_ref_title(conn: &Connection, row_id: &str, overlay: &str) -> Option<String> {
    let table_id: Option<String> = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2 AND deleted = 0", params![row_id, overlay], |r| r.get(0))
        .ok();
    if let Some(table_id) = table_id {
        // A row without a `title`/`name` column displays its first scalar
        // string field instead (the same order the table view lists columns).
        let mut candidates: Vec<String> = vec!["title".into(), "name".into()];
        if let Ok(mut stmt) = conn.prepare("SELECT key FROM columns WHERE table_id = ?1 AND overlay = ?2 AND deleted = 0 ORDER BY (sort_order IS NULL), sort_order, rowid") {
            if let Ok(rows) = stmt.query_map(params![table_id, overlay], |r| r.get::<_, String>(0)) {
                for k in rows.flatten() {
                    if !candidates.contains(&k) {
                        candidates.push(k);
                    }
                }
            }
        }
        for key in candidates {
            let field_type: Option<String> = conn
                .query_row(
                    "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND overlay = ?3 AND deleted = 0 ORDER BY rowid LIMIT 1",
                    params![table_id, key, overlay],
                    |r| r.get(0),
                )
                .ok();
            if matches!(field_type.as_deref(), Some("set") | Some("edge_ref") | Some("ordered_list")) {
                continue;
            }
            let val: Option<Option<String>> = conn
                .query_row(
                    "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND deleted = 0",
                    params![row_id, overlay, key],
                    |r| r.get(0),
                )
                .ok();
            if let Some(Some(raw)) = val {
                if let Ok(serde_json::Value::String(s)) = serde_json::from_str::<serde_json::Value>(&raw) {
                    if !s.is_empty() {
                        return Some(s);
                    }
                }
            }
        }
    }
    // Fall back to the title recorded on the ref row (pages, or rows whose
    // title was set inline on the upsert).
    conn.query_row("SELECT title FROM refs WHERE entity_id = ?1 AND overlay = ?2", params![row_id, overlay], |r| r.get::<_, Option<String>>(0))
        .ok()
        .flatten()
        .filter(|t| !t.is_empty())
}

fn upsert_row_ref(conn: &Connection, row_id: &str, overlay: &str, fields: Option<&serde_json::Map<String, serde_json::Value>>) -> rusqlite::Result<()> {
    let table_field = fields.and_then(|f| f.get("table_id")).and_then(|v| v.as_str()).unwrap_or("");
    let eff_table: String = if table_field.is_empty() {
        conn.query_row("SELECT table_id FROM rows WHERE id = ?1 AND overlay = ?2", params![row_id, overlay], |r| r.get(0)).unwrap_or_default()
    } else {
        table_field.to_string()
    };
    // Inline title from the upsert fields (a `title`-ish scalar string), if any.
    let title = fields.and_then(|f| {
        for k in ["title", "name"] {
            if let Some(serde_json::Value::String(s)) = f.get(k) {
                if !s.is_empty() {
                    return Some(s.clone());
                }
            }
        }
        None
    });
    let (hlc, node): (String, String) = conn
        .query_row("SELECT last_hlc, last_node FROM entity_state WHERE entity_id = ?1 AND overlay = ?2", params![row_id, overlay], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap_or_default();
    conn.execute(
        "INSERT INTO refs (entity_id, overlay, entity_type, kind, table_id, title, active, deleted, last_hlc, last_node) VALUES (?1,?2,'row','row',?3,?4,1,0,?5,?6)
         ON CONFLICT(entity_id, overlay) DO UPDATE SET entity_type = excluded.entity_type, kind = 'row', table_id = excluded.table_id,
           title = COALESCE(excluded.title, refs.title), active = 1, deleted = 0, last_hlc = excluded.last_hlc, last_node = excluded.last_node",
        params![row_id, overlay, eff_table, title, hlc, node],
    )?;
    Ok(())
}

/// Resolve a ref target's display title (pages and rows). Returns `None` when
/// the target does not exist, is deleted, or has no title (never its raw id).
pub fn resolve_ref_title(conn: &Connection, entity_id: &str, overlay: &str) -> Option<String> {
    let (kind, title, active, deleted): (String, Option<String>, i64, i64) = conn
        .query_row("SELECT kind, title, active, deleted FROM refs WHERE entity_id = ?1 AND overlay = ?2", params![entity_id, overlay], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .ok()?;
    if deleted != 0 || active == 0 {
        return None;
    }
    if kind == "row" {
        if let Some(t) = row_ref_title(conn, entity_id, overlay) {
            return Some(t);
        }
    }
    if let Some(t) = title.filter(|t| !t.is_empty()) {
        return Some(t);
    }
    if kind == "row" {
        return Some(entity_id.to_string());
    }
    None
}

fn apply_scalar_write(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &serde_json::Value, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT hlc, node_id FROM row_field_scalar WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3",
            params![row_id, overlay, key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    if cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true) {
        conn.execute(
            "INSERT INTO row_field_scalar (row_id, overlay, field_key, value_json, hlc, node_id, deleted) VALUES (?1,?2,?3,?4,?5,?6,0)
             ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, hlc = excluded.hlc, node_id = excluded.node_id, deleted = 0",
            params![row_id, overlay, key, value.to_string(), hlc, node],
        )?;
    }
    Ok(())
}

fn apply_set_add(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT add_hlc, add_node FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND value = ?4",
            params![row_id, overlay, key, value],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    if cur.map(|(h, n)| gt(hlc, node, &h, &n)).unwrap_or(true) {
        conn.execute(
            "INSERT INTO row_field_set (row_id, overlay, field_key, value, add_hlc, add_node, tomb_hlc, tomb_node) VALUES (?1,?2,?3,?4,?5,?6,NULL,NULL)
             ON CONFLICT(row_id, overlay, field_key, value) DO UPDATE SET add_hlc = excluded.add_hlc, add_node = excluded.add_node",
            params![row_id, overlay, key, value, hlc, node],
        )?;
    }
    Ok(())
}

fn apply_set_tombstone(conn: &Connection, row_id: &str, overlay: &str, key: &str, value: &str, hlc: &str, node: &str) -> rusqlite::Result<()> {
    let cur: Option<(String, String)> = conn
        .query_row(
            "SELECT tomb_hlc, tomb_node FROM row_field_set WHERE row_id = ?1 AND overlay = ?2 AND field_key = ?3 AND value = ?4",
            params![row_id, overlay, key, value],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    let wins = cur.map(|(h, n)| h.is_empty() || gt(hlc, node, &h, &n)).unwrap_or(true);
    if wins {
        conn.execute(
            "INSERT INTO row_field_set (row_id, overlay, field_key, value, add_hlc, add_node, tomb_hlc, tomb_node) VALUES (?1,?2,?3,?4,'','',?5,?6)
             ON CONFLICT(row_id, overlay, field_key, value) DO UPDATE SET tomb_hlc = excluded.tomb_hlc, tomb_node = excluded.tomb_node",
            params![row_id, overlay, key, value, hlc, node],
        )?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Rollups: computed read-model values (never written to the op-log).
// A rollup column is a `columns` row whose `config_json` carries
// {"rollup": {"relation": "<edge_ref column key>", "aggregate":
// "count"|"sum"|"min"|"max"|"avg"|"list", "target_field"?: "<target key>"}}.
// The relation column points at rows of another table; the aggregate runs
// over that field's values on the live target rows. Dangling/deleted targets
// are ignored.
// ---------------------------------------------------------------------------

/// Parse the rollup spec out of a column's `config_json` text (direction
/// left empty: use `parse_rollup_spec` to resolve it against a table).
pub fn rollup_spec(config_json: Option<&str>) -> Option<RollupSpec> {
    let v: serde_json::Value = serde_json::from_str(config_json?).ok()?;
    let r = v.get("rollup")?;
    let relation = r.get("relation").and_then(|x| x.as_str())?.to_string();
    let aggregate = r.get("aggregate").and_then(|x| x.as_str()).unwrap_or("list").to_string();
    let target_field = r.get("target_field").and_then(|x| x.as_str()).map(|s| s.to_string());
    let direction = r.get("direction").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let display = r.get("display").and_then(|x| x.as_str()).unwrap_or("inline").to_string();
    Some(RollupSpec { relation, direction, aggregate, target_field, display })
}

/// Resolve the rollup direction for a column on `table_id`: explicit
/// `forward`/`inbound` wins; otherwise `forward` only when this table has an
/// `edge_ref` column named `relation` and no other table has an `edge_ref`
/// column of that key (unambiguous); else `inbound` (legacy behaviour).
pub fn parse_rollup_spec(config_json: Option<&str>, table_id: &str, conn: &Connection) -> Option<RollupSpec> {
    let mut spec = rollup_spec(config_json)?;
    if spec.direction == "forward" || spec.direction == "inbound" {
        return Some(spec);
    }
    let local_edge: bool = conn
        .query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id = ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, &spec.relation],
            |_| Ok(()),
        )
        .is_ok();
    let other_edge: bool = conn
        .query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id != ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, &spec.relation],
            |_| Ok(()),
        )
        .is_ok();
    spec.direction = if local_edge && !other_edge { "forward".into() } else { "inbound".into() };
    Some(spec)
}

#[derive(Debug, Clone)]
pub struct RollupSpec {
    pub relation: String,
    /// "forward" (follow this table's relation) or "inbound" (rows pointing at
    /// this row); resolved by `parse_rollup_spec`.
    pub direction: String,
    pub aggregate: String,
    pub target_field: Option<String>,
    /// List display: "inline" or "lines".
    pub display: String,
}

/// Mark the materialized search index stale; the next search rebuilds lazily.
pub fn mark_search_dirty(conn: &Connection) {
    let _ = conn.execute(
        "INSERT INTO local_meta (key, value) VALUES ('search_dirty', '1') ON CONFLICT(key) DO UPDATE SET value = '1'",
        [],
    );
}

pub fn clear_search_dirty(conn: &Connection) {
    let _ = conn.execute("DELETE FROM local_meta WHERE key = 'search_dirty'", []);
}

pub fn search_is_dirty(conn: &Connection) -> bool {
    conn.query_row("SELECT value FROM local_meta WHERE key = 'search_dirty'", [], |r| r.get::<_, String>(0))
        .map(|v| v == "1")
        .unwrap_or(false)
}

/// Queue one search document (kind = "page" or "database") for incremental
/// reindexing before the next search.
pub fn mark_search_doc_dirty(conn: &Connection, kind: &str, entity_id: &str) {
    let _ = conn.execute(
        "INSERT OR IGNORE INTO search_dirty_docs (kind, entity_id) VALUES (?1, ?2)",
        params![kind, entity_id],
    );
}

/// Mark the search documents affected by a batch of log ops: page docs for
/// page entities, database docs for table/column/row entities, and row-page
/// docs nested under an affected database (their parent title/property text
/// may change too).
pub fn mark_search_docs_for_ops(conn: &Connection, ops: &[serde_json::Value]) {
    let mut pages: HashSet<String> = HashSet::new();
    let mut tables: HashSet<String> = HashSet::new();
    for op in ops {
        let et = op.get("entity_type").and_then(|v| v.as_str()).unwrap_or("");
        let id = op.get("entity_id").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_empty() { continue; }
        match et {
            "page" => { pages.insert(id.to_string()); }
            "table" => { tables.insert(id.to_string()); }
            "column" => {
                let tid = op.pointer("/fields/table_id").and_then(|v| v.as_str()).map(str::to_string)
                    .or_else(|| conn.query_row("SELECT table_id FROM columns WHERE id = ?1", params![id], |r| r.get::<_, String>(0)).ok());
                if let Some(t) = tid { tables.insert(t); }
            }
            "row" => {
                let tid = op.pointer("/fields/table_id").and_then(|v| v.as_str()).map(str::to_string)
                    .or_else(|| conn.query_row("SELECT table_id FROM rows WHERE id = ?1", params![id], |r| r.get::<_, String>(0)).ok());
                if let Some(t) = tid { tables.insert(t); }
            }
            _ => {}
        }
    }
    for t in tables {
        mark_search_doc_dirty(conn, "database", &t);
        let row_pages: Vec<String> = conn
            .prepare("SELECT entity_id FROM search_docs WHERE kind = 'page' AND parent_id = ?1")
            .and_then(|mut st| {
                let rows = st.query_map(params![t], |r| r.get::<_, String>(0))?;
                Ok(rows.filter_map(|r| r.ok()).collect())
            })
            .unwrap_or_default();
        for p in row_pages {
            mark_search_doc_dirty(conn, "page", &p);
        }
    }
    for p in pages {
        mark_search_doc_dirty(conn, "page", &p);
    }
}

pub fn has_formula_columns(conn: &Connection) -> rusqlite::Result<bool> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')",
        [],
        |r| r.get(0),
    )?;
    Ok(n > 0)
}

pub fn has_rollup_columns(conn: &Connection) -> rusqlite::Result<bool> {
    let c: i64 = conn.query_row("SELECT COUNT(*) FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'", [], |r| r.get(0))?;
    Ok(c > 0)
}

/// Recompute rollups for every table that defines at least one rollup column.
pub fn recompute_all_rollups(conn: &Connection) -> rusqlite::Result<()> {
    let mut tables: Vec<String> = {
        let mut stmt = conn.prepare("SELECT DISTINCT table_id FROM columns WHERE overlay = '' AND deleted = 0 AND config_json LIKE '%rollup%'")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    tables.sort();
    for tid in tables {
        recompute_rollups_for_table(conn, &tid)?;
    }
    Ok(())
}

/// Recompute every rollup column of `table_id` for the default overlay.
pub fn recompute_rollups_for_table(conn: &Connection, table_id: &str) -> rusqlite::Result<()> {
    // Rollup column definitions on this table.
    let cols: Vec<(String, Option<String>)> = {
        let mut stmt = conn.prepare("SELECT key, config_json FROM columns WHERE table_id = ?1 AND overlay = '' AND deleted = 0 AND config_json IS NOT NULL ORDER BY (sort_order IS NULL), sort_order, rowid")?;
        let rows = stmt.query_map(params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let rollups: Vec<(String, RollupSpec)> = cols
        .into_iter()
        .filter_map(|(key, cfg)| parse_rollup_spec(cfg.as_deref(), table_id, conn).map(|spec| (key, spec)))
        .collect();
    if rollups.is_empty() {
        return Ok(());
    }
    let row_ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND overlay = '' AND deleted = 0")?;
        let rows = stmt.query_map(params![table_id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let now = now_utc();
    // A forward rollup is inert when its relation column is no longer a live
    // edge_ref column on this table (the column was deleted or changed type).
    let live_relation = |relation: &str| -> bool {
        conn.query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.table_id = ?1 AND c.key = ?2 AND c.field_type = 'edge_ref' AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0",
            params![table_id, relation],
            |_| Ok(()),
        )
        .is_ok()
    };
    // A target field is live when the related table has a live column with
    // that key (scalar, set, edge_ref or rollup). `None` = no table scoping
    // known (legacy inbound) → read whatever exists.
    let target_field_live = |spec: &RollupSpec| -> bool {
        let Some(field) = spec.target_field.as_deref() else { return true };
        if field.is_empty() { return true; }
        conn.query_row(
            "SELECT 1 FROM columns c JOIN tables t ON t.id = c.table_id AND t.overlay = c.overlay
             WHERE c.key = ?1 AND c.deleted = 0 AND c.overlay = '' AND t.deleted = 0 LIMIT 1",
            params![field],
            |_| Ok(()),
        )
        .is_ok()
    };
    for row_id in &row_ids {
        // A rollup column on this row aggregates values of rows that point AT
        // this row through the relation field: live row_field_set members
        // whose `value` is this row id and whose `field_key` is the relation
        // key (any source table), mirrored by live edges (to_id = row_id,
        // relation = relation key). Both are derived from the same ops, so
        // either works; the set is consulted first, edges as the fallback.
        for (rollup_key, spec) in &rollups {
            if spec.direction == "forward" && !live_relation(&spec.relation) {
                let value = aggregate_rows(conn, &[], &RollupSpec { target_field: None, ..spec.clone() })?;
                conn.execute(
                    "INSERT INTO row_field_rollup (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                     ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                    params![row_id, rollup_key, value.map(|v| v.to_string()), now],
                )?;
                continue;
            }
            // forward: this row's own link members (row_field_set on the row,
            // edges fallback). inbound: rows pointing AT this row.
            let (member_sql, member_params): (&str, Vec<String>) = if spec.direction == "forward" {
                (
                    "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
                     AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
                    vec![row_id.clone(), spec.relation.clone()],
                )
            } else {
                (
                    "SELECT row_id FROM row_field_set WHERE overlay = '' AND field_key = ?2 AND value = ?1
                     AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY row_id",
                    vec![row_id.clone(), spec.relation.clone()],
                )
            };
            let mut members: Vec<String> = {
                let mut stmt = conn.prepare(member_sql)?;
                let rows = stmt.query_map(params![member_params[0], member_params[1]], |r| r.get::<_, String>(0))?;
                rows.filter_map(|r| r.ok()).collect()
            };
            if members.is_empty() {
                let (edge_sql, a, b) = if spec.direction == "forward" {
                    ("SELECT to_id FROM edges WHERE from_id = ?1 AND overlay = '' AND relation = ?2 AND deleted = 0 ORDER BY to_id", row_id.clone(), spec.relation.clone())
                } else {
                    ("SELECT from_id FROM edges WHERE to_id = ?1 AND overlay = '' AND relation = ?2 AND deleted = 0 ORDER BY from_id", row_id.clone(), spec.relation.clone())
                };
                let mut stmt = conn.prepare(edge_sql)?;
                let rows = stmt.query_map(params![a, b], |r| r.get::<_, String>(0))?;
                members = rows.filter_map(|r| r.ok()).collect();
            }
            // Resolve source rows (deleted rows are ignored).
            let target_ids: Vec<String> = members
                .into_iter()
                .filter(|id| {
                    conn.query_row("SELECT 1 FROM rows WHERE id = ?1 AND overlay = '' AND deleted = 0", params![id], |_| Ok(())).is_ok()
                })
                .collect();
            let value = if target_field_live(spec) {
                aggregate_rows(conn, &target_ids, &spec)?
            } else {
                aggregate_rows(conn, &[], &RollupSpec { target_field: None, ..spec.clone() })?
            };
            conn.execute(
                "INSERT INTO row_field_rollup (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                params![row_id, rollup_key, value.map(|v| v.to_string()), now],
            )?;
        }
    }
    Ok(())
}

fn target_scalar(conn: &Connection, row_id: &str, key: &str) -> Option<serde_json::Value> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = '' AND field_key = ?2 AND deleted = 0",
            params![row_id, key],
            |r| r.get(0),
        )
        .ok()
        .flatten();
    if let Some(t) = raw {
        return serde_json::from_str(&t).ok();
    }
    // Set-valued target fields contribute each live member (flattened).
    let mut stmt = conn
        .prepare(
            "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
             AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
        )
        .ok()?;
    let vals: Vec<serde_json::Value> = stmt
        .query_map(params![row_id, key], |r| r.get::<_, String>(0))
        .ok()?
        .filter_map(|r| r.ok())
        .map(serde_json::Value::String)
        .collect();
    if vals.is_empty() {
        // A rollup target field reads the computed rollup value.
        let raw: Option<String> = conn
            .query_row(
                "SELECT value_json FROM row_field_rollup WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                params![row_id, key],
                |r| r.get(0),
            )
            .ok()
            .flatten();
        raw.and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
    } else {
        Some(serde_json::Value::Array(vals))
    }
}

fn num_json(f: f64) -> serde_json::Value {
    if f.fract() == 0.0 && f.is_finite() {
        serde_json::json!(f as i64)
    } else {
        serde_json::json!(f)
    }
}

fn aggregate_rows(conn: &Connection, target_ids: &[String], spec: &RollupSpec) -> rusqlite::Result<Option<serde_json::Value>> {
    if spec.aggregate == "count" {
        return Ok(Some(serde_json::json!(target_ids.len())));
    }
    let key = spec.target_field.as_deref().unwrap_or("");
    let mut values: Vec<serde_json::Value> = Vec::new();
    for id in target_ids {
        if let Some(v) = target_scalar(conn, id, key) {
            match v {
                serde_json::Value::Array(items) => {
                    for item in items {
                        if !item.is_null() {
                            values.push(item);
                        }
                    }
                }
                serde_json::Value::Null => {}
                other => values.push(other),
            }
        }
    }
    let nums: Vec<f64> = values.iter().filter_map(|v| v.as_f64()).collect();
    let out: Option<serde_json::Value> = match spec.aggregate.as_str() {
        "sum" => {
            let s: f64 = nums.iter().sum();
            if nums.is_empty() {
                Some(serde_json::json!(0))
            } else if s.fract() == 0.0 && nums.iter().all(|n| n.fract() == 0.0) {
                Some(serde_json::json!(s as i64))
            } else {
                Some(serde_json::json!(s))
            }
        }
        "min" => {
            if !nums.is_empty() {
                let m = nums.iter().cloned().fold(f64::INFINITY, f64::min);
                Some(num_json(m))
            } else {
                values.iter().min_by(|a, b| a.to_string().cmp(&b.to_string())).cloned()
            }
        }
        "max" => {
            if !nums.is_empty() {
                let m = nums.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
                Some(num_json(m))
            } else {
                values.iter().max_by(|a, b| a.to_string().cmp(&b.to_string())).cloned()
            }
        }
        "avg" => {
            if nums.is_empty() {
                None
            } else {
                Some(num_json(nums.iter().sum::<f64>() / nums.len() as f64))
            }
        }
        "list" => {
            // Deterministic order independent of member-id hash order.
            values.sort_by(|a, b| {
                let ka = a.as_f64().unwrap_or(f64::INFINITY);
                let kb = b.as_f64().unwrap_or(f64::INFINITY);
                ka.partial_cmp(&kb).unwrap_or(std::cmp::Ordering::Equal).then_with(|| a.to_string().cmp(&b.to_string()))
            });
            Some(serde_json::Value::Array(values))
        }
        _ => None,
    };
    Ok(out)
}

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
