//! Duplicating a page/database must also duplicate its children (recursively)
//! and remap internal `[[page-id]]` links in the copies to point at the new
//! duplicated ids.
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

fn mk_page(conn: &mut rusqlite::Connection, root: &std::path::Path, title: &str, parent: Option<&str>, body: &str) -> String {
    let mut args = json!({"kind":"page","title": title});
    if let Some(p) = parent { args["parent_id"] = json!(p); }
    let id = call(conn, root, json!({"id":1,"cmd":"create","args":args}))["result"]["id"].as_str().unwrap().to_string();
    if !body.is_empty() {
        call(conn, root, json!({"id":2,"cmd":"save_page","args":{"id": id, "title": title, "body": body}}));
    }
    id
}

fn sidebar_children(conn: &mut rusqlite::Connection, root: &std::path::Path, parent: &str) -> Vec<String> {
    let r = call(conn, root, json!({"id":99,"cmd":"sidebar"}));
    r["result"]["elements"].as_array().unwrap().iter()
        .filter(|e| e["parent_id"] == parent)
        .map(|e| e["id"].as_str().unwrap().to_string())
        .collect()
}

#[test]
fn duplicate_page_copies_children_recursively_and_remaps_links() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = mk_page(&mut conn, &root, "P", None, "");
    let c1 = mk_page(&mut conn, &root, "C1", Some(&p), "");
    call(&mut conn, &root, json!({"id":2,"cmd":"save_page","args":{"id": c1, "title":"C1", "body": format!("see [[{p}]] and [[{c1}]]")}}));
    let c2 = mk_page(&mut conn, &root, "C2", Some(&p), "");
    let me = mk_page(&mut conn, &root, "Me", Some(&c1), "");
    let body = format!("links: [[{p}]] [[{c1}]] [[{c2}]] [[{me}]] and outside [[DOC-OTHER]]");
    call(&mut conn, &root, json!({"id":3,"cmd":"save_page","args":{"id": p, "title": "P", "body": body}}));

    let r = call(&mut conn, &root, json!({"id":10,"cmd":"duplicate_element","args":{"kind":"page","id": p}}));
    assert_eq!(r["ok"], true, "{r}");
    let np = r["result"]["id"].as_str().unwrap().to_string();
    assert_ne!(np, p);
    call(&mut conn, &root, json!({"id":11,"cmd":"ingest"}));

    // Children of the copy exist with the same titles and parent links.
    let kids = sidebar_children(&mut conn, &root, &np);
    assert_eq!(kids.len(), 2, "{kids:?}");
    let mut nc1 = None;
    let mut nc2 = None;
    for k in &kids {
        let pg = call(&mut conn, &root, json!({"id":12,"cmd":"page","args":{"id": k}}));
        let t = pg["result"]["title"].as_str().unwrap().to_string();
        if t == "C1" { nc1 = Some(k.clone()); }
        if t == "C2" { nc2 = Some(k.clone()); }
    }
    let nc1 = nc1.expect("C1 copy");
    let nc2 = nc2.expect("C2 copy");
    assert_ne!(nc1, c1);
    assert_ne!(nc2, c2);

    // Grandchild copied under the C1 copy.
    let gkids = sidebar_children(&mut conn, &root, &nc1);
    assert_eq!(gkids.len(), 1, "{gkids:?}");
    let nme = gkids[0].clone();
    let gpg = call(&mut conn, &root, json!({"id":13,"cmd":"page","args":{"id": nme}}));
    assert_eq!(gpg["result"]["title"], "Me");

    // Links inside the copy point at the new ids; links to outside pages stay.
    let p_copy = call(&mut conn, &root, json!({"id":14,"cmd":"page","args":{"id": np}}));
    let pb = p_copy["result"]["body"].as_str().unwrap();
    assert!(pb.contains(&format!("[[{np}]]")), "{pb}");
    assert!(pb.contains(&format!("[[{nc1}]]")), "{pb}");
    assert!(pb.contains(&format!("[[{nc2}]]")), "{pb}");
    assert!(pb.contains(&format!("[[{nme}]]")), "{pb}");
    assert!(pb.contains("[[DOC-OTHER]]"), "{pb}");
    assert!(!pb.contains(&format!("[[{c1}]]")), "{pb}");

    let c1_copy = call(&mut conn, &root, json!({"id":15,"cmd":"page","args":{"id": nc1}}));
    let cb = c1_copy["result"]["body"].as_str().unwrap();
    assert!(cb.contains(&format!("[[{np}]]")), "{cb}");
    assert!(cb.contains(&format!("[[{nc1}]]")), "{cb}");

    // The original page + children are untouched.
    let orig_c1 = call(&mut conn, &root, json!({"id":16,"cmd":"page","args":{"id": c1}}));
    assert!(orig_c1["result"]["body"].as_str().unwrap().contains(&format!("[[{p}]]")));
}

#[test]
fn duplicate_database_copies_child_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let did = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    // Child page under a database parent: write the page file directly (create_page
    // validates parents against pages only) and let ingest index it.
    let child = "DOC-CHILDD".to_string();
    fs::write(root.join("docs").join(format!("{child}.md")), format!("---\nid: {child}\ntitle: Child of DB\nparent: {did}\n---\n")).unwrap();
    call(&mut conn, &root, json!({"id":3,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"duplicate_element","args":{"kind":"database","id": did}}));
    assert_eq!(r["ok"], true, "{r}");
    let nd = r["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":11,"cmd":"ingest"}));
    let kids = sidebar_children(&mut conn, &root, &nd);
    assert_eq!(kids.len(), 1, "{kids:?}");
    assert_ne!(kids[0], child);
    let pg = call(&mut conn, &root, json!({"id":12,"cmd":"page","args":{"id": kids[0]}}));
    assert_eq!(pg["result"]["title"], "Child of DB");
}

#[test]
fn duplicate_root_is_numbered_and_children_keep_titles() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let inbox = mk_page(&mut conn, &root, "Inbox", None, "");
    mk_page(&mut conn, &root, "Message one", Some(&inbox), "");
    let r1 = call(&mut conn, &root, json!({"id":1,"cmd":"duplicate_element","args":{"kind":"page","id": inbox}}));
    let d1 = r1["result"]["id"].as_str().unwrap().to_string();
    assert_eq!(r1["result"]["title"], "Inbox (1)");
    let r2 = call(&mut conn, &root, json!({"id":2,"cmd":"duplicate_element","args":{"kind":"page","id": inbox}}));
    assert_eq!(r2["result"]["title"], "Inbox (2)");
    let kids = sidebar_children(&mut conn, &root, &d1);
    assert_eq!(kids.len(), 1);
    let kid = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": kids[0]}}));
    assert_eq!(kid["result"]["title"], "Message one");
}

#[test]
fn duplicates_are_not_favorites() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let p = mk_page(&mut conn, &root, "Fav", None, "");
    let c = mk_page(&mut conn, &root, "FavKid", Some(&p), "");
    call(&mut conn, &root, json!({"id":1,"cmd":"set_favorite","args":{"kind":"page","id": p, "favorite": true}}));
    call(&mut conn, &root, json!({"id":2,"cmd":"set_favorite","args":{"kind":"page","id": c, "favorite": true}}));
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"duplicate_element","args":{"kind":"page","id": p}}));
    assert_eq!(r["ok"], true, "{r}");
    let np = r["result"]["id"].as_str().unwrap().to_string();
    let sb = call(&mut conn, &root, json!({"id":4,"cmd":"sidebar"}));
    let copy = sb["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == np).unwrap();
    assert_eq!(copy["favorite"], false, "copy not favorite: {copy}");
    let kids = sidebar_children(&mut conn, &root, &np);
    assert_eq!(kids.len(), 1);
    let kid = sb["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == kids[0]).unwrap();
    assert_eq!(kid["favorite"], false, "child copy not favorite: {kid}");

    // Database copy as well.
    let dbid = call(&mut conn, &root, json!({"id":5,"cmd":"create","args":{"kind":"database","title":"FavDB"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":6,"cmd":"ingest"}));
    call(&mut conn, &root, json!({"id":7,"cmd":"set_favorite","args":{"kind":"database","id": dbid, "favorite": true}}));
    let rd = call(&mut conn, &root, json!({"id":8,"cmd":"duplicate_element","args":{"kind":"database","id": dbid}}));
    assert_eq!(rd["ok"], true, "{rd}");
    let nd = rd["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":9,"cmd":"ingest"}));
    let sb2 = call(&mut conn, &root, json!({"id":10,"cmd":"sidebar"}));
    let dbcopy = sb2["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == nd).unwrap();
    assert_eq!(dbcopy["favorite"], false, "db copy not favorite: {dbcopy}");
    let orig = sb2["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == dbid).unwrap();
    assert_eq!(orig["favorite"], true, "original stays favorite");
}
