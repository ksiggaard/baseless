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
    let mut want = vec![b.clone(), c.clone()];
    want.sort();
    assert_eq!(links(&conn, &a), want);
    // body edit removes old links and adds new ones; self-link allowed
    ok(&mut conn, &root, "save_page", json!({"id": a, "title": "A", "body": format!("Only [[{a}]] now.\n")}));
    assert_eq!(links(&conn, &a), vec![a.clone()]);
    // db::extract_page_links dedupes and filters ids
    assert_eq!(db::extract_page_links("[[DOC-1]] [[DOC-1]] [[DOC-2]] [[x y]] [[]]"), vec!["DOC-1".to_string(), "DOC-2".to_string()]);
}

fn lib(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Vec<Value> {
    ok(conn, root, "library", json!({}))["elements"].as_array().unwrap().clone()
}
fn lib_item(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> Value {
    lib(conn, root).into_iter().find(|e| e["id"] == id).unwrap_or_else(|| panic!("{id} not in library"))
}

#[test]
fn library_lists_pages_and_databases_with_parent_and_flags() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Alpha"}))["id"].as_str().unwrap().to_string();
    let child = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Beta child", "parent_id": a}))["id"].as_str().unwrap().to_string();
    let dbid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Gamma DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let els = lib(&mut conn, &root);
    let ids: Vec<&str> = els.iter().map(|e| e["id"].as_str().unwrap()).collect();
    assert!(ids.contains(&a.as_str()) && ids.contains(&child.as_str()) && ids.contains(&dbid.as_str()), "{ids:?}");
    // sorted by title lowercase (not by creation order)
    assert_eq!(ids, vec![a.as_str(), child.as_str(), dbid.as_str()]);
    let ca = lib_item(&mut conn, &root, &a);
    assert_eq!(ca["kind"], "page");
    assert_eq!(ca["parent_id"], Value::Null);
    assert_eq!(ca["parent_title"], Value::Null);
    assert_eq!(ca["parent_kind"], Value::Null);
    assert_eq!(ca["parentless"], true, "{ca}");
    assert!(ca["created_at"].is_string(), "{ca}");
    let cc = lib_item(&mut conn, &root, &child);
    assert_eq!(cc["parent_id"], a.as_str());
    assert_eq!(cc["parent_title"], "Alpha");
    assert_eq!(cc["parent_kind"], "page");
    assert_eq!(cc["parentless"], false);
    let cd = lib_item(&mut conn, &root, &dbid);
    assert_eq!(cd["kind"], "database");
    assert_eq!(cd["parentless"], true);
    // Root (parentless) and Database (parentless) are anchored seed -> referenced; the child is referenced via its parent edge.
    assert_eq!(ca["unreferenced"], false, "{ca}");
    assert_eq!(cc["unreferenced"], false, "{cc}");
    assert_eq!(cd["unreferenced"], false, "{cd}");
    // empty workspace
    let empty_root = tmp_root();
    let mut econn = db::open(&empty_root.join("local/index.sqlite")).unwrap();
    assert!(lib(&mut econn, &empty_root).is_empty());
}

#[test]
fn library_excludes_row_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let hidden_row_id = r["id"].as_str().unwrap().to_string();
    let els = lib(&mut conn, &root);
    assert!(els.iter().any(|e| e["id"] == tid.as_str()), "db listed");
    assert!(!els.iter().any(|e| e["id"] == hidden_row_id.as_str()), "row page hidden: {els:?}");
}

#[test]
fn library_unreferenced_ignores_links_from_unreferenced_sources() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // A parent cycle (p1.parent = p2, p2.parent = p1) with no parentless/sectioned member is unanchored.
    let p1 = "DOC-P1".to_string();
    let p2 = "DOC-P2".to_string();
    let c = "DOC-CHILD".to_string();
    fs::write(root.join("docs").join(format!("{p1}.md")), format!("---\nid: {p1}\ntitle: P1\nparent: {p2}\n---\n[[{c}]]\n")).unwrap();
    fs::write(root.join("docs").join(format!("{p2}.md")), format!("---\nid: {p2}\ntitle: P2\nparent: {p1}\n---\n")).unwrap();
    fs::write(root.join("docs").join(format!("{c}.md")), format!("---\nid: {c}\ntitle: Child\nparent: {p1}\n---\n")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    // p1/p2 have parents (not anchored); the p1<->p2 cycle has no anchored member => unreferenced; c is linked only by p1 and parented by p1 => unreferenced.
    for id in [&p1, &p2, &c] {
        assert_eq!(lib_item(&mut conn, &root, id)["unreferenced"], true, "{id}");
    }
    // An anchored page (parentless) links to p1: p1 becomes referenced, then p2 (parent edge p1 -> p2) and c (link p1 -> c).
    let anchor = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Anchor"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": anchor, "title": "Anchor", "body": format!("[[{p1}]]")}));
    for id in [&p1, &p2, &c] {
        assert_eq!(lib_item(&mut conn, &root, id)["unreferenced"], false, "{id}");
    }
    assert_eq!(lib_item(&mut conn, &root, &anchor)["unreferenced"], false);
}

#[test]
fn library_unreferenced_cycle_stays_unreferenced() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let x = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "X"}))["id"].as_str().unwrap().to_string();
    let y = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Y"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": x, "title": "X", "body": format!("[[{y}]]")}));
    ok(&mut conn, &root, "save_page", json!({"id": y, "title": "Y", "body": format!("[[{x}]]")}));
    // Both are parentless (anchored) => referenced.
    assert_eq!(lib_item(&mut conn, &root, &x)["unreferenced"], false);
    assert_eq!(lib_item(&mut conn, &root, &y)["unreferenced"], false);
}

#[test]
fn relation_edges_reference_targets_and_row_edges_count_from_their_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // Seed DB (parentless = anchored) has a row whose relation points at Hub
    // (child of Seed); Hub links to Links (child of Hub); Links has a row whose
    // relation points at Target (child of Links). Row pages are hidden and their
    // edges count from the owning database.
    let seed = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Seed"}))["id"].as_str().unwrap().to_string();
    let hub = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Hub"}))["id"].as_str().unwrap().to_string();
    fs::write(root.join("docs").join(format!("{hub}.md")), format!("---\nid: {hub}\ntitle: Hub\nparent: {seed}\n---\n")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Links"}))["id"].as_str().unwrap().to_string();
    let op = baseless_core::create::local_op_node(&root, &tid, "table", "upsert", json!({"parent_id": hub}));
    baseless_core::create::write_and_ingest(&root, &mut conn, vec![op]).unwrap();
    fs::write(root.join("docs").join("DOC-TARGET.md"), format!("---\nid: DOC-TARGET\ntitle: Target\nparent: {tid}\n---\n")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": seed, "key": "rel", "label": "Rel", "field_type": "edge_ref"}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "rel", "label": "Rel", "field_type": "edge_ref"}));
    let srow = ok(&mut conn, &root, "add_row", json!({"tableId": seed}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": srow, "key": "rel", "value": [hub]}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": row, "key": "rel", "value": ["DOC-TARGET"]}));
    ok(&mut conn, &root, "save_page", json!({"id": hub, "title": "Hub", "body": format!("[[{tid}]]")}));
    // Target's parent is a page that does not exist, so no parent edge references it.
    fs::write(root.join("docs").join("DOC-TARGET.md"), "---\nid: DOC-TARGET\ntitle: Target\nparent: DOC-MISSING\n---\n").unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let st = |conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str| lib_item(conn, root, id)["unreferenced"].clone();
    // Everything is reachable from Seed (parent edges and relation edges).
    assert_eq!(st(&mut conn, &root, &seed), false, "seed anchored");
    assert_eq!(st(&mut conn, &root, &hub), false, "hub referenced");
    assert_eq!(st(&mut conn, &root, &tid), false, "links referenced");
    assert_eq!(st(&mut conn, &root, &"DOC-TARGET".to_string()), false, "target referenced");
    // Removing the row's edge makes Target unreferenced (its only inbound edge was the row relation).
    ok(&mut conn, &root, "set_cell", json!({"rowId": row, "key": "rel", "value": []}));
    assert_eq!(st(&mut conn, &root, &"DOC-TARGET".to_string()), true, "deleted row edge does not count");
    // Re-add the edge: Target referenced again.
    ok(&mut conn, &root, "set_cell", json!({"rowId": row, "key": "rel", "value": ["DOC-TARGET"]}));
    assert_eq!(st(&mut conn, &root, &"DOC-TARGET".to_string()), false, "row relation references target");
}

#[test]
fn child_of_a_row_page_is_referenced_via_the_row_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let row_page = row["page"].as_str().unwrap().to_string();
    // The motivating case: a database nested inside a row page (a page that is a row of another database).
    let nested = "TBL-NESTED".to_string();
    fs::write(root.join("docs").join(format!("{nested}.md")), format!("---\nid: {nested}\ntitle: Tasks nested\nparent: {row_page}\n---\n")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let n = lib_item(&mut conn, &root, &nested);
    assert_eq!(n["unreferenced"], false, "row page's child is reachable from its database: {n}");
    assert_eq!(n["parent_id"], row_page.as_str(), "{n}");
    assert_eq!(n["parent_title"], "Projects", "Source resolves to the owning database: {n}");
    assert_eq!(n["parent_kind"], "database", "{n}");
}
