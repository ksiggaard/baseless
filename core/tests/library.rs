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
fn scan_docs_indexes_body_page_links_and_refreshes_on_edit() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "A"}))["id"].as_str().unwrap().to_string();
    let b = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "B"}))["id"].as_str().unwrap().to_string();
    let c = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "C"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": a, "title": "A", "body": format!("See [[{b}]] and [[{c}]] twice [[{b}]] not [[bad id]].\n")}));
    let links = |conn: &rusqlite::Connection, from: &str| -> Vec<String> {
        conn.prepare("SELECT to_id FROM page_links WHERE from_id = ?1 ORDER BY to_id").unwrap()
            .query_map([from], |r| r.get::<_, String>(0)).unwrap().filter_map(|r| r.ok()).collect()
    };
    assert_eq!(links(&conn, &a), vec![b.clone(), c.clone()]);
    // body edit removes old links and adds new ones; self-link allowed
    ok(&mut conn, &root, "save_page", json!({"id": a, "title": "A", "body": format!("Only [[{a}]] now.\n")}));
    assert_eq!(links(&conn, &a), vec![a.clone()]);
    // db::extract_page_links dedupes and filters ids
    assert_eq!(db::extract_page_links("[[DOC-1]] [[DOC-1]] [[DOC-2]] [[x y]] [[]]"), vec!["DOC-1".to_string(), "DOC-2".to_string()]);
}
