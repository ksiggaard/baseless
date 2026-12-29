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

#[test]
fn page_search_ignores_frontmatter_and_never_leaks_ids_in_snippets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = mk_page(&mut conn, &root, "Gift list", "Buy a soundcore headphone for the party");
    let hits = search(&mut conn, &root, "soundcore");
    assert_eq!(hits.len(), 1, "{hits:?}");
    let snip = hits[0]["snippet"].as_str().unwrap();
    assert!(snip.contains("soundcore"), "snippet: {snip}");
    assert!(!snip.contains("id:"), "no raw frontmatter in the snippet: {snip}");
    assert!(!snip.contains(&id), "the page id is not in the snippet: {snip}");
    // searching inside raw frontmatter keys/values must not hit (title, created_at...)
    let hits = search(&mut conn, &root, "created_at");
    assert!(hits.iter().all(|h| h["id"] != id.as_str()), "frontmatter is not searchable: {hits:?}");
    // searching for the id itself does not surface a raw-id snippet
    let hits = search(&mut conn, &root, &id);
    assert!(hits.iter().all(|h| !h["snippet"].as_str().unwrap_or("").contains(&id)), "{hits:?}");
}

#[test]
fn drawing_payloads_are_not_indexed_or_exposed_in_search_snippets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let body = "Intro text\n\n```baseless-drawing\nTOPSECRETPAYLOADVALUE\n\n```\n\nOutro text";
    let id = mk_page(&mut conn, &root, "Architecture sketch", body);
    // The compressed drawing payload and fence label are not searchable.
    assert!(search(&mut conn, &root, "TOPSECRETPAYLOADVALUE").is_empty());
    let hits = search(&mut conn, &root, "baseless-drawing");
    assert!(hits.iter().all(|h| h["id"] != id.as_str()), "drawing fence is not indexed: {hits:?}");
    // A body match still returns a readable snippet without raw drawing data.
    let hits = search(&mut conn, &root, "outro");
    let hit = hits.iter().find(|h| h["id"] == id.as_str()).expect("body hit");
    let snip = hit["snippet"].as_str().unwrap_or("");
    assert!(snip.to_lowercase().contains("outro"), "snippet: {snip}");
    assert!(!snip.contains("TOPSECRETPAYLOADVALUE"), "no raw drawing payload: {snip}");
    assert!(!snip.contains("baseless-drawing"), "no drawing fence: {snip}");
}

#[test]
fn row_pages_are_found_by_their_property_values_with_a_readable_snippet() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"Gifts"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    call(&mut conn, &root, json!({"id":3,"cmd":"add_column","args":{"tableId": tid, "key": "gift", "label": "Gave", "field_type": "scalar"}}));
    call(&mut conn, &root, json!({"id":4,"cmd":"add_column","args":{"tableId": tid, "key": "tags", "label": "Tags", "field_type": "set"}}));
    let r = call(&mut conn, &root, json!({"id":5,"cmd":"add_row","args":{"tableId": tid,"fields":{"title":"Bjørk"}}}));
    let rid = r["result"]["id"].as_str().unwrap().to_string();
    let pid = r["result"]["page"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":6,"cmd":"set_cell","args":{"rowId": rid, "key": "gift", "value": "Soundcore håretelefoner"}}));
    call(&mut conn, &root, json!({"id":7,"cmd":"set_cell","args":{"rowId": rid, "key": "tags", "value": ["familietræ"]}}));
    // the row's page is found by a property value
    let hits = search(&mut conn, &root, "soundcore");
    let hit = hits.iter().find(|h| h["kind"] == "page" && h["id"] == pid.as_str()).cloned();
    assert!(hit.is_some(), "row page found by property value: {hits:?}");
    let hit = hit.unwrap();
    assert_eq!(hit["title"], "Bjørk", "{hit}");
    let snip = hit["snippet"].as_str().unwrap();
    assert!(snip.contains("Soundcore"), "snippet from the property value: {snip}");
    assert!(!snip.contains("id:"), "{snip}");
    assert!(!snip.contains(&pid), "{snip}");
    // and by a multi-select option value
    let hits = search(&mut conn, &root, "familietræ");
    assert!(hits.iter().any(|h| h["kind"] == "page" && h["id"] == pid.as_str()), "{hits:?}");
    // the hit carries the database info for the preview (parent database name)
    assert_eq!(hit["parent_id"], tid.as_str(), "{hit}");
    assert_eq!(hit["parent_title"], "Gifts", "{hit}");
    // the page's own blocks/body are still searched
    call(&mut conn, &root, json!({"id":8,"cmd":"save_page","args":{"id": pid, "title": "Bjørk", "body": "Wrap it carefully please"}}));
    let hits = search(&mut conn, &root, "wrap it");
    assert!(hits.iter().any(|h| h["kind"] == "page" && h["id"] == pid.as_str()), "{hits:?}");
}

#[test]
fn search_uses_fts_index_and_tracks_only_dirty_docs_incrementally() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "Alpha", "old kumquat text");
    let b = mk_page(&mut conn, &root, "Beta", "stable apricot text");
    // First search builds the index (including the FTS companion table).
    assert_eq!(search(&mut conn, &root, "kumquat").len(), 1);
    let fts_exists: i64 = conn
        .query_row("SELECT COUNT(*) FROM sqlite_master WHERE name = 'search_fts'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(fts_exists, 1, "FTS5 companion table exists");
    let fts_hits: i64 = conn
        .query_row("SELECT COUNT(*) FROM search_fts WHERE search_fts MATCH '\"kumquat\"'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(fts_hits, 1, "FTS index indexes page body text");
    // Saving one page marks only that page dirty, not every page.
    call(&mut conn, &root, json!({"id": 20, "cmd": "save_page", "args": {"id": a, "title": "Alpha", "body": "new starfruit text"}}));
    let dirty: Vec<(String, String)> = conn
        .prepare("SELECT kind, entity_id FROM search_dirty_docs ORDER BY kind, entity_id")
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();
    assert!(dirty.iter().any(|(k, id)| k == "page" && id == &a), "saved page queued dirty: {dirty:?}");
    assert!(!dirty.iter().any(|(_, id)| id == &b), "untouched page not queued: {dirty:?}");
    // Search refreshes the dirty doc and clears the queue.
    assert!(search(&mut conn, &root, "starfruit").iter().any(|h| h["id"] == a.as_str()));
    assert!(!search(&mut conn, &root, "kumquat").iter().any(|h| h["id"] == a.as_str()));
    assert!(search(&mut conn, &root, "apricot").iter().any(|h| h["id"] == b.as_str()));
    let left: i64 = conn.query_row("SELECT COUNT(*) FROM search_dirty_docs", [], |r| r.get(0)).unwrap();
    assert_eq!(left, 0, "dirty queue cleared after search refresh");
}

#[test]
fn database_and_row_page_changes_queue_only_their_docs_for_reindex() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"Gifts"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"add_row","args":{"tableId": tid,"fields":{"title":"Bjørk"}}}));
    let rid = r["result"]["id"].as_str().unwrap().to_string();
    let pid = r["result"]["page"].as_str().unwrap().to_string();
    // Index everything first.
    let _ = search(&mut conn, &root, "gifts");
    let before_dirty: i64 = conn.query_row("SELECT COUNT(*) FROM search_dirty_docs", [], |r| r.get(0)).unwrap();
    assert_eq!(before_dirty, 0);
    call(&mut conn, &root, json!({"id":4,"cmd":"set_cell","args":{"tableId": tid, "rowId": rid, "key": "title", "value": "Papaya"}}));
    let dirty: Vec<(String, String)> = conn
        .prepare("SELECT kind, entity_id FROM search_dirty_docs ORDER BY kind, entity_id")
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();
    assert!(dirty.iter().any(|(k, id)| k == "database" && id == &tid), "database doc dirty: {dirty:?}");
    assert!(dirty.iter().any(|(k, id)| k == "page" && id == &pid), "row page dirty: {dirty:?}");
    assert!(search(&mut conn, &root, "papaya").iter().any(|h| h["id"] == pid.as_str() || h["id"] == tid.as_str()));
    let after: i64 = conn.query_row("SELECT COUNT(*) FROM search_dirty_docs", [], |r| r.get(0)).unwrap();
    assert_eq!(after, 0);
}
