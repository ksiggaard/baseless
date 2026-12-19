//! SQLite materializer tests (TDD — these pin behavior for `db.rs`).
use baseless_core::db::{self, ingest_log, scan_docs};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn seg(id: &str, node: &str, ops: &[serde_json::Value]) -> String {
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = serde_json::json!({"segment_id": id, "origin_node": node, "created_at": "2026-12-17T20:00:00Z", "prev_segment_ids": [], "sha256": sha256_hex(&body)});
    format!("{}\n{}", header, body)
}

fn tmp_root(name: &str) -> PathBuf {
    let dir = tempfile::tempdir().unwrap().keep().join(name);
    fs::create_dir_all(dir.join("log")).unwrap();
    fs::create_dir_all(dir.join("docs")).unwrap();
    dir
}

fn write_seg(root: &PathBuf, filename: &str, content: &str) {
    fs::write(root.join("log").join(filename), content).unwrap();
}

fn op(id: &str, hlc: &str, node: &str, rest: serde_json::Value) -> serde_json::Value {
    let mut m = rest.as_object().cloned().unwrap_or_default();
    m.insert("op_id".into(), id.into());
    m.insert("hlc".into(), hlc.into());
    m.insert("node_id".into(), node.into());
    serde_json::Value::Object(m)
}

#[test]
fn ingest_incremental_noop_and_quarantine_skips_bad_future_good() {
    let root = tmp_root("ingest");
    let a = seg("seg-A", "nodeA", &[
        op("a1", "2026-12-17T20:00:01Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Projects","description":"proj"}})),
        op("a2", "2026-12-17T20:00:02Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","field_type":"scalar"}})),
        op("a3", "2026-12-17T20:00:03Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha"}})),
    ]);
    // Bad checksum — must be quarantined and not poison later good segments.
    let bad = format!("{}\n{}", serde_json::json!({"segment_id":"seg-B","origin_node":"x","sha256":"0".repeat(64)}), r#"{"op_id":"b1"}"#);
    let c = seg("seg-C", "nodeC", &[
        op("c1", "2026-12-17T20:00:04Z-0001-nodeC", "nodeC", serde_json::json!({"entity_id":"ROW-2","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Beta"}})),
    ]);
    write_seg(&root, "a.ndjson", &a);
    write_seg(&root, "b.ndjson", &bad);
    write_seg(&root, "c.ndjson", &c);

    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let s1 = ingest_log(&mut conn, &root).unwrap();
    assert_eq!((s1.applied, s1.skipped, s1.quarantined), (2, 0, 1));

    // Re-ingest: already-applied segments are skipped, bad stays quarantined.
    let s2 = ingest_log(&mut conn, &root).unwrap();
    assert_eq!((s2.applied, s2.skipped, s2.quarantined), (0, 2, 1));

    let rows: i64 = conn.query_row("SELECT COUNT(*) FROM rows WHERE deleted = 0", [], |r| r.get(0)).unwrap();
    assert_eq!(rows, 2);
    let title: String = conn
        .query_row("SELECT value_json FROM row_field_scalar WHERE row_id = 'ROW-1' AND field_key = 'title'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(title, "\"Alpha\"");
}

#[test]
fn row_field_merge_rules_match_reducer() {
    let root = tmp_root("merge");
    // Unset at 20:00:10 beats older title writes; set removes "v1" and keeps "urgent".
    let a = seg("seg-A", "nodeA", &[
        op("s1", "2026-12-17T20:00:01Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Projects"}})),
        op("s2", "2026-12-17T20:00:02Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","field_type":"scalar"}})),
        op("s3", "2026-12-17T20:00:03Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","field_type":"set"}})),
        op("a1", "2026-12-17T20:00:04Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha","tags":["backend","v1"]}})),
        op("a2", "2026-12-17T20:00:10Z-0001-nodeA", "nodeA", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"unset","fields":["title"]})),
    ]);
    let b = seg("seg-B", "nodeB", &[
        op("b1", "2026-12-17T20:00:06Z-0001-nodeB", "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"title":"Alpha-Stale","tags":["urgent"]}})),
        op("b2", "2026-12-17T20:00:07Z-0001-nodeB", "nodeB", serde_json::json!({"entity_id":"ROW-1","entity_type":"row","op":"remove_element","field":"tags","element":"v1"})),
    ]);
    write_seg(&root, "a.ndjson", &a);
    write_seg(&root, "b.ndjson", &b);

    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest_log(&mut conn, &root).unwrap();

    // ingress must call apply_row_fields from apply_op; verify final field state.
    let title_deleted: i64 = conn
        .query_row("SELECT deleted FROM row_field_scalar WHERE row_id = 'ROW-1' AND field_key = 'title'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(title_deleted, 1);

    let mut stmt = conn
        .prepare("SELECT value FROM row_field_set WHERE row_id = 'ROW-1' AND field_key = 'tags' AND tomb_hlc IS NULL ORDER BY value")
        .unwrap();
    let live: Vec<String> = stmt.query_map([], |r| r.get(0)).unwrap().filter_map(|r| r.ok()).collect();
    assert_eq!(live, vec!["backend".to_string(), "urgent".to_string()]);
}

#[test]
fn doc_scan_frontmatter_conflict_winner_and_conflict_copy() {
    let root = tmp_root("docs");
    let now = std::time::SystemTime::now();
    let md = |id: &str, title: &str, updated: &str, body: &str| format!("---\nid: {id}\ntitle: {title}\nupdated_at: {updated}\ntags: [a, b]\n---\n{body}\n");
    fs::write(root.join("docs/one.md"), md("DOC-1", "Original", "2026-12-17T10:00:00Z", "hello")).unwrap();
    // Conflict copy with a *newer* updated_at but stored as different path.
    fs::write(root.join("docs/one (conflicted copy).md"), md("DOC-1", "Conflict Newer", "2026-12-17T12:00:00Z", "other")).unwrap();
    // Older doc, no conflict.
    fs::write(root.join("docs/two.md"), md("DOC-2", "Second", "2026-12-15T00:00:00Z", "body2")).unwrap();
    let _ = now;

    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let stats = scan_docs(&mut conn, &root).unwrap();
    assert_eq!(stats.indexed, 3);
    assert_eq!(stats.conflicts, 1);

    // Both copies flagged conflict; newer updated_at copy is active.
    let flags: Vec<(String, i64, i64)> = conn
        .prepare("SELECT path, is_conflict, active FROM doc_ref WHERE id = 'DOC-1' ORDER BY path").unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap()
        .filter_map(|r| r.ok()).collect();
    assert_eq!(flags, vec![
        ("one (conflicted copy).md".to_string(), 1, 1),
        ("one.md".to_string(), 1, 0),
    ]);

    // Non-conflict doc is active, unflagged.
    let (c2, a2): (i64, i64) = conn.query_row("SELECT is_conflict, active FROM doc_ref WHERE id = 'DOC-2'", [], |r| Ok((r.get(0)?, r.get(1)?))).unwrap();
    assert_eq!((c2, a2), (0, 1));

    // Missing file removes doc_ref; loser is never auto-deleted by scanner.
    fs::remove_file(root.join("docs/two.md")).unwrap();
    let stats2 = scan_docs(&mut conn, &root).unwrap();
    assert_eq!(stats2.indexed, 2);
    assert!(fs::exists(root.join("docs/one.md")).unwrap());
}

#[test]
fn doc_scan_winner_ignores_invalid_frontmatter_and_missing_updated_at() {
    let root = tmp_root("docs2");
    fs::write(root.join("docs/a.md"), "---\nid: DOC-9\ntitle: ValidNoDate\n---\nbody").unwrap();
    // Invalid (no closing ---): has an id-like line but frontmatter is not valid, so not indexed at all.
    fs::write(root.join("docs/b.md"), "---\nid: DOC-9\ntitle: Broken\n").unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let stats = scan_docs(&mut conn, &root).unwrap();
    assert_eq!(stats.indexed, 1);
    let (title, active): (String, i64) = conn.query_row("SELECT title, active FROM doc_ref WHERE id = 'DOC-9'", [], |r| Ok((r.get(0)?, r.get(1)?))).unwrap();
    assert_eq!((title.as_str(), active), ("ValidNoDate", 1));
}
