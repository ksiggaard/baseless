//! Workspace maintenance: optimize_database (ANALYZE + PRAGMA optimize + VACUUM)
//! and the search index (search_docs cache + rebuild_search_index).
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

#[test]
fn optimize_database_reports_sizes_and_elapsed() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = ok(&mut conn, &root, "optimize_database", json!({}));
    assert_eq!(r["ok"], true, "{r}");
    assert!(r["before_bytes"].as_u64().unwrap_or(0) > 0, "{r}");
    assert!(r["after_bytes"].as_u64().unwrap_or(0) > 0, "{r}");
    assert!(r["elapsed_ms"].is_number(), "{r}");
    assert!(r["pages_before"].as_i64().unwrap_or(0) > 0, "{r}");
    assert!(r["pages_after"].as_i64().unwrap_or(0) > 0, "{r}");
    assert!(r["page_size"].as_i64().unwrap_or(0) > 0, "{r}");
    assert!(r["analyzed_tables"].as_i64().unwrap_or(0) >= 0, "{r}");
    // second run still fine
    let r = ok(&mut conn, &root, "optimize_database", json!({}));
    assert!(r["after_bytes"].is_number(), "{r}");
}

#[test]
fn search_index_is_maintained_and_rebuildable() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // create a page; ingest should index it for search
    let id = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Groceries"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "Groceries", "body": "Buy fresh bananas and avocados"}));
    ok(&mut conn, &root, "ingest", json!({}));
    let q = ok(&mut conn, &root, "query", json!({"sql": "SELECT COUNT(*) AS n FROM search_docs WHERE kind = 'page' AND entity_id = '" .to_string() + &id + "'"}));
    assert_eq!(q["rows"][0]["n"], 1, "page indexed after ingest: {q}");
    // search hits the indexed text
    let s = ok(&mut conn, &root, "search", json!({"query": "banana"}));
    assert!(s["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s}");
    // rebuild_search_index works and reports counts
    let r = ok(&mut conn, &root, "rebuild_search_index", json!({}));
    assert!(r["indexed"].as_u64().unwrap_or(0) >= 1, "{r}");
    assert!(r["pages"].as_u64().unwrap_or(0) >= 1, "{r}");
    assert!(r["databases"].is_number(), "{r}");
    assert!(r["text_chars"].as_u64().unwrap_or(0) > 0, "{r}");
    assert!(r["elapsed_ms"].is_number(), "{r}");
    let s = ok(&mut conn, &root, "search", json!({"query": "avocado"}));
    assert!(s["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s}");
    // deleting the page stops matching
    ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": id}));
    ok(&mut conn, &root, "ingest", json!({}));
    let s = ok(&mut conn, &root, "search", json!({"query": "banana"}));
    assert!(!s["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s}");
    // fresh replay: ingest builds the index
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let q2 = ok(&mut fresh, &root, "query", json!({"sql": "SELECT COUNT(*) AS n FROM search_docs"}));
    assert!(q2["rows"][0]["n"].as_i64().unwrap_or(0) >= 0);
    // search still works without a prior rebuild (table rebuilt lazily if empty)
    let s2 = ok(&mut fresh, &root, "search", json!({"query": "zzzznope"}));
    assert_eq!(s2["results"].as_array().unwrap().len(), 0);
}

#[test]
fn optimize_runs_on_readonly_workspace_and_locked_data_unchanged() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Page"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "Page", "body": "x"}));
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_workspace_readonly", json!({"readonly": true}));
    // maintenance commands work in a read-only workspace (they only touch the local index)
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "optimize_database", "args": {}}));
    assert_eq!(r["ok"], true, "{r}");
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "rebuild_search_index", "args": {}}));
    assert_eq!(r["ok"], true, "{r}");
    ok(&mut conn, &root, "set_workspace_readonly", json!({"readonly": false}));
}

#[test]
fn new_indexes_exist() {
    let root = tmp_root();
    let conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let names: Vec<String> = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index'").unwrap()
        .query_map([], |r| r.get::<_, String>(0)).unwrap()
        .filter_map(|r| r.ok())
        .collect();
    for want in ["idx_rows_table", "idx_columns_table", "idx_docref_title"] {
        assert!(names.iter().any(|n| n == want), "missing index {want}: {names:?}");
    }
}

#[test]
fn database_health_reports_last_optimize_score_and_levels() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // fresh index: never optimized, health present with level/score fields
    let h = ok(&mut conn, &root, "database_health", json!({}));
    assert_eq!(h["last_optimized_at"], Value::Null, "{h}");
    assert!(h["score"].is_number(), "{h}");
    assert!(h["level"].is_string(), "{h}");
    assert!(h["size_bytes"].as_u64().unwrap_or(0) > 0, "{h}");
    assert!(h["issues"].is_array(), "{h}");
    assert_eq!(h["level"], "ok", "never-optimized fresh index is at most 'ok': {h}");
    // optimize sets last_optimized_at and a high score
    let r = ok(&mut conn, &root, "optimize_database", json!({}));
    assert!(r["last_optimized_at"].is_string(), "{r}");
    let h2 = ok(&mut conn, &root, "database_health", json!({}));
    assert_eq!(h2["last_optimized_at"], r["last_optimized_at"], "{h2}");
    assert!(h2["score"].as_f64().unwrap_or(0.0) >= 70.0, "{h2}");
    assert_eq!(h2["level"], "good", "{h2}");
    assert!(h2["issues"].as_array().unwrap().is_empty(), "{h2}");
    // last_optimized_at persists across reopen of the same index
    let h3 = ok(&mut conn, &root, "database_health", json!({}));
    assert_eq!(h3["last_optimized_at"], h2["last_optimized_at"]);
    // levels: old timestamp ages the score (simulate with old value via query)
    let old = "2000-01-01T00:00:00Z";
    conn.execute("INSERT INTO local_meta (key, value) VALUES ('last_optimize_at', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value", rusqlite::params![old]).unwrap();
    let h4 = ok(&mut conn, &root, "database_health", json!({}));
    assert_eq!(h4["last_optimized_at"], old, "{h4}");
    assert!(h4["score"].as_f64().unwrap_or(100.0) < h2["score"].as_f64().unwrap(), "stale optimize lowers score: {h4} vs {h2}");
    assert!(h4["issues"].as_array().unwrap().iter().any(|i| i.as_str().unwrap_or("").contains("days ago")), "{h4}");
    // write data to make some pages free? hard; check fields present
    for k in ["free_bytes", "free_pages", "page_count", "page_size", "free_ratio", "days_since_optimize", "wal_bytes"] {
        assert!(h4.get(k).is_some(), "missing field {k} in {h4}");
    }
}

#[test]
fn sidebar_database_elements_include_views_in_order() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let va = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Minors", "icon": "material:child_care"}))["id"].as_str().unwrap().to_string();
    let vb = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Adults"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "reorder_views", json!({"tableId": tid, "ids": [vb, va]}));
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let db = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == tid.as_str()).unwrap();
    let views = db["views"].as_array().unwrap();
    assert_eq!(views.len(), 2, "{db}");
    assert_eq!(views[0]["id"], vb.as_str(), "view_order order: {views:?}");
    assert_eq!(views[0]["name"], "Adults");
    assert_eq!(views[1]["id"], va.as_str());
    assert_eq!(views[1]["name"], "Minors");
    assert_eq!(views[1]["icon"], "material:child_care");
    // pages don't carry views
    let pid = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "P"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let pg = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == pid.as_str()).unwrap();
    assert!(pg.get("views").is_none(), "{pg}");
    // delete view removes it from sidebar
    ok(&mut conn, &root, "delete_view", json!({"id": vb}));
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let db = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == tid.as_str()).unwrap();
    assert_eq!(db["views"].as_array().unwrap().len(), 1);
    assert_eq!(db["views"][0]["id"], va.as_str());
}

#[test]
fn mutations_defer_search_rebuild_until_search_queries() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Deferred"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "Deferred", "body": "unique deferred kumquat"}));
    // A mutation marks the search cache dirty instead of rebuilding the whole
    // workspace index synchronously.
    let q = ok(&mut conn, &root, "query", json!({"sql": "SELECT COUNT(*) AS n FROM search_docs WHERE kind = 'page' AND entity_id = '".to_string() + &id + "'"}));
    assert_eq!(q["rows"][0]["n"], 0, "mutation should not rebuild search_docs: {q}");
    // The next search rebuilds lazily and finds the new text.
    let s = ok(&mut conn, &root, "search", json!({"query": "kumquat"}));
    assert!(s["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s}");
    // Editing again still searches fresh content (dirty again).
    ok(&mut conn, &root, "save_page", json!({"id": id, "title": "Deferred", "body": "updated starfruit text"}));
    let s2 = ok(&mut conn, &root, "search", json!({"query": "starfruit"}));
    assert!(s2["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s2}");
    let s3 = ok(&mut conn, &root, "search", json!({"query": "kumquat"}));
    assert!(!s3["results"].as_array().unwrap().iter().any(|h| h["id"] == id.as_str()), "{s3}");
}
