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

/// Hidden row fields stored alongside user columns in `row_field_scalar`.
const RESERVED_ROW_FIELD_KEYS: &[&str] = &["page", "position", "table_id"];
/// Row metadata keys emitted alongside label-keyed column values by `table`.
const RESERVED_ROW_METADATA_LABELS: &[&str] = &[
    "id", "page", "page_icon", "page_icon_image", "page_icon_color", "page_cover", "private",
];

/// Column keys with the reserved extension prefix or naming a hidden row field
/// are rejected on every table.
fn is_reserved_column_key(key: &str) -> bool {
    key.starts_with("__ext__/") || RESERVED_ROW_FIELD_KEYS.contains(&key)
}

fn reserved_column_key_error(key: &str) -> String {
    if key.starts_with("__ext__/") {
        "column keys beginning with '__ext__/' are reserved".into()
    } else {
        format!("column key '{key}' is reserved by the row model")
    }
}

/// Table row responses put column values under their labels and row metadata
/// under fixed keys; an exact collision would hide one of them.
fn is_reserved_column_label(label: &str) -> bool {
    RESERVED_ROW_METADATA_LABELS.contains(&label.trim())
}

fn check_column_label(label: &str) -> Result<(), String> {
    if is_reserved_column_label(label) {
        return Err(format!("column label '{}' is reserved by the row model", label.trim()));
    }
    Ok(())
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

/// The canonical table that owns rows for `table_id` (the source table for an
/// extension, otherwise the table itself).
fn row_owner_table(conn: &Connection, table_id: &str) -> String {
    crate::db::table_source_id(conn, table_id).unwrap_or_else(|| table_id.to_string())
}

fn live_set_members(conn: &Connection, row_id: &str, storage_key: &str) -> Vec<String> {
    conn.prepare(
        "SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
    )
    .and_then(|mut st| {
        let it = st.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0))?;
        Ok(it.filter_map(|r| r.ok()).collect())
    })
    .unwrap_or_default()
}

fn live_list_items(conn: &Connection, row_id: &str, storage_key: &str) -> Vec<String> {
    conn.prepare(
        "SELECT item_id FROM row_field_list WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0 ORDER BY pos, item_id",
    )
    .and_then(|mut st| {
        let it = st.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0))?;
        Ok(it.filter_map(|r| r.ok()).collect())
    })
    .unwrap_or_default()
}

fn live_scalar_value(conn: &Connection, row_id: &str, storage_key: &str) -> Option<Value> {
    conn.query_row(
        "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
        rusqlite::params![row_id, storage_key],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .and_then(|t| serde_json::from_str::<Value>(&t).ok())
}

fn column_has_live_value(conn: &Connection, row_id: &str, storage_key: &str, ftype: &str) -> bool {
    match ftype {
        "set" | "edge_ref" => !live_set_members(conn, row_id, storage_key).is_empty(),
        "ordered_list" => !live_list_items(conn, row_id, storage_key).is_empty(),
        _ => live_scalar_value(conn, row_id, storage_key).is_some_and(|v| !v.is_null()),
    }
}

fn row_unset_op(node: &str, row_id: &str, fields: Vec<String>) -> Value {
    json!({
        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(), "node_id": node,
        "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": fields,
    })
}

/// Append ops clearing every live value of one (possibly qualified) column.
/// Used before deleting an extension column and when discarding/merging an
/// extension, while the column definition is still resolvable.
fn push_column_value_clear_ops(
    sync_root: &Path,
    conn: &Connection,
    source_id: &str,
    storage_key: &str,
    ftype: &str,
    ops: &mut Vec<Value>,
) -> Result<(), String> {
    let row_ids = ordered_row_ids(conn, source_id);
    let node = crate::node::node_id(sync_root)?;
    for rid in row_ids {
        if !column_has_live_value(conn, &rid, storage_key, ftype) {
            continue;
        }
        match ftype {
            "set" | "edge_ref" => {
                ops.push(row_unset_op(&node, &rid, vec![storage_key.to_string()]));
            }
            "ordered_list" => {
                for item in live_list_items(conn, &rid, storage_key) {
                    ops.push(json!({
                        "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(), "node_id": node,
                        "entity_id": rid, "entity_type": "row", "op": "remove_element",
                        "field": storage_key, "element": item,
                    }));
                }
            }
            _ => {
                ops.push(row_unset_op(&node, &rid, vec![storage_key.to_string()]));
            }
        }
    }
    Ok(())
}

/// Ops that discard an extension: clear its qualified values (while its
/// columns still resolve), delete its columns and views, then delete the
/// extension table. Source rows, source columns/values and siblings untouched.
fn extension_discard_ops(sync_root: &Path, conn: &Connection, ext_id: &str) -> Result<Vec<Value>, String> {
    let Some(source_id) = crate::db::table_source_id(conn, ext_id) else {
        return Err(format!("database {ext_id} is not an extension"));
    };
    let mut ops: Vec<Value> = Vec::new();
    let cols = extension_columns_full(conn, ext_id);
    for (_col_id, key, _label, ftype, _cfg, _so) in &cols {
        let storage = column_storage_key(ext_id, true, key);
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, ftype, &mut ops)?;
    }
    for (col_id, _key, _label, _ftype, _cfg, _so) in &cols {
        ops.push(local_op_node(sync_root, col_id, "column", "del", json!({})));
    }
    let view_ids: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![ext_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for vid in view_ids {
        ops.push(local_op_node(sync_root, &vid, "view", "del", json!({})));
    }
    ops.push(local_op_node(sync_root, ext_id, "table", "del", json!({})));
    Ok(ops)
}

/// Extensions of a source that currently hold at least one live value for a row.
fn extensions_with_row_data(conn: &Connection, source_id: &str, row_id: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for (ext_id, name) in live_extensions_of(conn, source_id) {
        let has = extension_columns_full(conn, &ext_id).iter().any(|(_id, key, _label, ftype, _cfg, _so)| {
            let storage = column_storage_key(&ext_id, true, key);
            column_has_live_value(conn, row_id, &storage, ftype)
        });
        if has {
            out.push((ext_id, name));
        }
    }
    out
}

/// Preview or apply merging an extension into its source (ADR-0084).
pub fn merge_extension(sync_root: &Path, conn: &mut Connection, extension_id: &str, dry_run: bool) -> Result<Value, String> {
    let Some(source_id) = crate::db::table_source_id(conn, extension_id) else {
        return Err(format!("database {extension_id} is not an extension"));
    };
    ensure_table_unlocked(conn, extension_id)?;
    ensure_table_unlocked(conn, &source_id)?;
    let ext_cols = live_columns_full(conn, extension_id);
    let src_cols = live_columns_full(conn, &source_id);
    let mut sibling_cols: Vec<(String, String, String)> = Vec::new();
    for (sib_id, _sib_name) in live_extensions_of(conn, &source_id) {
        if sib_id == extension_id { continue; }
        for (_id, key, label, _ft, _cfg, _so) in live_columns_full(conn, &sib_id) {
            sibling_cols.push((sib_id.clone(), key, label));
        }
    }
    let mut conflicts: Vec<Value> = Vec::new();
    for (col_id, key, label, _ft, _cfg, _so) in &ext_cols {
        let norm = norm_column_label(label);
        for (_sid, skey, slabel, _sft, _scfg, _sso) in &src_cols {
            if key == skey || norm == norm_column_label(slabel) {
                conflicts.push(json!({
                    "column_id": col_id, "key": key, "label": label,
                    "conflicts_with": "source", "existing_key": skey, "existing_label": slabel,
                }));
            }
        }
        for (sib_id, skey, slabel) in &sibling_cols {
            if key == skey || norm == norm_column_label(slabel) {
                conflicts.push(json!({
                    "column_id": col_id, "key": key, "label": label,
                    "conflicts_with": "extension", "extension_id": sib_id,
                    "existing_key": skey, "existing_label": slabel,
                }));
            }
        }
    }
    let row_ids = ordered_row_ids(conn, &source_id);
    let mut rows_with_values = 0usize;
    let mut value_count = 0usize;
    for rid in &row_ids {
        let mut had = false;
        for (_col_id, key, _label, ftype, _cfg, _so) in &ext_cols {
            let storage = column_storage_key(extension_id, true, key);
            if column_has_live_value(conn, rid, &storage, ftype) {
                had = true;
                value_count += 1;
            }
        }
        if had { rows_with_values += 1; }
    }
    let columns_json: Vec<Value> = ext_cols
        .iter()
        .map(|(id, key, label, ftype, cfg, sort_order)| {
            json!({
                "id": id, "key": key, "label": label, "field_type": ftype,
                "config": cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()),
                "sort_order": sort_order,
            })
        })
        .collect();
    let preview = json!({
        "extension_id": extension_id,
        "source_table_id": source_id,
        "dry_run": dry_run,
        "can_merge": conflicts.is_empty(),
        "conflicts": conflicts,
        "columns": columns_json,
        "rows_with_values": rows_with_values,
        "values": value_count,
        "row_count": row_ids.len(),
    });
    if dry_run {
        return Ok(preview);
    }
    if !conflicts.is_empty() {
        let first_key = conflicts[0].get("key").and_then(|v| v.as_str()).unwrap_or("");
        return Err(format!("merge conflict: extension column '{}' collides with an existing column", first_key));
    }
    let mut ops: Vec<Value> = Vec::new();
    let ext_has_order = ext_cols.iter().any(|c| c.5.is_some());
    if ext_has_order {
        // Rewrite the whole resulting column order so moved columns stay last.
        let mut ordered: Vec<(String, String, String, String, Option<String>)> = Vec::new();
        for (id, key, label, ftype, cfg, _so) in &src_cols {
            ordered.push((id.clone(), key.clone(), label.clone(), ftype.clone(), cfg.clone()));
        }
        for (id, key, label, ftype, cfg, _so) in &ext_cols {
            ordered.push((id.clone(), key.clone(), label.clone(), ftype.clone(), cfg.clone()));
        }
        for (i, (id, key, label, ftype, cfg)) in ordered.iter().enumerate() {
            let mut fields = serde_json::Map::new();
            fields.insert("table_id".into(), json!(source_id));
            fields.insert("key".into(), json!(key));
            fields.insert("label".into(), json!(label));
            fields.insert("field_type".into(), json!(ftype));
            if let Some(c) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) {
                fields.insert("config".into(), c);
            }
            fields.insert("sort_order".into(), json!(i));
            ops.push(local_op_node(sync_root, id, "column", "upsert", Value::Object(fields)));
        }
    } else {
        for (id, key, label, ftype, cfg, _so) in &ext_cols {
            let mut fields = serde_json::Map::new();
            fields.insert("table_id".into(), json!(source_id));
            fields.insert("key".into(), json!(key));
            fields.insert("label".into(), json!(label));
            fields.insert("field_type".into(), json!(ftype));
            if let Some(c) = cfg.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) {
                fields.insert("config".into(), c);
            }
            ops.push(local_op_node(sync_root, id, "column", "upsert", Value::Object(fields)));
        }
    }
    // Copy live qualified values into plain source keys.
    for (_col_id, key, _label, ftype, _cfg, _so) in &ext_cols {
        let storage = column_storage_key(extension_id, true, key);
        for rid in &row_ids {
            match ftype.as_str() {
                "set" | "edge_ref" => {
                    for member in live_set_members(conn, rid, &storage) {
                        ops.push(json!({
                            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(),
                            "node_id": crate::node::node_id(sync_root)?,
                            "entity_id": rid, "entity_type": "row", "op": "add_element",
                            "field": key, "element": member,
                        }));
                    }
                }
                "ordered_list" => {
                    for (idx, item) in live_list_items(conn, rid, &storage).into_iter().enumerate() {
                        ops.push(json!({
                            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc_now(),
                            "node_id": crate::node::node_id(sync_root)?,
                            "entity_id": rid, "entity_type": "row", "op": "add_element",
                            "field": key, "element": item, "pos": format!("{:010}", idx),
                        }));
                    }
                }
                _ => {
                    if let Some(v) = live_scalar_value(conn, rid, &storage) {
                        if !v.is_null() {
                            let hlc = hlc_now();
                            let node = crate::node::node_id(sync_root)?;
                            let mut f = serde_json::Map::new();
                            f.insert(key.clone(), v);
                            let mut fh = serde_json::Map::new();
                            fh.insert(key.clone(), json!(hlc));
                            ops.push(json!({
                                "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                                "entity_id": rid, "entity_type": "row", "op": "upsert",
                                "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                            }));
                        }
                    }
                }
            }
        }
        // Tombstone/clear the qualified values while the merged column resolves.
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, ftype, &mut ops)?;
    }
    // Delete the extension's views, then the extension table itself.
    let view_ids: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![extension_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    for vid in view_ids {
        ops.push(local_op_node(sync_root, &vid, "view", "del", json!({})));
    }
    ops.push(local_op_node(sync_root, extension_id, "table", "del", json!({})));
    write_and_ingest(sync_root, conn, ops)?;
    let mut out = preview;
    if let Some(o) = out.as_object_mut() {
        o.insert("dry_run".into(), json!(false));
        o.insert("merged".into(), json!(true));
        o.insert("can_merge".into(), json!(true));
    }
    Ok(out)
}

/// Inline database blocks embedded in a page, summarized for the sidebar tree
/// (the source database plus its page-local views).
fn inline_databases_for_page(sync_root: &Path, rel: &str) -> Value {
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
pub const VIEW_TABS_POSITIONS: [&str; 2] = ["left", "top"];
pub const VIEW_TABS_VISIBILITIES: [&str; 3] = ["visible", "auto", "hidden"];
pub const VIEW_OPEN_MODES: [&str; 3] = ["page", "modal", "panel"];

pub fn table_view(conn: &Connection, table_id: &str) -> Value {
    let row: Option<(Option<String>, Option<String>, i64, Option<i64>, Option<i64>, Option<String>, Option<String>, i64, i64, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>)> = conn
        .query_row("SELECT density, font, toc, max_width, row_limit, view_tabs_position, view_tabs_visibility, hide_all_rows, show_view_counts, layout, list_items_json, board_json, open_mode, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?, r.get(9)?, r.get(10)?, r.get(11)?, r.get(12)?, r.get(13)?, r.get(14)?, r.get(15)?, r.get(16)?, r.get(17)?, r.get(18)?)))
        .ok();
    let (density, font, toc, max_width, row_limit, vt_pos, vt_vis, hide_all, show_counts, layout, list_items_json, board_json, open_mode, calendar_json, dashboard_json, timeline_json, row_formatting_json, page_layout_json, summaries_json) = row.unwrap_or((None, None, 1, None, None, None, None, 0, 1, None, None, None, None, None, None, None, None, None, None));
    let layout = layout.as_deref().filter(|l| VIEW_LAYOUTS.contains(l)).unwrap_or("table");
    let list_items: Value = list_items_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_array())
        .unwrap_or(Value::Null);
    let board: Value = board_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let calendar: Value = calendar_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let dashboard: Value = dashboard_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let timeline: Value = timeline_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let row_formatting: Value = row_formatting_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let page_layout: Value = page_layout_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let summaries: Value = summaries_json
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null);
    let density = density.as_deref().filter(|s| DENSITIES.contains(s)).unwrap_or("normal");
    let font = font.as_deref().filter(|s| FONTS.contains(s)).unwrap_or("sans");
    let max_width = max_width.filter(|w| *w >= MIN_MAX_WIDTH);
    let row_limit = row_limit.filter(|n| *n > 0);
    let view_tabs_position = vt_pos.as_deref().filter(|s| VIEW_TABS_POSITIONS.contains(s)).unwrap_or("left");
    let view_tabs_visibility = vt_vis.as_deref().filter(|s| VIEW_TABS_VISIBILITIES.contains(s)).unwrap_or("visible");
    let open_mode = open_mode.as_deref().filter(|m| VIEW_OPEN_MODES.contains(m));
    json!({
        "density": density, "font": font, "toc": toc != 0, "max_width": max_width, "row_limit": row_limit,
        "view_tabs_position": view_tabs_position, "view_tabs_visibility": view_tabs_visibility,
        "hide_all_rows": hide_all != 0,
        "show_view_counts": show_counts != 0,
        "layout": layout,
        "list_items": list_items,
        "board": board,
        "calendar": calendar,
        "dashboard": dashboard,
        "timeline": timeline,
        "row_formatting": row_formatting,
        "page_layout": page_layout,
        "summaries": summaries,
        "open_mode": open_mode,
    })
}

/// Saved view ids of a database in the persisted tab order (`view_order`),
/// filtered to live views of that table.
pub fn table_view_order(conn: &Connection, table_id: &str) -> Vec<String> {
    let raw: Option<String> = conn
        .query_row("SELECT view_order_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten();
    let parsed: Vec<String> = raw
        .as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .map(|v| v.as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default())
        .unwrap_or_default();
    let mut out = Vec::new();
    for id in parsed {
        let ok: bool = conn
            .query_row("SELECT 1 FROM views WHERE id = ?1 AND table_id = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![id, table_id], |_| Ok(()))
            .is_ok();
        if ok && !out.contains(&id) {
            out.push(id);
        }
    }
    out
}

/// Effective row limit of a database (positive integer) or None (unlimited).
pub fn table_row_limit(conn: &Connection, table_id: &str) -> Option<i64> {
    conn.query_row("SELECT row_limit FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get::<_, Option<i64>>(0))
        .ok()
        .flatten()
        .filter(|n| *n > 0)
}

/// Persisted active view id of a database (a `tables` row field), or null.
/// A stale id whose view was deleted or belongs to another table reads as null.
/// Stored sentinel for an explicit "All rows" choice (distinct from "unset",
/// which means the first tab is the default).
pub const ACTIVE_VIEW_ALL: &str = "__all__";

fn view_is_live(conn: &Connection, table_id: &str, id: &str) -> bool {
    conn.query_row("SELECT 1 FROM views WHERE id = ?1 AND table_id = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![id, table_id], |_| Ok(()))
        .is_ok()
}

/// The default tab: the first view tab when "All rows" is hidden and views
/// exist, else None (the "All rows" tab is first). `ordered` are the table's
/// live views in tab order.
fn default_tab_view(conn: &Connection, table_id: &str, ordered: &[String]) -> Option<String> {
    let hide_all: i64 = conn
        .query_row("SELECT hide_all_rows FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .unwrap_or(0);
    if hide_all != 0 && !ordered.is_empty() {
        Some(ordered[0].clone())
    } else {
        None
    }
}

/// Resolve the active view of a database: stored `"__all__"`/unset-with-All-
/// rows-explicit → None; a live stored view id → Some; unset (NULL) → the
/// default first tab.
pub fn active_view_id(conn: &Connection, table_id: &str) -> Option<String> {
    let stored: Option<String> = conn
        .query_row("SELECT active_view_id FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten()
        .filter(|s: &String| !s.is_empty());
    let ordered = ordered_view_ids(conn, table_id);
    match stored.as_deref() {
        None => default_tab_view(conn, table_id, &ordered),
        Some(ACTIVE_VIEW_ALL) => None,
        Some(id) => {
            if view_is_live(conn, table_id, id) {
                Some(id.to_string())
            } else {
                default_tab_view(conn, table_id, &ordered)
            }
        }
    }
}

/// Live view ids of a table in tab order: `view_order` first, remaining by
/// name (the same order `list_views` returns).
fn ordered_view_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    let order = table_view_order(conn, table_id);
    let mut by_name: Vec<String> = conn
        .prepare("SELECT id FROM views WHERE deleted = 0 AND overlay = '' AND table_id = ?1 ORDER BY name, id")
        .and_then(|mut st| st.query_map(rusqlite::params![table_id], |r| r.get::<_, String>(0)).map(|it| it.filter_map(|r| r.ok()).collect()))
        .unwrap_or_default();
    let mut out: Vec<String> = order;
    by_name.retain(|id| !out.contains(id));
    out.extend(by_name);
    out
}

/// Validate a view's sort spec: entries `{field: non-empty string, direction:
/// "asc"|"desc"}`.
fn validate_view_sort(sort: &Value) -> Result<(), String> {
    let Some(arr) = sort.as_array() else {
        return Err("sort must be an array".into());
    };
    for s in arr {
        let field = s.get("field").and_then(|f| f.as_str()).unwrap_or("");
        if field.trim().is_empty() {
            return Err("sort entry requires field".into());
        }
        let dir = s.get("direction").and_then(|d| d.as_str()).unwrap_or("asc");
        if dir != "asc" && dir != "desc" {
            return Err(format!("invalid sort direction '{dir}' (expected asc|desc)"));
        }
    }
    Ok(())
}

/// Validate a list layout `list_items` array (the List layout's per-row
/// display config): items are `{kind:"column", key, hidden?}`,
/// `{kind:"spacer", width}` (positive number), `{kind:"flex"}` or
/// `{kind:"separator"}`.
pub fn validate_list_items(v: &Value) -> Result<(), String> {
    let Some(arr) = v.as_array() else {
        return Err("list_items must be an array".into());
    };
    for it in arr {
        let Some(o) = it.as_object() else {
            return Err("list_items entries must be objects".into());
        };
        let kind = o.get("kind").and_then(|k| k.as_str()).unwrap_or("");
        match kind {
            "column" => {
                let key = o.get("key").and_then(|k| k.as_str()).unwrap_or("");
                if key.trim().is_empty() {
                    return Err("list_items column requires key".into());
                }
            }
            "spacer" => {
                let w = o.get("width").and_then(|w| w.as_f64()).unwrap_or(0.0);
                if !(w > 0.0 && w.is_finite()) {
                    return Err("list_items spacer requires a positive width".into());
                }
            }
            "flex" | "separator" => {}
            other => return Err(format!("unknown list_items kind '{other}'")),
        }
    }
    Ok(())
}

/// Validate a timeline layout config (ADR-0069): `{ v?, start?, end?,
/// zoom?, color_by?, properties?, show_property_names? }`. Structural and
/// forward-compatible: unknown keys are accepted/preserved, optional fields
/// may be null, zoom is restricted to the known zoom ids.
pub fn validate_timeline_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("timeline config must be an object".into());
    };
    for key in ["start", "end", "color_by"] {
        if let Some(val) = o.get(key) {
            if !val.is_null() {
                match val.as_str() {
                    Some(s) if !s.trim().is_empty() => {}
                    _ => return Err(format!("timeline.{key} must be a non-empty column key")),
                }
            }
        }
    }
    if let Some(z) = o.get("zoom") {
        if !z.is_null() {
            let Some(s) = z.as_str() else {
                return Err("timeline.zoom must be day|week|month|quarter|year".into());
            };
            if !["day", "week", "month", "quarter", "year"].contains(&s) {
                return Err(format!("unknown timeline.zoom '{s}' (expected day|week|month|quarter|year)"));
            }
        }
    }
    if let Some(props) = o.get("properties") {
        if !props.is_null() {
            let Some(arr) = props.as_array() else {
                return Err("timeline.properties must be an array of column keys".into());
            };
            if arr.len() > 64 {
                return Err("timeline.properties supports at most 64 keys".into());
            }
            for x in arr {
                match x.as_str() {
                    Some(s) if !s.trim().is_empty() => {}
                    _ => return Err("timeline.properties must be an array of column keys".into()),
                }
            }
        }
    }
    if let Some(show) = o.get("show_property_names") {
        if !show.is_null() && !show.is_boolean() {
            return Err("timeline.show_property_names must be a boolean".into());
        }
    }
    Ok(())
}

/// Palette colours allowed for row conditional formatting backgrounds.
pub const ROW_FORMAT_COLORS: [&str; 10] = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "cyan", "gray", "brown"];

/// Validate a row conditional formatting config:
/// `{ v?, rules: [{ id?, color, enabled?, filter }] }`. Rules are ordered
/// (first match wins); filters reuse the filter tree validation. Structural
/// and forward-compatible: unknown keys are accepted/preserved.
pub fn validate_row_formatting_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("row_formatting config must be an object".into());
    };
    let rules = match o.get("rules") {
        None | Some(Value::Null) => return Ok(()),
        Some(Value::Array(arr)) => arr,
        Some(_) => return Err("row_formatting.rules must be an array".into()),
    };
    if rules.len() > 100 {
        return Err("row_formatting supports at most 100 rules".into());
    }
    let mut ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    for rule in rules {
        let Some(ro) = rule.as_object() else {
            return Err("row_formatting rules must be objects".into());
        };
        match ro.get("id") {
            None | Some(Value::Null) => {}
            Some(Value::String(s)) if !s.trim().is_empty() => {
                if !ids.insert(s.clone()) {
                    return Err(format!("row_formatting rule id '{s}' is duplicated"));
                }
            }
            Some(_) => return Err("row_formatting rule id must be a non-empty string".into()),
        }
        match ro.get("color").and_then(|c| c.as_str()) {
            Some(c) if ROW_FORMAT_COLORS.contains(&c) => {}
            Some(c) => return Err(format!("invalid row_formatting color '{c}' (expected {})", ROW_FORMAT_COLORS.join("|"))),
            None => return Err("row_formatting rule requires a color".into()),
        }
        if let Some(en) = ro.get("enabled") {
            if !en.is_null() && !en.is_boolean() {
                return Err("row_formatting rule enabled must be a boolean".into());
            }
        }
        let Some(filter) = ro.get("filter") else {
            return Err("row_formatting rule requires a filter".into());
        };
        if !filter.is_object() {
            return Err("row_formatting rule filter must be an object".into());
        }
        crate::filters::validate_filter(filter).map_err(|e| format!("row_formatting filter: {e}"))?;
    }
    Ok(())
}

/// Valid table footer column summary aggregation ids (ADR-0092).
pub const TABLE_SUMMARY_AGGREGATIONS: [&str; 16] = [
    "filled", "empty", "unique", "sum", "avg", "median", "min", "max",
    "most_common", "checked", "unchecked", "percent_checked", "earliest",
    "latest", "total_items", "unique_items",
];

/// Validate a table footer summaries config: `{ <columnKey>: <aggregationId> }`.
pub fn validate_summaries_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("summaries config must be an object".into());
    };
    if o.len() > 128 {
        return Err("summaries supports at most 128 columns".into());
    }
    for (key, val) in o {
        if key.trim().is_empty() {
            return Err("summaries keys must be non-empty column keys".into());
        }
        let Some(agg) = val.as_str() else {
            return Err(format!("summaries.{key} must be an aggregation id"));
        };
        if !TABLE_SUMMARY_AGGREGATIONS.contains(&agg) {
            return Err(format!(
                "invalid summaries aggregation '{agg}' for column '{key}' (expected {})",
                TABLE_SUMMARY_AGGREGATIONS.join("|")
            ));
        }
    }
    Ok(())
}

/// Palette sizes/modes allowed for database row-page properties (ADR-0074).
pub const PAGE_PROPERTY_SIZES: [&str; 3] = ["normal", "large", "full"];
pub const PAGE_PROPERTY_MODES: [&str; 7] = ["default", "compact", "card", "stat", "callout", "meter", "records"];
pub const PAGE_STYLE_OPS: [&str; 7] = [">", ">=", "<", "<=", "=", "!=", "contains"];

/// Validate a database-wide row-page property layout config:
/// `{ v?, tabs?: [{ id?, name?, ... }], sections?: [{ id?, name?, tab?, properties?: [{ key, size?, mode?, ... }] }] }`.
pub fn validate_page_layout_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("page_layout config must be an object".into());
    };
    let mut tab_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    if let Some(tabs) = o.get("tabs") {
        let Some(arr) = tabs.as_array() else {
            return Err("page_layout.tabs must be an array".into());
        };
        if arr.len() > 20 {
            return Err("page_layout supports at most 20 tabs".into());
        }
        for tab in arr {
            let Some(to) = tab.as_object() else {
                return Err("page_layout tabs must be objects".into());
            };
            if let Some(id) = to.get("id") {
                match id.as_str() {
                    Some(s) if !s.trim().is_empty() => {
                        if !tab_ids.insert(s.to_string()) {
                            return Err(format!("page_layout tab id '{s}' is duplicated"));
                        }
                    }
                    _ => return Err("page_layout tab id must be a non-empty string".into()),
                }
            }
            if let Some(name) = to.get("name") {
                if !name.is_null() && !name.is_string() {
                    return Err("page_layout tab name must be a string".into());
                }
            }
        }
    }
    let mut section_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut property_keys: std::collections::HashSet<String> = std::collections::HashSet::new();
    if let Some(sections) = o.get("sections") {
        let Some(arr) = sections.as_array() else {
            return Err("page_layout.sections must be an array".into());
        };
        if arr.len() > 100 {
            return Err("page_layout supports at most 100 sections".into());
        }
        let mut prop_count = 0usize;
        for sec in arr {
            let Some(so) = sec.as_object() else {
                return Err("page_layout sections must be objects".into());
            };
            if let Some(id) = so.get("id") {
                match id.as_str() {
                    Some(s) if !s.trim().is_empty() => {
                        if !section_ids.insert(s.to_string()) {
                            return Err(format!("page_layout section id '{s}' is duplicated"));
                        }
                    }
                    _ => return Err("page_layout section id must be a non-empty string".into()),
                }
            }
            if let Some(name) = so.get("name") {
                if !name.is_null() && !name.is_string() {
                    return Err("page_layout section name must be a string".into());
                }
            }
            if let Some(tab) = so.get("tab") {
                if !tab.is_null() {
                    match tab.as_str() {
                        Some(s) if !s.trim().is_empty() => {}
                        _ => return Err("page_layout section tab must be a tab id or null".into()),
                    }
                }
            }
            if let Some(cols) = so.get("columns") {
                if !cols.is_null() && !matches!(cols.as_i64(), Some(1) | Some(2)) {
                    return Err("page_layout section columns must be 1 or 2".into());
                }
            }
            if let Some(collapsed) = so.get("collapsed") {
                if !collapsed.is_null() && !collapsed.is_boolean() {
                    return Err("page_layout section collapsed must be a boolean".into());
                }
            }
            if let Some(props) = so.get("properties") {
                let Some(parr) = props.as_array() else {
                    return Err("page_layout section properties must be an array".into());
                };
                prop_count += parr.len();
                if prop_count > 500 {
                    return Err("page_layout supports at most 500 properties".into());
                }
                for prop in parr {
                    let Some(po) = prop.as_object() else {
                        return Err("page_layout properties must be objects".into());
                    };
                    let Some(key) = po.get("key").and_then(|k| k.as_str()).map(|s| s.trim()).filter(|s| !s.is_empty()) else {
                        return Err("page_layout property key is required".into());
                    };
                    if !property_keys.insert(key.to_string()) {
                        return Err(format!("page_layout property '{key}' is duplicated"));
                    }
                    if let Some(size) = po.get("size") {
                        if !size.is_null() {
                            match size.as_str() {
                                Some(s) if PAGE_PROPERTY_SIZES.contains(&s) => {}
                                _ => return Err(format!("invalid page_layout property size '{}'", size.as_str().unwrap_or("?"))),
                            }
                        }
                    }
                    if let Some(mode) = po.get("mode") {
                        if !mode.is_null() {
                            match mode.as_str() {
                                Some(m) if PAGE_PROPERTY_MODES.contains(&m) => {}
                                _ => return Err(format!("invalid page_layout property mode '{}'", mode.as_str().unwrap_or("?"))),
                            }
                        }
                    }
                    if let Some(pinned) = po.get("pinned") {
                        if !pinned.is_null() && !pinned.is_boolean() {
                            return Err("page_layout property pinned must be a boolean".into());
                        }
                    }
                    if let Some(style) = po.get("style") {
                        if !style.is_null() {
                            let Some(style_obj) = style.as_object() else {
                                return Err("page_layout property style must be an object".into());
                            };
                            if let Some(rules) = style_obj.get("rules") {
                                if !rules.is_null() {
                                    let Some(rarr) = rules.as_array() else {
                                        return Err("page_layout property style rules must be an array".into());
                                    };
                                    if rarr.len() > 50 {
                                        return Err("page_layout property style supports at most 50 rules".into());
                                    }
                                    let mut rule_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
                                    for rule in rarr {
                                        let Some(ro) = rule.as_object() else {
                                            return Err("page_layout property style rules must be objects".into());
                                        };
                                        if let Some(id) = ro.get("id") {
                                            if !id.is_null() {
                                                match id.as_str() {
                                                    Some(s) if !s.trim().is_empty() => {
                                                        if !rule_ids.insert(s.to_string()) {
                                                            return Err(format!("page_layout style rule id '{s}' is duplicated"));
                                                        }
                                                    }
                                                    _ => return Err("page_layout style rule id must be a non-empty string".into()),
                                                }
                                            }
                                        }
                                        let Some(op) = ro.get("op").and_then(|v| v.as_str()) else {
                                            return Err("page_layout style rule op is required".into());
                                        };
                                        if !PAGE_STYLE_OPS.contains(&op) {
                                            return Err(format!("invalid page_layout style op '{op}'"));
                                        }
                                        let Some(color) = ro.get("color").and_then(|v| v.as_str()) else {
                                            return Err("page_layout style rule color is required".into());
                                        };
                                        if !ROW_FORMAT_COLORS.contains(&color) {
                                            return Err(format!("invalid page_layout style color '{color}'"));
                                        }
                                        let Some(value) = ro.get("value") else {
                                            return Err("page_layout style rule value is required".into());
                                        };
                                        if matches!(op, ">" | ">=" | "<" | "<=") {
                                            if value.as_f64().is_none() {
                                                return Err("page_layout numeric style rule value must be a number".into());
                                            }
                                        } else if op == "contains" {
                                            if value.as_str().map(|s| s.trim().is_empty()).unwrap_or(true) {
                                                return Err("page_layout contains style rule value must be a non-empty string".into());
                                            }
                                        } else {
                                            let ok = value.is_number() || value.is_boolean() || value.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false);
                                            if !ok {
                                                return Err("page_layout style rule value must be a number, string or boolean".into());
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

/// Read the database-wide page property layout (or null).
pub fn table_page_layout(conn: &Connection, table_id: &str) -> Value {
    let raw: Option<String> = conn
        .query_row("SELECT page_layout_json FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .ok()
        .flatten();
    raw.as_deref()
        .and_then(|t| serde_json::from_str::<Value>(t).ok())
        .filter(|v| v.is_object())
        .unwrap_or(Value::Null)
}

/// Create or update a saved view of a database (ADR-0017). The view's filter
/// tree, visible columns and sort live in `views.query_json.ast` (plus
/// `visible_columns_json`, which `view` projects). Persisted as a `view`
/// upsert op through the op-log; respects locks/readonly.
pub const VIEW_LAYOUTS: [&str; 6] = ["table", "list", "board", "calendar", "dashboard", "timeline"];

/// Validate a board layout config (ADR-0018): `{ by?: column key,
/// card_size?: "small"|"medium"|"large", properties?: [column keys],
/// show_cover?: bool, hidden_options?: [option names], order?: [option names] }`.
/// null / absent fields are allowed (they mean defaults / cleared).
pub fn validate_board_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("board config must be an object".into());
    };
    if let Some(by) = o.get("by") {
        if !by.is_null() {
            match by.as_str() {
                Some(s) if !s.trim().is_empty() => {}
                _ => return Err("board.by must be a column key".into()),
            }
        }
    }
    if let Some(cs) = o.get("card_size") {
        if !cs.is_null() {
            let Some(s) = cs.as_str() else { return Err("board.card_size must be small|medium|large".into()); };
            if !["small", "medium", "large"].contains(&s) {
                return Err(format!("invalid board.card_size '{s}' (expected small|medium|large)"));
            }
        }
    }
    if let Some(sc) = o.get("show_cover") {
        if !sc.is_null() && !sc.is_boolean() {
            return Err("board.show_cover must be a boolean".into());
        }
    }
    if let Some(cc) = o.get("colored_cards") {
        if !cc.is_null() && !cc.is_boolean() {
            return Err("board.colored_cards must be a boolean".into());
        }
    }
    let key_list = |k: &str| -> Result<(), String> {
        match o.get(k) {
            None | Some(Value::Null) => Ok(()),
            Some(Value::Array(arr)) => {
                for x in arr {
                    if !x.is_string() {
                        return Err(format!("board.{k} must be an array of strings"));
                    }
                }
                Ok(())
            }
            Some(_) => Err(format!("board.{k} must be an array of strings")),
        }
    };
    key_list("properties")?;
    key_list("hidden_options")?;
    key_list("order")?;
    Ok(())
}

/// Validate a calendar layout config (ADR-0060, ADR-0061):
/// `{ dates?: [column keys], properties?: [column keys],
/// show_property_names?: bool }`. `dates` absent/null means all date fields;
/// an explicit array selects them. `properties` are the columns shown on date
/// cards and `show_property_names` controls whether their names (and the date
/// field name) are shown alongside values.
pub fn validate_calendar_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("calendar config must be an object".into());
    };
    for key in ["dates", "properties"] {
        if let Some(list) = o.get(key) {
            if !list.is_null() {
                let Some(arr) = list.as_array() else {
                    return Err(format!("calendar.{key} must be an array of column keys"));
                };
                for x in arr {
                    match x.as_str() {
                        Some(s) if !s.trim().is_empty() => {}
                        _ => return Err(format!("calendar.{key} must be an array of column keys")),
                    }
                }
            }
        }
    }
    if let Some(show) = o.get("show_property_names") {
        if !show.is_null() && !show.is_boolean() {
            return Err("calendar.show_property_names must be a boolean".into());
        }
    }
    Ok(())
}

/// Validate a dashboard layout config (ADR-0068): `{ v?, columns?,
/// widgets?: [ { id?, kind, title?, span?, filter?, ...chart/metric fields } ] }`.
/// Structural and forward-compatible: unknown widget kinds and unknown keys
/// are accepted and preserved, chart enums are not checked here (the renderer
/// normalizes them like chart blocks), and incomplete widgets are allowed so
/// partial drafts survive. `null` clears an optional value.
pub fn validate_dashboard_config(v: &Value) -> Result<(), String> {
    let Some(o) = v.as_object() else {
        return Err("dashboard config must be an object".into());
    };
    if let Some(cols) = o.get("columns") {
        if !cols.is_null() {
            let Some(n) = cols.as_i64() else {
                return Err("dashboard.columns must be 2, 3 or 4".into());
            };
            if !(2..=4).contains(&n) {
                return Err("dashboard.columns must be 2, 3 or 4".into());
            }
        }
    }
    let widgets = match o.get("widgets") {
        None | Some(Value::Null) => None,
        Some(Value::Array(arr)) => Some(arr),
        Some(_) => return Err("dashboard.widgets must be an array".into()),
    };
    let Some(widgets) = widgets else { return Ok(()); };
    if widgets.len() > 64 {
        return Err("dashboard.widgets supports at most 64 widgets".into());
    }
    let mut ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    for w in widgets {
        let Some(wo) = w.as_object() else {
            return Err("dashboard.widgets entries must be objects".into());
        };
        let kind = match wo.get("kind").and_then(|k| k.as_str()) {
            Some(k) if !k.trim().is_empty() => k,
            _ => return Err("dashboard widgets require a non-empty kind".into()),
        };
        match wo.get("id") {
            None | Some(Value::Null) => {}
            Some(Value::String(s)) if !s.trim().is_empty() => {
                if !ids.insert(s.clone()) {
                    return Err(format!("dashboard widget id '{s}' is duplicated"));
                }
            }
            Some(_) => return Err("dashboard widget id must be a non-empty string".into()),
        }
        if let Some(t) = wo.get("title") {
            if !t.is_null() && !t.is_string() {
                return Err("dashboard widget title must be a string".into());
            }
        }
        if let Some(sp) = wo.get("span") {
            if !sp.is_null() {
                let valid = match sp {
                    Value::String(s) if s == "full" => true,
                    Value::Number(n) => n.as_i64().map(|x| (1..=4).contains(&x)).unwrap_or(false),
                    _ => false,
                };
                if !valid {
                    return Err("dashboard widget span must be 1-4 or \"full\"".into());
                }
            }
        }
        if let Some(f) = wo.get("filter") {
            if !f.is_null() {
                crate::filters::validate_filter(f).map_err(|e| format!("dashboard widget filter: {e}"))?;
            }
        }
        match kind {
            "chart" => {
                for key in ["type", "x", "y", "value2", "size", "groupBy", "aggregation", "palette", "legendPosition"] {
                    if let Some(val) = wo.get(key) {
                        if !val.is_null() && !val.is_string() {
                            return Err(format!("dashboard chart.{key} must be a string"));
                        }
                    }
                }
                for key in ["legend", "stacked"] {
                    if let Some(val) = wo.get(key) {
                        if !val.is_null() && !val.is_boolean() {
                            return Err(format!("dashboard chart.{key} must be a boolean"));
                        }
                    }
                }
            }
            "metric" => {
                if let Some(val) = wo.get("aggregation") {
                    if !val.is_null() && !val.is_string() {
                        return Err("dashboard metric.aggregation must be a string".into());
                    }
                }
                if let Some(val) = wo.get("field") {
                    if !val.is_null() && !val.is_string() {
                        return Err("dashboard metric.field must be a string".into());
                    }
                }
            }
            _ => {}
        }
    }
    Ok(())
}

pub fn upsert_view(sync_root: &Path, conn: &mut Connection, id: Option<&str>, table_id: Option<&str>, name: Option<&str>, filter: Option<&Value>, visible_columns: Option<&Value>, sort: Option<&Value>, group_by: Option<&Value>, hidden_groups: Option<&Value>, hide_ungrouped: Option<bool>, group_order: Option<&Value>, icon: Option<&Value>, layout: Option<&str>, list_items: Option<&Value>, hidden_columns: Option<&Value>, board: Option<&Value>, calendar: Option<&Value>, dashboard: Option<&Value>, timeline: Option<&Value>, row_formatting: Option<&Value>, summaries: Option<&Value>, open_mode: Option<Option<&str>>) -> Result<Value, String> {
    let existing: Option<(String, String, String, String)> = id.and_then(|vid| {
        conn.query_row("SELECT table_id, name, query_json, layout FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| {
            Ok((r.get::<_, Option<String>>(0)?.unwrap_or_default(), r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?))
        })
        .ok()
    });
    let view_id = match id {
        Some(vid) => {
            if vid.is_empty() {
                return Err("upsert_view: empty id".into());
            }
            vid.to_string()
        }
        None => format!("VIEW-{}", rand_hex(8)),
    };
    let tid = match (&existing, table_id) {
        (Some((owner, _, _, _)), Some(given)) if given != owner => {
            return Err(format!("view {view_id} belongs to table {owner}"));
        }
        (Some((owner, _, _, _)), _) => owner.clone(),
        (None, Some(given)) if !given.is_empty() => given.to_string(),
        (None, Some(_)) => return Err("upsert_view requires args.tableId".into()),
        (None, _) => return Err("upsert_view requires args.tableId".into()),
    };
    if !database_exists(conn, &tid) {
        return Err(format!("database {tid} not found"));
    }
    ensure_table_unlocked(conn, &tid)?;

    if existing.is_none() && id.is_some() {
        // Updating a missing/deleted view: reject rather than resurrect under a stale id.
        return Err(format!("view {view_id} not found"));
    }

    let prev_name = existing.as_ref().map(|(_, n, _, _)| n.clone());
    let prev_layout = existing.as_ref().map(|(_, _, _, l)| l.clone());
    let prev_query: Option<Value> = existing
        .as_ref()
        .and_then(|(_, _, qj, _)| serde_json::from_str::<Value>(qj).ok());
    let prev_filter = prev_query.as_ref().and_then(|q| q.pointer("/ast/filter")).cloned();
    let prev_visible = prev_query.as_ref().and_then(|q| q.pointer("/ast/select")).cloned();
    let prev_hidden_columns = prev_query.as_ref().and_then(|q| q.pointer("/ast/hidden_columns")).cloned();
    let prev_sort = prev_query.as_ref().and_then(|q| q.pointer("/ast/sort")).cloned();
    let prev_group_by = prev_query.as_ref().and_then(|q| q.pointer("/ast/group_by")).cloned();
    let prev_list_items = prev_query.as_ref().and_then(|q| q.pointer("/ast/list_items")).cloned();
    let prev_board = prev_query.as_ref().and_then(|q| q.pointer("/ast/board")).cloned();
    let prev_calendar = prev_query.as_ref().and_then(|q| q.pointer("/ast/calendar")).cloned();
    let prev_dashboard = prev_query.as_ref().and_then(|q| q.pointer("/ast/dashboard")).cloned();
    let prev_timeline = prev_query.as_ref().and_then(|q| q.pointer("/ast/timeline")).cloned();
    let prev_row_formatting = prev_query.as_ref().and_then(|q| q.pointer("/ast/row_formatting")).cloned();
    let prev_summaries = prev_query.as_ref().and_then(|q| q.pointer("/ast/summaries")).cloned();
    let prev_open_mode = prev_query.as_ref().and_then(|q| q.pointer("/ast/open_mode")).and_then(|v| v.as_str()).map(|s| s.to_string());

    let name_final = match name {
        Some(n) => {
            if n.trim().is_empty() {
                return Err("view name is required".into());
            }
            n.to_string()
        }
        None => prev_name.clone().ok_or("view name is required")?,
    };
    let filter_final: Value = match filter {
        Some(f) => {
            crate::filters::validate_filter(f)?;
            f.clone()
        }
        None => prev_filter.unwrap_or_else(|| json!({"combinator": "and", "children": []})),
    };
    let visible_final: Option<Value> = match visible_columns {
        Some(v) if v.is_null() => None,
        Some(v) => match v.as_array() {
            Some(arr) => {
                let cols: Vec<Value> = arr.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect();
                if cols.is_empty() { None } else { Some(Value::Array(cols)) }
            }
            None => return Err("visible_columns must be an array".into()),
        },
        None => prev_visible.clone().filter(|v| v.as_array().map(|a| !a.is_empty()).unwrap_or(false)),
    };
    // hidden_columns: the hidden keys in their list order (the visible keys
    // are `visible_columns`; the divider is their boundary). Absent keeps;
    // null/[] clears.
    let hidden_columns_final: Vec<Value> = match hidden_columns {
        Some(v) if v.is_null() => Vec::new(),
        Some(v) => match v.as_array() {
            Some(arr) => {
                let mut out: Vec<Value> = Vec::new();
                for x in arr {
                    let k = x.as_str().ok_or("hidden_columns must be an array of column keys")?;
                    if !out.iter().any(|o| o.as_str() == Some(k)) { out.push(json!(k)); }
                }
                // A column cannot be both visible and hidden: visible wins.
                if let Some(vis) = visible_final.as_ref().and_then(|v| v.as_array()) {
                    out.retain(|k| !vis.iter().any(|v| v.as_str() == k.as_str()));
                }
                out
            }
            None => return Err("hidden_columns must be an array of column keys".into()),
        },
        None => prev_hidden_columns.as_ref().and_then(|v| v.as_array()).cloned().unwrap_or_default()
            .into_iter()
            .filter(|k| visible_final.as_ref().and_then(|v| v.as_array()).map(|vis| !vis.iter().any(|v| v == k)).unwrap_or(true))
            .collect(),
    };
    let sort_final: Option<Value> = match sort {
        Some(v) if v.is_null() => None,
        Some(v) => {
            validate_view_sort(v)?;
            Some(v.clone())
        }
        None => prev_sort.clone().filter(|v| v.is_array()),
    };

    // Group display (ADR-0017 §7): hidden_groups: [key], hide_ungrouped: bool,
    // group_order: [key]. Absent = keep previous; null/[] clears.
    let validate_key_list = |v: &Value, name: &str| -> Result<Vec<String>, String> {
        let Some(arr) = v.as_array() else { return Err(format!("{name} must be an array of strings")); };
        let mut out = Vec::new();
        for x in arr {
            match x.as_str() {
                Some(s) => out.push(s.to_string()),
                None => return Err(format!("{name} must be an array of strings")),
            }
        }
        Ok(out)
    };
    let prev_hidden = prev_query.as_ref().and_then(|q| q.pointer("/ast/hidden_groups")).and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect::<Vec<_>>());
    let prev_hide_ungrouped = prev_query.as_ref().and_then(|q| q.pointer("/ast/hide_ungrouped")).and_then(|v| v.as_bool());
    let prev_group_order = prev_query.as_ref().and_then(|q| q.pointer("/ast/group_order")).and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(|s| json!(s))).collect::<Vec<_>>());
    // icon: absent = keep; null/"" = clear; string (material:name or emoji) = set.
    let prev_icon: Option<String> = id.and_then(|vid| {
        conn.query_row("SELECT icon FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| r.get::<_, Option<String>>(0)).ok().flatten()
    });
    let icon_final: Option<String> = match icon {
        Some(Value::Null) => None,
        Some(v) => match v.as_str() {
            Some(s) if s.trim().is_empty() => None,
            Some(s) => Some(s.to_string()),
            None => return Err("view icon must be a string or null".into()),
        },
        None => prev_icon.clone().filter(|s| !s.is_empty()),
    };
    let hidden_groups_final: Vec<Value> = match hidden_groups {
        Some(Value::Null) => Vec::new(),
        Some(v) => validate_key_list(v, "hidden_groups")?.into_iter().map(|s| json!(s)).collect(),
        None => prev_hidden.clone().unwrap_or_default(),
    };
    let hide_ungrouped_final: bool = hide_ungrouped.unwrap_or(prev_hide_ungrouped.unwrap_or(false));
    let group_order_final: Vec<Value> = match group_order {
        Some(Value::Null) => Vec::new(),
        Some(v) => validate_key_list(v, "group_order")?.into_iter().map(|s| json!(s)).collect(),
        None => prev_group_order.clone().unwrap_or_default(),
    };

    let group_by_final: Option<Value> = match group_by {
        Some(v) if v.is_null() => None,
        Some(v) => {
            crate::filters::validate_group_by(v)?;
            Some(v.clone())
        }
        None => prev_group_by.filter(|v| v.is_object()),
    };
    let layout_final: String = match layout {
        Some(l) => {
            if !VIEW_LAYOUTS.contains(&l) {
                return Err(format!("unknown view layout '{l}' (expected table|list|board|calendar|dashboard|timeline)"));
            }
            l.to_string()
        }
        None => prev_layout.clone().filter(|l| VIEW_LAYOUTS.contains(&l.as_str())).unwrap_or_else(|| "table".into()),
    };
    // Board config (ADR-0018): absent keeps; null clears; object replaces.
    let board_final: Option<Value> = match board {
        Some(Value::Null) => None,
        Some(v) => {
            validate_board_config(v)?;
            Some(v.clone())
        }
        None => prev_board.filter(|v| v.is_object()),
    };
    let calendar_final: Option<Value> = match calendar {
        Some(Value::Null) => None,
        Some(v) => {
            validate_calendar_config(v)?;
            Some(v.clone())
        }
        None => prev_calendar.filter(|v| v.is_object()),
    };
    let dashboard_final: Option<Value> = match dashboard {
        Some(Value::Null) => None,
        Some(v) => {
            validate_dashboard_config(v)?;
            Some(v.clone())
        }
        None => prev_dashboard.filter(|v| v.is_object()),
    };
    let timeline_final: Option<Value> = match timeline {
        Some(Value::Null) => None,
        Some(v) => {
            validate_timeline_config(v)?;
            Some(v.clone())
        }
        None => prev_timeline.filter(|v| v.is_object()),
    };
    let row_formatting_final: Option<Value> = match row_formatting {
        Some(Value::Null) => None,
        Some(v) => {
            validate_row_formatting_config(v)?;
            Some(v.clone())
        }
        None => prev_row_formatting.filter(|v| v.is_object()),
    };
    let summaries_final: Option<Value> = match summaries {
        Some(Value::Null) => None,
        Some(v) => {
            validate_summaries_config(v)?;
            Some(v.clone())
        }
        None => prev_summaries.filter(|v| v.is_object()),
    };
    let list_items_final: Option<Value> = match list_items {
        Some(Value::Null) => None,
        Some(v) => {
            validate_list_items(v)?;
            Some(v.clone())
        }
        None => prev_list_items.filter(|v| v.is_array()),
    };
    let open_mode_final: Option<String> = match open_mode {
        Some(Some(m)) => {
            if !VIEW_OPEN_MODES.contains(&m) {
                return Err(format!("unknown open_mode '{m}' (expected page|modal|panel)"));
            }
            Some(m.to_string())
        }
        Some(None) => None,
        None => prev_open_mode.filter(|m| VIEW_OPEN_MODES.contains(&m.as_str())),
    };
    let mut ast = serde_json::Map::new();
    ast.insert("source".into(), json!({"kind": "table", "table_id": tid}));
    ast.insert("filter".into(), filter_final.clone());
    if let Some(cols) = &visible_final {
        ast.insert("select".into(), cols.clone());
    }
    if !hidden_columns_final.is_empty() {
        ast.insert("hidden_columns".into(), Value::Array(hidden_columns_final.clone()));
    }
    if let Some(s) = &sort_final {
        ast.insert("sort".into(), s.clone());
    }
    if let Some(g) = &group_by_final {
        ast.insert("group_by".into(), g.clone());
    }
    if !hidden_groups_final.is_empty() {
        ast.insert("hidden_groups".into(), Value::Array(hidden_groups_final.clone()));
    }
    if hide_ungrouped_final {
        ast.insert("hide_ungrouped".into(), Value::Bool(true));
    }
    if !group_order_final.is_empty() {
        ast.insert("group_order".into(), Value::Array(group_order_final.clone()));
    }
    if let Some(li) = &list_items_final {
        ast.insert("list_items".into(), li.clone());
    }
    if let Some(b) = &board_final {
        ast.insert("board".into(), b.clone());
    }
    if let Some(c) = &calendar_final {
        ast.insert("calendar".into(), c.clone());
    }
    if let Some(d) = &dashboard_final {
        ast.insert("dashboard".into(), d.clone());
    }
    if let Some(t) = &timeline_final {
        ast.insert("timeline".into(), t.clone());
    }
    if let Some(rf) = &row_formatting_final {
        ast.insert("row_formatting".into(), rf.clone());
    }
    if let Some(sm) = &summaries_final {
        ast.insert("summaries".into(), sm.clone());
    }
    if let Some(m) = &open_mode_final {
        ast.insert("open_mode".into(), json!(m));
    }
    let query = json!({"ast": Value::Object(ast)});
    let mut fields = serde_json::Map::new();
    fields.insert("name".into(), json!(name_final));
    fields.insert("layout".into(), json!(layout_final));
    fields.insert("table_id".into(), json!(tid));
    fields.insert("query".into(), query);
    // Always written: null clears, absent keeps (db.rs knows the difference).
    match &icon_final {
        Some(i) => fields.insert("icon".into(), json!(i)),
        None => fields.insert("icon".into(), Value::Null),
    };
    if let Some(cols) = &visible_final {
        fields.insert("visible_columns".into(), cols.clone());
    } else {
        // Explicit null clears a previous projection on the SQL mirror.
        fields.insert("visible_columns".into(), Value::Null);
    }
    let op = local_op_node(sync_root, &view_id, "view", "upsert", Value::Object(fields));
    write_segment_ops(sync_root, vec![op])?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;

    Ok(json!({
        "id": view_id, "table_id": tid, "name": name_final,
        "filter": filter_final,
        "visible_columns": visible_final.unwrap_or(Value::Null),
        "hidden_columns": Value::Array(hidden_columns_final),
        "sort": sort_final.unwrap_or(Value::Null),
        "group_by": group_by_final.unwrap_or(Value::Null),
        "hidden_groups": Value::Array(hidden_groups_final),
        "hide_ungrouped": hide_ungrouped_final,
        "group_order": Value::Array(group_order_final),
        "icon": match &icon_final { Some(i) => json!(i), None => Value::Null },
        "layout": layout_final,
        "list_items": list_items_final.unwrap_or(Value::Null),
        "board": board_final.unwrap_or(Value::Null),
        "calendar": calendar_final.unwrap_or(Value::Null),
        "dashboard": dashboard_final.unwrap_or(Value::Null),
        "timeline": timeline_final.unwrap_or(Value::Null),
        "row_formatting": row_formatting_final.unwrap_or(Value::Null),
        "summaries": summaries_final.unwrap_or(Value::Null),
        "open_mode": match &open_mode_final { Some(m) => json!(m), None => Value::Null },
    }))
}

/// Soft-delete a saved view. If it was its table's active view, the active
/// view is cleared in the same segment. Respects the table's lock.
pub fn delete_view(sync_root: &Path, conn: &mut Connection, id: &str) -> Result<Value, String> {
    let tid: String = conn
        .query_row("SELECT table_id FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![id], |r| r.get::<_, Option<String>>(0))
        .ok()
        .flatten()
        .filter(|t| !t.is_empty())
        .ok_or_else(|| format!("view {id} not found"))?;
    if !database_exists(conn, &tid) {
        return Err(format!("database {tid} not found"));
    }
    ensure_table_unlocked(conn, &tid)?;
    let active_id: Option<String> = conn
        .query_row("SELECT active_view_id FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![tid], |r| r.get(0))
        .ok()
        .flatten();
    let mut ops = Vec::new();
    if active_id.as_deref() == Some(id) {
        ops.push(local_op_node(sync_root, &tid, "table", "upsert", json!({"active_view_id": null})));
    }
    ops.push(local_op_node(sync_root, id, "view", "del", json!({})));
    write_segment_ops(sync_root, ops)?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"deleted": id}))
}

/// Select the active view of a database (null/"" = all rows). Persisted as a
/// `table` field in the op-log; respects lock/readonly.
pub fn set_view(sync_root: &Path, conn: &mut Connection, table_id: &str, view_id: Option<&str>) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let view_id = view_id.filter(|s| !s.is_empty() && *s != ACTIVE_VIEW_ALL);
    if let Some(vid) = view_id {
        let owner: Option<String> = conn
            .query_row("SELECT table_id FROM views WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![vid], |r| r.get(0))
            .ok()
            .flatten();
        match owner.as_deref() {
            None => return Err(format!("view {vid} not found")),
            Some(o) if o != table_id => return Err(format!("view {vid} does not belong to table {table_id}")),
            Some(_) => {}
        }
    }
    // Explicit "All rows" is stored as a sentinel so it is distinct from
    // "never chosen" (which defaults to the first tab).
    let stored = view_id.unwrap_or(ACTIVE_VIEW_ALL);
    write_table_fields_segment(sync_root, table_id, json!({"active_view_id": stored}))?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    let resolved = active_view_id(conn, table_id);
    Ok(json!({"active_view_id": resolved}))
}

/// Persist the tab order of a database's saved views (`ids`: view ids in
/// display order; unknown ids ignored, omitted live views keep name order
/// after the listed ones).
pub fn reorder_views(sync_root: &Path, conn: &mut Connection, table_id: &str, ids: &[String]) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let mut out: Vec<String> = Vec::new();
    for id in ids {
        if !out.contains(id) && view_is_live(conn, table_id, id) {
            out.push(id.clone());
        }
    }
    write_table_fields_segment(sync_root, table_id, json!({"view_order": out}))?;
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({"ids": out}))
}

/// Minimum allowed per-view manual max width (px). There is no upper limit.
pub const MIN_MAX_WIDTH: i64 = 320;

/// Set per-view layout options on a page (frontmatter) or database (table op).
/// Only the provided fields are updated; values are validated. Respects locks.
pub fn set_view_options(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, density: Option<&str>, font: Option<&str>, toc: Option<bool>, max_width: Option<Option<i64>>, row_limit: Option<Option<i64>>, view_tabs_position: Option<&str>, view_tabs_visibility: Option<&str>, hide_all_rows: Option<bool>, show_view_counts: Option<bool>, layout: Option<&str>, list_items: Option<&Value>, board: Option<&Value>, calendar: Option<&Value>, dashboard: Option<&Value>, timeline: Option<&Value>, row_formatting: Option<&Value>, summaries: Option<&Value>, page_layout: Option<&Value>, open_mode: Option<Option<&str>>) -> Result<Value, String> {
    if let Some(l) = layout {
        if !VIEW_LAYOUTS.contains(&l) {
            return Err(format!("unknown layout '{l}' (expected table|list|board|calendar|dashboard|timeline)"));
        }
    }
    if let Some(b) = board {
        if !b.is_null() {
            validate_board_config(b)?;
        }
    }
    if let Some(c) = calendar {
        if !c.is_null() {
            validate_calendar_config(c)?;
        }
    }
    if let Some(d) = dashboard {
        if !d.is_null() {
            validate_dashboard_config(d)?;
        }
    }
    if let Some(tl) = timeline {
        if !tl.is_null() {
            validate_timeline_config(tl)?;
        }
    }
    if let Some(rf) = row_formatting {
        if !rf.is_null() {
            validate_row_formatting_config(rf)?;
        }
    }
    if let Some(sm) = summaries {
        if !sm.is_null() {
            validate_summaries_config(sm)?;
        }
    }
    if let Some(pl) = page_layout {
        if !pl.is_null() {
            validate_page_layout_config(pl)?;
        }
    }
    if let Some(li) = list_items {
        if !li.is_null() {
            validate_list_items(li)?;
        }
    }
    if let Some(Some(n)) = row_limit {
        if n <= 0 {
            return Err(format!("invalid row_limit '{n}' (expected a positive integer or null)"));
        }
    }
    if let Some(p) = view_tabs_position {
        if !VIEW_TABS_POSITIONS.contains(&p) {
            return Err(format!("invalid view_tabs_position '{p}' (expected left|top)"));
        }
    }
    if let Some(v) = view_tabs_visibility {
        if !VIEW_TABS_VISIBILITIES.contains(&v) {
            return Err(format!("invalid view_tabs_visibility '{v}' (expected visible|auto|hidden)"));
        }
    }
    if let Some(Some(m)) = open_mode {
        if !VIEW_OPEN_MODES.contains(&m) {
            return Err(format!("invalid open_mode '{m}' (expected page|modal|panel)"));
        }
    }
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
            if let Some(rl) = row_limit { fields.insert("row_limit".into(), match rl { Some(n) => json!(n), None => Value::Null }); }
            if let Some(p) = view_tabs_position { fields.insert("view_tabs_position".into(), json!(p)); }
            if let Some(v) = view_tabs_visibility { fields.insert("view_tabs_visibility".into(), json!(v)); }
            if let Some(h) = hide_all_rows { fields.insert("hide_all_rows".into(), json!(h)); }
            if let Some(sv) = show_view_counts { fields.insert("show_view_counts".into(), json!(sv)); }
            if let Some(l) = layout { fields.insert("layout".into(), json!(l)); }
            if let Some(li) = list_items { fields.insert("list_items".into(), if li.is_null() { Value::Null } else { li.clone() }); }
            if let Some(bd) = board { fields.insert("board".into(), if bd.is_null() { Value::Null } else { bd.clone() }); }
            if let Some(cal) = calendar { fields.insert("calendar".into(), if cal.is_null() { Value::Null } else { cal.clone() }); }
            if let Some(d) = dashboard { fields.insert("dashboard".into(), if d.is_null() { Value::Null } else { d.clone() }); }
            if let Some(tl) = timeline { fields.insert("timeline".into(), if tl.is_null() { Value::Null } else { tl.clone() }); }
            if let Some(rf) = row_formatting { fields.insert("row_formatting".into(), if rf.is_null() { Value::Null } else { rf.clone() }); }
            if let Some(sm) = summaries { fields.insert("summaries".into(), if sm.is_null() { Value::Null } else { sm.clone() }); }
            if let Some(pl) = page_layout { fields.insert("page_layout".into(), if pl.is_null() { Value::Null } else { pl.clone() }); }
            if let Some(om) = open_mode { fields.insert("open_mode".into(), match om { Some(m) => json!(m), None => Value::Null }); }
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

fn hash_bytes(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

fn file_content_hash(path: &Path) -> String {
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
    fs::write(&path, &content).map_err(|e| e.to_string())?;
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
fn next_segment_ts() -> u128 {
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

fn write_table_fields_segment(sync_root: &Path, entity_id: &str, fields: Value) -> Result<(), String> {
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
    let taken = |k: &str| existing.iter().any(|e| e.eq_ignore_ascii_case(k)) || is_reserved_column_key(k);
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
/// Validate a number column's `config.number` display format:
/// `{decimals: null|0..6, thousands?: bool, style?: "plain"|"percent",
/// prefix?: string, suffix?: string}`. Absent `number` block = valid (legacy).
pub fn validate_number_config(cfg: &Value) -> Result<(), String> {
    let Some(n) = cfg.get("number") else { return Ok(()) };
    if n.is_null() { return Ok(()); }
    let Some(o) = n.as_object() else { return Err("number config must be an object".into()) };
    if let Some(d) = o.get("decimals") {
        if !d.is_null() {
            let v = d.as_f64().ok_or("number decimals must be a number or null")?;
            if !(0.0..=6.0).contains(&v) || v.fract() != 0.0 {
                return Err(format!("number decimals must be an integer between 0 and 6 (got {v})"));
            }
        }
    }
    if let Some(t) = o.get("thousands") {
        if !t.is_boolean() {
            return Err("number thousands must be a boolean".into());
        }
    }
    if let Some(s) = o.get("style") {
        let st = s.as_str().ok_or("number style must be a string")?;
        if !["plain", "percent", "bar", "donut"].contains(&st) {
            return Err(format!("invalid number style '{st}' (expected plain|percent|bar|donut)"));
        }
    }
    if let Some(mx) = o.get("max") {
        if !mx.is_null() {
            let v = mx.as_f64().ok_or("number max must be a number")?;
            if !(v > 0.0 && v.is_finite()) {
                return Err(format!("number max must be a positive number (got {v})"));
            }
        }
    }
    for k in ["prefix", "suffix"] {
        if let Some(p) = o.get(k) {
            if !p.is_string() {
                return Err(format!("number {k} must be a string"));
            }
        }
    }
    if let Some(rules) = o.get("rules") {
        if !rules.is_null() {
            let arr = rules.as_array().ok_or("number rules must be an array")?;
            for r in arr {
                let ro = r.as_object().ok_or("number rule must be an object")?;
                let op = ro.get("op").and_then(|v| v.as_str()).unwrap_or("");
                if !["<", "<=", ">", ">=", "=", "!="].contains(&op) {
                    return Err(format!("number rule invalid op '{op}'"));
                }
                if ro.get("value").and_then(|v| v.as_f64()).is_none() {
                    return Err("number rule value must be a number".into());
                }
                let color = ro.get("color").and_then(|v| v.as_str()).unwrap_or("");
                if color.trim().is_empty() {
                    return Err("number rule color is required".into());
                }
            }
        }
    }
    Ok(())
}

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
    // Picker display: which target properties to show next to each candidate
    // (`display_properties`: column keys of the target table; null/[] clears).
    if let Some(dp) = rel.get("display_properties") {
        if !dp.is_null() {
            let Some(arr) = dp.as_array() else {
                return Err("relation display_properties must be an array of column keys".into());
            };
            for x in arr {
                let Some(k) = x.as_str().filter(|s| !s.trim().is_empty()) else {
                    return Err("relation display_properties must be an array of column keys".into());
                };
                let _ = k;
            }
        }
    }
    // Picker filter: a filter tree over the target table's columns (same shape
    // as view filters) limiting which target rows can be picked. null clears.
    if let Some(f) = rel.get("filter") {
        if !f.is_null() {
            crate::filters::validate_filter(f).map_err(|e| format!("relation filter: {e}"))?;
        }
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
        if table_exists_id(conn, tt) && crate::db::table_source_id(conn, tt).is_some() {
            return Err(format!("relation target_table {tt} is an extension database"));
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
    ensure_table_context_unlocked(conn, table_id)?;
    if is_reserved_column_key(key) {
        return Err(reserved_column_key_error(key));
    }
    let dup: bool = conn
        .query_row("SELECT 1 FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id, key], |_| Ok(true))
        .unwrap_or(false);
    if dup {
        return Err(format!("column '{key}' already exists in table {table_id}"));
    }
    let ftype = field_type.unwrap_or("scalar");
    let effective_label = label.map(|l| l.trim()).filter(|l| !l.is_empty()).unwrap_or(key);
    check_column_label(effective_label)?;
    if crate::db::table_source_id(conn, table_id).is_some() {
        validate_extension_column_spec(conn, ftype, config, opts)?;
    }
    check_column_namespace_conflicts(conn, table_id, key, effective_label, None)?;
    let allow_stale = opts.get("_allow_stale_relation").and_then(|v| v.as_bool()).unwrap_or(false);
    if let Some(c) = config {
        validate_prop_type(c)?;
        validate_id_config(c)?;
        validate_date_config(c)?;
        validate_number_config(c)?;
        crate::formula::validate_formula_config(c)?;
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
        let rev_label = if is_reserved_column_label(&rev_label) {
            format!("{} (reverse)", rev_label.trim())
        } else {
            rev_label
        };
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
    let new_id_cfg = fwd_config.as_ref().filter(|c| is_id_column_config(c)).cloned();
    write_and_ingest(sync_root, conn, ops)?;
    if let Some(cfg) = new_id_cfg {
        backfill_id_column(sync_root, conn, &table_id, &key, &cfg)?;
    }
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
    ensure_table_context_unlocked(conn, &table_id)?;
    if is_reserved_column_key(&key) {
        return Err(reserved_column_key_error(&key));
    }
    let new_label_eff = label.unwrap_or(&old_label);
    check_column_label(new_label_eff)?;
    let proposed_type = field_type.unwrap_or(&old_type);
    if crate::db::table_source_id(conn, &table_id).is_some() {
        let proposed_cfg: Option<Value> = match config {
            Some(c) if c.is_null() => None,
            Some(c) => Some(c.clone()),
            None => old_config.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()),
        };
        validate_extension_column_spec(conn, proposed_type, proposed_cfg.as_ref(), opts)?;
    }
    check_column_namespace_conflicts(conn, &table_id, &key, new_label_eff, Some(column_id))?;
    if title_column_key(conn, &table_id).as_deref() == Some(key.as_str()) {
        if let Some(ft) = field_type {
            if ft != "scalar" {
                return Err("the title column must stay text".into());
            }
        }
    }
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
            validate_prop_type(&cfg)?;
            validate_id_config(&cfg)?;
            validate_date_config(&cfg)?;
            validate_number_config(&cfg)?;
            crate::formula::validate_formula_config(&cfg)?;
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
        let rev_label = if is_reserved_column_label(&rev_label) {
            format!("{} (reverse)", rev_label.trim())
        } else {
            rev_label
        };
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
    let old_is_id = is_id_column_config(&old_cfg_val);
    let new_id_cfg = new_cfg_val.as_ref().filter(|c| is_id_column_config(c)).cloned();
    write_and_ingest(sync_root, conn, ops)?;
    if let Some(cfg) = new_id_cfg {
        if !old_is_id {
            backfill_id_column(sync_root, conn, &table_id, &key, &cfg)?;
        }
    }
    Ok(json!({"id": column_id, "reverse": reverse_json}))
}

pub fn delete_column(sync_root: &Path, conn: &mut Connection, column_id: &str) -> Result<Value, String> {
    let Some((table_id, key, _label, ftype, old_config, _)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    if let Some(tid) = table_of_column(conn, column_id) {
        ensure_table_context_unlocked(conn, &tid)?;
    }
    // The title column belongs to the row page title and is locked: it may be
    // renamed but never deleted (ADR-0010).
    if title_column_key(conn, &table_id).as_deref() == Some(key.as_str()) {
        return Err("the title column cannot be deleted".into());
    }
    let mut pre_ops: Vec<Value> = Vec::new();
    if let Some(source_id) = crate::db::table_source_id(conn, &table_id) {
        let storage = column_storage_key(&table_id, true, &key);
        push_column_value_clear_ops(sync_root, conn, &source_id, &storage, &ftype, &mut pre_ops)?;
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
    let mut all_ops = pre_ops;
    all_ops.extend(ops);
    write_and_ingest(sync_root, conn, all_ops)?;
    Ok(json!({"id": column_id, "deleted": true}))
}

// ---------------------------------------------------------------------------
// Database page templates (frontmatter-marked hidden pages under a table)
// ---------------------------------------------------------------------------

/// True when a page's frontmatter is a template for `table_id`.
fn is_template_for(props: &Value, table_id: &str) -> bool {
    props.get("template_for").and_then(|v| v.as_str()) == Some(table_id)
}

/// List the templates of a database as `{id, name, title, default, properties}`.
/// The template page's title is its display name; `template_title` overrides
/// the title given to new rows (absent = use the template name), and
/// `template_props` holds preset column values.
pub fn list_templates(conn: &Connection, table_id: &str) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, title, properties_json FROM doc_ref WHERE active = 1")
        .map_err(|e| e.to_string())?;
    let rows: Vec<(String, Option<String>, Option<String>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut out: Vec<Value> = Vec::new();
    for (id, title, props_json) in rows {
        let props: Value = props_json.as_deref().and_then(|s| serde_json::from_str(s).ok()).unwrap_or(Value::Null);
        if !is_template_for(&props, table_id) { continue; }
        let page_title = title.unwrap_or_default();
        let name = props.get("template_name").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| s.to_string()).unwrap_or_else(|| page_title.clone());
        let preset_title = props.get("template_title").and_then(|v| v.as_str()).map(|s| s.to_string()).unwrap_or_else(|| name.clone());
        let properties = props.get("template_props").filter(|v| v.is_object()).cloned().unwrap_or_else(|| json!({}));
        let default = props.get("template_default").and_then(|v| v.as_bool()).unwrap_or(false);
        out.push(json!({
            "id": id, "name": name, "title": preset_title, "default": default, "properties": properties
        }));
    }
    out.sort_by(|a, b| {
        let ad = a.get("default").and_then(|v| v.as_bool()).unwrap_or(false);
        let bd = b.get("default").and_then(|v| v.as_bool()).unwrap_or(false);
        bd.cmp(&ad).then_with(|| {
            let an = a.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
            let bn = b.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
            an.cmp(&bn)
        })
    });
    Ok(out)
}

/// Clear `template_default` on every template of `table_id` except `keep`.
fn clear_other_template_defaults(sync_root: &Path, conn: &mut Connection, table_id: &str, keep: &str) -> Result<(), String> {
    let list = list_templates(conn, table_id)?;
    let mut changed = false;
    for t in list {
        let id = t.get("id").and_then(|v| v.as_str()).unwrap_or("");
        if id.is_empty() || id == keep { continue; }
        if t.get("default").and_then(|v| v.as_bool()) != Some(true) { continue; }
        let current = read_page(sync_root, id)?;
        let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
        save_page(sync_root, id, &title, &body, Some(&json!({"template_default": Value::Null})), None)?;
        changed = true;
    }
    if changed {
        crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn create_template(sync_root: &Path, conn: &mut Connection, table_id: &str, name: &str, title: Option<&str>, properties: Option<&Value>, default: bool) -> Result<Value, String> {
    if !database_exists(conn, table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, table_id)?;
    let name = name.trim();
    if name.is_empty() {
        return Err("template name is required".into());
    }
    let mut custom = serde_json::Map::new();
    custom.insert("template_for".into(), json!(table_id));
    if let Some(t) = title {
        custom.insert("template_title".into(), json!(t));
    }
    if let Some(props) = properties {
        let obj = props.as_object().ok_or("template properties must be an object")?;
        if !obj.is_empty() {
            custom.insert("template_props".into(), Value::Object(obj.clone()));
        }
    }
    if default {
        custom.insert("template_default".into(), json!(true));
    }
    let created = create_page_inner(sync_root, name, &Value::Object(custom), Some(table_id), false)?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    if default {
        clear_other_template_defaults(sync_root, conn, table_id, &created.id)?;
    }
    let list = list_templates(conn, table_id)?;
    let meta = list.into_iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(created.id.as_str()))
        .ok_or_else(|| "template was not indexed".to_string())?;
    Ok(meta)
}

#[allow(clippy::too_many_arguments)]
pub fn update_template(
    sync_root: &Path,
    conn: &mut Connection,
    id: &str,
    name: Option<&str>,
    title: Option<Option<&str>>,
    properties: Option<Option<&Value>>,
    default: Option<bool>,
) -> Result<Value, String> {
    let current = read_page(sync_root, id)?;
    let props = current.get("properties").cloned().unwrap_or(Value::Null);
    let table_id = props.get("template_for").and_then(|v| v.as_str()).ok_or_else(|| format!("template {id} not found"))?.to_string();
    if !database_exists(conn, &table_id) {
        return Err(format!("database {table_id} not found"));
    }
    ensure_table_unlocked(conn, &table_id)?;
    ensure_page_unlocked(sync_root, id)?;
    let cur_title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let final_title = match name {
        Some(n) => {
            let n = n.trim();
            if n.is_empty() { return Err("template name is required".into()); }
            n.to_string()
        }
        None => cur_title.clone(),
    };
    let mut ov = serde_json::Map::new();
    match title {
        Some(Some(t)) => { ov.insert("template_title".into(), json!(t)); }
        Some(None) => { ov.insert("template_title".into(), Value::Null); }
        None => {}
    }
    if let Some(p) = properties {
        match p {
            Some(v) => {
                let obj = v.as_object().ok_or("template properties must be an object")?;
                if obj.is_empty() { ov.insert("template_props".into(), Value::Null); }
                else { ov.insert("template_props".into(), Value::Object(obj.clone())); }
            }
            None => { ov.insert("template_props".into(), Value::Null); }
        }
    }
    if let Some(d) = default {
        if d { ov.insert("template_default".into(), json!(true)); }
        else { ov.insert("template_default".into(), Value::Null); }
    }
    if !ov.is_empty() {
        save_page(sync_root, id, &final_title, &body, Some(&Value::Object(ov)), None)?;
    } else if final_title != cur_title {
        save_page(sync_root, id, &final_title, &body, None, None)?;
    }
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    if default == Some(true) {
        clear_other_template_defaults(sync_root, conn, &table_id, id)?;
    }
    let list = list_templates(conn, &table_id)?;
    list.into_iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(id))
        .ok_or_else(|| format!("template {id} not found"))
}

pub fn delete_template(sync_root: &Path, conn: &mut Connection, id: &str) -> Result<Value, String> {
    let current = read_page(sync_root, id)?;
    let table_id = current.get("properties").and_then(|p| p.get("template_for")).and_then(|v| v.as_str()).ok_or_else(|| format!("template {id} not found"))?.to_string();
    ensure_table_unlocked(conn, &table_id)?;
    delete_element(sync_root, conn, "page", id)?;
    Ok(json!({"id": id, "deleted": true}))
}

fn now_unix_secs() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn template_value_text(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Bool(b) => if *b { "true".into() } else { "false".into() },
        Value::Number(n) => n.to_string(),
        Value::Array(a) => a.iter().map(template_value_text).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(", "),
        other => other.to_string(),
    }
}

/// Resolve `@prop.<key or label>`, `@page.title` and `@date.*` template
/// references. `@@` escapes a literal `@`. Unknown `@prop.*` tokens stay
/// untouched so typos remain visible.
fn resolve_template_text(text: &str, fields: &serde_json::Map<String, Value>, columns: &[(String, String)], title: &str, now_secs: i64) -> String {
    if !text.contains('@') { return text.to_string(); }
    let mut out = String::with_capacity(text.len());
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0usize;
    while i < chars.len() {
        if chars[i] != '@' {
            out.push(chars[i]);
            i += 1;
            continue;
        }
        if i + 1 < chars.len() && chars[i + 1] == '@' {
            out.push('@');
            i += 2;
            continue;
        }
        let rest: String = chars[i..].iter().collect();
        if rest.starts_with("@page.title") {
            out.push_str(title);
            i += "@page.title".chars().count();
            continue;
        }
        if rest.starts_with("@prop.") {
            let after = &rest["@prop.".len()..];
            // Prefer the longest matching column key or label (supports spaces).
            let mut candidates: Vec<(String, String)> = Vec::new();
            for (key, label) in columns {
                if !key.is_empty() { candidates.push((key.clone(), key.clone())); }
                if !label.is_empty() { candidates.push((label.clone(), key.clone())); }
            }
            candidates.sort_by(|a, b| b.0.chars().count().cmp(&a.0.chars().count()));
            let matched = candidates.into_iter().find(|(needle, _)| {
                let n = needle.to_lowercase();
                after.to_lowercase().starts_with(&n)
            });
            if let Some((needle, key)) = matched {
                let val = fields.get(&key).map(template_value_text).unwrap_or_default();
                out.push_str(&val);
                i += "@prop.".chars().count() + needle.chars().count();
                continue;
            }
            // Unknown token: copy the identifier verbatim.
            let ident_len = after.chars().take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '-').count().max(1);
            out.push_str(&chars[i..i + "@prop.".chars().count() + ident_len].iter().collect::<String>());
            i += "@prop.".chars().count() + ident_len;
            continue;
        }
        if rest.starts_with("@date.") {
            let after = &rest["@date.".len()..];
            let word_len = after.chars().take_while(|c| c.is_ascii_alphabetic() || *c == '_').count();
            let word: String = after.chars().take(word_len).collect();
            let word_l = word.to_lowercase();
            let (base, base_len, part_inline) = match word_l.as_str() {
                "today" => ("today", word_len, None),
                "yesterday" => ("yesterday", word_len, None),
                "tomorrow" => ("tomorrow", word_len, None),
                "now" => ("now", word_len, None),
                "day" | "month" | "year" | "hour" | "minute" | "second" | "timezone" => ("now", 0, Some(word_l.clone())),
                _ => ("", 0, None),
            };
            if !base.is_empty() {
                let mut consumed = "@date.".chars().count() + base_len;
                let mut part = part_inline.clone();
                if part.is_none() {
                    let tail: String = after.chars().skip(base_len).collect();
                    if let Some(rest2) = tail.strip_prefix('.') {
                        let plen = rest2.chars().take_while(|c| c.is_ascii_alphabetic() || *c == '_').count();
                        let p: String = rest2.chars().take(plen).collect::<String>().to_lowercase();
                        if ["day", "month", "year", "hour", "minute", "second", "timezone"].contains(&p.as_str()) {
                            part = Some(p);
                            consumed += 1 + plen;
                        }
                    }
                }
                let days = match base { "tomorrow" => 1, "yesterday" => -1, _ => 0 };
                let secs = now_secs + days * 86400;
                let (y, mo, da, h, mi, se) = crate::db::civil_from_unix_pub(secs);
                let val = match part.as_deref() {
                    None => if base == "now" {
                        format!("{y:04}-{mo:02}-{da:02} {h:02}:{mi:02}:{se:02}")
                    } else {
                        format!("{y:04}-{mo:02}-{da:02}")
                    },
                    Some("year") => format!("{y:04}"),
                    Some("month") => format!("{mo:02}"),
                    Some("day") => format!("{da:02}"),
                    Some("hour") => format!("{h:02}"),
                    Some("minute") => format!("{mi:02}"),
                    Some("second") => format!("{se:02}"),
                    Some("timezone") => "UTC".to_string(),
                    _ => String::new(),
                };
                out.push_str(&val);
                i += consumed;
                continue;
            }
        }
        out.push('@');
        i += 1;
    }
    out
}

pub fn add_row(sync_root: &Path, conn: &mut Connection, table_id: &str, fields: Option<&Value>, template_id: Option<&str>) -> Result<Value, String> {
    if !table_exists_id(conn, table_id) {
        return Err(format!("table {table_id} not found"));
    }
    ensure_table_context_unlocked(conn, table_id)?;
    let _ = ensure_title_column(sync_root, conn, table_id);
    let is_extension = crate::db::table_source_id(conn, table_id).is_some();
    let row_table_id = row_owner_table(conn, table_id);
    let effective = effective_columns(conn, table_id);
    let storage_by_key: std::collections::HashMap<String, String> = effective
        .iter()
        .map(|c| (c.key.clone(), c.storage_key.clone()))
        .collect();
    let id = format!("ROW-{}", rand_hex(6));
    // ADR-0010: every row references a page (hidden from the sidebar tree).
    let page_id = create_row_page(sync_root, &row_table_id, &id)?;
    let columns: Vec<(String, String)> = effective
        .iter()
        .map(|c| (c.key.clone(), c.label.clone()))
        .collect();
    let templates = list_templates(conn, &row_table_id).unwrap_or_default();
    let chosen_id: Option<String> = match template_id {
        None => templates.iter().find(|t| t.get("default").and_then(|v| v.as_bool()) == Some(true)).and_then(|t| t.get("id").and_then(|v| v.as_str()).map(|s| s.to_string())),
        Some("") => None,
        Some(tid) => Some(tid.to_string()),
    };
    let template = match &chosen_id {
        Some(tid) if !tid.is_empty() => match templates.iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(tid.as_str())) {
            Some(t) => Some(t.clone()),
            None => return Err(format!("template {tid} not found for table {table_id}")),
        },
        _ => None,
    };
    let caller_fields = fields.and_then(|v| v.as_object()).cloned().unwrap_or_default();
    for k in caller_fields.keys() {
        if is_reserved_column_key(k) {
            return Err(reserved_column_key_error(k));
        }
    }
    // Template preset properties are the base; caller-supplied fields win.
    let mut f: serde_json::Map<String, Value> = serde_json::Map::new();
    if let Some(t) = &template {
        if let Some(tp) = t.get("properties").and_then(|v| v.as_object()) {
            for (k, v) in tp { f.insert(k.clone(), v.clone()); }
        }
    }
    for (k, v) in caller_fields { f.insert(k, v); }
    f.insert("table_id".into(), json!(row_table_id));
    f.insert("page".into(), json!(page_id));
    let title_key = title_column_key(conn, table_id);
    let caller_title = title_key.as_ref().and_then(|tk| f.get(tk).and_then(|v| v.as_str()).filter(|s| !s.trim().is_empty()).map(|s| s.to_string()));
    let template_title = template.as_ref().and_then(|t| t.get("title").and_then(|v| v.as_str()).map(|s| s.to_string()));
    // Row titles are required: caller title > template title > "Untitled".
    let mut final_title = caller_title.clone().or(template_title).unwrap_or_else(|| "Untitled".to_string());
    if final_title.trim().is_empty() { final_title = "Untitled".into(); }
    if let Some(t) = &template {
        let now_secs = now_unix_secs();
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        // Resolve tokens in the title first, then in property values, then body.
        let resolved_title = resolve_template_text(&final_title, &f, &columns, &final_title, now_secs);
        final_title = if resolved_title.trim().is_empty() { "Untitled".into() } else { resolved_title };
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        let keys: Vec<String> = f.keys().cloned().collect();
        for k in keys {
            let resolved = match f.get(&k) {
                Some(Value::String(v)) => Some(Value::String(resolve_template_text(v, &f, &columns, &final_title, now_secs))),
                Some(Value::Array(a)) => Some(Value::Array(a.iter().map(|x| match x {
                    Value::String(v) => Value::String(resolve_template_text(v, &f, &columns, &final_title, now_secs)),
                    other => other.clone(),
                }).collect())),
                _ => None,
            };
            if let Some(rv) = resolved { f.insert(k, rv); }
        }
        if let Some(tkey) = &title_key { f.insert(tkey.clone(), json!(final_title)); }
        let _ = (template.as_ref(), t);
    } else if let Some(tkey) = &title_key {
        // Preserve the existing behavior: a non-empty title is used; else default.
        let provided = f.get(tkey).and_then(|v| v.as_str()).map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !provided {
            f.insert(tkey.clone(), json!(final_title));
        } else if let Some(t) = caller_title {
            final_title = t;
        }
    }
    // Date columns with a default (static or dynamic relative to today) fill
    // new rows unless an explicit value was provided.
    for (key, dv) in table_date_defaults(conn, table_id) {
        if !f.contains_key(&key) {
            f.insert(key, json!(dv));
        }
    }
    // ID columns are generated on row/page creation; caller/template values are ignored.
    for col in &effective {
        let Some(cfg) = col.config_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) else { continue };
        if is_id_column_config(&cfg) {
            let (prefix, suffix) = id_affixes_from_config(&cfg);
            f.insert(col.key.clone(), json!(format_id_value(&prefix, &suffix, &id)));
        }
    }
    // Route known extension-column fields to their qualified storage keys;
    // source fields stay plain canonical row fields.
    let stored_fields: serde_json::Map<String, Value> = f
        .iter()
        .map(|(k, v)| {
            if k == "table_id" || k == "page" {
                return (k.clone(), v.clone());
            }
            if is_extension {
                let storage = storage_by_key.get(k).cloned().unwrap_or_else(|| k.clone());
                (storage, v.clone())
            } else {
                (k.clone(), v.clone())
            }
        })
        .collect();
    let title_at_creation: Option<String> = final_title.clone().into();
    let title_at_creation = if title_at_creation.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) { title_at_creation } else { None };
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, &id, "row", "upsert", Value::Object(stored_fields))])?;
    // The row page's title mirrors the title column (including a title given
    // at creation time).
    if let Some(t) = title_at_creation.as_deref() {
        let _ = write_row_page_title(sync_root, conn, &page_id, t);
    }
    // Apply the template page's content (resolved dynamic references). This
    // runs after the row op so @prop/@page.title see the final values.
    if let Some(t) = &template {
        if let Some(tid) = t.get("id").and_then(|v| v.as_str()) {
            if let Ok(tp) = read_page(sync_root, tid) {
                let body = tp.get("body").and_then(|v| v.as_str()).unwrap_or("");
                let now_secs = now_unix_secs();
                let resolved_body = resolve_template_text(body, &f, &columns, &final_title, now_secs);
                let title_for_page = final_title.clone();
                let _ = save_page_inner(sync_root, &page_id, &title_for_page, &resolved_body, None, None, true);
            }
        }
    }
    // Index the new row page so it is immediately searchable/openable.
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(json!({"id": id, "table_id": row_table_id, "page": page_id}))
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

/// Pull a database row page out of its database: remove the backing row and
/// turn the page into a normal page (`parent_id` = root sidebar when None, or
/// a child of another page). The row's database properties/values are
/// discarded with the row; the page title, body and other metadata survive.
pub fn detach_row_page(sync_root: &Path, conn: &mut Connection, page_id: &str, parent_id: Option<&str>) -> Result<Value, String> {
    let docs_dir = sync_root.join("docs");
    let Some((_rel, _path, fm, body)) = find_page_file(&docs_dir, page_id) else {
        return Err(format!("page {page_id} not found"));
    };
    let Some((table_id, row_id)) = page_row_link(conn, &fm) else {
        return Err(format!("page {page_id} is not a database row page"));
    };
    ensure_page_unlocked(sync_root, page_id)?;
    ensure_table_unlocked(conn, &table_id)?;
    if crate::db::table_source_id(conn, &table_id).is_none() {
        for (ext_id, _name) in live_extensions_of(conn, &table_id) {
            ensure_table_unlocked(conn, &ext_id)?;
        }
    }
    if let Some(pid) = parent_id {
        if pid == page_id {
            return Err("cannot move an element into itself".into());
        }
        if find_page_file(&docs_dir, pid).is_none() {
            return Err(format!("parent page {pid} not found"));
        }
        let mut cur = Some(pid.to_string());
        let mut guard = 0;
        while let Some(c) = cur {
            if c == page_id {
                return Err("cannot move a page into its own descendant".into());
            }
            cur = page_parent_of(sync_root, &c);
            guard += 1;
            if guard > 200 {
                return Err("parent chain too deep".into());
            }
        }
    }

    // Append the detached page at the end of the destination's siblings.
    let mut sibs: Vec<Sibling> = collect_siblings(sync_root, conn)
        .into_iter()
        .filter(|s| s.parent.as_deref() == parent_id && !(s.kind == "page" && s.id == page_id))
        .collect();
    sibs.sort_by(|a, b| sibling_sort_key(a).partial_cmp(&sibling_sort_key(b)).unwrap_or(std::cmp::Ordering::Equal));
    for (i, s) in sibs.iter().enumerate() {
        match s.kind.as_str() {
            "page" => {
                let cur = read_page(sync_root, &s.id)?;
                let title = cur.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let body = cur.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                save_page(sync_root, &s.id, &title, &body, Some(&json!({"order": i})), None)?;
            }
            "database" => {
                write_table_fields_segment(sync_root, &s.id, json!({"sort_order": i}))?;
            }
            _ => {}
        }
    }
    let at = sibs.len();
    let title = fm.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let overrides = json!({"row": Value::Null, "parent": parent_id, "order": at});
    save_page(sync_root, page_id, &title, &body, Some(&overrides), None)?;
    write_and_ingest(sync_root, conn, vec![local_op_node(sync_root, &row_id, "row", "del", json!({}))])?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    Ok(json!({
        "id": page_id,
        "page_id": page_id,
        "previous_table_id": table_id,
        "previous_row_id": row_id,
        "parent_id": parent_id,
        "index": at,
    }))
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
        // A column's database-style property type comes from `config.prop_type`
        // when present (set by "Add column"); otherwise it is inferred.
        let mut cfg_val = cfg_val;
        if let Some(cv) = cfg_val.as_mut() {
            // Legacy `prop_type: "status"` reads as select (ADR-0018).
            if cv.get("prop_type").and_then(|v| v.as_str()) == Some("status") {
                if let Some(o) = cv.as_object_mut() { o.insert("prop_type".into(), json!("select")); }
            }
        }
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
        let is_formula = ftype == "formula"
            || cfg_ptype.as_deref() == Some("formula")
            || cfg_val.as_ref().map(|c| c.get("formula").map(|f| f.is_object()).unwrap_or(false)).unwrap_or(false);
        let ptype: &str = if is_formula {
            "formula"
        } else if is_rollup {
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
        } else if ptype == "formula" {
            let computed: Option<String> = conn
                .query_row(
                    "SELECT value_json FROM row_field_formula WHERE row_id = ?1 AND overlay = '' AND field_key = ?2",
                    rusqlite::params![row_id, key],
                    |r| r.get(0),
                )
                .ok()
                .flatten();
            computed.and_then(|t| serde_json::from_str::<Value>(&t).ok()).unwrap_or(Value::Null)
        } else if value.is_null() {
            match ptype {
                "multi_select" | "files" | "relation" => json!([]),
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

/// Typed property entries for a database template page: the database's
/// columns in order, with each preset value from `template_props` (empty
/// values for columns without a preset). Mirrors `row_properties` so template
/// pages render and edit the same property controls as row pages.
pub fn template_properties(conn: &Connection, table_id: &str, preset: &Value) -> Result<Vec<Value>, String> {
    let mut stmt = conn
        .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
        .map_err(|e| e.to_string())?;
    let cols: Vec<(String, String, String, String, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let preset_obj = preset.as_object();
    let mut out: Vec<Value> = Vec::new();
    for (col_id, key, label, ftype, cfg_json) in cols {
        let mut cfg_val: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        if let Some(cv) = cfg_val.as_mut() {
            if cv.get("prop_type").and_then(|v| v.as_str()) == Some("status") {
                if let Some(o) = cv.as_object_mut() { o.insert("prop_type".into(), json!("select")); }
            }
        }
        let cfg_ptype: Option<String> = cfg_val
            .as_ref()
            .and_then(|v| v.get("prop_type").and_then(|x| x.as_str()).map(|s| s.to_string()))
            .filter(|s| COLUMN_PROPERTY_TYPES.contains(&s.as_str()));
        let show: String = cfg_val
            .as_ref()
            .and_then(|v| v.get("show").and_then(|x| x.as_str()))
            .filter(|s| ["always", "empty", "hidden"].contains(s))
            .unwrap_or("always")
            .to_string();
        let raw = preset_obj.and_then(|o| o.get(&key)).cloned().unwrap_or(Value::Null);
        let is_relation = ftype == "edge_ref"
            && (cfg_ptype.as_deref() == Some("relation")
                || cfg_val.as_ref().map(|c| c.get("relation").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false));
        let is_rollup = ftype == "rollup"
            || cfg_val.as_ref().map(|c| c.get("rollup").map(|r| r.is_object()).unwrap_or(false)).unwrap_or(false);
        let is_formula = ftype == "formula"
            || cfg_ptype.as_deref() == Some("formula")
            || cfg_val.as_ref().map(|c| c.get("formula").map(|f| f.is_object()).unwrap_or(false)).unwrap_or(false);
        let ptype: &str = if is_formula {
            "formula"
        } else if is_rollup {
            "rollup"
        } else if is_relation {
            "relation"
        } else {
            match &cfg_ptype {
                Some(p) => p.as_str(),
                None => match ftype.as_str() {
                    "set" | "edge_ref" | "ordered_list" => "multi_select",
                    _ => match &raw {
                        Value::Number(_) => "number",
                        Value::Bool(_) => "checkbox",
                        Value::Array(_) => "multi_select",
                        _ => "text",
                    },
                },
            }
        };
        let v = if ptype == "rollup" || ptype == "formula" {
            Value::Null
        } else if raw.is_null() {
            match ptype {
                "multi_select" | "files" | "relation" => json!([]),
                "number" => Value::Null,
                "checkbox" => json!(false),
                _ => json!(""),
            }
        } else {
            raw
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
/// (the database-style "Add column" types).
pub const COLUMN_PROPERTY_TYPES: [&str; 17] = [
    "text", "number", "select", "multi_select", "date", "files", "checkbox",
    "url", "email", "phone", "long_text", "relation", "place", "rollup", "formula",
    "button", "id",
];

const BUTTON_SIZES: [&str; 3] = ["small", "medium", "large"];
const BUTTON_COLORS: [&str; 7] = ["accent", "neutral", "green", "blue", "orange", "red", "purple"];
const BUTTON_ACTION_TYPES: [&str; 11] = [
    "open", "dialog", "set", "if", "create_row", "set_props", "query",
    "batch_update", "batch_delete", "append_blocks", "prepend_blocks",
];
const BUTTON_FIELD_TYPES: [&str; 8] = ["text", "long_text", "number", "checkbox", "date", "select", "url", "email"];
const BUTTON_OPEN_TARGETS: [&str; 3] = ["page", "database", "current_page"];
const BUTTON_OPEN_MODES: [&str; 4] = ["navigate", "new_tab", "modal", "side"];
const BUTTON_FILTER_OPS: [&str; 10] = ["=", "!=", "contains", "not_contains", ">", ">=", "<", "<=", "is_empty", "is_not_empty"];
const BUTTON_BLOCK_TYPES: [&str; 8] = ["paragraph", "h2", "h3", "bullet", "numbered", "todo", "quote", "divider"];

fn validate_button_expr(expr: &Value, what: &str) -> Result<(), String> {
    let Some(s) = expr.as_str() else {
        return Err(format!("invalid button {what}: expected a string"));
    };
    if s.trim().is_empty() {
        return Ok(());
    }
    crate::formula::check_syntax(s).map_err(|e| format!("invalid button {what} formula: {e}"))
}

fn validate_button_action(action: &Value, depth: usize) -> Result<(), String> {
    if depth > 24 {
        return Err("invalid button action: nesting too deep".into());
    }
    let Some(o) = action.as_object() else {
        return Err("invalid button action: expected an object".into());
    };
    let ty = o.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if !BUTTON_ACTION_TYPES.contains(&ty) {
        return Err(format!("unknown button action type '{ty}'"));
    }
    if let Some(v) = o.get("id") {
        if !v.is_string() && !v.is_null() {
            return Err("invalid button action id: expected a string".into());
        }
    }
    match ty {
        "open" => {
            if let Some(v) = o.get("target") {
                if !v.is_null() && !v.as_str().map(|s| BUTTON_OPEN_TARGETS.contains(&s)).unwrap_or(false) {
                    return Err(format!("invalid button open target '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("mode") {
                if !v.is_null() && !v.as_str().map(|s| BUTTON_OPEN_MODES.contains(&s)).unwrap_or(false) {
                    return Err(format!("invalid button open mode '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("openCurrentPage") {
                if !v.is_null() && !v.is_boolean() {
                    return Err("invalid button openCurrentPage: expected a boolean".into());
                }
            }
            if let Some(v) = o.get("targetId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button targetId: expected a string".into());
                }
            }
        }
        "dialog" => {
            for k in ["title", "description"] {
                if let Some(v) = o.get(k) {
                    if !v.is_null() && !v.is_string() {
                        return Err(format!("invalid button dialog {k}: expected a string"));
                    }
                }
            }
            if let Some(fields) = o.get("fields") {
                let Some(arr) = fields.as_array() else { return Err("invalid button dialog fields: expected an array".into()); };
                for f in arr {
                    let Some(fo) = f.as_object() else { return Err("invalid button dialog field: expected an object".into()); };
                    if let Some(k) = fo.get("key") {
                        if !k.is_string() && !k.is_null() {
                            return Err("invalid button dialog field key: expected a string".into());
                        }
                    }
                    if let Some(ft) = fo.get("type") {
                        if !ft.is_null() && !ft.as_str().map(|s| BUTTON_FIELD_TYPES.contains(&s)).unwrap_or(false) {
                            return Err(format!("unknown button dialog field type '{}'", ft.as_str().unwrap_or("?")));
                        }
                    }
                }
            }
        }
        "set" => {
            if let Some(v) = o.get("name") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button variable name: expected a string".into());
                }
            }
            if let Some(v) = o.get("expr") {
                validate_button_expr(v, "set expression")?;
            }
        }
        "if" => {
            if let Some(v) = o.get("condition") {
                validate_button_expr(v, "condition")?;
            }
            for branch in ["then", "else"] {
                if let Some(v) = o.get(branch) {
                    let Some(arr) = v.as_array() else { return Err(format!("invalid button branch '{branch}': expected an array")); };
                    for a in arr {
                        validate_button_action(a, depth + 1)?;
                    }
                }
            }
        }
        "create_row" | "query" | "batch_update" | "batch_delete" => {
            if let Some(v) = o.get("tableId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button tableId: expected a string".into());
                }
            }
            for list_key in ["fields", "values"] {
                if let Some(v) = o.get(list_key) {
                    let Some(arr) = v.as_array() else { return Err(format!("invalid button {list_key}: expected an array")); };
                    for item in arr {
                        let Some(io) = item.as_object() else { return Err(format!("invalid button {list_key} entry: expected an object")); };
                        if let Some(x) = io.get("key") {
                            if !x.is_null() && !x.is_string() {
                                return Err("invalid button mapping key: expected a string".into());
                            }
                        }
                        if let Some(x) = io.get("expr") {
                            validate_button_expr(x, "mapping expression")?;
                        }
                    }
                }
            }
            if let Some(v) = o.get("filters") {
                let Some(arr) = v.as_array() else { return Err("invalid button filters: expected an array".into()); };
                for item in arr {
                    let Some(fo) = item.as_object() else { return Err("invalid button filter: expected an object".into()); };
                    if let Some(x) = fo.get("field") {
                        if !x.is_null() && !x.is_string() {
                            return Err("invalid button filter field: expected a string".into());
                        }
                    }
                    if let Some(x) = fo.get("op") {
                        if !x.is_null() && !x.as_str().map(|s| BUTTON_FILTER_OPS.contains(&s)).unwrap_or(false) {
                            return Err(format!("invalid button filter op '{}'", x.as_str().unwrap_or("?")));
                        }
                    }
                    if let Some(x) = fo.get("valueExpr") {
                        validate_button_expr(x, "filter value")?;
                    }
                }
            }
            if let Some(x) = o.get("varName") {
                if !x.is_null() && !x.is_string() {
                    return Err("invalid button query varName: expected a string".into());
                }
            }
            if let Some(x) = o.get("displayColumns") {
                if !x.is_null() {
                    let Some(arr) = x.as_array() else { return Err("invalid button displayColumns: expected an array".into()); };
                    if arr.iter().any(|v| !v.is_string()) {
                        return Err("invalid button displayColumns: expected strings".into());
                    }
                }
            }
        }
        "append_blocks" | "prepend_blocks" => {
            if let Some(v) = o.get("target") {
                if !v.is_null() && !matches!(v.as_str(), Some("current") | Some("page")) {
                    return Err(format!("invalid button block target '{}'", v.as_str().unwrap_or("?")));
                }
            }
            if let Some(v) = o.get("pageId") {
                if !v.is_null() && !v.is_string() {
                    return Err("invalid button pageId: expected a string".into());
                }
            }
            if let Some(v) = o.get("blocks") {
                let Some(arr) = v.as_array() else { return Err("invalid button blocks: expected an array".into()); };
                for item in arr {
                    let Some(bo) = item.as_object() else { return Err("invalid button block: expected an object".into()); };
                    if let Some(bty) = bo.get("type") {
                        if !bty.is_null() && !bty.as_str().map(|s| BUTTON_BLOCK_TYPES.contains(&s)).unwrap_or(false) {
                            return Err(format!("unknown button block type '{}'", bty.as_str().unwrap_or("?")));
                        }
                    }
                    if let Some(t) = bo.get("text") {
                        if !t.is_null() && !t.is_string() {
                            return Err("invalid button block text: expected a string".into());
                        }
                    }
                }
            }
        }
        _ => {}
    }
    Ok(())
}

fn validate_button_config(config: &Value) -> Result<(), String> {
    let Some(button) = config.get("button") else { return Ok(()); };
    if button.is_null() {
        return Ok(());
    }
    let Some(o) = button.as_object() else {
        return Err("invalid button config: config.button must be an object".into());
    };
    if let Some(v) = o.get("label") {
        if !v.is_null() && !v.is_string() {
            return Err("invalid button label: expected a string".into());
        }
    }
    if let Some(v) = o.get("size") {
        if !v.is_null() && !v.as_str().map(|s| BUTTON_SIZES.contains(&s)).unwrap_or(false) {
            return Err(format!("invalid button size '{}'", v.as_str().unwrap_or("?")));
        }
    }
    if let Some(v) = o.get("color") {
        if !v.is_null() && !v.as_str().map(|s| BUTTON_COLORS.contains(&s)).unwrap_or(false) {
            return Err(format!("invalid button color '{}'", v.as_str().unwrap_or("?")));
        }
    }
    if let Some(actions) = o.get("actions") {
        let Some(arr) = actions.as_array() else {
            return Err("invalid button actions: expected an array".into());
        };
        for a in arr {
            validate_button_action(a, 0)?;
        }
    }
    Ok(())
}

/// True when a column config declares the generated ID property type.
fn is_id_column_config(config: &Value) -> bool {
    config.get("prop_type").and_then(|v| v.as_str()) == Some("id")
}

/// (prefix, suffix) affixes from an ID column config (`config.id`).
fn id_affixes_from_config(config: &Value) -> (String, String) {
    let id = config.get("id");
    let prefix = id.and_then(|v| v.get("prefix")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let suffix = id.and_then(|v| v.get("suffix")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    (prefix, suffix)
}

/// Generated, document-stable ID value: affixes around the row id token.
fn format_id_value(prefix: &str, suffix: &str, row_id: &str) -> String {
    let token = row_id.strip_prefix("ROW-").unwrap_or(row_id).to_ascii_uppercase();
    format!("{prefix}{token}{suffix}")
}

fn validate_id_config(config: &Value) -> Result<(), String> {
    if let Some(id) = config.get("id") {
        if id.is_null() { return Ok(()); }
        let Some(obj) = id.as_object() else {
            return Err("id config must be an object with prefix/suffix".into());
        };
        for key in ["prefix", "suffix"] {
            if let Some(v) = obj.get(key) {
                if !v.is_string() {
                    return Err(format!("id.{key} must be a string"));
                }
            }
        }
    }
    Ok(())
}

fn column_config_for_key(conn: &Connection, table_id: &str, key: &str) -> Value {
    conn.query_row(
        "SELECT config_json FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' ORDER BY rowid LIMIT 1",
        rusqlite::params![table_id, key],
        |r| r.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .and_then(|c| serde_json::from_str::<Value>(&c).ok())
    .unwrap_or(Value::Null)
}

/// Fill generated IDs for every existing row of a table after an ID column is
/// added or another column is converted to ID.
fn backfill_id_column(sync_root: &Path, conn: &mut Connection, table_id: &str, key: &str, config: &Value) -> Result<(), String> {
    let (prefix, suffix) = id_affixes_from_config(config);
    let is_ext = crate::db::table_source_id(conn, table_id).is_some();
    let storage_key = column_storage_key(table_id, is_ext, key);
    let owner = row_owner_table(conn, table_id);
    let row_ids: Vec<String> = conn
        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY rowid")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![owner], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    if row_ids.is_empty() {
        return Ok(());
    }
    let node = crate::node::node_id(sync_root)?;
    let mut ops: Vec<Value> = Vec::new();
    for rid in row_ids {
        let hlc = hlc_now();
        let mut f = serde_json::Map::new();
        f.insert(storage_key.clone(), json!(format_id_value(&prefix, &suffix, &rid)));
        let mut fh = serde_json::Map::new();
        fh.insert(storage_key.clone(), json!(hlc));
        ops.push(json!({
            "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
            "entity_id": rid, "entity_type": "row", "op": "upsert",
            "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
        }));
    }
    write_and_ingest(sync_root, conn, ops)?;
    Ok(())
}

/// Validate a column's declared database-style property type (`config.prop_type`)
/// if present: it must be one of COLUMN_PROPERTY_TYPES. The legacy "status"
/// primitive was removed (ADR-0018); new/updated columns must use "select".
fn validate_prop_type(config: &Value) -> Result<(), String> {
    if let Some(pt) = config.get("prop_type") {
        if !pt.is_null() {
            let Some(s) = pt.as_str() else { return Err("prop_type must be a string".into()); };
            if s == "status" {
                return Err("unknown prop_type 'status' (status was removed — use select)".into());
            }
            if !COLUMN_PROPERTY_TYPES.contains(&s) {
                return Err(format!("unknown prop_type '{s}'"));
            }
            if s == "button" {
                validate_button_config(config)?;
            }
        }
    }
    Ok(())
}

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
    delete_row_in_table(sync_root, conn, row_id, None, false)
}

/// Delete a row with optional table context (an extension context always warns,
/// as does any source-row delete where the row carries extension data) and an
/// explicit confirmation flag. The canonical source row is deleted once, so all
/// sibling extensions lose it.
pub fn delete_row_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, table_id: Option<&str>, confirm: bool) -> Result<Value, String> {
    let exists: bool = conn
        .query_row("SELECT 1 FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |_| Ok(true))
        .unwrap_or(false);
    if !exists {
        return Err(format!("row {row_id} not found"));
    }
    let row_table_id = table_of_row(conn, row_id).ok_or_else(|| format!("row {row_id} not found"))?;
    let context_table = match table_id {
        Some(tid) => {
            if !table_exists_id(conn, tid) {
                return Err(format!("table {tid} not found"));
            }
            if row_owner_table(conn, tid) != row_table_id {
                return Err(format!("row {row_id} not found in table {tid}"));
            }
            tid.to_string()
        }
        None => row_table_id.clone(),
    };
    let context_is_ext = crate::db::table_source_id(conn, &context_table).is_some();
    ensure_table_context_unlocked(conn, &context_table)?;
    if !context_is_ext {
        // Deleting a shared source row also changes every sibling extension.
        for (ext_id, _name) in live_extensions_of(conn, &row_table_id) {
            ensure_table_unlocked(conn, &ext_id)?;
        }
    }
    let mut exts = extensions_with_row_data(conn, &row_table_id, row_id);
    if context_is_ext && !exts.iter().any(|(id, _)| id == &context_table) {
        let name: String = conn
            .query_row("SELECT COALESCE(name, 'Untitled') FROM tables WHERE id = ?1 AND overlay = ''", rusqlite::params![context_table], |r| r.get(0))
            .unwrap_or_else(|_| "Untitled".into());
        exts.push((context_table.clone(), name));
    }
    let needs_confirmation = context_is_ext || !exts.is_empty();
    if needs_confirmation && !confirm {
        let extensions: Vec<Value> = exts
            .iter()
            .map(|(id, name)| json!({"id": id, "title": name, "name": name}))
            .collect();
        return Ok(json!({
            "needs_confirmation": true,
            "row_id": row_id,
            "table_id": row_table_id,
            "source_table_id": row_table_id,
            "extensions": extensions,
        }));
    }
    let page_id = row_page_id(conn, row_id);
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
    set_cell_in_table(sync_root, conn, row_id, key, value, None)
}

pub fn set_cell_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, key: &str, value: &Value, table_id: Option<&str>) -> Result<Value, String> {
    if is_reserved_column_key(key) {
        return Err(reserved_column_key_error(key));
    }
    let row: Option<(String, String)> = conn
        .query_row("SELECT table_id, overlay FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok();
    let Some((row_table_id, _overlay)) = row else {
        return Err(format!("row {row_id} not found"));
    };
    let context_table = match table_id {
        Some(tid) => {
            if !table_exists_id(conn, tid) {
                return Err(format!("table {tid} not found"));
            }
            if row_owner_table(conn, tid) != row_table_id {
                return Err(format!("row {row_id} not found in table {tid}"));
            }
            tid.to_string()
        }
        None => row_table_id.clone(),
    };
    let source_context = crate::db::table_source_id(conn, &context_table);
    ensure_table_context_unlocked(conn, &context_table)?;
    let _ = ensure_title_column(sync_root, conn, &context_table);
    if is_id_column_config(&column_config_for_key(conn, &context_table, key)) {
        return Err(format!("id column '{key}' is generated automatically and cannot be changed"));
    }
    let (storage_key, ftype): (String, String) = if let Some(source_id) = &source_context {
        let ext_id = &context_table;
        if let Some(ft) = field_type_of(conn, ext_id, key) {
            (column_storage_key(ext_id, true, key), ft)
        } else if field_type_of(conn, source_id, key).is_some() {
            return Err(format!("column '{key}' is inherited from source table {source_id} and is read-only in extension {ext_id}"));
        } else {
            return Err(format!("column '{key}' not found in table {ext_id}"));
        }
    } else {
        match field_type_of(conn, &row_table_id, key) {
            Some(ft) => (key.to_string(), ft),
            None => return Err(format!("column '{key}' not found in table {row_table_id}")),
        }
    };
    // The title column is required: null / empty / whitespace-only is rejected.
    if title_column_key(conn, &context_table).as_deref() == Some(key) {
        let ok = value.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false);
        if !ok {
            return Err("the title cannot be empty".into());
        }
    }
    ensure_row_page(sync_root, conn, &row_table_id, row_id)?;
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
            let rel = if ftype == "edge_ref" { relation_block_of(conn, &context_table, key) } else { None };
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
                let it = stmt.query_map(rusqlite::params![row_id, storage_key], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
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
                    "field": storage_key, "element": m,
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
                    "field": storage_key, "element": m,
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
                    "entity_id": row_id, "entity_type": "row", "op": "unset", "fields": [storage_key],
                })
            } else {
                let mut f = serde_json::Map::new();
                f.insert(storage_key.clone(), value.clone());
                let mut fh = serde_json::Map::new();
                fh.insert(storage_key.clone(), json!(hlc));
                json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": row_id, "entity_type": "row", "op": "upsert",
                    "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                })
            };
            write_and_ingest(sync_root, conn, vec![op])?;
            // ADR-0010: the row page's title mirrors the title/name column.
            if title_column_key(conn, &row_table_id).as_deref() == Some(key) && !value.is_null() {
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
    fm.remove("updated_at");
    fm.remove("last_edited_by");
    fm.insert("title".into(), Value::String(title.to_string()));
    let content = format!("{}{}", crate::frontmatter::emit(page_id, &fm, DEFAULT_FM_ORDER), body);
    fs::write(&path, content).map_err(|e| e.to_string())?;
    let _ = crate::db::set_page_meta(sync_root, page_id, &now_iso(), &current_user());
    let _ = crate::db::scan_docs(conn, sync_root);
    Ok(true)
}

/// If the page is a row page and its title changed, write the row's title
/// column cell (used after `save_page`). Returns the title column key when a
/// cell was written.
pub fn sync_row_title_from_page(sync_root: &Path, conn: &mut Connection, props: &serde_json::Map<String, Value>, title: &str) -> Result<Option<String>, String> {
    let Some((table_id, row_id)) = page_row_link(conn, props) else { return Ok(None) };
    let key = match title_column_key(conn, &table_id) {
        Some(key) => key,
        None => match ensure_title_column(sync_root, conn, &table_id)? {
            Some(key) => key,
            None => return Ok(None),
        },
    };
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


/// True when a page's frontmatter says `private: true`.
pub fn page_is_private(sync_root: &Path, doc_id: &str) -> bool {
    find_page_file(&sync_root.join("docs"), doc_id)
        .and_then(|(_, _, fm, _)| fm.get("private").and_then(|v| v.as_bool()))
        .unwrap_or(false)
}

/// True when a database (table) row says `private = 1`.
pub fn table_is_private(conn: &Connection, table_id: &str) -> bool {
    conn.query_row("SELECT private FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get::<_, i64>(0))
        .map(|v| v != 0)
        .unwrap_or(false)
}

/// Toggle the Private flag (hidden from AI and MCP) on a page (frontmatter
/// `private`) or database (`tables.private`). Like lock, this is metadata and
/// is allowed on locked elements; workspace read-only is enforced upstream.
pub fn set_private(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, private: bool) -> Result<Value, String> {
    match kind {
        "page" => {
            if find_page_file(&sync_root.join("docs"), id).is_none() {
                return Err(format!("page {id} not found"));
            }
            let current = read_page(sync_root, id)?;
            let title = current.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let body = current.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let overrides = if private { json!({"private": true}) } else { json!({"private": null}) };
            save_page_inner(sync_root, id, &title, &body, Some(&overrides), None, true)?;
            crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "private": private, "private_local": private}))
        }
        "database" => {
            if !database_exists(conn, id) {
                return Err(format!("database {id} not found"));
            }
            write_table_fields_segment(sync_root, id, json!({"private": private}))?;
            crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "private": private, "private_local": private}))
        }
        other => Err(format!("unknown kind: {other}")),
    }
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
    let owner = crate::db::table_source_id(conn, table_id).unwrap_or_else(|| table_id.to_string());
    let table_id = owner.as_str();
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

/// Make sure a table has its required title column (ADR-0010). If an older
/// client deleted it, restore the same column id/key/label/order from its
/// tombstone (or add the default `title` / `Name` column when none exists).
/// The column is internal bookkeeping for queries; the page file title is the
/// source of truth and is reconciled with the cell on read.
pub fn ensure_title_column(sync_root: &Path, conn: &mut Connection, table_id: &str) -> Result<Option<String>, String> {
    if let Some(source_id) = crate::db::table_source_id(conn, table_id) {
        return ensure_title_column(sync_root, conn, &source_id);
    }
    if let Some(key) = title_column_key(conn, table_id) {
        return Ok(Some(key));
    }
    if crate::workspace::is_readonly(sync_root) {
        return Ok(None);
    }
    let locked: i64 = conn
        .query_row("SELECT locked FROM tables WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![table_id], |r| r.get(0))
        .unwrap_or(0);
    if locked != 0 || !table_exists_id(conn, table_id) {
        return Ok(None);
    }
    let tombstone: Option<(String, String, String, Option<i64>)> = conn
        .query_row(
            "SELECT id, key, COALESCE(label, key), sort_order FROM columns
             WHERE table_id = ?1 AND key IN ('title','name') AND deleted = 1 AND overlay = ''
             ORDER BY CASE key WHEN 'title' THEN 0 ELSE 1 END, rowid DESC LIMIT 1",
            rusqlite::params![table_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .ok();
    let (col_id, key, label, sort_order) = match tombstone {
        Some((id, key, label, sort_order)) => (id, key, label, sort_order),
        None => (format!("COL-{}", rand_hex(6)), "title".to_string(), "Name".to_string(), None),
    };
    let mut fields = serde_json::Map::new();
    fields.insert("table_id".into(), json!(table_id));
    fields.insert("key".into(), json!(key));
    fields.insert("label".into(), json!(label));
    fields.insert("field_type".into(), json!("scalar"));
    if let Some(so) = sort_order {
        fields.insert("sort_order".into(), json!(so));
    }
    let op = local_op_node(sync_root, &col_id, "column", "upsert", Value::Object(fields));
    write_and_ingest(sync_root, conn, vec![op])?;
    Ok(Some(key))
}

/// Duplicate a column: new key `<key>_copy` (uniquified), label `<label> copy`,
/// same field_type/config (minus visibility), and copy the current cells' values.
pub fn duplicate_column(sync_root: &Path, conn: &mut Connection, column_id: &str, with_data: bool) -> Result<Value, String> {
    let Some((table_id, key, old_label, field_type, old_config, _sort_order)) = column_row(conn, column_id) else {
        return Err(format!("column {column_id} not found"));
    };
    ensure_table_context_unlocked(conn, &table_id)?;
    let is_extension = crate::db::table_source_id(conn, &table_id).is_some();
    let effective = effective_columns(conn, &table_id);
    let existing: Vec<String> = effective.iter().map(|c| c.key.clone()).collect();
    let existing_labels: Vec<String> = effective.iter().map(|c| c.label.clone()).collect();
    let mut new_key = format!("{key}_copy");
    let base_label = if old_label.is_empty() { format!("{key} copy") } else { format!("{old_label} copy") };
    let mut label = base_label.clone();
    let mut i = 2;
    while existing.iter().any(|k| k == &new_key) {
        new_key = format!("{key}_copy_{i}");
        // Keep the label in step with the key suffix and unique (row values
        // are addressed by column label, so duplicate labels would collide).
        label = format!("{base_label} {i}");
        i += 1;
    }
    let mut j = 2;
    while existing_labels.iter().any(|l| l == &label) {
        label = format!("{base_label} {j}");
        j += 1;
    }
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
    if !with_data {
        return Ok(json!({"id": created["id"].clone(), "key": new_key, "label": label, "columnId": created["id"], "with_data": false}));
    }
    // Copy cell values (scalar + set) from the source column for every row.
    // All copied cells go into ONE segment (an op per value) instead of one
    // segment + full ingest per cell, so duplicating a column on a large
    // table is fast.
    let row_table_id = row_owner_table(conn, &table_id);
    let old_storage_key = column_storage_key(&table_id, is_extension, &key);
    let new_storage_key = column_storage_key(&table_id, is_extension, &new_key);
    let row_ids: Vec<String> = conn
        .prepare("SELECT id FROM rows WHERE table_id = ?1 AND deleted = 0 AND overlay = ''")
        .and_then(|mut st| {
            let it = st.query_map(rusqlite::params![row_table_id], |r| r.get::<_, String>(0))?;
            Ok(it.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default();
    let node = crate::node::node_id(sync_root)?;
    let mut ops: Vec<Value> = Vec::new();
    for rid in row_ids {
        let scalar: Option<Value> = conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND deleted = 0",
                rusqlite::params![rid, old_storage_key],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok());
        if let Some(v) = scalar {
            if !v.is_null() {
                let hlc = hlc_now();
                let mut f = serde_json::Map::new();
                f.insert(new_storage_key.clone(), v);
                let mut fh = serde_json::Map::new();
                fh.insert(new_storage_key.clone(), json!(hlc));
                ops.push(json!({
                    "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                    "entity_id": rid, "entity_type": "row", "op": "upsert",
                    "fields": Value::Object(f), "field_hlcs": Value::Object(fh),
                }));
            }
            continue;
        }
        let vals: Vec<String> = conn
            .prepare("SELECT value FROM row_field_set WHERE row_id = ?1 AND field_key = ?2 AND overlay = '' AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value")
            .and_then(|mut st| {
                let it = st.query_map(rusqlite::params![rid, old_storage_key], |r| r.get::<_, String>(0))?;
                Ok(it.filter_map(|r| r.ok()).collect())
            })
            .unwrap_or_default();
        for m in vals {
            let hlc = hlc_now();
            ops.push(json!({
                "op_id": format!("op-{}", rand_hex(6)), "hlc": hlc, "node_id": node,
                "entity_id": rid, "entity_type": "row", "op": "add_element",
                "field": new_storage_key, "element": m,
            }));
        }
    }
    if !ops.is_empty() {
        write_and_ingest(sync_root, conn, ops)?;
    }
    Ok(json!({"id": created["id"].clone(), "key": new_key, "label": label, "columnId": created["id"], "with_data": true}))
}

/// Row ids of a table in custom row order: rows with a numeric `position`
/// row-field first (ascending), then rows without a position in insertion
/// order (rowid).
pub fn ordered_row_ids(conn: &Connection, table_id: &str) -> Vec<String> {
    // One query loads every row and its optional `position` field (previously
    // this ran one scalar query per row, which dominated large table loads).
    let mut stmt = match conn.prepare(
        "SELECT r.id, r.rowid, s.value_json
         FROM rows r
         LEFT JOIN row_field_scalar s
           ON s.row_id = r.id AND s.overlay = r.overlay AND s.field_key = 'position' AND s.deleted = 0
         WHERE r.table_id = ?1 AND r.deleted = 0 AND r.overlay = ''
         ORDER BY r.rowid",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let base: Vec<(String, i64, Option<String>)> = stmt
        .query_map(rusqlite::params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, Option<String>>(2)?)))
        .map(|it| it.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();
    let mut with_pos: Vec<(f64, i64, String)> = Vec::new();
    let mut no_pos: Vec<(i64, String)> = Vec::new();
    for (id, rid, pos_raw) in base {
        let pos: Option<f64> = pos_raw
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
    move_row_in_table(sync_root, conn, row_id, index, None)
}

/// Move a row in the shared source row order; `table_id` may be an extension
/// context for the lock check.
pub fn move_row_in_table(sync_root: &Path, conn: &mut Connection, row_id: &str, index: usize, context_table: Option<&str>) -> Result<Value, String> {
    let table_id: Option<String> = conn
        .query_row("SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''", rusqlite::params![row_id], |r| r.get(0))
        .ok();
    let Some(table_id) = table_id else {
        return Err(format!("row {row_id} not found"));
    };
    if let Some(tid) = context_table {
        if !table_exists_id(conn, tid) {
            return Err(format!("table {tid} not found"));
        }
        if row_owner_table(conn, tid) != table_id {
            return Err(format!("row {row_id} not found in table {tid}"));
        }
        ensure_table_context_unlocked(conn, tid)?;
    } else {
        ensure_table_unlocked(conn, &table_id)?;
    }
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

// ---- Column option lists (select / multi-select options) -------------------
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

/// Default color for a newly added option: first unused palette color, or if
/// every color is already used, the least-used color (first in palette order
/// on ties). Duplicate colors are allowed.
fn next_option_color(options: &[Value]) -> &'static str {
    let mut counts = [0usize; OPTION_COLORS.len()];
    for o in options {
        if let Some(c) = o.get("color").and_then(|v| v.as_str()) {
            if let Some(i) = OPTION_COLORS.iter().position(|x| *x == c) {
                counts[i] += 1;
            }
        }
    }
    let mut best = 0usize;
    for i in 1..OPTION_COLORS.len() {
        if counts[i] < counts[best] { best = i; }
    }
    OPTION_COLORS[best]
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
    let color = color.map(|c| c.to_string()).unwrap_or_else(|| next_option_color(&options).to_string());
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
                set_cell_in_table(sync_root, conn, &rid, &key, &json!(next), Some(&table_id))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(from) {
            set_cell_in_table(sync_root, conn, &rid, &key, &json!(to), Some(&table_id))?;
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
                set_cell_in_table(sync_root, conn, &rid, &key, &json!(next), Some(&table_id))?;
                affected += 1;
            }
        } else if current_scalar_value(conn, &rid, &key).and_then(|v| v.as_str().map(|s| s.to_string())).as_deref() == Some(name) {
            set_cell_in_table(sync_root, conn, &rid, &key, &Value::Null, Some(&table_id))?;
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
    ensure_table_context_unlocked(conn, table_id)?;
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
    // Optional recurrence: { every: 1..=9999, unit: day|week|month|year }.
    if let Some(rec) = obj.get("recurrence") {
        if !rec.is_null() {
            let Some(robj) = rec.as_object() else { return Err("date recurrence must be an object".into()); };
            let unit = robj.get("unit").and_then(|v| v.as_str()).unwrap_or("");
            if !["day", "week", "month", "year"].contains(&unit) {
                return Err(format!("invalid date recurrence unit '{unit}' (expected day|week|month|year)"));
            }
            let every = robj.get("every").and_then(|v| v.as_u64()).unwrap_or(0);
            if !(1..=9999).contains(&every) {
                return Err("date recurrence every must be an integer between 1 and 9999".into());
            }
        }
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
    for col in effective_columns(conn, table_id) {
        let Some(cfgv) = col.config_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok()) else { continue };
        if cfgv.get("prop_type").and_then(|v| v.as_str()) != Some("date") { continue; }
        if let Some(v) = resolve_date_default(&cfgv) { out.push((col.key, v)); }
    }
    out
}

