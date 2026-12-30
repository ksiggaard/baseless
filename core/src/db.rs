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

mod schema;
mod ingest;
mod apply;
mod rollups;
mod scan;

pub use schema::*;
pub use ingest::*;
pub use apply::*;
pub use rollups::*;
pub use scan::*;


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

