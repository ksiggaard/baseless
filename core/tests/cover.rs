//! Cover images for pages (frontmatter `cover`) and databases (`tables.cover`),
//! set via `set_cover { kind, id, cover }` and exposed on sidebar/table/read_page.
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

#[test]
fn page_cover_roundtrips_through_frontmatter_sidebar_and_read() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"Covered"}}))["result"]["id"]
        .as_str().unwrap().to_string();
    let cover = "assets/ab/abc_banner.png";
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"set_cover","args":{"kind":"page","id": id, "cover": cover}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["cover"], cover);

    let page = call(&mut conn, &root, json!({"id":3,"cmd":"page","args":{"id": id}}));
    assert_eq!(page["result"]["properties"]["cover"], cover, "{page}");

    let sb = call(&mut conn, &root, json!({"id":4,"cmd":"sidebar"}));
    let el = sb["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap();
    assert_eq!(el["cover"], cover, "{el}");

    // clear
    let r2 = call(&mut conn, &root, json!({"id":5,"cmd":"set_cover","args":{"kind":"page","id": id, "cover": null}}));
    assert_eq!(r2["ok"], true, "{r2}");
    let sb2 = call(&mut conn, &root, json!({"id":6,"cmd":"sidebar"}));
    let el2 = sb2["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap();
    assert!(el2["cover"].is_null(), "{el2}");
}

#[test]
fn database_cover_sets_table_field_and_responses() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let id = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"]
        .as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":9,"cmd":"ingest"}));
    let cover = "assets/cd/cde_wide.png";
    let r = call(&mut conn, &root, json!({"id":2,"cmd":"set_cover","args":{"kind":"database","id": id, "cover": cover}}));
    assert_eq!(r["ok"], true, "{r}");

    let t = call(&mut conn, &root, json!({"id":3,"cmd":"table","args":{"tableId": id}}));
    assert_eq!(t["result"]["cover"], cover, "{t}");

    let sb = call(&mut conn, &root, json!({"id":4,"cmd":"sidebar"}));
    let el = sb["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == id).unwrap();
    assert_eq!(el["cover"], cover, "{el}");

    let r2 = call(&mut conn, &root, json!({"id":5,"cmd":"set_cover","args":{"kind":"database","id": id, "cover": null}}));
    assert_eq!(r2["ok"], true, "{r2}");
    let t2 = call(&mut conn, &root, json!({"id":6,"cmd":"table","args":{"tableId": id}}));
    assert!(t2["result"]["cover"].is_null(), "{t2}");
}

#[test]
fn set_cover_errors_on_unknown_ids() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_cover","args":{"kind":"page","id":"nope","cover":"assets/x.png"}}));
    assert_eq!(r["ok"], false, "{r}");
    let r2 = call(&mut conn, &root, json!({"id":2,"cmd":"set_cover","args":{"kind":"database","id":"nope","cover":"assets/x.png"}}));
    assert_eq!(r2["ok"], false, "{r2}");
    let r3 = call(&mut conn, &root, json!({"id":3,"cmd":"set_cover","args":{"kind":"weird","id":"x","cover":null}}));
    assert_eq!(r3["ok"], false, "{r3}");
}

#[test]
fn cover_position_roundtrips_for_page_and_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let page = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"P"}}))["result"]["id"].as_str().unwrap().to_string();
    let cover = "assets/ab/abc_banner.png";
    call(&mut conn, &root, json!({"id":2,"cmd":"set_cover","args":{"kind":"page","id": page, "cover": cover}}));
    let r = call(&mut conn, &root, json!({"id":3,"cmd":"set_cover","args":{"kind":"page","id": page, "cover": cover, "pos": 30}}));
    assert_eq!(r["ok"], true, "{r}");
    let pg = call(&mut conn, &root, json!({"id":4,"cmd":"page","args":{"id": page}}));
    assert_eq!(pg["result"]["properties"]["cover_pos"], 30, "{pg}");
    // setting the cover again without pos keeps the position
    call(&mut conn, &root, json!({"id":5,"cmd":"set_cover","args":{"kind":"page","id": page, "cover": cover}}));
    let pg2 = call(&mut conn, &root, json!({"id":6,"cmd":"page","args":{"id": page}}));
    assert_eq!(pg2["result"]["properties"]["cover_pos"], 30, "{pg2}");

    let dbid = call(&mut conn, &root, json!({"id":7,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":8,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":9,"cmd":"set_cover","args":{"kind":"database","id": dbid, "cover": cover, "pos": 120}}));
    assert_eq!(r["ok"], true, "{r}");
    let t = call(&mut conn, &root, json!({"id":10,"cmd":"table","args":{"tableId": dbid}}));
    assert_eq!(t["result"]["cover_pos"], 100, "clamped to 0..100: {t}");
    let sb = call(&mut conn, &root, json!({"id":11,"cmd":"sidebar"}));
    let el = sb["result"]["elements"].as_array().unwrap().iter().find(|e| e["id"] == dbid).unwrap();
    assert_eq!(el["cover_pos"], 100, "{el}");
    // clearing the cover clears the position
    call(&mut conn, &root, json!({"id":12,"cmd":"set_cover","args":{"kind":"database","id": dbid, "cover": null}}));
    let t2 = call(&mut conn, &root, json!({"id":13,"cmd":"table","args":{"tableId": dbid}}));
    assert!(t2["result"]["cover_pos"].is_null(), "{t2}");
}
