//! Assets: content-addressed storage under `assets/` + orphan cleanup.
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

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, body: &str) -> String {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    let id = r["result"]["id"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"save_page","args":{"id": id, "title":"P", "body": body}}));
    id
}

#[test]
fn store_asset_is_content_addressed_and_dedupes() {
    let root = tmp_root();
    let a = create::store_asset(&root, b"hello-bytes", "pic one.png").unwrap();
    let b = create::store_asset(&root, b"hello-bytes", "other-name.png").unwrap();
    assert!(a.starts_with("assets/"), "{a}");
    assert!(a.ends_with(".png"), "{a}");
    assert_eq!(a, b, "same bytes dedupe to one path regardless of filename");
    assert!(root.join(&a).exists());
    let c = create::store_asset(&root, b"different", "pic.png").unwrap();
    assert_ne!(a, c);
    // No ancestor traversal in the stored name.
    let d = create::store_asset(&root, b"x", "../../evil.png").unwrap();
    assert!(d.starts_with("assets/") && !d.contains(".."), "{d}");
}

#[test]
fn clean_removes_unreferenced_and_keeps_referenced() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let used = create::store_asset(&root, b"used-image", "used.png").unwrap();
    let orphan = create::store_asset(&root, b"orphan-image", "orphan.png").unwrap();
    let body = format!("hello\n\n![used.png]({used})\n");
    mk_page(&mut conn, &root, &body);

    let removed = create::clean_orphaned_assets(&root, &conn, 0).unwrap();
    assert!(removed.contains(&orphan), "{removed:?}");
    assert!(!removed.contains(&used), "{removed:?}");
    assert!(!root.join(&orphan).exists());
    assert!(root.join(&used).exists());
}

#[test]
fn clean_respects_grace_period() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let fresh = create::store_asset(&root, b"fresh", "fresh.png").unwrap();
    let old = create::store_asset(&root, b"old", "old.png").unwrap();
    // Backdate `old` by 2 days.
    let two_days_ago = SystemTime::now() - Duration::from_secs(2 * 24 * 3600);
    let f = fs::File::options().write(true).open(root.join(&old)).unwrap();
    f.set_modified(two_days_ago).unwrap();
    drop(f);
    let removed = create::clean_orphaned_assets(&root, &conn, 24 * 3600).unwrap();
    assert!(removed.contains(&old), "{removed:?}");
    assert!(!removed.contains(&fresh), "{removed:?}");
    assert!(root.join(&fresh).exists());
}

#[test]
fn deleting_a_page_cleans_old_orphans_but_keeps_recent_ones() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = mk_page(&mut conn, &root, "text only");
    let old = create::store_asset(&root, b"old-orphan", "old.png").unwrap();
    let recent = create::store_asset(&root, b"recent-orphan", "recent.png").unwrap();
    let two_days_ago = SystemTime::now() - Duration::from_secs(2 * 24 * 3600);
    fs::File::options().write(true).open(root.join(&old)).unwrap().set_modified(two_days_ago).unwrap();
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"delete_element","args":{"kind":"page","id": id}}));
    assert_eq!(r["ok"], true, "{r}");
    assert!(!root.join(&old).exists(), "old orphan removed on page delete");
    assert!(root.join(&recent).exists(), "recent orphan kept (grace)");
}

#[test]
fn store_asset_protocol_accepts_base64() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"store_asset","args":{"filename":"a.png","data_base64":"aGVsbG8="}}));
    assert_eq!(r["ok"], true, "{r}");
    let path = r["result"]["path"].as_str().unwrap();
    assert!(path.starts_with("assets/"), "{path}");
    assert_eq!(fs::read(root.join(path)).unwrap(), b"hello");
    let r2 = call(&mut conn, &root, json!({"id":2,"cmd":"clean_orphaned_assets","args":{}}));
    assert_eq!(r2["ok"], true, "{r2}");
    assert_eq!(r2["result"]["removed"].as_array().unwrap().len(), 1);
}

#[test]
fn clean_keeps_file_mentioned_anywhere_in_page_markdown() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let asset = create::store_asset(&root, b"mentioned", "m.png").unwrap();
    mk_page(&mut conn, &root, &format!("see `{asset}` in prose"));
    let removed = create::clean_orphaned_assets(&root, &conn, 0).unwrap();
    assert!(removed.is_empty(), "{removed:?}");
    assert!(root.join(&asset).exists());
}

#[test]
fn clean_keeps_database_cover_assets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let db_id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"]
        .as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let cover = create::store_asset(&root, b"db-cover-bytes", "cover.png").unwrap();
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"set_cover","args":{"kind":"database","id": db_id, "cover": cover}}));
    assert_eq!(r["ok"], true, "{r}");
    let removed = create::clean_orphaned_assets(&root, &conn, 0).unwrap();
    assert!(!removed.contains(&cover), "{removed:?}");
    assert!(root.join(&cover).exists());
}
