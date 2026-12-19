//! Per-page and per-database lock toggles, enforced in the core.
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

fn new_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str) -> String {
    let id = ok(conn, root, "create", json!({"kind": "page", "title": title}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    id
}

fn new_db(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str) -> String {
    let id = ok(conn, root, "create", json!({"kind": "database", "title": title}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    id
}

#[test]
fn locked_page_rejects_save_rename_delete_but_allows_duplicate_and_unlock() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = new_page(&mut conn, &root, "Locked Page");
    let r = ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": id, "locked": true}));
    assert_eq!(r["locked"], true, "{r}");
    // read_page exposes locked
    let p = ok(&mut conn, &root, "page", json!({"id": id}));
    assert_eq!(p["locked"], true, "{p}");
    // sidebar exposes locked
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == id.as_str()).unwrap();
    assert_eq!(el["locked"], true, "{el}");
    // save_page/rename/delete rejected
    let save = call(&mut conn, &root, json!({"id": 1, "cmd": "save_page", "args": {"id": id, "title": "Nope", "body": "x"}}));
    assert_eq!(save["ok"], false, "{save}");
    assert!(save["error"].as_str().unwrap().contains("locked"), "{save}");
    let ren = call(&mut conn, &root, json!({"id": 1, "cmd": "rename_element", "args": {"kind": "page", "id": id, "title": "Nope"}}));
    assert_eq!(ren["ok"], false, "{ren}");
    assert!(ren["error"].as_str().unwrap().contains("locked"), "{ren}");
    let del = call(&mut conn, &root, json!({"id": 1, "cmd": "delete_element", "args": {"kind": "page", "id": id}}));
    assert_eq!(del["ok"], false, "{del}");
    assert!(del["error"].as_str().unwrap().contains("locked"), "{del}");
    let icon = call(&mut conn, &root, json!({"id": 1, "cmd": "set_icon", "args": {"kind": "page", "id": id, "icon": "x"}}));
    assert_eq!(icon["ok"], false, "{icon}");
    // duplicate allowed and the copy is unlocked
    let dup = ok(&mut conn, &root, "duplicate_element", json!({"kind": "page", "id": id}));
    let dup_id = dup["id"].as_str().unwrap();
    let dp = ok(&mut conn, &root, "page", json!({"id": dup_id}));
    assert_ne!(dp["locked"], true, "copy must be unlocked: {dp}");
    ok(&mut conn, &root, "save_page", json!({"id": dup_id, "title": "Copy edit", "body": "ok"}));
    // unlock then save works
    let un = ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": id, "locked": false}));
    assert_eq!(un["locked"], false, "{un}");
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "Unlocked", "body": "now editable"}));
}

#[test]
fn locked_database_rejects_cell_row_column_mutations_and_unlocks() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = new_db(&mut conn, &root, "Locked DB");
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "title", "label": "Title"}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "tags", "label": "Tags", "field_type": "set"}));
    let rid = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Row"}}))["id"].as_str().unwrap().to_string();

    let r = ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    assert_eq!(r["locked"], true, "{r}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["locked"], true, "{t}");
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == tid.as_str()).unwrap();
    assert_eq!(el["locked"], true, "{el}");

    for (cmd, args) in [
        ("set_cell", json!({"rowId": rid, "key": "title", "value": "X"})),
        ("set_cell", json!({"rowId": rid, "key": "tags", "value": ["a"]})),
        ("add_row", json!({"tableId": tid})),
        ("delete_row", json!({"rowId": rid})),
        ("add_column", json!({"tableId": tid, "key": "z"})),
    ] {
        let r = call(&mut conn, &root, json!({"id": 1, "cmd": cmd, "args": args}));
        assert_eq!(r["ok"], false, "{cmd}: {r}");
        assert!(r["error"].as_str().unwrap().contains("locked"), "{cmd}: {r}");
    }
    // update/delete column on a locked table's column
    let col_id = ok(&mut conn, &root, "query", json!({"sql": format!("SELECT id FROM columns WHERE table_id = '{tid}' AND key = 'title'")}))["rows"][0]["id"].as_str().unwrap().to_string();
    for (cmd, args) in [
        ("update_column", json!({"columnId": col_id, "label": "X"})),
        ("delete_column", json!({"columnId": col_id})),
        ("rename_element", json!({"kind": "database", "id": tid, "title": "X"})),
        ("delete_element", json!({"kind": "database", "id": tid})),
        ("set_favorite", json!({"kind": "database", "id": tid, "favorite": true})),
        ("set_cover", json!({"kind": "database", "id": tid, "cover": "assets/x.png"})),
        ("set_icon", json!({"kind": "database", "id": tid, "icon": "x"})),
    ] {
        let r = call(&mut conn, &root, json!({"id": 1, "cmd": cmd, "args": args}));
        assert_eq!(r["ok"], false, "{cmd}: {r}");
        assert!(r["error"].as_str().unwrap().contains("locked"), "{cmd}: {r}");
    }
    // reads still work
    ok(&mut conn, &root, "table", json!({"tableId": tid}));
    // duplicate allowed, copy unlocked
    let dup = ok(&mut conn, &root, "duplicate_element", json!({"kind": "database", "id": tid}));
    let dup_id = dup["id"].as_str().unwrap();
    let dt = ok(&mut conn, &root, "table", json!({"tableId": dup_id}));
    assert_ne!(dt["locked"], true, "copy unlocked: {dt}");
    ok(&mut conn, &root, "add_column", json!({"tableId": dup_id, "key": "new_col"}));

    // unlock and edit
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "Edited"}));
}

#[test]
fn locking_a_page_does_not_lock_child_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let parent = new_page(&mut conn, &root, "Parent");
    let child = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Child", "parent_id": parent}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": parent, "locked": true}));
    // child still editable
    ok(&mut conn, &root, "save_page", json!({"id": child, "title": "Child Edit", "body": "ok"}));
    // parent locked
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "save_page", "args": {"id": parent, "title": "X", "body": "x"}}));
    assert_eq!(r["ok"], false, "{r}");
}

#[test]
fn set_locked_requires_existing_element() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "set_locked", "args": {"kind": "page", "id": "DOC-404", "locked": true}}));
    assert_eq!(r["ok"], false, "{r}");
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "set_locked", "args": {"kind": "database", "id": "TBL-404", "locked": true}}));
    assert_eq!(r["ok"], false, "{r}");
}
