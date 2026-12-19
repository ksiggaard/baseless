//! Sidebar drag & drop: moving an element changes its parent and its sibling
//! order. `move_element { kind, id, parent_id?, index }`.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

fn sidebar(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Vec<serde_json::Value> {
    call(conn, root, json!({"id": 999, "cmd": "sidebar"}))["result"]["elements"].as_array().cloned().unwrap_or_default()
}

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str, parent: Option<&str>) -> String {
    let mut args = json!({"kind":"page","title": title});
    if let Some(p) = parent { args["parent_id"] = json!(p); }
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":args}));
    r["result"]["id"].as_str().unwrap().to_string()
}

#[test]
fn move_page_reorders_siblings_without_changing_parent() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None);
    let b = mk_page(&mut conn, &root, "B", None);
    let c = mk_page(&mut conn, &root, "C", None);
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));

    // Move C to index 0 among root pages (A, B, C → C, A, B).
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"move_element","args":{"kind":"page","id": c, "parent_id": null, "index": 0}}));
    assert_eq!(r["ok"], true, "{r}");
    let els = sidebar(&mut conn, &root);
    let roots: Vec<&str> = els.iter().filter(|e| e["parent_id"].is_null()).filter(|e| e["kind"] == "page")
        .map(|e| e["id"].as_str().unwrap()).collect();
    assert_eq!(roots, vec![c.as_str(), a.as_str(), b.as_str()]);
    // order field is exposed on the sidebar elements.
    let c_el = els.iter().find(|e| e["id"] == c).unwrap();
    assert_eq!(c_el["order"], 0);
    // Another connection sees the persisted order after ingest.
    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn2, &root, json!({"id":4,"cmd":"ingest"}));
    let els2 = sidebar(&mut conn2, &root);
    assert_eq!(els2.iter().find(|e| e["id"] == c).unwrap()["order"], 0);
}

#[test]
fn move_page_into_another_page_and_back_out() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None);
    let b = mk_page(&mut conn, &root, "B", None);
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":3,"cmd":"move_element","args":{"kind":"page","id": b, "parent_id": a, "index": 0}}));
    assert_eq!(r["ok"], true, "{r}");
    let els = sidebar(&mut conn, &root);
    assert_eq!(els.iter().find(|e| e["id"] == b).unwrap()["parent_id"], a);
    // Outdent: move B back to root at index 0.
    let r2 = call(&mut conn, &root, json!({"id":4,"cmd":"move_element","args":{"kind":"page","id": b, "parent_id": null, "index": 0}}));
    assert_eq!(r2["ok"], true, "{r2}");
    let els2 = sidebar(&mut conn, &root);
    assert!(els2.iter().find(|e| e["id"] == b).unwrap()["parent_id"].is_null(), "{:?}", els2.iter().find(|e| e["id"] == b));
    let roots: Vec<&str> = els2.iter().filter(|e| e["parent_id"].is_null()).filter(|e| e["kind"] == "page").map(|e| e["id"].as_str().unwrap()).collect();
    assert_eq!(roots, vec![b.as_str(), a.as_str()]);
}

#[test]
fn move_page_into_own_descendant_is_rejected() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None);
    let b = mk_page(&mut conn, &root, "B", Some(&a));
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"move_element","args":{"kind":"page","id": a, "parent_id": b, "index": 0}}));
    assert_eq!(r["ok"], false, "{r}");
    let r2 = call(&mut conn, &root, json!({"id":4,"cmd":"move_element","args":{"kind":"page","id": a, "parent_id": a, "index": 0}}));
    assert_eq!(r2["ok"], false, "{r2}");
}

#[test]
fn move_database_reorders_and_changes_parent() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None);
    let d1 = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"D1"}}))["result"]["id"].as_str().unwrap().to_string();
    let d2 = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D2"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":4,"cmd":"move_element","args":{"kind":"database","id": d2, "parent_id": a, "index": 0}}));
    assert_eq!(r["ok"], true, "{r}");
    let els = sidebar(&mut conn, &root);
    let d2el = els.iter().find(|e| e["id"] == d2).unwrap();
    assert_eq!(d2el["parent_id"], a);
    assert_eq!(d2el["order"], 0);
    // Fresh connection (re-ingest) sees it too.
    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn2, &root, json!({"id":5,"cmd":"ingest"}));
    let els2 = sidebar(&mut conn2, &root);
    assert_eq!(els2.iter().find(|e| e["id"] == d2).unwrap()["parent_id"], a);
    // Outdent the database back to root: parent_id cleared.
    let r2 = call(&mut conn2, &root, json!({"id":6,"cmd":"move_element","args":{"kind":"database","id": d2, "parent_id": null, "index": 0}}));
    assert_eq!(r2["ok"], true, "{r2}");
    let els3 = sidebar(&mut conn2, &root);
    assert!(els3.iter().find(|e| e["id"] == d2).unwrap()["parent_id"].is_null());
    let _ = d1;
}

#[test]
fn move_mixed_siblings_page_and_database_order() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None);
    let d = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"D"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    // Put the database before the page at root.
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"move_element","args":{"kind":"database","id": d, "parent_id": null, "index": 0}}));
    assert_eq!(r["ok"], true, "{r}");
    let els = sidebar(&mut conn, &root);
    let mut order: Vec<(i64, String)> = els.iter().filter(|e| e["parent_id"].is_null()).map(|e| (e["order"].as_i64().unwrap_or(999), e["id"].as_str().unwrap().to_string())).collect();
    order.sort();
    assert_eq!(order[0].1, d);
    assert_eq!(order[1].1, a);
}
