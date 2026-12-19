//! Phase 4 Track B: `export_snapshot` — a self-contained, read-only SQLite
//! snapshot + manifest + content-addressed blobs for mobile clients.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_bytes(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{r}");
    r["result"].clone()
}

fn write_segment(root: &std::path::Path, segment_id: &str, node: &str, ops: &[Value]) {
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({
        "segment_id": segment_id, "origin_node": node, "created_at": "2026-12-17T20:00:00Z",
        "prev_segment_ids": [], "sha256": sha256_bytes(body.as_bytes()),
    });
    fs::write(root.join("log").join(format!("{segment_id}.ndjson")), format!("{}\n{}", header, body)).unwrap();
}

fn op(id: &str, n: u32, entity: &str, etype: &str, kind: &str, rest: Value) -> Value {
    let mut m = rest.as_object().cloned().unwrap_or_default();
    m.insert("op_id".into(), id.into());
    m.insert("hlc".into(), format!("2026-12-17T20:00:{:03}.000Z-0001-nodeA", n).into());
    m.insert("node_id".into(), "nodeA".into());
    m.insert("entity_id".into(), entity.into());
    m.insert("entity_type".into(), etype.into());
    m.insert("op".into(), kind.into());
    Value::Object(m)
}

/// Build a workspace with tables, edges, pages, a rollup, and assets/attachments.
fn seed(root: &std::path::Path) -> Vec<u8> {
    fs::write(root.join("docs/one.md"), "---\nid: DOC-1\ntitle: One\n---\nhello ![](attachments/ef/ef_other.webp)\n").unwrap();
    // Two different bytes; one duplicated across an asset and an attachment.
    let png: Vec<u8> = b"\x89PNG\r\n\x1a\nFAKE-PNG-BYTES-1".to_vec();
    let webp: Vec<u8> = b"RIFF....FAKE-WEBP-BYTES-2".to_vec();
    let asset_rel = "assets/ab/ab_asset.png";
    fs::create_dir_all(root.join("assets/ab")).unwrap();
    fs::write(root.join(asset_rel), &png).unwrap();
    // Same content stored as an attachment under a different name: dedupes by sha.
    let att_rel = "attachments/cd/cd_same.png";
    fs::create_dir_all(root.join("attachments/cd")).unwrap();
    fs::write(root.join(att_rel), &png).unwrap();
    let att2 = "attachments/ef/ef_other.webp";
    fs::create_dir_all(root.join("attachments/ef")).unwrap();
    fs::write(root.join(att2), &webp).unwrap();
    let _ = att_rel;

    write_segment(root, "s1", "nodeA", &[
        op("o1", 1, "TBL-1", "table", "upsert", json!({"fields": {"name": "Projects", "cover": asset_rel}})),
        op("o2", 2, "COL-1", "column", "upsert", json!({"fields": {"table_id": "TBL-1", "key": "title", "label": "Title", "field_type": "scalar"}})),
        op("o3", 3, "COL-2", "column", "upsert", json!({"fields": {"table_id": "TBL-1", "key": "total", "label": "Total", "field_type": "scalar", "config": {"rollup": {"relation": "project", "aggregate": "sum", "target_field": "points"}}}})),
        op("o4", 4, "TBL-2", "table", "upsert", json!({"fields": {"name": "Tasks"}})),
        op("o5", 5, "COL-3", "column", "upsert", json!({"fields": {"table_id": "TBL-2", "key": "title", "label": "Title", "field_type": "scalar"}})),
        op("o6", 6, "COL-4", "column", "upsert", json!({"fields": {"table_id": "TBL-2", "key": "points", "label": "Points", "field_type": "scalar"}})),
        op("o7", 7, "COL-5", "column", "upsert", json!({"fields": {"table_id": "TBL-2", "key": "project", "label": "Project", "field_type": "edge_ref"}})),
        op("o8", 8, "ROW-1", "row", "upsert", json!({"fields": {"table_id": "TBL-1", "title": "Alpha"}})),
        op("o9", 9, "ROW-2", "row", "upsert", json!({"fields": {"table_id": "TBL-2", "title": "Task 1", "points": 5, "project": ["ROW-1"]}})),
        op("o10", 10, "ROW-3", "row", "upsert", json!({"fields": {"table_id": "TBL-2", "title": "Task 2", "points": 7, "project": ["ROW-1"]}})),
    ]);
    png
}

#[test]
fn export_snapshot_writes_manifest_sqlite_and_deduped_blobs() {
    let root = tmp_root();
    let png = seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // Do NOT call ingest first: export_snapshot must ingest + recompute itself.
    let dest = root.join("export/mobile");
    let r = ok(&mut conn, &root, "export_snapshot", json!({"dest": dest.to_string_lossy()}));
    let manifest_path = dest.join("manifest.json");
    let snapshot_path = dest.join("snapshot.sqlite");
    assert_eq!(r["manifest_path"], manifest_path.to_string_lossy().to_string(), "{r}");
    assert_eq!(r["snapshot_path"], snapshot_path.to_string_lossy().to_string(), "{r}");
    assert_eq!(r["blob_count"], 2, "png deduped across assets+attachments, webp separate: {r}");
    assert!(r["total_bytes"].as_u64().unwrap() > 0, "{r}");

    // Manifest shape.
    let manifest: Value = serde_json::from_str(&fs::read_to_string(&manifest_path).unwrap()).unwrap();
    assert_eq!(manifest["schema_version"], 1);
    assert!(manifest["created_at"].as_str().unwrap().ends_with('Z'));
    assert!(manifest["highest_hlc"].as_str().unwrap().starts_with("2026-12-17T20:00:010"), "{manifest}");
    assert_eq!(manifest["snapshot_file"], "snapshot.sqlite");
    let snap_bytes = fs::read(&snapshot_path).unwrap();
    assert_eq!(manifest["snapshot_bytes"], snap_bytes.len());
    assert_eq!(manifest["snapshot_sha256"], sha256_bytes(&snap_bytes));
    let blobs = manifest["blobs"].as_array().unwrap();
    assert_eq!(blobs.len(), 2, "{blobs:?}");
    for b in blobs {
        let sha = b["sha256"].as_str().unwrap();
        let path = b["path"].as_str().unwrap();
        assert_eq!(sha.len(), 64);
        assert!(path.starts_with(&format!("blobs/{}/", &sha[..2])), "{path}");
        assert!(path.contains(sha), "{path}");
        let full = dest.join(path);
        let bytes = fs::read(&full).unwrap();
        assert_eq!(bytes.len() as u64, b["bytes"].as_u64().unwrap(), "{b}");
        assert_eq!(sha, &sha256_bytes(&bytes), "{b}");
    }
    // The png blob is present once and matches the original bytes.
    let png_sha = sha256_bytes(&png);
    let png_blob = dest.join(format!("blobs/{}/{}.png", &png_sha[..2], png_sha));
    assert_eq!(fs::read(&png_blob).unwrap(), png, "blob bytes match asset bytes");
    // Source labels reflect where it came from.
    let sources: Vec<&str> = blobs.iter().map(|b| b["source"].as_str().unwrap()).collect();
    assert!(sources.contains(&"asset"), "{sources:?}");
    assert!(sources.contains(&"attachment"), "{sources:?}");

    // Snapshot is a valid, standalone SQLite DB with refs + rollups readable
    // without log/ or docs/.
    let snap = rusqlite::Connection::open(&snapshot_path).unwrap();
    let integrity: String = snap.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap();
    assert_eq!(integrity, "ok");
    let refs: i64 = snap.query_row("SELECT COUNT(*) FROM refs WHERE active = 1 AND deleted = 0", [], |r| r.get(0)).unwrap();
    assert!(refs >= 4, "refs present in snapshot: {refs}");
    let total: String = snap.query_row("SELECT value_json FROM row_field_rollup WHERE row_id = 'ROW-1' AND field_key = 'total'", [], |r| r.get(0)).unwrap();
    assert_eq!(total, "12", "5 + 7 rollup computed before snapshot");
    // Not WAL: no -wal file sidecar needed and journal_mode is delete.
    let jm: String = snap.query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap();
    assert_eq!(jm.to_lowercase(), "delete", "WAL-free snapshot");
    drop(snap);
    assert!(!snapshot_path.with_extension("sqlite-wal").exists(), "no WAL sidecar");
}

#[test]
fn export_snapshot_requires_dest_and_creates_missing_dirs() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let missing = call(&mut conn, &root, json!({"id": 1, "cmd": "export_snapshot", "args": {}}));
    assert_eq!(missing["ok"], false, "{missing}");
    assert!(missing["error"].as_str().unwrap().contains("dest"), "{missing}");
    let dest = root.join("a/b/c");
    let r = ok(&mut conn, &root, "export_snapshot", json!({"dest": dest.to_string_lossy()}));
    assert_eq!(r["blob_count"], 0, "{r}");
    assert!(dest.join("snapshot.sqlite").exists());
    let manifest: Value = serde_json::from_str(&fs::read_to_string(dest.join("manifest.json")).unwrap()).unwrap();
    assert_eq!(manifest["blobs"], json!([]));
    assert_eq!(manifest["highest_hlc"], Value::Null, "no ops -> null highest_hlc");
}

#[test]
fn export_snapshot_is_repeatable_over_existing_dest() {
    let root = tmp_root();
    seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let dest = root.join("out");
    let r1 = ok(&mut conn, &root, "export_snapshot", json!({"dest": dest.to_string_lossy()}));
    // Second export over the same dest replaces snapshot + manifest cleanly.
    let r2 = ok(&mut conn, &root, "export_snapshot", json!({"dest": dest.to_string_lossy()}));
    assert_eq!(r1["blob_count"], r2["blob_count"]);
    let snapshot_path = dest.join("snapshot.sqlite");
    let snap = rusqlite::Connection::open(&snapshot_path).unwrap();
    let integrity: String = snap.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap();
    assert_eq!(integrity, "ok");
}

#[test]
fn export_snapshot_skips_unreferenced_orphan_files() {
    let root = tmp_root();
    seed(&root);
    // An orphan in assets/ not mentioned by any doc/table/row/column.
    fs::create_dir_all(root.join("assets/zz")).unwrap();
    fs::write(root.join("assets/zz/zz_orphan.bin"), b"ORPHAN-BYTES").unwrap();
    // An orphan in attachments/ referenced only by an attachment entity.
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let dest = root.join("out");
    ok(&mut conn, &root, "export_snapshot", json!({"dest": dest.to_string_lossy()}));
    let manifest: Value = serde_json::from_str(&fs::read_to_string(dest.join("manifest.json")).unwrap()).unwrap();
    let blobs = manifest["blobs"].as_array().unwrap();
    let paths: Vec<&str> = blobs.iter().map(|b| b["path"].as_str().unwrap()).collect();
    assert!(paths.iter().all(|p| !p.contains("orphan")), "orphans excluded: {paths:?}");
    assert_eq!(blobs.len(), 2, "{blobs:?}");
}
