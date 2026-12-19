//! NDJSON protocol tests: one JSON request per line on stdin, one JSON
//! response per line on stdout. Request: {"id": 1, "cmd": "...", "args": {...}}
//! Response: {"id": 1, "ok": true, "result": ...} | {"id": 1, "ok": false, "error": "..."}
use baseless_core::protocol::handle_request;
use baseless_core::db;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn setup(root: &std::path::Path) {
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    let ops = [
        json!({"op_id":"a1","hlc":"2026-12-17T20:00:01Z-0001-nodeA","node_id":"nodeA","entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Projects"}}),
        json!({"op_id":"a2","hlc":"2026-12-17T20:00:02Z-0001-nodeA","node_id":"nodeA","entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","label":"Title","field_type":"scalar"}}),
        json!({"op_id":"a3","hlc":"2026-12-17T20:00:03Z-0001-nodeA","node_id":"nodeA","entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"tags","label":"Tags","field_type":"set"}}),
        json!({"op_id":"a4","hlc":"2026-12-17T20:00:04Z-0001-nodeA","node_id":"nodeA","entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Alpha","tags":["backend","v1"]}}),
        json!({"op_id":"a5","hlc":"2026-12-17T20:00:05Z-0001-nodeA","node_id":"nodeA","entity_id":"VIEW-1","entity_type":"view","op":"upsert","fields":{"name":"All projects","layout":"table","query":{"ast":{"source":{"kind":"table","table_id":"TBL-1"},"select":["title","tags"]}}}}),
    ];
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":"seg-A","origin_node":"nodeA","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256": sha256_hex(&body)});
    fs::write(root.join("log/seg-A.ndjson"), format!("{}\n{}", header, body)).unwrap();
    fs::write(root.join("docs/one.md"), "---\nid: DOC-1\ntitle: One\n---\nhello").unwrap();
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

#[test]
fn ping_returns_pong() {
    let dir = tempfile::tempdir().unwrap();
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();
    let resp = call(&mut conn, dir.path(), json!({"id":1,"cmd":"ping"}));
    assert_eq!(resp["ok"], true);
    assert_eq!(resp["id"], 1);
    assert_eq!(resp["result"]["pong"], true);
}

#[test]
fn ingest_then_query_returns_rows_in_json() {
    let dir = tempfile::tempdir().unwrap();
    setup(dir.path());
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();

    let ing = call(&mut conn, dir.path(), json!({"id":1,"cmd":"ingest"}));
    assert_eq!(ing["ok"], true);
    assert_eq!(ing["result"]["applied"], 1);

    let q = call(&mut conn, dir.path(), json!({"id":2,"cmd":"query","args":{"sql":"SELECT id, title FROM doc_ref WHERE active = 1 ORDER BY id"}}));
    assert_eq!(q["ok"], true);
    let rows = q["result"]["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["id"], "DOC-1");
}

#[test]
fn unknown_cmd_and_bad_args_return_errors() {
    let dir = tempfile::tempdir().unwrap();
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, dir.path(), json!({"id":1,"cmd":"nope"}));
    assert_eq!(r["ok"], false);
    assert!(r["error"].as_str().unwrap().contains("unknown cmd"));
    let r2 = call(&mut conn, dir.path(), json!({"id":2,"cmd":"query","args":{"sql":"SELECT * FROM nope"}}));
    assert_eq!(r2["ok"], false);
}

#[test]
fn view_returns_columns_and_rows() {
    let dir = tempfile::tempdir().unwrap();
    setup(dir.path());
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();
    call(&mut conn, dir.path(), json!({"id":1,"cmd":"ingest"}));
    let v = call(&mut conn, dir.path(), json!({"id":2,"cmd":"view","args":{"viewId":"VIEW-1"}}));
    assert_eq!(v["ok"], true, "{}", v);
    let result = &v["result"];
    assert_eq!(result["name"], "All projects");
    let cols: Vec<&str> = result["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Title", "Tags"]);
    let rows = result["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["Title"], "Alpha");
    assert_eq!(rows[0]["Tags"], json!(["backend", "v1"]));
}

#[test]
fn mutating_commands_reject_non_empty_overlay() {
    let dir = tempfile::tempdir().unwrap();
    setup(dir.path());
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, dir.path(), json!({"id":1,"cmd":"create","args":{"kind":"page","title":"X","overlay":"draft"}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("overlay"), "{r}");
    // Empty overlay is the default and accepted.
    let ok = call(&mut conn, dir.path(), json!({"id":2,"cmd":"create","args":{"kind":"page","title":"Y","overlay":""}}));
    assert_eq!(ok["ok"], true, "{ok}");
}

#[test]
fn ingest_still_accepts_overlay_tagged_ops() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("log")).unwrap();
    fs::create_dir_all(dir.path().join("docs")).unwrap();
    let ops = [json!({"op_id":"o1","hlc":"2026-12-17T20:00:01Z-0001-n","node_id":"n","entity_id":"TBL-9","entity_type":"table","op":"upsert","overlay":"branch-a","fields":{"name":"Branched"}})];
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":"seg-ov","origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256": sha256_hex(&body)});
    fs::write(dir.path().join("log/seg-ov.ndjson"), format!("{}\n{}", header, body)).unwrap();
    let mut conn = db::open(&dir.path().join("local/index.sqlite")).unwrap();
    let ing = call(&mut conn, dir.path(), json!({"id":1,"cmd":"ingest"}));
    assert_eq!(ing["ok"], true, "{ing}");
    assert_eq!(ing["result"]["applied"], 1, "{ing}");
    let q = call(&mut conn, dir.path(), json!({"id":2,"cmd":"query","args":{"sql":"SELECT entity_id, overlay FROM entity_state WHERE entity_id = 'TBL-9'"}}));
    assert_eq!(q["result"]["rows"][0]["overlay"], "branch-a", "{q}");
}
