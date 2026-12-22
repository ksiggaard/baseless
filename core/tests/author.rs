//! Author setting: created_by / last_edited_by use the configured author.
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

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

#[test]
fn configured_author_is_written_to_created_by_and_last_edited_by() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let set = call(&mut conn, &root, json!({"id":1,"cmd":"set_author","args":{"name":"Ada Lovelace"}}));
    assert_eq!(set["ok"], true, "{set}");
    let created = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":"Authored"}}));
    assert_eq!(created["ok"], true, "{created}");
    let id = created["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));
    let page = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": id}}));
    assert_eq!(page["result"]["properties"]["created_by"], "Ada Lovelace", "{page}");
    assert_eq!(page["result"]["properties"]["last_edited_by"], "Ada Lovelace", "{page}");

    // A later edit by another author keeps created_by and updates last_edited_by.
    call(&mut conn, &root, json!({"id":5,"cmd":"set_author","args":{"name":"Grace Hopper"}}));
    let saved = call(&mut conn, &root, json!({"id":6,"cmd":"save_page","args":{"id": id, "title":"Authored", "body":"edited"}}));
    assert_eq!(saved["ok"], true, "{saved}");
    let page = call(&mut conn, &root, json!({"id":7,"cmd":"page","args":{"id": id}}));
    assert_eq!(page["result"]["properties"]["created_by"], "Ada Lovelace", "creator preserved: {page}");
    assert_eq!(page["result"]["properties"]["last_edited_by"], "Grace Hopper", "editor updated: {page}");

    // Blank name clears the override (falls back to system user, never blank).
    let clear = call(&mut conn, &root, json!({"id":8,"cmd":"set_author","args":{"name":"   "}}));
    assert_eq!(clear["ok"], true, "{clear}");
    let c2 = call(&mut conn, &root, json!({"id":9,"cmd":"create","args":{"kind":"page","title":"Fallback"}}));
    let id2 = c2["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":10,"cmd":"ingest"}));
    let p2 = call(&mut conn, &root, json!({"id":11,"cmd":"page","args":{"id": id2}}));
    let fallback = p2["result"]["properties"]["created_by"].as_str().unwrap_or("");
    assert!(!fallback.trim().is_empty(), "fallback author should not be empty: {p2}");
}
