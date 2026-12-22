//! Database mutation commands: add/update/delete column, add/delete row, set_cell.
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

fn seed(root: &std::path::Path) {
    write_segment(root, "seed", &[
        op("s1", 1, "TBL-1", "table", "upsert", json!({"fields":{"name":"Tasks"}})),
        op("s2", 2, "COL-1", "column", "upsert", json!({"fields":{"table_id":"TBL-1","key":"title","label":"Title","field_type":"scalar"}})),
        op("s3", 3, "COL-2", "column", "upsert", json!({"fields":{"table_id":"TBL-1","key":"done","label":"Done","field_type":"scalar"}})),
        op("s4", 4, "ROW-1", "row", "upsert", json!({"fields":{"table_id":"TBL-1","title":"Write tests","done":false}})),
        op("s5", 5, "TBL-2", "table", "upsert", json!({"fields":{"name":"Other"}})),
        op("s6", 6, "COL-9", "column", "upsert", json!({"fields":{"table_id":"TBL-2","key":"x","label":"X","field_type":"scalar"}})),
    ]);
}

fn setup() -> (std::path::PathBuf, rusqlite::Connection) {
    let root = tmp_root();
    seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":0,"cmd":"ingest"}));
    assert_eq!(r["ok"], true, "{r}");
    (root, conn)
}

fn table(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> Value {
    let r = call(conn, root, json!({"id":99,"cmd":"table","args":{"tableId": id}}));
    assert_eq!(r["ok"], true, "{r}");
    r["result"].clone()
}

#[test]
fn add_column_adds_a_def_and_shows_in_table() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"add_column","args":{"tableId":"TBL-1","key":"notes","label":"Notes","field_type":"scalar"}}));
    assert_eq!(r["ok"], true, "{r}");
    let cid = r["result"]["id"].as_str().unwrap();
    assert!(cid.starts_with("COL-"), "{cid}");
    let t = table(&mut conn, &root, "TBL-1");
    let cols: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Title", "Done", "Notes"]);
    // Persisted to the op-log: a fresh index replaying the log sees it.
    let fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    let mut fresh = fresh;
    call(&mut fresh, &root, json!({"id":0,"cmd":"ingest"}));
    let t2 = table(&mut fresh, &root, "TBL-1");
    assert_eq!(t2["columns"].as_array().unwrap().len(), 3);
}

#[test]
fn add_column_rejects_duplicate_key_and_unknown_table() {
    let (root, mut conn) = setup();
    let dup = call(&mut conn, &root, json!({"id":1,"cmd":"add_column","args":{"tableId":"TBL-1","key":"title","label":"Title 2"}}));
    assert_eq!(dup["ok"], false, "{dup}");
    assert!(dup["error"].as_str().unwrap().contains("exists"), "{dup}");
    let unknown = call(&mut conn, &root, json!({"id":2,"cmd":"add_column","args":{"tableId":"TBL-404","key":"x"}}));
    assert_eq!(unknown["ok"], false, "{unknown}");
    let empty = call(&mut conn, &root, json!({"id":3,"cmd":"add_column","args":{"tableId":"TBL-1","key":"  "}}));
    assert_eq!(empty["ok"], false, "{empty}");
}

#[test]
fn update_column_changes_label_and_config() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"update_column","args":{"columnId":"COL-2","label":"Completed","config":{"rollup":{"relation":"proj","aggregate":"count"}}}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    let cols: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Title", "Completed"]);
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql":"SELECT label, config_json FROM columns WHERE id = 'COL-2'"}}));
    let row = &r["result"]["rows"][0];
    assert_eq!(row["label"], "Completed");
    let cfg: Value = serde_json::from_str(row["config_json"].as_str().unwrap()).unwrap();
    assert_eq!(cfg["rollup"]["aggregate"], "count");

    // unknown column errors
    let bad = call(&mut conn, &root, json!({"id":3,"cmd":"update_column","args":{"columnId":"COL-404","label":"Nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn delete_column_hides_it_from_table() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"delete_column","args":{"columnId":"COL-2"}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    let cols: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Title"]);
    // Other tables keep their columns and heal the required title column too
    let t2 = table(&mut conn, &root, "TBL-2");
    let cols2: Vec<&str> = t2["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols2, vec!["X", "Name"], "{t2}");
    let bad = call(&mut conn, &root, json!({"id":3,"cmd":"delete_column","args":{"columnId":"COL-404"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn add_row_creates_empty_row_and_returns_id() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"add_row","args":{"tableId":"TBL-1"}}));
    assert_eq!(r["ok"], true, "{r}");
    let rid = r["result"]["id"].as_str().unwrap();
    assert!(rid.starts_with("ROW-"), "{rid}");
    let t = table(&mut conn, &root, "TBL-1");
    let rows = t["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 2, "{rows:?}");
    let new_row = rows.iter().find(|x| x["id"] == rid).unwrap();
    // ADR-0010: rows always have a title (default "Untitled") and a page.
    assert_eq!(new_row["Title"], "Untitled");
    assert!(new_row["page"].as_str().unwrap().starts_with("DOC-"));
    // Also registered in refs
    let q = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql":"SELECT kind, table_id, active FROM refs WHERE entity_id = 'ROW-404' OR entity_id = '" } }));
    let _ = q;
    let q = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql": format!("SELECT kind, table_id, active FROM refs WHERE entity_id = '{rid}'")}}));
    assert_eq!(q["result"]["rows"][0]["kind"], "row", "{q}");
    assert_eq!(q["result"]["rows"][0]["table_id"], "TBL-1", "{q}");

    // Unknown table errors
    let bad = call(&mut conn, &root, json!({"id":3,"cmd":"add_row","args":{"tableId":"TBL-404"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn delete_row_removes_it_from_table_rows() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"delete_row","args":{"rowId":"ROW-1"}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    assert!(t["rows"].as_array().unwrap().is_empty(), "{t}");
    let bad = call(&mut conn, &root, json!({"id":2,"cmd":"delete_row","args":{"rowId":"ROW-404"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn set_cell_scalar_updates_value_and_ref_title() {
    let (root, mut conn) = setup();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"title","value":"Renamed"}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    assert_eq!(t["rows"][0]["Title"], "Renamed", "{t}");
    // refs title follows the title field
    let q = call(&mut conn, &root, json!({"id":2,"cmd":"query","args":{"sql":"SELECT title FROM refs WHERE entity_id = 'ROW-1'"}}));
    assert_eq!(q["result"]["rows"][0]["title"], "Renamed", "{q}");
    // null clears the scalar
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"done","value":null}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    assert_eq!(t["rows"][0]["Done"], Value::Null, "{t}");
}

#[test]
fn set_cell_on_set_and_edge_ref_replaces_members() {
    let (root, mut conn) = setup();
    // make a tags (set) column and a projects (edge_ref) column with a target table row
    call(&mut conn, &root, json!({"id":1,"cmd":"add_column","args":{"tableId":"TBL-1","key":"tags","label":"Tags","field_type":"set"}}));
    call(&mut conn, &root, json!({"id":2,"cmd":"add_column","args":{"tableId":"TBL-1","key":"proj","label":"Proj","field_type":"edge_ref"}}));
    // target row in TBL-2 (title is the row page title used for relation display)
    let ar = call(&mut conn, &root, json!({"id":3,"cmd":"add_row","args":{"tableId":"TBL-2","fields":{"title":"Target X"}}}));
    assert_eq!(ar["ok"], true, "{ar}");
    let tgt = ar["result"]["id"].as_str().unwrap().to_string();
    let sc = call(&mut conn, &root, json!({"id":4,"cmd":"set_cell","args":{"rowId": tgt, "key":"x","value":"Target X"}}));
    assert_eq!(sc["ok"], true, "{sc}");

    let r = call(&mut conn, &root, json!({"id":5,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"tags","value":["a","b"]}}));
    assert_eq!(r["ok"], true, "{r}");
    let r = call(&mut conn, &root, json!({"id":6,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"proj","value":[tgt]}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == "ROW-1").unwrap();
    assert_eq!(row["Tags"], json!(["a", "b"]), "{row}");
    assert_eq!(row["Proj"], json!(["Target X"]), "{row}");
    // shrinking the set tombstones removed members
    let r = call(&mut conn, &root, json!({"id":7,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"tags","value":["b","c"]}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = table(&mut conn, &root, "TBL-1");
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == "ROW-1").unwrap();
    assert_eq!(row["Tags"], json!(["b", "c"]), "{row}");
    // shrinking edge_ref removes the edge too
    let r = call(&mut conn, &root, json!({"id":8,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"proj","value":[]}}));
    assert_eq!(r["ok"], true, "{r}");
    let q = call(&mut conn, &root, json!({"id":9,"cmd":"query","args":{"sql":"SELECT deleted FROM edges WHERE from_id = 'ROW-1' AND relation = 'proj'"}}));
    assert_eq!(q["result"]["rows"][0]["deleted"], 1, "{q}");
}

#[test]
fn set_cell_on_unknown_row_or_key_errors() {
    let (root, mut conn) = setup();
    let bad_row = call(&mut conn, &root, json!({"id":1,"cmd":"set_cell","args":{"rowId":"ROW-404","key":"title","value":"x"}}));
    assert_eq!(bad_row["ok"], false, "{bad_row}");
    let bad_key = call(&mut conn, &root, json!({"id":2,"cmd":"set_cell","args":{"rowId":"ROW-1","key":"nope","value":"x"}}));
    assert_eq!(bad_key["ok"], false, "{bad_key}");
}
