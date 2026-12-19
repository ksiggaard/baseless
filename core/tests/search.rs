//! Full-text search over pages (title + markdown body) and databases
//! (name + columns + row values). `search { query, limit? }`.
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

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str, body: &str) -> String {
    let id = call(conn, root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":title}}))["result"]["id"].as_str().unwrap().to_string();
    call(conn, root, json!({"id":2,"cmd":"save_page","args":{"id": id, "title": title, "body": body}}));
    id
}

fn search(conn: &mut rusqlite::Connection, root: &std::path::Path, q: &str) -> Vec<serde_json::Value> {
    let r = call(conn, root, json!({"id":9,"cmd":"search","args":{"query": q}}));
    assert_eq!(r["ok"], true, "{r}");
    r["result"]["results"].as_array().cloned().unwrap_or_default()
}

#[test]
fn page_matched_by_body_with_snippet() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = mk_page(&mut conn, &root, "Groceries", "Buy fresh bananas and avocados today");
    let hits = search(&mut conn, &root, "BANANA");
    assert_eq!(hits.len(), 1, "{hits:?}");
    assert_eq!(hits[0]["kind"], "page");
    assert_eq!(hits[0]["id"], id);
    let snip = hits[0]["snippet"].as_str().unwrap();
    assert!(snip.to_lowercase().contains("banana"), "snippet: {snip}");
}

#[test]
fn title_hit_scores_higher_than_body_hit() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let body_only = mk_page(&mut conn, &root, "Other", "discussing rockets here");
    let title = mk_page(&mut conn, &root, "Rocket plans", "nothing relevant");
    let hits = search(&mut conn, &root, "rocket");
    assert_eq!(hits.len(), 2, "{hits:?}");
    assert_eq!(hits[0]["id"], title);
    assert_eq!(hits[1]["id"], body_only);
}

#[test]
fn multi_token_requires_all_tokens() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    mk_page(&mut conn, &root, "Alpha", "the quick brown fox");
    mk_page(&mut conn, &root, "Beta", "the quick red fox");
    let hits = search(&mut conn, &root, "quick brown");
    assert_eq!(hits.len(), 1, "{hits:?}");
    assert_eq!(hits[0]["title"], "Alpha");
}

fn sha256_hex(s: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn seed_db_with_row(root: &std::path::Path) {
    let ops: Vec<serde_json::Value> = vec![
        json!({"op_id":"1","hlc":"2026-12-17T20:00:01Z-0001-n","node_id":"n","entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"Contacts"}}),
        json!({"op_id":"2","hlc":"2026-12-17T20:00:02Z-0001-n","node_id":"n","entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","label":"Title","field_type":"scalar"}}),
        json!({"op_id":"3","hlc":"2026-12-17T20:00:03Z-0001-n","node_id":"n","entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Zanzibar Smith"}}),
    ];
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":"s","origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256":sha256_hex(&body)});
    fs::write(root.join("log/seed.ndjson"), format!("{}\n{}", header, body)).unwrap();
}

#[test]
fn database_matched_by_row_value() {
    let root = tmp_root();
    seed_db_with_row(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"ingest"}));
    assert_eq!(r["ok"], true, "{r}");
    let hits = search(&mut conn, &root, "zanzibar");
    assert_eq!(hits.len(), 1, "{hits:?}");
    assert_eq!(hits[0]["kind"], "database");
    assert_eq!(hits[0]["id"], "TBL-1");
}

#[test]
fn database_matched_by_name() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let dbid = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"Recipes Book"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let hits = search(&mut conn, &root, "recipe");
    assert_eq!(hits.len(), 1, "{hits:?}");
    assert_eq!(hits[0]["kind"], "database");
    assert_eq!(hits[0]["id"], dbid);
}

#[test]
fn limit_and_blank_queries() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    for i in 0..5 {
        mk_page(&mut conn, &root, &format!("Note {i}"), "common word");
    }
    let r = call(&mut conn, &root, json!({"id":9,"cmd":"search","args":{"query":"common", "limit": 2}}));
    assert_eq!(r["result"]["results"].as_array().unwrap().len(), 2, "{r}");
    // whitespace-only query → empty results, still ok
    let blank = search(&mut conn, &root, "   ");
    assert!(blank.is_empty(), "{blank:?}");
}

#[test]
fn non_ascii_body_with_case_changing_chars_does_not_panic() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let body = format!("{} findme 😀 tail", "ẞ".repeat(50));
    mk_page(&mut conn, &root, "Unicode", &body);
    let hits = search(&mut conn, &root, "findme");
    assert_eq!(hits.len(), 1, "{hits:?}");
    let snip = hits[0]["snippet"].as_str().unwrap();
    assert!(snip.contains("findme"), "snippet: {snip}");
}
