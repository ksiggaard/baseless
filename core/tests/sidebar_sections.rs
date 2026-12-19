//! Sidebar custom sections: workspace.json sections list, hidden `section`
//! property on root-level pages (frontmatter) and databases (tables.section),
//! delete_section moves members back to Pages.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use baseless_core::workspace;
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

#[test]
fn add_rename_list_sections_in_workspace_json_and_info() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let s = ok(&mut conn, &root, "add_section", json!({"name": "Work"}));
    let id = s["id"].as_str().unwrap().to_string();
    assert!(id.starts_with("SEC-"), "{s}");
    assert_eq!(s["name"], "Work", "{s}");
    let s2 = ok(&mut conn, &root, "add_section", json!({"name": "  Personal  "}));
    assert_eq!(s2["name"], "Personal", "{s2}");
    assert_ne!(s2["id"], id);
    // stored in workspace.json
    let v: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(v["sections"].as_array().unwrap().len(), 2, "{v}");
    assert_eq!(v["sections"][0]["name"], "Work");
    // workspace_info exposes sections in order
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["sections"].as_array().unwrap().len(), 2, "{info}");
    assert_eq!(info["sections"][0]["id"], id.as_str());
    // rename
    let r = ok(&mut conn, &root, "rename_section", json!({"id": id, "name": "Projects"}));
    assert_eq!(r["name"], "Projects", "{r}");
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    assert_eq!(info["sections"][0]["name"], "Projects", "{info}");
    // validation
    let bad = call(&mut conn, &root, json!({"id":1,"cmd":"add_section","args":{"name":"  "}}));
    assert_eq!(bad["ok"], false, "{bad}");
    let bad = call(&mut conn, &root, json!({"id":1,"cmd":"rename_section","args":{"id":"SEC-nope","name":"X"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    // workspace meta helper
    assert_eq!(workspace::sections(&root).len(), 2);
}

#[test]
fn set_element_section_assigns_and_clears_page_and_database_membership() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let sec = ok(&mut conn, &root, "add_section", json!({"name": "Work"}))["id"].as_str().unwrap().to_string();
    let pid = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "P"}))["id"].as_str().unwrap().to_string();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "D"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // default null
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let pel = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == pid.as_str()).unwrap().clone();
    assert_eq!(pel["section"], Value::Null, "{pel}");
    // assign page
    let r = ok(&mut conn, &root, "set_element_section", json!({"kind": "page", "id": pid, "section": sec}));
    assert_eq!(r["section"], sec.as_str(), "{r}");
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(p["properties"]["section"], sec.as_str(), "{p}");
    // assign db
    ok(&mut conn, &root, "set_element_section", json!({"kind": "database", "id": tid, "section": sec}));
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let sel = |id: &str| s["elements"].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap().clone();
    assert_eq!(sel(&pid)["section"], sec.as_str());
    assert_eq!(sel(&tid)["section"], sec.as_str());
    // table response exposes section too
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["section"], sec.as_str(), "{t}");
    // clear with null
    ok(&mut conn, &root, "set_element_section", json!({"kind": "database", "id": tid, "section": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["section"], Value::Null, "{t}");
    ok(&mut conn, &root, "set_element_section", json!({"kind": "page", "id": pid, "section": null}));
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert!(p["properties"].get("section").is_none(), "{p}");
    // unknown section id rejected
    let bad = call(&mut conn, &root, json!({"id":1,"cmd":"set_element_section","args":{"kind":"page","id":pid,"section":"SEC-nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn delete_section_moves_members_back_to_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let sec = ok(&mut conn, &root, "add_section", json!({"name": "Work"}))["id"].as_str().unwrap().to_string();
    let sec2 = ok(&mut conn, &root, "add_section", json!({"name": "Other"}))["id"].as_str().unwrap().to_string();
    let p1 = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "P1"}))["id"].as_str().unwrap().to_string();
    let p2 = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "P2"}))["id"].as_str().unwrap().to_string();
    let d1 = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "D1"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_element_section", json!({"kind": "page", "id": p1, "section": sec}));
    ok(&mut conn, &root, "set_element_section", json!({"kind": "page", "id": p2, "section": sec2}));
    ok(&mut conn, &root, "set_element_section", json!({"kind": "database", "id": d1, "section": sec}));
    ok(&mut conn, &root, "delete_section", json!({"id": sec}));
    // section gone
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    let names: Vec<&str> = info["sections"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["Other"], "{info}");
    // former members are back in Pages (section null); the other section untouched
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let sel = |id: &str| s["elements"].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap().clone();
    assert_eq!(sel(&p1)["section"], Value::Null, "page moved back to Pages");
    assert_eq!(sel(&d1)["section"], Value::Null, "database moved back to Pages");
    assert_eq!(sel(&p2)["section"], sec2.as_str(), "unrelated section untouched");
    // page frontmatter no longer has the section
    let p = ok(&mut conn, &root, "page", json!({"id": p1}));
    assert!(p["properties"].get("section").is_none(), "{p}");
    assert_eq!(workspace::sections(&root).len(), 1);
}

#[test]
fn reorder_sections_changes_workspace_json_and_info_order() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = ok(&mut conn, &root, "add_section", json!({"name": "A"}))["id"].as_str().unwrap().to_string();
    let b = ok(&mut conn, &root, "add_section", json!({"name": "B"}))["id"].as_str().unwrap().to_string();
    let c = ok(&mut conn, &root, "add_section", json!({"name": "C"}))["id"].as_str().unwrap().to_string();
    let r = ok(&mut conn, &root, "reorder_sections", json!({"ids": [c, a, b]}));
    let names: Vec<&str> = r["sections"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["C", "A", "B"], "{r}");
    let info = ok(&mut conn, &root, "workspace_info", json!({}));
    let names: Vec<&str> = info["sections"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["C", "A", "B"], "{info}");
    // Partial list: listed ids first in given order, remaining keep their order.
    let r = ok(&mut conn, &root, "reorder_sections", json!({"ids": [b]}));
    let names: Vec<&str> = r["sections"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["B", "C", "A"], "{r}");
    // Unknown ids are ignored; duplicates dropped.
    let r = ok(&mut conn, &root, "reorder_sections", json!({"ids": [a, "SEC-nope", a]}));
    let names: Vec<&str> = r["sections"].as_array().unwrap().iter().map(|s| s["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["A", "B", "C"], "{r}");
    // missing ids arg → error
    let bad = call(&mut conn, &root, json!({"id":1,"cmd":"reorder_sections","args":{}}));
    assert_eq!(bad["ok"], false, "{bad}");
}
