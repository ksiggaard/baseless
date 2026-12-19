//! Deleting an element removes its whole subtree: child pages, child
//! databases, grandchildren; and assets referenced only by deleted pages are
//! cleaned up by the orphan pass.
use baseless_core::create;
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use std::fs;
use std::time::{Duration, SystemTime};

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str, parent: Option<&str>, body: &str) -> String {
    let mut args = json!({"kind":"page","title": title});
    if let Some(p) = parent { args["parent_id"] = json!(p); }
    let id = call(conn, root, json!({"id":1,"cmd":"create","args":args}))["result"]["id"].as_str().unwrap().to_string();
    if !body.is_empty() {
        call(conn, root, json!({"id":2,"cmd":"save_page","args":{"id": id, "title": title, "body": body}}));
    }
    id
}

fn sidebar_ids(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Vec<String> {
    let r = call(conn, root, json!({"id":99,"cmd":"sidebar"}));
    r["result"]["elements"].as_array().unwrap().iter().map(|e| e["id"].as_str().unwrap().to_string()).collect()
}

#[test]
fn deleting_a_page_cascades_to_child_pages_and_databases() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None, "");
    let b = mk_page(&mut conn, &root, "B", Some(&a), "");
    let me = mk_page(&mut conn, &root, "Me", Some(&b), "");
    let d = call(&mut conn, &root, json!({"id":3,"cmd":"create","args":{"kind":"database","title":"DB child","parent_id": b}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":4,"cmd":"ingest"}));
    // Unrelated sibling.
    let other = mk_page(&mut conn, &root, "Other", None, "");

    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": a}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["deleted"], true);
    let ids = sidebar_ids(&mut conn, &root);
    assert!(!ids.contains(&a), "{ids:?}");
    assert!(!ids.contains(&b), "{ids:?}");
    assert!(!ids.contains(&me), "{ids:?}");
    assert!(!ids.contains(&d), "child database gone: {ids:?}");
    assert!(ids.contains(&other), "unrelated kept: {ids:?}");
    // Files/types really gone.
    assert_eq!(call(&mut conn, &root, json!({"id":11,"cmd":"page","args":{"id": b}}))["ok"], false);
    assert_eq!(call(&mut conn, &root, json!({"id":12,"cmd":"table","args":{"tableId": d}}))["ok"], false);
}

#[test]
fn deleting_a_database_cascades_to_child_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let did = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    // Child page under the database.
    let child = "DOC-CHILDDB".to_string();
    fs::write(root.join("docs").join(format!("{child}.md")), format!("---\nid: {child}\ntitle: Kid\nparent: {did}\n---\n")).unwrap();
    let grand = mk_page(&mut conn, &root, "Grand", Some(&child), "");
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"database","id": did}}));
    assert_eq!(r["ok"], true, "{r}");
    let ids = sidebar_ids(&mut conn, &root);
    assert!(!ids.contains(&did), "{ids:?}");
    assert!(!ids.contains(&child), "{ids:?}");
    assert!(!ids.contains(&grand), "{ids:?}");
}

#[test]
fn deleting_a_page_cascades_its_assets_after_grace() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None, "");
    let child = mk_page(&mut conn, &root, "Kid", Some(&a), "");
    let asset = create::store_asset(&root, b"kid image bytes", "kid.png").unwrap();
    call(&mut conn, &root, json!({"id":2,"cmd":"save_page","args":{"id": child, "title":"Kid", "body": format!("![kid.png]({asset})")}}));
    // Backdate the asset so the grace period doesn't keep it.
    fs::File::options().write(true).open(root.join(&asset)).unwrap()
        .set_modified(SystemTime::now() - Duration::from_secs(2 * 24 * 3600)).unwrap();
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": a}}));
    assert_eq!(r["ok"], true, "{r}");
    assert!(!root.join(&asset).exists(), "asset of deleted child cleaned");
}

#[test]
fn deleting_a_leaf_page_still_works() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "Lonely", None, "body");
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": a}}));
    assert_eq!(r["ok"], true, "{r}");
    assert!(sidebar_ids(&mut conn, &root).is_empty());
}
