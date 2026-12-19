//! Read-only mobile snapshot export: a VACUUM INTO SQLite copy of the read
//! model + manifest.json + content-addressed blobs/ (deduped by sha256).
//! Compression/encryption are left to wrappers outside the core.
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

fn sha256_bytes(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    Ok((sha256_bytes(&bytes), bytes.len() as u64))
}

/// Highest HLC among all ops recorded in the index's applied state. Today the
/// read model keeps per-entity last HLCs and per-row field HLCs; take the max
/// of the candidates we track.
fn highest_hlc(conn: &Connection) -> Option<String> {
    let mut best: Option<String> = None;
    let mut consider = |h: String| {
        if !h.is_empty() && best.as_deref().map(|b| h.as_str() > b).unwrap_or(true) {
            best = Some(h);
        }
    };
    if let Ok(mut stmt) = conn.prepare("SELECT last_hlc FROM entity_state") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
            for h in rows.flatten() {
                consider(h);
            }
        }
    }
    for sql in ["SELECT hlc FROM row_field_scalar", "SELECT add_hlc FROM row_field_set", "SELECT tomb_hlc FROM row_field_set WHERE tomb_hlc IS NOT NULL", "SELECT hlc FROM row_field_list", "SELECT add_hlc FROM row_field_list"] {
        if let Ok(mut stmt) = conn.prepare(sql) {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, Option<String>>(0)) {
                for h in rows.flatten().flatten() {
                    consider(h);
                }
            }
        }
    }
    best
}

fn safe_ext(filename: &str) -> String {
    let base = Path::new(filename).file_name().and_then(|s| s.to_str()).unwrap_or("");
    match Path::new(base).extension().and_then(|s| s.to_str()) {
        Some(e) if !e.is_empty() && e.len() <= 10 && e.chars().all(|c| c.is_ascii_alphanumeric()) => format!(".{e}"),
        _ => String::new(),
    }
}

struct BlobEntry {
    sha256: String,
    path: String,
    bytes: u64,
    source: &'static str,
}

/// Export the current read model to `dest`:
///   dest/manifest.json, dest/snapshot.sqlite, dest/blobs/<aa>/<sha256>[.ext]
pub fn export(conn: &mut Connection, sync_root: &Path, dest: &Path) -> Result<Value, String> {
    // 1. Make the read model current (ingest + docs + rollups).
    crate::db::ingest_log(conn, sync_root).map_err(|e| e.to_string())?;
    crate::db::scan_docs(conn, sync_root).map_err(|e| e.to_string())?;
    if crate::db::has_rollup_columns(conn).map_err(|e| e.to_string())? {
        crate::db::recompute_all_rollups(conn).map_err(|e| e.to_string())?;
    }

    fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let snapshot_path = dest.join("snapshot.sqlite");
    // VACUUM INTO requires the target not to exist.
    if snapshot_path.exists() {
        fs::remove_file(&snapshot_path).map_err(|e| e.to_string())?;
    }
    // 2. Clean, WAL-free SQLite copy incl. refs, edges, row_field_rollup, FTS.
    conn.execute("VACUUM INTO ?1", rusqlite::params![snapshot_path.to_string_lossy()])
        .map_err(|e| format!("VACUUM INTO failed: {e}"))?;
    // VACUUM INTO preserves the source's journal mode header (WAL); force the
    // snapshot to a rollback journal so opening it never creates a -wal file.
    {
        let snap = Connection::open(&snapshot_path).map_err(|e| e.to_string())?;
        snap.pragma_update(None, "journal_mode", "DELETE").map_err(|e| e.to_string())?;
    }
    let (snapshot_sha256, snapshot_bytes) = sha256_file(&snapshot_path)?;

    // 3. Content-addressed blobs from assets/ and attachments/, deduped by sha.
    // Only files referenced from docs/*.md or from the DB (covers, icons,
    // attachment entities, row values) are copied; orphans are skipped.
    let reference_blob = collect_references(conn, sync_root);
    let mut seen: Map<String, Value> = Map::new();
    let mut entries: Vec<BlobEntry> = Vec::new();
    for (dir_name, source) in [("assets", "asset"), ("attachments", "attachment")] {
        let dir = sync_root.join(dir_name);
        let mut files: Vec<PathBuf> = Vec::new();
        collect_files(&dir, &mut files);
        files.sort();
        for path in files {
            let rel = match path.strip_prefix(sync_root) {
                Ok(r) => r.to_string_lossy().replace('\\', "/"),
                Err(_) => continue,
            };
            if !reference_blob.contains(&rel) {
                continue;
            }
            let bytes = match fs::read(&path) {
                Ok(b) => b,
                Err(_) => continue,
            };
            let sha = sha256_bytes(&bytes);
            if seen.contains_key(&sha) {
                continue;
            }
            let ext = safe_ext(&path.to_string_lossy());
            let rel = format!("blobs/{}/{}{}", &sha[..2], sha, ext);
            let target = dest.join(&rel);
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::write(&target, &bytes).map_err(|e| e.to_string())?;
            seen.insert(sha.clone(), json!(true));
            entries.push(BlobEntry { sha256: sha, path: rel, bytes: bytes.len() as u64, source });
        }
    }
    let total_bytes: u64 = entries.iter().map(|b| b.bytes).sum();

    // 4. Manifest.
    let manifest = json!({
        "schema_version": 1,
        "created_at": crate::db::now_utc(),
        "highest_hlc": highest_hlc(conn),
        "snapshot_file": "snapshot.sqlite",
        "snapshot_sha256": snapshot_sha256,
        "snapshot_bytes": snapshot_bytes,
        "blobs": entries.iter().map(|b| json!({
            "sha256": b.sha256, "path": b.path, "bytes": b.bytes, "source": b.source,
        })).collect::<Vec<_>>(),
    });
    let manifest_path = dest.join("manifest.json");
    fs::write(&manifest_path, serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;

    Ok(json!({
        "manifest_path": manifest_path.to_string_lossy().to_string(),
        "snapshot_path": snapshot_path.to_string_lossy().to_string(),
        "blob_count": entries.len(),
        "total_bytes": snapshot_bytes + total_bytes,
    }))
}

/// Every `assets/...` / `attachments/...` path mentioned in docs markdown or
/// stored in the read model (table covers/icons, attachment rows, row scalars).
fn collect_references(conn: &Connection, sync_root: &Path) -> std::collections::HashSet<String> {
    let mut refs: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut add_text = |text: &str| {
        // Tokenize on whitespace/quotes/brackets and keep path-looking tokens.
        for tok in text.split(|c: char| c.is_whitespace() || matches!(c, '"' | '\'' | '(' | ')' | '[' | ']' | '{' | '}' | '<' | '>' | ',' | '`')) {
            let t = tok.trim_matches(|c: char| matches!(c, ':' | ';'));
            if t.starts_with("assets/") || t.starts_with("attachments/") {
                refs.insert(t.to_string());
            }
        }
    };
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
    add_text(&docs_text);
    let queries = [
        "SELECT cover FROM tables WHERE cover IS NOT NULL AND cover <> ''",
        "SELECT icon_image FROM tables WHERE icon_image IS NOT NULL AND icon_image <> ''",
        "SELECT relative_path FROM attachments",
        "SELECT value_json FROM row_field_scalar WHERE value_json IS NOT NULL",
        "SELECT value FROM row_field_set",
    ];
    for sql in queries {
        if let Ok(mut stmt) = conn.prepare(sql) {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                for v in rows.flatten() {
                    // value_json is JSON-encoded (string with surrounding quotes).
                    let unquoted = serde_json::from_str::<String>(&v).unwrap_or(v);
                    add_text(&unquoted);
                }
            }
        }
    }
    refs
}

fn collect_files(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.filter_map(|e| e.ok()) {
        let p = e.path();
        if p.is_dir() {
            collect_files(&p, out);
        } else {
            out.push(p);
        }
    }
}
