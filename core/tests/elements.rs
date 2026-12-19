//! Sidebar item actions: rename, delete, duplicate, favorite (pages + databases).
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

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str) -> String {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title": title}}));
    let id = r["result"]["id"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"ingest"}));
    // Put some content in it so duplication has something to copy.
    call(conn, root, json!({"id":3,"cmd":"save_page","args":{"id": id, "title": title, "body":"Hello body\n"}}));
    id
}

fn mk_db(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str) -> String {
    let r = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"database","title": title}}));
    let id = r["result"]["id"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"ingest"}));
    id
}

fn sidebar_titles(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Vec<(String, String, String)> {
    let s = call(conn, root, json!({"id":99,"cmd":"sidebar"}));
    s["result"]["elements"].as_array().unwrap().iter()
        .map(|e| (e["kind"].as_str().unwrap().to_string(), e["id"].as_str().unwrap().to_string(), e["title"].as_str().unwrap_or("").to_string()))
        .collect()
}

#[test]
fn rename_page_and_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = mk_page(&mut conn, &root, "Old Page");
    let did = mk_db(&mut conn, &root, "Old DB");

    let r1 = call(&mut conn, &root, json!({"id":10,"cmd":"rename_element","args":{"kind":"page","id": pid, "title":"New Page"}}));
    assert_eq!(r1["ok"], true, "{r1}");
    let r2 = call(&mut conn, &root, json!({"id":11,"cmd":"rename_element","args":{"kind":"database","id": did, "title":"New DB"}}));
    assert_eq!(r2["ok"], true, "{r2}");

    let titles = sidebar_titles(&mut conn, &root);
    assert!(titles.iter().any(|(k, id, t)| k == "page" && id == &pid && t == "New Page"), "{titles:?}");
    assert!(titles.iter().any(|(k, id, t)| k == "database" && id == &did && t == "New DB"), "{titles:?}");
}

#[test]
fn delete_page_removes_the_file_and_sidebar_entry() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = mk_page(&mut conn, &root, "Gone");
    assert_eq!(fs::read_dir(root.join("docs")).unwrap().count(), 1);
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": pid}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(fs::read_dir(root.join("docs")).unwrap().count(), 0);
    let titles = sidebar_titles(&mut conn, &root);
    assert!(!titles.iter().any(|(_, id, _)| id == &pid), "{titles:?}");
}

#[test]
fn delete_database_hides_it_from_sidebar() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let did = mk_db(&mut conn, &root, "DB Gone");
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"database","id": did}}));
    assert_eq!(r["ok"], true, "{r}");
    let titles = sidebar_titles(&mut conn, &root);
    assert!(!titles.iter().any(|(_, id, _)| id == &did), "{titles:?}");
    // A fresh connection must still see it deleted (the del op was persisted).
    let mut conn2 = db::open(&root.join("local/index.sqlite")).unwrap();
    call(&mut conn2, &root, json!({"id":11,"cmd":"ingest"}));
    let titles2 = sidebar_titles(&mut conn2, &root);
    assert!(!titles2.iter().any(|(_, id, _)| id == &did), "{titles2:?}");
}

#[test]
fn duplicate_page_copies_content_with_new_id_and_title() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = mk_page(&mut conn, &root, "Original");
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"duplicate_element","args":{"kind":"page","id": pid}}));
    assert_eq!(r["ok"], true, "{r}");
    let new_id = r["result"]["id"].as_str().unwrap().to_string();
    assert_ne!(new_id, pid);
    let pg = call(&mut conn, &root, json!({"id":11,"cmd":"page","args":{"id": new_id}}));
    assert_eq!(pg["result"]["title"], "Original (1)");
    assert_eq!(pg["result"]["body"].as_str().unwrap().trim(), "Hello body");
    // Both exist in the sidebar.
    let titles = sidebar_titles(&mut conn, &root);
    assert!(titles.iter().any(|(_, id, t)| id == &pid && t == "Original"));
    assert!(titles.iter().any(|(_, id, t)| id == &new_id && t == "Original (1)"));
}

#[test]
fn duplicate_database_copies_table_columns_and_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let did = mk_db(&mut conn, &root, "Projects");
    // Give the table a column and a row via a seed segment.
    let ops = json!([
        {"op_id":"c1","hlc":"2026-12-17T20:00:01Z-0001-n","node_id":"n","entity_id":"COL-A","entity_type":"column","op":"upsert","fields":{"table_id": did,"key":"title","label":"Title","field_type":"scalar"}},
        {"op_id":"r1","hlc":"2026-12-17T20:00:02Z-0001-n","node_id":"n","entity_id":"ROW-A","entity_type":"row","op":"upsert","fields":{"table_id": did,"title":"Alpha"}}
    ]);
    let seed_file = root.join("log/seed.ndjson");
    {
        use sha2::{Digest, Sha256};
        let body = ops.as_array().unwrap().iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
        let mut h = Sha256::new(); h.update(body.as_bytes());
        let header = json!({"segment_id":"seed","origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256": format!("{:x}", h.finalize())});
        fs::write(&seed_file, format!("{}\n{}", header, body)).unwrap();
    }
    call(&mut conn, &root, json!({"id":4,"cmd":"ingest"}));

    let r = call(&mut conn, &root, json!({"id":10,"cmd":"duplicate_element","args":{"kind":"database","id": did}}));
    assert_eq!(r["ok"], true, "{r}");
    let new_id = r["result"]["id"].as_str().unwrap().to_string();
    assert_ne!(new_id, did);

    let t = call(&mut conn, &root, json!({"id":11,"cmd":"table","args":{"tableId": new_id}}));
    assert_eq!(t["result"]["name"], "Projects (1)");
    assert_eq!(t["result"]["columns"], json!(["Title"]));
    assert_eq!(t["result"]["rows"].as_array().unwrap().len(), 1);
    assert_eq!(t["result"]["rows"][0]["Title"], "Alpha");
    // Original is untouched.
    let orig = call(&mut conn, &root, json!({"id":12,"cmd":"table","args":{"tableId": did}}));
    assert_eq!(orig["result"]["name"], "Projects");
}

#[test]
fn favorite_page_and_database_surface_in_sidebar() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let pid = mk_page(&mut conn, &root, "Fav Page");
    let did = mk_db(&mut conn, &root, "Fav DB");
    let r1 = call(&mut conn, &root, json!({"id":10,"cmd":"set_favorite","args":{"kind":"page","id": pid, "favorite": true}}));
    assert_eq!(r1["ok"], true, "{r1}");
    let r2 = call(&mut conn, &root, json!({"id":11,"cmd":"set_favorite","args":{"kind":"database","id": did, "favorite": true}}));
    assert_eq!(r2["ok"], true, "{r2}");

    let s = call(&mut conn, &root, json!({"id":12,"cmd":"sidebar"}));
    let els = s["result"]["elements"].as_array().unwrap();
    let page = els.iter().find(|e| e["id"] == pid).unwrap();
    let db_el = els.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(page["favorite"], true);
    assert_eq!(db_el["favorite"], true);
    // Unfavorite works too.
    call(&mut conn, &root, json!({"id":13,"cmd":"set_favorite","args":{"kind":"database","id": did, "favorite": false}}));
    let s2 = call(&mut conn, &root, json!({"id":14,"cmd":"sidebar"}));
    let els2 = s2["result"]["elements"].as_array().unwrap();
    let db_el2 = els2.iter().find(|e| e["id"] == did).unwrap();
    assert_eq!(db_el2["favorite"], false);
}

#[test]
fn element_actions_error_on_unknown_ids() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    for (cmd, args) in [
        ("rename_element", json!({"kind":"page","id":"DOC-NOPE","title":"x"})),
        ("delete_element", json!({"kind":"page","id":"DOC-NOPE"})),
        ("duplicate_element", json!({"kind":"database","id":"TBL-NOPE"})),
        ("set_favorite", json!({"kind":"database","id":"TBL-NOPE","favorite":true})),
    ] {
        let r = call(&mut conn, &root, json!({"id":1,"cmd":cmd,"args":args}));
        assert_eq!(r["ok"], false, "{cmd}: {r}");
    }
}
