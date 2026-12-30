//! SQLite schema and connection setup.
use super::*;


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
pub(super) fn query_table_id(query_json: &str) -> Option<String> {
    let q: serde_json::Value = serde_json::from_str(query_json).ok()?;
    let tid = q.get("ast")?.get("source")?.get("table_id")?.as_str()?;
    if tid.is_empty() { None } else { Some(tid.to_string()) }
}

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let conn = Connection::open(path)?;
    let _ = conn.busy_timeout(std::time::Duration::from_secs(5));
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
