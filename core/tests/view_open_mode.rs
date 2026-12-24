//! Per-view/database row opening mode: page, modal, or right side panel.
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
fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}
fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} unexpectedly succeeded: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "status", "label": "Status", "field_type": "scalar", "config": {"prop_type": "select", "options": [{"name": "Open", "color": "blue"}]}}));
    tid
}

#[test]
fn saved_views_store_open_mode_and_expose_it_on_table_responses() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Board", "layout": "board", "open_mode": "panel",
        "board": {"by": "status"}
    }));
    let vid = view["id"].as_str().unwrap().to_string();
    assert_eq!(view["open_mode"], "panel", "{view}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["views"][0]["open_mode"], "panel", "{t}");
    assert_eq!(t["open_mode"], Value::Null, "no active view: database-level All rows is unset");
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["open_mode"], "panel", "{t}");
    // Updating other view fields keeps open_mode; explicit null clears it.
    let v = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Board 2"}));
    assert_eq!(v["open_mode"], "panel", "{v}");
    let v = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Board 2", "open_mode": null}));
    assert_eq!(v["open_mode"], Value::Null, "{v}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["open_mode"], Value::Null, "{t}");
}

#[test]
fn open_mode_validates_and_all_rows_database_setting_is_a_fallback() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = setup(&mut conn, &root);
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Bad", "open_mode": "drawer"}));
    assert!(e.contains("open_mode") && e.contains("page|modal|panel"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "open_mode": "bogus"}));
    assert!(e.contains("open_mode") && e.contains("page|modal|panel"), "{e}");
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "open_mode": "modal"}));
    assert_eq!(r["open_mode"], "modal", "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["open_mode"], "modal", "All rows uses the database setting");
    assert_eq!(t["view"]["open_mode"], "modal", "{t}");
    // A saved view without its own mode inherits the database setting.
    let view = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "List", "layout": "list"}));
    let vid = view["id"].as_str().unwrap().to_string();
    assert_eq!(view["open_mode"], Value::Null, "view itself has no explicit mode");
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["open_mode"], "modal", "view inherits database open_mode");
    // An explicit view mode overrides the database setting.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "List", "open_mode": "page"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["open_mode"], "page", "{t}");
    // Clearing the database setting with null.
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "open_mode": null}));
    assert_eq!(r["open_mode"], Value::Null, "{r}");
}
