//! Child elements: a page or database can be created inside a page (parent_id).
//! Pages store the parent in frontmatter (`parent:`), databases as a table
//! field (`parent_id`). The sidebar exposes `parent_id` so the UI can build a tree.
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
    call(conn, root, json!({"id":99,"cmd":"sidebar"}))["result"]["elements"].as_array().cloned().unwrap_or_default()
}

#[test]
fn create_page_with_parent_stores_it_in_frontmatter_and_sidebar() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let parent = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Parent"}}));
    let pid = parent["result"]["id"].as_str().unwrap().to_string();

    let child = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":"Child","parent_id": pid}}));
    assert_eq!(child["ok"], true, "{child}");
    let cid = child["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":20,"cmd":"ingest"}));

    // Frontmatter has parent.
    let text = fs::read_to_string(root.join("docs").join(child["result"]["path"].as_str().unwrap())).unwrap();
    assert!(text.contains(&format!("parent: {pid}")), "{text}");

    let els = sidebar(&mut conn, &root);
    let child_el = els.iter().find(|e| e["id"] == cid).unwrap();
    assert_eq!(child_el["parent_id"], pid);
    let parent_el = els.iter().find(|e| e["id"] == pid).unwrap();
    assert!(parent_el.get("parent_id").map(|v| v.is_null()).unwrap_or(true), "{parent_el}");

    // The parent page's read result exposes parent too.
    let pg = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": cid}}));
    assert_eq!(pg["result"]["properties"]["parent"], pid);
}

#[test]
fn nested_pages_three_levels_deep() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"A"}}))["result"]["id"].as_str().unwrap().to_string();
    let b = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":"B","parent_id": a}}));
    let bid = b["result"]["id"].as_str().unwrap().to_string();
    let c = call(&mut conn, &root, json!({"id":3,"cmd":"create","args":{"kind":"page","title":"C","parent_id": bid}}));
    assert_eq!(c["ok"], true);
    call(&mut conn, &root, json!({"id":20,"cmd":"ingest"}));
    let els = sidebar(&mut conn, &root);
    let c_el = els.iter().find(|e| e["title"] == "C").unwrap();
    assert_eq!(c_el["parent_id"], bid);
    let b_el = els.iter().find(|e| e["title"] == "B").unwrap();
    assert_eq!(b_el["parent_id"], a);
}

#[test]
fn create_database_with_parent_and_sidebar_exposes_it() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Projects page"}}))["result"]["id"].as_str().unwrap().to_string();
    let d = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"Tasks","parent_id": p}}));
    assert_eq!(d["ok"], true, "{d}");
    let did = d["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":20,"cmd":"ingest"}));
    let els = sidebar(&mut conn, &root);
    let d_el = els.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(d_el["kind"], "database");
    assert_eq!(d_el["parent_id"], p);
    // Fresh connection re-ingests the segment and still sees the parent.
    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    let ing = call(&mut conn2, &root, json!({"id":3,"cmd":"ingest"}));
    assert_eq!(ing["result"]["quarantined"], 0);
    let els2 = sidebar(&mut conn2, &root);
    assert_eq!(els2.iter().find(|e| e["id"] == did).unwrap()["parent_id"], p);
}

#[test]
fn duplicate_keeps_the_parent() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}))["result"]["id"].as_str().unwrap().to_string();
    let c = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":"C","parent_id": p}}))["result"]["id"].as_str().unwrap().to_string();
    let dup = call(&mut conn, &root, json!({"id":3,"cmd":"duplicate_element","args":{"kind":"page","id": c}}));
    let did = dup["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":20,"cmd":"ingest"}));
    let els = sidebar(&mut conn, &root);
    assert_eq!(els.iter().find(|e| e["id"] == did).unwrap()["parent_id"], p);
}

#[test]
fn create_with_unknown_parent_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"X","parent_id":"DOC-NOPE"}}));
    assert_eq!(r["ok"], false, "{r}");
    fs::read_dir(root.join("docs")).unwrap().for_each(|e| { let _ = e; });
    assert_eq!(fs::read_dir(root.join("docs")).unwrap().count(), 0);
}
