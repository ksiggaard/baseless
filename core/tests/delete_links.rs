//! Deleting a page (or database) removes references to it (`[[id]]`) from all
//! other pages: standalone page-link blocks are dropped, inline references
//! are removed from the surrounding text.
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

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str, body: &str) -> String {
    let id = ok(conn, root, "create", json!({"kind": "page", "title": title}))["id"].as_str().unwrap().to_string();
    if !body.is_empty() {
        ok(conn, root, "save_page", json!({"id": id, "title": title, "body": body}));
    }
    id
}

fn body_of(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> String {
    ok(conn, root, "page", json!({"id": id}))["body"].as_str().unwrap().to_string()
}

#[test]
fn deleting_a_page_removes_standalone_and_inline_links_from_other_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let b = mk_page(&mut conn, &root, "Target", "# Target\n");
    let c = mk_page(&mut conn, &root, "Other", "untouched\n");
    let linked = mk_page(&mut conn, &root, "Linked", &format!(
        "Intro paragraph.\n\n[[{b}]]\n\nSee [[{b}]] inline and keep [[{c}]] too.\n\n[[{c}]]\n"
    ));

    let r = ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": b}));
    assert_eq!(r["deleted"], true, "{r}");

    let body = body_of(&mut conn, &root, &linked);
    assert!(!body.contains(&format!("[[{b}]]")), "no links to the deleted page remain: {body:?}");
    assert!(body.contains("Intro paragraph."), "{body:?}");
    assert!(body.contains(&format!("[[{c}]]")), "links to other pages stay: {body:?}");
    assert!(body.contains("See  inline and keep") || body.contains("See inline and keep"), "inline text kept: {body:?}");
    // No stray empty block lines from the removed standalone link.
    assert!(!body.contains("\n\n\n"), "no triple newlines left: {body:?}");
    // The blocks parsed back contain no dangling pagelink to the deleted page.
    let p = ok(&mut conn, &root, "page", json!({"id": linked}));
    let blocks = p["blocks"].as_array().unwrap();
    assert!(!blocks.iter().any(|blk| blk["type"] == "pagelink" && blk["text"] == format!("[[{b}]]")), "{blocks:?}");
    assert!(blocks.iter().any(|blk| blk["type"] == "pagelink" && blk["text"] == format!("[[{c}]]")), "{blocks:?}");
}

#[test]
fn deleting_a_parent_page_cleans_links_to_descendants_too() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let parent = mk_page(&mut conn, &root, "Parent", "");
    let child = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Child", "parent_id": parent}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let other = mk_page(&mut conn, &root, "Other", &format!("link to [[{parent}]] and [[{child}]]\n"));
    ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": parent}));
    let body = body_of(&mut conn, &root, &other);
    assert!(!body.contains(&format!("[[{parent}]]")), "{body:?}");
    assert!(!body.contains(&format!("[[{child}]]")), "descendant links cleaned too: {body:?}");
}

#[test]
fn deleting_a_database_removes_links_to_it() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let dbid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let p = mk_page(&mut conn, &root, "Ref", &format!("ref: [[{dbid}]]\n"));
    ok(&mut conn, &root, "delete_element", json!({"kind": "database", "id": dbid}));
    let body = body_of(&mut conn, &root, &p);
    assert!(!body.contains(&format!("[[{dbid}]]")), "{body:?}");
}

#[test]
fn locked_pages_are_not_modified_when_cleaning_links() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let b = mk_page(&mut conn, &root, "Target", "");
    let locked = mk_page(&mut conn, &root, "Locked", &format!("[[{b}]]\n"));
    ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": locked, "locked": true}));
    let r = ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": b}));
    assert_eq!(r["deleted"], true, "{r}");
    // Locked page keeps its content (we never write to locked pages).
    let body = body_of(&mut conn, &root, &locked);
    assert!(body.contains(&format!("[[{b}]]")), "locked page untouched: {body:?}");
}
