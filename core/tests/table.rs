//! `table` command: render a database's rows with column labels/values so the
//! sidebar can open a database element directly (no saved view needed).
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

fn write_seed(root: &std::path::Path) {
    let ops: Vec<serde_json::Value> = vec![
        json!({"op_id":"1","hlc":"2026-12-17T20:00:01Z-0001-n","node_id":"n","entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Tasks"}}),
        json!({"op_id":"2","hlc":"2026-12-17T20:00:02Z-0001-n","node_id":"n","entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","label":"Title","field_type":"scalar"}}),
        json!({"op_id":"3","hlc":"2026-12-17T20:00:03Z-0001-n","node_id":"n","entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"done","label":"Done","field_type":"scalar"}}),
        json!({"op_id":"4","hlc":"2026-12-17T20:00:04Z-0001-n","node_id":"n","entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Write tests","done":false}}),
        json!({"op_id":"5","hlc":"2026-12-17T20:00:05Z-0001-n","node_id":"n","entity_id":"ROW-2","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Ship it","done":true}}),
    ];
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":"s","origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256":sha256_hex(&body)});
    fs::write(root.join("log/seed.ndjson"), format!("{}\n{}", header, body)).unwrap();
}

#[test]
fn table_command_returns_columns_and_rows_for_a_database() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn, &root, json!({"id":1,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":2,"cmd":"table","args":{"tableId":"TBL-1"}}));
    assert_eq!(r["ok"], true, "{r}");
    let res = &r["result"];
    assert_eq!(res["name"], "Tasks");
    let cols: Vec<&str> = res["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Title", "Done"]);
    let rows = res["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0]["Title"], "Write tests");
    assert_eq!(rows[0]["Done"], false);
    assert_eq!(rows[1]["Done"], true);
}

#[test]
fn table_command_unknown_table_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-NOPE"}}));
    assert_eq!(r["ok"], false);
}
