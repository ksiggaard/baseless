//! Write-path tests for creating pages and databases (the first mutations in
//! the app). `create` writes either a docs/*.md page or a new log segment
//! holding a `table` upsert, then the workspace is re-scanned.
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
fn create_page_writes_markdown_with_default_properties_and_indexes_it() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();

    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"My First Page"}}));
    assert_eq!(r["ok"], true, "{r}");

    // File exists under docs/ with stable frontmatter (id, title, created_at,
    // created_by); volatile updated_at/last_edited_by are NOT saved into the
    // file (they live in local install metadata so concurrent edits do not
    // conflict over them).
    let docs: Vec<_> = fs::read_dir(root.join("docs")).unwrap().map(|e| e.unwrap().path()).collect();
    assert_eq!(docs.len(), 1);
    let text = fs::read_to_string(&docs[0]).unwrap();
    assert!(text.starts_with("---\n"), "{text}");
    for key in ["id:", "title: My First Page", "created_at:", "created_by:"] {
        assert!(text.contains(key), "missing {key} in:\n{text}");
    }
    for key in ["updated_at:", "last_edited_by:"] {
        assert!(!text.contains(key), "volatile {key} should stay out of the page file:\n{text}");
    }

    // Re-scan: the page is indexed as a doc_ref with the given title.
    let scan = call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    assert_eq!(scan["ok"], true);
    let q = call(&mut conn, &root, json!({"id":3,"cmd":"query","args":{"sql":"SELECT id, title, properties_json FROM doc_ref WHERE active = 1"}}));
    let rows = q["result"]["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["title"], "My First Page");
    // Default properties are preserved in the properties map.
    let props: serde_json::Value = serde_json::from_str(rows[0]["properties_json"].as_str().unwrap()).unwrap();
    assert!(props["created_at"].is_string());
    assert!(props["updated_at"].is_string());
    assert!(props["created_by"].is_string());
    assert!(props["last_edited_by"].is_string());
    assert!(props.get("author").is_none(), "author removed: {props}");
}

#[test]
fn create_page_supports_custom_properties() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"With Props","properties":{"status":"active","priority":3}}}));
    assert_eq!(r["ok"], true, "{r}");
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let q = call(&mut conn, &root, json!({"id":3,"cmd":"query","args":{"sql":"SELECT properties_json FROM doc_ref WHERE active = 1"}}));
    let props: serde_json::Value = serde_json::from_str(q["result"]["rows"][0]["properties_json"].as_str().unwrap()).unwrap();
    assert_eq!(props["status"], "active");
    assert_eq!(props["priority"], 3);
}

#[test]
fn create_page_returns_doc_id_and_relative_path() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Titled"}}));
    let id = r["result"]["id"].as_str().unwrap();
    let path = r["result"]["path"].as_str().unwrap();
    assert!(id.starts_with("DOC-"), "{id}");
    assert!(path.ends_with(".md"), "{path}");
    // Stable id goes into the frontmatter — deleting/renaming the file never changes identity.
    let text = fs::read_to_string(root.join("docs").join(path)).unwrap();
    assert!(text.contains(&format!("id: {id}")), "{text}");
}

#[test]
fn create_database_writes_a_checksummed_segment_and_an_indexed_table() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();

    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"Tasks"}}));
    assert_eq!(r["ok"], true, "{r}");
    let id = r["result"]["id"].as_str().unwrap();
    assert!(id.starts_with("TBL-"), "{id}");

    // A new segment file exists and is valid (ingest must not quarantine it).
    let segments: Vec<_> = fs::read_dir(root.join("log")).unwrap().map(|e| e.unwrap().path()).collect();
    assert_eq!(segments.len(), 1);

    let ing = call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    assert_eq!(ing["result"]["quarantined"], 0);
    assert_eq!(ing["result"]["applied"], 1);

    let t = call(&mut conn, &root, json!({"id":3,"cmd":"tables"}));
    let tables = t["result"]["tables"].as_array().unwrap();
    assert_eq!(tables.len(), 1);
    assert_eq!(tables[0]["name"], "Tasks");
}

#[test]
fn new_elements_have_unique_ids_and_paths_across_calls() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Same"}}));
    let b = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":"Same"}}));
    assert_ne!(a["result"]["id"], b["result"]["id"]);
    assert_ne!(a["result"]["path"], b["result"]["path"]);
}

#[test]
fn create_rejects_unknown_kind_and_empty_title() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let bad = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"widget","title":"x"}}));
    assert_eq!(bad["ok"], false);
    let empty = call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"page","title":""}}));
    assert_eq!(empty["ok"], false);
}

#[test]
fn list_pages_returns_root_level_pages_and_databases() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}));
    call(&mut conn, &root, json!({"id":2,"cmd":"create","args":{"kind":"database","title":"D"}}));
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":4,"cmd":"sidebar"}));
    assert_eq!(r["ok"], true, "{r}");
    let elements = r["result"]["elements"].as_array().unwrap();
    let kinds: Vec<&str> = elements.iter().map(|e| e["kind"].as_str().unwrap()).collect();
    assert!(kinds.contains(&"page"), "{kinds:?}");
    assert!(kinds.contains(&"database"), "{kinds:?}");
}

#[test]
fn page_file_is_named_after_the_stable_id() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"My Great Page"}}));
    let id = r["result"]["id"].as_str().unwrap();
    let path = r["result"]["path"].as_str().unwrap();
    assert_eq!(path, format!("{id}.md"), "{path}");
    assert!(root.join("docs").join(path).exists());
    // Renaming the title must not move the file.
    call(&mut conn, &root, json!({"id":2,"cmd":"rename_element","args":{"kind":"page","id": id, "title":"Totally Different"}}));
    let page = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    assert_eq!(page["result"]["path"], format!("{id}.md"));
    // Creating a page with the same title gets its own id-named file (no suffixing).
    let r2 = call(&mut conn, &root, json!({"id":4,"cmd":"create","args":{"kind":"page","title":"My Great Page"}}));
    let id2 = r2["result"]["id"].as_str().unwrap();
    assert_eq!(r2["result"]["path"], format!("{id2}.md"));
}
