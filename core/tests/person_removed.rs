//! Person property type and People address book were removed (ADR-0076).
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}
fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value { handle_request(conn, root, &req) }

#[test]
fn person_is_not_a_column_type_and_people_command_is_gone() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = {
        let r = call(&mut conn, &root, json!({"id": 1, "cmd": "create", "args": {"kind": "database", "title": "T"}}));
        assert_eq!(r["ok"], true, "{r}");
        r["result"]["id"].as_str().unwrap().to_string()
    };
    call(&mut conn, &root, json!({"id": 1, "cmd": "ingest", "args": {}}));
    let bad = call(&mut conn, &root, json!({
        "id": 1, "cmd": "add_column",
        "args": {"tableId": tid, "key": "owner", "label": "Owner", "field_type": "set", "config": {"prop_type": "person"}}
    }));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap_or("").contains("unknown prop_type 'person'"), "{bad}");
    let book = call(&mut conn, &root, json!({"id": 1, "cmd": "people_database", "args": {}}));
    assert_eq!(book["ok"], false, "{book}");
    assert!(book["error"].as_str().unwrap_or("").contains("unknown cmd: people_database"), "{book}");
    let tables = call(&mut conn, &root, json!({"id": 1, "cmd": "tables", "args": {}}));
    assert_eq!(tables["ok"], true);
    assert!(!tables["result"]["tables"].as_array().unwrap().iter().any(|t| t["id"] == "TBL-BASELESS-PEOPLE"));
}
