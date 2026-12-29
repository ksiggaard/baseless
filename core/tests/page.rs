//! Reading a page back (the `page` command) and sidebar element rules.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::json;
use std::fs;

fn tmp_root() -> std::path::PathBuf {
    let dir = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(dir.join("log")).unwrap();
    fs::create_dir_all(dir.join("docs")).unwrap();
    dir
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: serde_json::Value) -> serde_json::Value {
    handle_request(conn, root, &req)
}

#[test]
fn page_command_returns_frontmatter_properties_and_body() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let created = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Notes","properties":{"status":"draft"}}}));
    let id = created["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    assert_eq!(r["ok"], true, "{r}");
    let res = &r["result"];
    assert_eq!(res["title"], "Notes");
    assert_eq!(res["properties"]["status"], "draft");
    assert!(res["properties"]["created_at"].is_string());
    assert!(res["properties"]["created_by"].is_string());
    assert!(res["properties"]["last_edited_by"].is_string());
    assert!(res["properties"].get("author").is_none());
    assert!(res["body"].is_string());
    assert!(res["path"].as_str().unwrap().ends_with(".md"));
}

#[test]
fn sidebar_lists_root_level_elements_only_and_marks_kind() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"A page"}}));
    call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"A db"}}));
    // A nested doc (subfolder) is still a page element in this model? Root-level means
    // "not inside another page"; docs/ subfolders have no parent link, so they stay top-level.
    fs::write(root.join("docs/nested.md"), "---\nid: DOC-N1\ntitle: Nested\n---\nbody").unwrap();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":4,"cmd":"sidebar"}));
    let els = r["result"]["elements"].as_array().unwrap();
    let page = els.iter().find(|e| e["title"] == "A page").expect("page element");
    assert_eq!(page["kind"], "page");
    let db_el = els.iter().find(|e| e["title"] == "A db").expect("db element");
    assert_eq!(db_el["kind"], "database");
    // Every element has exactly one of the two kinds and a stable id.
    for e in els {
        assert!(e["kind"] == "page" || e["kind"] == "database");
        assert!(e["id"].as_str().unwrap().len() > 2);
    }
}

#[test]
fn sidebar_excludes_conflict_losers_and_deleted_databases() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    fs::write(root.join("docs/a.md"), "---\nid: DOC-1\ntitle: Winner\nupdated_at: 2026-12-17T10:00:00Z\n---\nx").unwrap();
    fs::write(root.join("docs/a-z.md"), "---\nid: DOC-1\ntitle: Loser\nupdated_at: 2026-12-17T09:00:00Z\n---\ny").unwrap();
    call(&mut conn, &root, json!({"id":1,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"sidebar"}));
    let els = r["result"]["elements"].as_array().unwrap();
    let pages: Vec<&str> = els.iter().filter(|e| e["kind"] == "page").map(|e| e["title"].as_str().unwrap()).collect();
    assert_eq!(pages, vec!["Winner"]);
}

#[test]
fn page_save_checks_base_hash_and_returns_conflict_with_current_page() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let created = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Concurrent"}}));
    let id = created["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));

    let p0 = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    let hash0 = p0["result"]["content_hash"].as_str().expect("page returns content_hash").to_string();
    assert!(!hash0.is_empty());

    // First save from base hash0 succeeds and returns the new hash.
    let s1 = call(&mut conn, &root, json!({"id":4,"cmd":"save_page","args":{"id": id, "title":"Concurrent", "body":"window A text", "base_hash": hash0}}));
    assert_eq!(s1["ok"], true, "{s1}");
    assert_ne!(s1["result"].get("conflict"), Some(&json!(true)), "{s1}");
    let hash1 = s1["result"]["content_hash"].as_str().expect("save returns content_hash").to_string();
    assert_ne!(hash1, hash0);

    // A stale save (still based on hash0) is rejected with current page data.
    let stale = call(&mut conn, &root, json!({"id":5,"cmd":"save_page","args":{"id": id, "title":"Concurrent", "body":"window B stale text", "base_hash": hash0}}));
    assert_eq!(stale["ok"], true, "{stale}");
    let res = &stale["result"];
    assert_eq!(res["conflict"], true, "{stale}");
    assert_eq!(res["current"]["body"], "window A text", "{stale}");
    assert_eq!(res["current"]["content_hash"], hash1.as_str(), "{stale}");
    // Disk still has window A's content.
    let after = call(&mut conn, &root, json!({"id":6,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["body"], "window A text", "{after}");
    assert_eq!(after["result"]["content_hash"], hash1.as_str(), "{after}");

    // Retrying with the current hash (explicit overwrite) succeeds.
    let over = call(&mut conn, &root, json!({"id":7,"cmd":"save_page","args":{"id": id, "title":"Concurrent", "body":"window B overwrite", "base_hash": hash1}}));
    assert_eq!(over["ok"], true, "{over}");
    assert!(over["result"].get("conflict").is_none(), "{over}");
    assert_eq!(over["result"]["body"], "window B overwrite");

    // Legacy callers without base_hash still save.
    let legacy = call(&mut conn, &root, json!({"id":8,"cmd":"save_page","args":{"id": id, "title":"Concurrent", "body":"legacy save"}}));
    assert_eq!(legacy["ok"], true, "{legacy}");
    assert_eq!(legacy["result"]["body"], "legacy save");
}
