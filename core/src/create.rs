//! Write path: create pages (docs/*.md) and databases (log segments).
//! This is the first mutation path in the app; it keeps the on-disk format
//! rules: pages are markdown with YAML frontmatter, databases are immutable
//! checksummed NDJSON segments.
use crate::db;
use crate::row_model::{
    check_column_label, is_reserved_column_key, is_reserved_column_label,
    reserved_column_key_error,
};
use rusqlite::Connection;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

mod extensions;
mod browse;
mod views_config;
mod view_actions;
mod pages;
mod elements;
mod elements_meta;
mod columns;
mod templates_rows;
mod row_values;
mod lifecycle;
mod ordering;

pub use extensions::*;
pub use browse::*;
pub use views_config::*;
pub use view_actions::*;
pub use pages::*;
pub use elements::*;
pub use elements_meta::*;
pub use columns::*;
pub use templates_rows::*;
pub use row_values::*;
pub use lifecycle::*;
pub use ordering::*;

const RESERVED_FRONTMATTER: &[&str] = &["id", "title", "summary", "tags", "created_at", "updated_at", "created_by", "last_edited_by"];
const DEFAULT_FM_ORDER: &[&str] = &["title", "created_at", "updated_at", "created_by", "last_edited_by"];

/// Optional author override configured from Settings (set_author). Blank
/// clears it and falls back to the environment/system user name.
static AUTHOR_OVERRIDE: std::sync::OnceLock<std::sync::Mutex<Option<String>>> = std::sync::OnceLock::new();

fn author_override() -> &'static std::sync::Mutex<Option<String>> {
    AUTHOR_OVERRIDE.get_or_init(|| std::sync::Mutex::new(None))
}

/// Set (or clear with blank/None) the author name recorded in pages'
/// created_by / last_edited_by frontmatter.
pub fn set_author(name: Option<&str>) {
    let next = name.map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
    if let Ok(mut guard) = author_override().lock() {
        *guard = next;
    }
}

/// The local user name recorded as created_by / last_edited_by.
fn current_user() -> String {
    if let Ok(guard) = author_override().lock() {
        if let Some(name) = guard.as_deref() {
            if !name.is_empty() {
                return name.to_string();
            }
        }
    }
    std::env::var("BASELESS_AUTHOR")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| std::env::var("USER").ok())
        .or_else(|| std::env::var("USERNAME").ok())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "local".into())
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
    props.insert("created_by".into(), Value::String(user.clone()));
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
    crate::db::set_page_meta(sync_root, &id, &now, &user)?;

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

/// Create a throw-away extension database bound to `source_table_id`
/// (ADR-0084). The extension shares the source rows and starts with no extra
/// columns; it nests under its source in the sidebar.
pub fn create_extension(sync_root: &Path, conn: &mut Connection, source_table_id: &str, title: &str) -> Result<Created, String> {
    if title.trim().is_empty() {
        return Err("title is required".into());
    }
    if !table_exists_id(conn, source_table_id) {
        return Err(format!("database {source_table_id} not found"));
    }
    if crate::db::table_source_id(conn, source_table_id).is_some() {
        return Err("cannot extend an extension database: extensions are limited to one level".into());
    }
    let id = format!("TBL-{}", rand_hex(6));
    let mut fields = serde_json::Map::new();
    fields.insert("name".into(), json!(title));
    fields.insert("description".into(), json!(""));
    fields.insert("parent_id".into(), json!(source_table_id));
    fields.insert("source_table_id".into(), json!(source_table_id));
    let op = local_op_node(sync_root, &id, "table", "upsert", Value::Object(fields));
    let filename = write_segment_ops_returning(sync_root, vec![op])?;
    Ok(Created { id, path: format!("log/{filename}") })
}



fn norm_column_label(label: &str) -> String {
    label.trim().to_lowercase()
}

/// Live columns of a table as (id, key, label, field_type).
pub(crate) fn live_columns_of(conn: &Connection, table_id: &str) -> Vec<(String, String, String, String)> {
    conn.prepare("SELECT id, key, COALESCE(label, key), field_type FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Live extension tables bound to `source_table_id` as (id, name).
pub(crate) fn live_extensions_of(conn: &Connection, source_table_id: &str) -> Vec<(String, String)> {
    conn.prepare("SELECT id, COALESCE(name, 'Untitled') FROM tables WHERE source_table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY name COLLATE NOCASE, id")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![source_table_id], |r| Ok((r.get(0)?, r.get(1)?)))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Reject a column key/label that collides with the other namespace:
/// extension columns vs. their source columns, and source columns vs. any live
/// extension column of that source. Key comparison is exact; labels are
/// case-insensitive and trimmed.
fn check_column_namespace_conflicts(conn: &Connection, table_id: &str, key: &str, label: &str, exclude_column_id: Option<&str>) -> Result<(), String> {
    let norm_label = norm_column_label(label);
    let conflicts = |other_key: &str, other_label: &str, other_id: &str| -> bool {
        if exclude_column_id == Some(other_id) {
            return false;
        }
        key == other_key || norm_label == norm_column_label(other_label)
    };
    if let Some(source_id) = crate::db::table_source_id(conn, table_id) {
        for (id, skey, slabel, _) in live_columns_of(conn, &source_id) {
            if conflicts(&skey, &slabel, &id) {
                return Err(format!("column '{}' or label '{}' collides with source column '{}' in table {}", key, label, skey, source_id));
            }
        }
    } else {
        for (ext_id, _ext_name) in live_extensions_of(conn, table_id) {
            for (id, ekey, elabel, _) in live_columns_of(conn, &ext_id) {
                if conflicts(&ekey, &elabel, &id) {
                    return Err(format!("column '{}' or label '{}' collides with extension column '{}' in extension {}", key, label, ekey, ext_id));
                }
            }
        }
    }
    Ok(())
}

/// Validate extension-column restrictions: no formula/rollup, no reverse-column
/// creation, and no relation targets that are themselves extensions.
fn validate_extension_column_spec(conn: &Connection, field_type: &str, config: Option<&Value>, opts: &Value) -> Result<(), String> {
    if field_type == "formula" || field_type == "rollup" {
        return Err(format!("extension columns do not support {field_type} columns"));
    }
    if opts.get("create_reverse_column").and_then(|v| v.as_bool()).unwrap_or(false) {
        return Err("extension columns cannot create reverse relation columns".into());
    }
    if let Some(c) = config {
        if let Some(pt) = c.get("prop_type").and_then(|v| v.as_str()) {
            if pt == "formula" || pt == "rollup" {
                return Err(format!("extension columns do not support prop_type '{pt}'"));
            }
        }
        if c.get("formula").map(|v| !v.is_null()).unwrap_or(false) {
            return Err("extension columns do not support formula config".into());
        }
        if c.get("rollup").map(|v| !v.is_null()).unwrap_or(false) {
            return Err("extension columns do not support rollup config".into());
        }
        if let Some(tt) = c.pointer("/relation/target_table").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            if crate::db::table_source_id(conn, tt).is_some() {
                return Err(format!("relation target_table {tt} is an extension database"));
            }
        }
    }
    Ok(())
}

/// Storage field key for a logical column on `table_id`: extension columns are
/// namespaced as `__ext__/<extension_id>/<key>`, source columns stay plain.
pub(crate) fn column_storage_key(table_id: &str, is_extension: bool, key: &str) -> String {
    if is_extension {
        format!("__ext__/{table_id}/{key}")
    } else {
        key.to_string()
    }
}

/// Live columns of a table as (id, key, label, field_type, config_json,
/// sort_order) in display order.
fn live_columns_full(conn: &Connection, table_id: &str) -> Vec<(String, String, String, String, Option<String>, Option<i64>)> {
    conn.prepare("SELECT id, key, COALESCE(label, key), field_type, config_json, sort_order FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![table_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))
            })?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
}

/// Live columns of an extension as (id, key, label, field_type, config_json,
/// sort_order) in display order.
fn extension_columns_full(conn: &Connection, ext_id: &str) -> Vec<(String, String, String, String, Option<String>, Option<i64>)> {
    live_columns_full(conn, ext_id)
}

/// A column as seen in a table context. For an extension the source columns
/// are inherited read-only (storage key = plain source key), followed by the
/// extension's own columns (storage key = `__ext__/<ext>/<key>`).
#[derive(Clone)]
pub(crate) struct EffectiveColumn {
    pub id: String,
    pub key: String,
    pub label: String,
    pub field_type: String,
    pub config_json: Option<String>,
    pub sort_order: Option<i64>,
    pub storage_key: String,
    pub inherited: bool,
    pub read_only: bool,
}

/// Effective columns of a table in both source and extension contexts.
pub(crate) fn effective_columns(conn: &Connection, table_id: &str) -> Vec<EffectiveColumn> {
    if let Some(source_id) = crate::db::table_source_id(conn, table_id) {
        let mut out: Vec<EffectiveColumn> = Vec::new();
        for (id, key, label, field_type, config_json, sort_order) in live_columns_full(conn, &source_id) {
            out.push(EffectiveColumn {
                id,
                storage_key: key.clone(),
                key,
                label,
                field_type,
                config_json,
                sort_order,
                inherited: true,
                read_only: true,
            });
        }
        for (id, key, label, field_type, config_json, sort_order) in live_columns_full(conn, table_id) {
            let storage_key = column_storage_key(table_id, true, &key);
            out.push(EffectiveColumn {
                id,
                key,
                label,
                field_type,
                config_json,
                sort_order,
                storage_key,
                inherited: false,
                read_only: false,
            });
        }
        out
    } else {
        live_columns_full(conn, table_id)
            .into_iter()
            .map(|(id, key, label, field_type, config_json, sort_order)| {
                let storage_key = key.clone();
                EffectiveColumn {
                    id,
                    key,
                    label,
                    field_type,
                    config_json,
                    sort_order,
                    storage_key,
                    inherited: false,
                    read_only: false,
                }
            })
            .collect()
    }
}

/// Reject mutations through a locked table, and through an extension whose
/// source is locked (and vice versa for shared rows).
pub(crate) fn ensure_table_context_unlocked(conn: &Connection, table_id: &str) -> Result<(), String> {
    ensure_table_unlocked(conn, table_id)?;
    if let Some(source_id) = crate::db::table_source_id(conn, table_id) {
        ensure_table_unlocked(conn, &source_id)?;
    }
    Ok(())
}
