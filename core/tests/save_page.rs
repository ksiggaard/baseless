//! Editing a page: `save_page` writes title + body (and optional properties)
//! back to the page's `.md` file and re-indexes. Identity (the `id`) is
//! preserved; `updated_at` is refreshed; the title in the sidebar follows.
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

fn make_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str) -> (String, String) {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title": title}}));
    let id = r["result"]["id"].as_str().unwrap().to_string();
    let path = r["result"]["path"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"ingest"}));
    (id, path)
}

#[test]
fn save_page_updates_title_and_body_and_preserves_identity_and_properties() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, path) = make_page(&mut conn, &root, "Old Title");
    let before = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    let created_at = before["result"]["properties"]["created_at"].as_str().unwrap().to_string();
    let created_by = before["result"]["properties"]["created_by"].as_str().unwrap().to_string();

    let r = call(&mut conn, &root, json!({"id":4,"cmd":"save_page","args":{"id": id, "title":"New Title", "body":"# Hello\n\nSome **markdown**."}}));
    assert_eq!(r["ok"], true, "{r}");

    // File on disk has the new title + body; id/created_at/created_by preserved.
    let disk = fs::read_to_string(root.join("docs").join(&path)).unwrap();
    assert!(disk.contains("id: DOC-"), "{disk}");
    assert!(disk.contains("title: New Title"), "{disk}");
    assert!(disk.contains("created_at: "), "{disk}");
    assert!(disk.contains(&format!("created_by: {created_by}")), "{disk}");
    assert!(!disk.contains("updated_at:"), "volatile updated_at must not be rewritten into the file: {disk}");
    assert!(!disk.contains("last_edited_by:"), "volatile last_edited_by must not be rewritten into the file: {disk}");
    assert!(disk.contains("# Hello"), "{disk}");
    assert!(disk.contains("Some **markdown**."), "{disk}");

    // Re-read through the index: new title/body, same id, same created_at.
    let after = call(&mut conn, &root, json!({"id":5,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["title"], "New Title");
    assert_eq!(after["result"]["body"].as_str().unwrap().trim(), "# Hello\n\nSome **markdown**.");
    assert_eq!(after["result"]["properties"]["created_at"], created_at);

    // Sidebar reflects the new title.
    let side = call(&mut conn, &root, json!({"id":6,"cmd":"sidebar"}));
    let titles: Vec<&str> = side["result"]["elements"].as_array().unwrap().iter().map(|e| e["title"].as_str().unwrap_or("")).collect();
    assert!(titles.contains(&"New Title"), "{titles:?}");
    assert!(!titles.contains(&"Old Title"), "{titles:?}");
}

#[test]
fn save_page_bumps_updated_at_and_keeps_created_at() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, path) = make_page(&mut conn, &root, "T");
    let before = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    let created = before["result"]["properties"]["created_at"].as_str().unwrap().to_string();
    std::thread::sleep(std::time::Duration::from_millis(1100));
    call(&mut conn, &root, json!({"id":4,"cmd":"save_page","args":{"id": id, "title":"T2", "body":""}}));
    let after = call(&mut conn, &root, json!({"id":5,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["properties"]["created_at"], created);
    assert_ne!(after["result"]["properties"]["updated_at"], created);
    let disk = fs::read_to_string(root.join("docs").join(path)).unwrap();
    assert!(!disk.contains("updated_at:"), "{disk}");
    assert!(!disk.contains("last_edited_by:"), "{disk}");
}

#[test]
fn save_page_updates_a_property_and_roundtrips_arrays() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, _) = make_page(&mut conn, &root, "P");
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id": id, "title":"P", "body":"", "properties":{"status":"done","tags":["a","b"],"priority":2}}}));
    assert_eq!(r["ok"], true, "{r}");
    let after = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["properties"]["status"], "done");
    assert_eq!(after["result"]["properties"]["tags"], json!(["a", "b"]));
    assert_eq!(after["result"]["properties"]["priority"], 2);
}

#[test]
fn save_page_unknown_id_errors() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"save_page","args":{"id":"DOC-NOPE","title":"x","body":"y"}}));
    assert_eq!(r["ok"], false);
}

#[test]
fn save_page_preserves_unknown_directives_in_body_untouched() {
    // Body content is stored verbatim — nothing is parsed or rewritten.
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, _) = make_page(&mut conn, &root, "D");
    let body = "See ![[ROW-1]] and\n\n```db-view VIEW-1\n```\n\nweird <Unknown /> stuff";
    call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id": id, "title":"D", "body": body}}));
    let after = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["body"], body);
}

#[test]
fn save_page_keeps_created_by_and_refreshes_last_edited_by() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (id, path) = make_page(&mut conn, &root, "By");
    // Simulate a page originally created by someone else.
    let full = root.join("docs").join(&path);
    let original = fs::read_to_string(&full).unwrap();
    // Rewrite the created_by / last_edited_by lines to another user.
    let edited: String = original.lines().map(|l| {
        if l.starts_with("created_by:") { "created_by: alice".to_string() }
        else if l.starts_with("last_edited_by:") { "last_edited_by: alice".to_string() }
        else { l.to_string() }
    }).collect::<Vec<_>>().join("\n");
    assert!(edited.contains("created_by: alice"));
    fs::write(&full, edited).unwrap();

    call(&mut conn, &root, json!({"id":5,"cmd":"save_page","args":{"id": id, "title":"By2", "body":"changed"}}));
    let after = call(&mut conn, &root, json!({"id":6,"cmd":"page","args":{"id": id}}));
    assert_eq!(after["result"]["properties"]["created_by"], "alice");
    // last_edited_by is now the local user (not alice_), and updated_at moved on.
    assert_ne!(after["result"]["properties"]["last_edited_by"], "alice");
    assert!(after["result"]["properties"]["last_edited_by"].is_string());
}
