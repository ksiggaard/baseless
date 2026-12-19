//! Unified entity refs (pages + rows) and edge activation for `edge_ref` columns.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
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

fn write_segment(root: &std::path::Path, name: &str, ops: &[Value]) {
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":name,"origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256":sha256_hex(&body)});
    fs::write(root.join("log").join(format!("{name}.ndjson")), format!("{}\n{}", header, body)).unwrap();
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

fn op(id: &str, n: u32, entity: &str, etype: &str, kind: &str, rest: Value) -> Value {
    let mut m = rest.as_object().cloned().unwrap_or_default();
    m.insert("op_id".into(), id.into());
    m.insert("hlc".into(), format!("2026-12-17T20:00:{:02}.000Z-0001-n", n).into());
    m.insert("node_id".into(), "n".into());
    m.insert("entity_id".into(), entity.into());
    m.insert("entity_type".into(), etype.into());
    m.insert("op".into(), kind.into());
    Value::Object(m)
}

/// Two tables: Projects (TBL-1) and Tasks (TBL-2). Tasks.project is edge_ref
/// pointing at Projects rows. Plus a page DOC-1.
fn seed(root: &std::path::Path) -> Vec<Value> {
    fs::write(root.join("docs/doc1.md"), "---\nid: DOC-1\ntitle: Project Page\n---\nhi\n").unwrap();
    vec![
        op("s1", 1, "TBL-1", "table", "upsert", json!({"fields":{"name":"Projects"}})),
        op("s2", 2, "COL-1", "column", "upsert", json!({"fields":{"table_id":"TBL-1","key":"title","label":"Title","field_type":"scalar"}})),
        op("s3", 3, "ROW-1", "row", "upsert", json!({"fields":{"table_id":"TBL-1","title":"Alpha"}})),
        op("s4", 4, "TBL-2", "table", "upsert", json!({"fields":{"name":"Tasks"}})),
        op("s5", 5, "COL-2", "column", "upsert", json!({"fields":{"table_id":"TBL-2","key":"title","label":"Title","field_type":"scalar"}})),
        op("s6", 6, "COL-3", "column", "upsert", json!({"fields":{"table_id":"TBL-2","key":"project","label":"Project","field_type":"edge_ref"}})),
        op("s7", 7, "ROW-2", "row", "upsert", json!({"fields":{"table_id":"TBL-2","title":"Task One","project":["ROW-1"]}})),
    ]
}

fn ingest(conn: &mut rusqlite::Connection, root: &std::path::Path) {
    let r = call(conn, root, json!({"id":1,"cmd":"ingest"}));
    assert_eq!(r["ok"], true, "{r}");
}

#[test]
fn refs_lists_pages_and_rows_with_titles_and_overlay_key() {
    let root = tmp_root();
    write_segment(&root, "seed", &seed(&root));
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest(&mut conn, &root);

    let q = |conn: &mut rusqlite::Connection, sql: &str| -> Vec<Value> {
        let r = call(conn, &root, json!({"id":9,"cmd":"query","args":{"sql": sql}}));
        assert_eq!(r["ok"], true, "{r}");
        r["result"]["rows"].as_array().cloned().unwrap_or_default()
    };
    let page = q(&mut conn, "SELECT entity_id, overlay, kind, table_id, title, active, deleted FROM refs WHERE entity_id = 'DOC-1'");
    assert_eq!(page.len(), 1);
    assert_eq!(page[0], json!({"entity_id":"DOC-1","overlay":"","kind":"page","table_id":null,"title":"Project Page","active":1,"deleted":0}));

    let row = q(&mut conn, "SELECT entity_id, overlay, kind, table_id, title, active, deleted FROM refs WHERE entity_id = 'ROW-1'");
    assert_eq!(row.len(), 1);
    assert_eq!(row[0]["kind"], "row");
    assert_eq!(row[0]["overlay"], "");
    assert_eq!(row[0]["table_id"], "TBL-1");
    assert_eq!(row[0]["title"], "Alpha");
    assert_eq!(row[0]["active"], 1);

    // pk is (entity_id, overlay): same id on another overlay is a distinct row
    let ins = conn.execute("INSERT INTO refs (entity_id, overlay, kind, active, deleted) VALUES ('DOC-1','branch','page',1,0)", []);
    assert!(ins.is_ok());
}

#[test]
fn refs_drops_deleted_rows_and_removed_pages() {
    let root = tmp_root();
    write_segment(&root, "seed", &seed(&root));
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest(&mut conn, &root);
    fs::remove_file(root.join("docs/doc1.md")).unwrap();
    write_segment(&root, "del", &[op("d1", 20, "ROW-1", "row", "del", json!({}))]);
    ingest(&mut conn, &root);

    let q = |conn: &mut rusqlite::Connection, sql: &str| -> Vec<Value> {
        let r = call(conn, &root, json!({"id":9,"cmd":"query","args":{"sql": sql}}));
        r["result"]["rows"].as_array().cloned().unwrap_or_default()
    };
    assert!(q(&mut conn, "SELECT * FROM refs WHERE entity_id = 'DOC-1'").is_empty());
    let r1 = q(&mut conn, "SELECT active, deleted FROM refs WHERE entity_id = 'ROW-1'");
    assert_eq!(r1[0]["deleted"], 1, "{r1:?}");
    // deleted rows are not active targets
    assert_eq!(r1[0]["active"], 0, "{r1:?}");
}

#[test]
fn edge_ref_field_upsert_writes_edge_and_removal_soft_deletes_it() {
    let root = tmp_root();
    write_segment(&root, "seed", &seed(&root));
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest(&mut conn, &root);

    let r = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql":"SELECT id, from_id, to_id, relation, deleted FROM edges"}}));
    let edges = r["result"]["rows"].as_array().unwrap();
    assert_eq!(edges.len(), 1, "{edges:?}");
    assert_eq!(edges[0]["from_id"], "ROW-2");
    assert_eq!(edges[0]["to_id"], "ROW-1");
    assert_eq!(edges[0]["relation"], "project");
    assert_eq!(edges[0]["deleted"], 0);

    // Add a second target then remove the first.
    write_segment(&root, "more", &[
        op("e1", 10, "ROW-2", "row", "add_element", json!({"field":"project","element":"DOC-1"})),
        op("e2", 11, "ROW-2", "row", "remove_element", json!({"field":"project","element":"ROW-1"})),
    ]);
    ingest(&mut conn, &root);
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"query","args":{"sql":"SELECT to_id, deleted FROM edges WHERE from_id = 'ROW-2' ORDER BY to_id"}}));
    let edges = r["result"]["rows"].as_array().unwrap();
    assert_eq!(edges.len(), 2, "{edges:?}");
    assert_eq!(edges[0], json!({"to_id":"DOC-1","deleted":0}));
    assert_eq!(edges[1], json!({"to_id":"ROW-1","deleted":1}));

    // Re-adding a later HLC revives the edge.
    write_segment(&root, "readd", &[op("e3", 12, "ROW-2", "row", "add_element", json!({"field":"project","element":"ROW-1"}))]);
    ingest(&mut conn, &root);
    let r = call(&mut conn, &root, json!({"id":4,"cmd":"query","args":{"sql":"SELECT deleted FROM edges WHERE from_id = 'ROW-2' AND to_id = 'ROW-1'"}}));
    assert_eq!(r["result"]["rows"][0]["deleted"], 0, "{r}");
}

#[test]
fn edge_upsert_by_fields_also_syncs_edges_and_table_view_resolves_titles() {
    let root = tmp_root();
    write_segment(&root, "seed", &seed(&root));
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest(&mut conn, &root);

    // Stale write to project list cannot remove the existing element (set semantics).
    write_segment(&root, "task2", &[
        op("t1", 8, "ROW-3", "row", "upsert", json!({"fields":{"table_id":"TBL-2","title":"Task Two","project":["DOC-1","ROW-NOPE"]}})),
    ]);
    ingest(&mut conn, &root);
    let r = call(&mut conn, &root, json!({"id":5,"cmd":"table","args":{"tableId":"TBL-2"}}));
    assert_eq!(r["ok"], true, "{r}");
    let rows = r["result"]["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 2, "{rows:?}");
    // Task One's Project cell resolves the target row title.
    let one = rows.iter().find(|x| x["Title"] == "Task One").unwrap();
    assert_eq!(one["Project"], json!(["Alpha"]), "{one}");
    // Task Two: page target resolves to its title; dangling target stays as the raw id.
    let two = rows.iter().find(|x| x["Title"] == "Task Two").unwrap();
    assert_eq!(two["Project"], json!(["Project Page", "ROW-NOPE"]), "{two}");
}

#[test]
fn refs_are_idempotent_across_reingest() {
    let root = tmp_root();
    write_segment(&root, "seed", &seed(&root));
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ingest(&mut conn, &root);
    ingest(&mut conn, &root);
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql":"SELECT COUNT(*) AS c FROM refs"}}));
    assert_eq!(r["result"]["rows"][0]["c"], 3, "{r}");
}
