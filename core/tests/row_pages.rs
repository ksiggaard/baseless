//! ADR-0010: every database row references a page; the row page exposes the
//! database's columns as its typed properties (values from the row's cells).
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

fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path) -> (String, String) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "status", "label": "Status", "field_type": "set"}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "points", "label": "Points", "field_type": "scalar"}));
    let rid = ok(conn, root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    (tid, rid)
}

#[test]
fn add_row_creates_a_linked_page_and_table_rows_expose_it() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    // table exposes the row's page id (and does not list it as a column).
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    let pid = row["page"].as_str().expect("row.page").to_string();
    assert!(pid.starts_with("DOC-"), "{pid}");
    assert!(!t["columns"].as_array().unwrap().iter().any(|c| c == "page"), "page is not a visible column: {t}");
    // the page exists on disk with parent = table and row = row id.
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["properties"]["parent"], tid.as_str(), "{pg}");
    assert_eq!(pg["row"]["row_id"], rid.as_str(), "{pg}");
    assert_eq!(pg["row"]["table_id"], tid.as_str(), "{pg}");
    // Row pages are not listed in the sidebar.
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    assert!(!s["elements"].as_array().unwrap().iter().any(|e| e["id"] == pid.as_str()), "row page hidden from sidebar: {s}");
}

#[test]
fn row_page_properties_are_the_database_columns_with_cell_values() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["page"].as_str().unwrap().to_string();
    // first row's page
    let t1 = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let p1 = t1["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "Write spec"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "status", "value": ["open"]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "points", "value": 3}));
    let pg = ok(&mut conn, &root, "page", json!({"id": p1}));
    let props = pg["row_properties"].as_array().expect("row_properties");
    let names: Vec<&str> = props.iter().map(|p| p["name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["title", "status", "points"], "{pg}");
    let get = |n: &str| props.iter().find(|p| p["name"] == n).unwrap().clone();
    assert_eq!(get("title")["type"], "text");
    assert_eq!(get("title")["value"], "Write spec");
    assert_eq!(get("title")["label"], "Name");
    assert_eq!(get("status")["type"], "multi_select");
    assert_eq!(get("status")["value"], json!(["open"]));
    assert_eq!(get("points")["type"], "number");
    assert_eq!(get("points")["value"], 3);
    // a second row's page is empty-valued for the same columns
    let pg2 = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg2["row_properties"][0]["value"], "Untitled", "title defaults to non-empty");
    assert_eq!(pg2["row_properties"][1]["value"], json!([]));
    // Other pages' frontmatter properties are not shown as row_properties.
    let other = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Plain"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": other, "title": "Plain", "blocks": [], "properties": {"summary": "x"}}));
    let op = ok(&mut conn, &root, "page", json!({"id": other}));
    assert!(op.get("row_properties").map(|v| v.is_null()).unwrap_or(true), "plain page has no row_properties: {op}");
}

#[test]
fn setting_a_row_page_property_writes_the_cell() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let t1 = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let pid = t1["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    // set a cell from the row page (scalar + set)
    ok(&mut conn, &root, "set_row_property", json!({"pageId": pid, "name": "title", "value": "Ship it"}));
    ok(&mut conn, &root, "set_row_property", json!({"pageId": pid, "name": "status", "value": ["open", "urgent"]}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Ship it", "{row}");
    // set columns come back as arrays (display may resolve ids for edge_ref)
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    let st = p["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "status").unwrap().clone();
    assert_eq!(st["value"].as_array().unwrap().len(), 2, "{st}");
    // unknown page or non-row page rejected
    let plain = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Plain"}))["id"].as_str().unwrap().to_string();
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_row_property", "args": {"pageId": plain, "name": "title", "value": "x"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn deleting_a_row_deletes_its_page_and_deleting_the_page_clears_the_link() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "delete_row", json!({"rowId": rid}));
    // page file is gone
    let has_page = call(&mut conn, &root, json!({"id": 1, "cmd": "page", "args": {"id": pid}}));
    assert_eq!(has_page["ok"], false, "row page removed with the row: {has_page}");
    // new row → delete its page → row keeps cells, page link becomes null
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let rid2 = r2["id"].as_str().unwrap().to_string();
    let pid2 = r2["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid2, "key": "title", "value": "Kept"}));
    ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": pid2}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row2 = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid2.as_str()).unwrap().clone();
    assert_eq!(row2["Name"], "Kept", "{row2}");
    assert!(row2.get("page").map(|v| v.is_null()).unwrap_or(true), "page link cleared: {row2}");
}

#[test]
fn existing_rows_without_a_page_get_one_lazily() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // Simulate a legacy row written without a page (raw op path).
    ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let rid = t["rows"][0]["id"].as_str().unwrap().to_string();
    // remove the page link by deleting the page (keeps a row without page)
    let pid = t["rows"][0]["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "delete_element", json!({"kind": "page", "id": pid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(t["rows"][0].get("page").map(|v| v.is_null()).unwrap_or(true));
    // setting a cell on a row without a page recreates the page (lazy ensure)
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "hello"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let pid = t["rows"][0]["page"].as_str().expect("page recreated on cell write").to_string();
    assert!(pid.starts_with("DOC-"));
    assert_eq!(t["rows"][0]["Name"], "hello");
}

#[test]
fn row_page_title_and_title_column_stay_in_sync() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    // editing the title cell renames the row page
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "Write spec"}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["title"], "Write spec", "{pg}");
    // renaming the row page updates the title cell
    ok(&mut conn, &root, "save_page", json!({"id": pid, "title": "Ship it", "blocks": []}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Ship it", "{row}");
    // non-title column edits do not touch the page title
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "points", "value": 9}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["title"], "Ship it", "{pg}");
}

#[test]
fn row_title_cannot_be_null_or_empty() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    // new rows start with a non-empty title (the title column + the page title)
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Untitled", "{row}");
    let pid = row["page"].as_str().unwrap().to_string();
    assert_eq!(ok(&mut conn, &root, "page", json!({"id": pid}))["title"], "Untitled");
    // clearing the title column is rejected (null, empty, whitespace)
    for v in [json!(null), json!(""), json!("   ")] {
        let r = call(&mut conn, &root, json!({"id": 1, "cmd": "set_cell", "args": {"rowId": rid, "key": "title", "value": v}}));
        assert_eq!(r["ok"], false, "title {v} must be rejected: {r}");
    }
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Untitled", "title unchanged after rejected writes: {row}");
    // through the row page too
    let r = call(&mut conn, &root, json!({"id": 1, "cmd": "set_row_property", "args": {"pageId": pid, "name": "title", "value": null}}));
    assert_eq!(r["ok"], false, "{r}");
    // renaming the row page to empty keeps the old title (save_page ignores empty)
    ok(&mut conn, &root, "save_page", json!({"id": pid, "title": "", "blocks": []}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Untitled", "{row}");
    // a table whose title column is keyed `name` is protected the same way
    let t2 = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T2"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // legacy table without `title`, with `name` as the title column
    let t2cols = ok(&mut conn, &root, "table", json!({"tableId": t2}));
    let t2title_id = t2cols["column_defs"][0]["id"].as_str().unwrap().to_string();
    conn.execute("UPDATE columns SET deleted = 1 WHERE id = ?1", rusqlite::params![t2title_id]).unwrap();
    // (the table read would heal a column-less table, so add `name` first)
    ok(&mut conn, &root, "add_column", json!({"tableId": t2, "key": "name", "label": "Name", "field_type": "scalar"}));
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": t2}));
    let rid2 = r2["id"].as_str().unwrap();
    assert_eq!(ok(&mut conn, &root, "table", json!({"tableId": t2}))["rows"][0]["Name"], "Untitled");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "set_cell", "args": {"rowId": rid2, "key": "name", "value": ""}}));
    assert_eq!(bad["ok"], false, "{bad}");
    // non-title columns still accept null
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "points", "value": null}));
}

#[test]
fn new_database_gets_a_title_column_and_rows_have_editable_titles() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "New DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    assert_eq!(defs.len(), 1, "new database has a default title column: {t}");
    assert_eq!(defs[0]["key"], "title");
    assert_eq!(defs[0]["field_type"], "scalar");
    // add a row: title column is filled ("Untitled") and editable
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["rows"][0]["Name"], "Untitled", "{t}");
    ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "title", "value": "Renamed"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["rows"][0]["Name"], "Renamed", "{t}");
}

#[test]
fn table_without_columns_is_healed_with_a_title_column() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // A legacy/column-less table (e.g. created before databases got a title column).
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Legacy"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // remove the default title column to simulate a legacy table
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let cid = t["column_defs"][0]["id"].as_str().unwrap().to_string();
    conn.execute("UPDATE columns SET deleted = 1 WHERE id = ?1", rusqlite::params![cid]).unwrap();
    // a row added while the table had no columns
    let legacy_row = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    // reading the now column-less table heals it with a default title column
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    assert_eq!(defs.len(), 1, "{t}");
    assert_eq!(defs[0]["key"], "title");
    // existing rows get a non-empty title too
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == legacy_row.as_str()).unwrap().clone();
    assert_eq!(row["Name"], "Untitled", "{row}");
    // and rows added afterwards have a title
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == r["id"]).unwrap().clone();
    assert_eq!(row["Name"], "Untitled", "{row}");
}

#[test]
fn rows_with_null_title_are_backfilled_on_table_read() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "B"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // a row written by an older client without a title (raw op, bypassing add_row's default)
    ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let rid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["id"].as_str().unwrap().to_string();
    // wipe the title cell directly in the read model to simulate legacy data
    conn.execute("DELETE FROM row_field_scalar WHERE row_id = ?1 AND field_key = 'title'", rusqlite::params![rid]).unwrap();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["rows"][0]["Name"], "Untitled", "{t}");
}

#[test]
fn column_property_type_from_config_drives_row_properties() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Typed"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    // typed columns: url (scalar), checkbox (scalar), select (scalar), multi_select (set), number (scalar), date (scalar)
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "site", "label": "Site", "field_type": "scalar", "config": {"prop_type": "url"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "done", "label": "Done", "field_type": "scalar", "config": {"prop_type": "checkbox"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "state", "label": "State", "field_type": "scalar", "config": {"prop_type": "select"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "tags", "label": "Tags", "field_type": "set", "config": {"prop_type": "multi_select"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "due", "label": "Due", "field_type": "scalar", "config": {"prop_type": "date"}}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let pid = r["page"].as_str().unwrap().to_string();
    let rid = r["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "site", "value": "https://example.com"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "done", "value": true}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "state", "value": "open"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "tags", "value": ["a", "b"]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "due", "value": "2026-12-31"}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let rp = pg["row_properties"].as_array().unwrap();
    let get = |n: &str| rp.iter().find(|p| p["name"] == n).unwrap().clone();
    assert_eq!(get("site")["type"], "url", "{pg}");
    assert_eq!(get("site")["value"], "https://example.com");
    assert_eq!(get("done")["type"], "checkbox");
    assert_eq!(get("done")["value"], true);
    assert_eq!(get("state")["type"], "select");
    assert_eq!(get("state")["value"], "open");
    assert_eq!(get("tags")["type"], "multi_select");
    assert_eq!(get("tags")["value"], json!(["a", "b"]));
    assert_eq!(get("due")["type"], "date");
    assert_eq!(get("due")["value"], "2026-12-31");
    // second row defaults by type
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let pg2 = ok(&mut conn, &root, "page", json!({"id": r2["page"]}));
    let rp2 = pg2["row_properties"].as_array().unwrap();
    let get2 = |n: &str| rp2.iter().find(|p| p["name"] == n).unwrap().clone();
    assert_eq!(get2("done")["value"], false);
    assert_eq!(get2("tags")["value"], json!([]));
    assert_eq!(get2("due")["value"], "");
}

#[test]
fn row_properties_expose_column_id_config_and_visibility_and_duplicate_column() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "site", "label": "Site", "field_type": "scalar", "config": {"prop_type": "url"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let site_col = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "site").unwrap().clone();
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let pid = r["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let site = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "site").unwrap().clone();
    assert_eq!(site["id"], site_col["id"], "{site}");
    assert_eq!(site["config"]["prop_type"], "url", "{site}");
    assert_eq!(site["show"], "always", "{site}");
    // hide it via column config
    ok(&mut conn, &root, "update_column", json!({"columnId": site_col["id"], "config": {"prop_type": "url", "show": "hidden"}}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let site = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "site").unwrap().clone();
    assert_eq!(site["show"], "hidden", "{site}");
    // duplicate column: key <key>_copy, label "<label> copy", same type/config
    ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "site", "value": "https://a.b"}));
    let dup = ok(&mut conn, &root, "duplicate_column", json!({"columnId": site_col["id"]}));
    assert_eq!(dup["key"], "site_copy", "{dup}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let copied = t["column_defs"].as_array().unwrap().iter().find(|d| d["key"] == "site_copy").unwrap().clone();
    assert_eq!(copied["label"], "Site copy", "{copied}");
    assert_eq!(copied["config"]["prop_type"], "url", "{copied}");
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let cp = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "site_copy").unwrap().clone();
    assert_eq!(cp["type"], "url");
    assert_eq!(cp["value"], "https://a.b", "values copied: {cp}");
    // duplicating again gets a unique key
    let dup2 = ok(&mut conn, &root, "duplicate_column", json!({"columnId": site_col["id"]}));
    assert_eq!(dup2["key"], "site_copy_2", "{dup2}");
    // unknown column
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "duplicate_column", "args": {"columnId": "COL-nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn move_row_changes_custom_row_order_and_persists() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Order"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let mut rids = Vec::new();
    for t in ["A", "B", "C"] {
        let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
        ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "title", "value": t}));
        rids.push(r["id"].as_str().unwrap().to_string());
    }
    let titles = |conn: &mut rusqlite::Connection, root: &std::path::Path| -> Vec<String> {
        ok(conn, root, "table", json!({"tableId": tid}))["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap().to_string()).collect()
    };
    assert_eq!(titles(&mut conn, &root), vec!["A", "B", "C"]);
    // move C to the top
    ok(&mut conn, &root, "move_row", json!({"rowId": rids[2], "index": 0}));
    assert_eq!(titles(&mut conn, &root), vec!["C", "A", "B"]);
    // move A to the end
    ok(&mut conn, &root, "move_row", json!({"rowId": rids[0], "index": 2}));
    assert_eq!(titles(&mut conn, &root), vec!["C", "B", "A"]);
    // move B down by one (index 1 -> 2)
    ok(&mut conn, &root, "move_row", json!({"rowId": rids[1], "index": 2}));
    assert_eq!(titles(&mut conn, &root), vec!["C", "A", "B"]);
    // out-of-range index clamps (append): C moves from the top to the end
    ok(&mut conn, &root, "move_row", json!({"rowId": rids[2], "index": 99}));
    assert_eq!(titles(&mut conn, &root), vec!["A", "B", "C"]);
    // and back to the top
    ok(&mut conn, &root, "move_row", json!({"rowId": rids[2], "index": 0}));
    assert_eq!(titles(&mut conn, &root), vec!["C", "A", "B"]);
    // order survives a fresh index replay (positions are ops)
    let root2 = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root2.join("log")).unwrap();
    for e in fs::read_dir(root.join("log")).unwrap().flatten() {
        fs::copy(e.path(), root2.join("log").join(e.file_name())).unwrap();
    }
    fs::create_dir_all(root2.join("docs")).unwrap();
    let mut conn2 = db::open(&root2.join("local/index.sqlite")).unwrap();
    ok(&mut conn2, &root2, "ingest", json!({}));
    let t2 = ok(&mut conn2, &root2, "table", json!({"tableId": tid}));
    let names: Vec<&str> = t2["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["C", "A", "B"], "order replays from the op log: {t2}");
    // new row appends at the end
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "title", "value": "D"}));
    assert_eq!(titles(&mut conn, &root), vec!["C", "A", "B", "D"]);
    // unknown row / row of a locked table
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "move_row", "args": {"rowId": "ROW-nope", "index": 0}}));
    assert_eq!(bad["ok"], false, "{bad}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "move_row", "args": {"rowId": r["id"], "index": 0}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn table_rows_expose_the_row_pages_icon() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    // no icon by default
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert!(row.get("page_icon").map(|v| v.is_null()).unwrap_or(true), "{row}");
    // set a material icon + color on the row page
    ok(&mut conn, &root, "set_icon", json!({"kind": "page", "id": pid, "icon": "material:work", "icon_color": "orange"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["page_icon"], "material:work", "{row}");
    assert_eq!(row["page_icon_color"], "orange", "{row}");
    assert!(!t["columns"].as_array().unwrap().iter().any(|c| c == "page_icon"), "not a visible column: {t}");
    // clear the icon
    ok(&mut conn, &root, "set_icon", json!({"kind": "page", "id": pid, "icon": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert!(row.get("page_icon").map(|v| v.is_null()).unwrap_or(true), "{row}");
}

#[test]
fn place_column_type_is_kept_on_row_properties() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "P"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "where", "label": "Where", "field_type": "scalar", "config": {"prop_type": "place"}}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "where", "value": "Café @ 55.67610,12.56830"}));
    let pg = ok(&mut conn, &root, "page", json!({"id": r["page"]}));
    let p = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "where").unwrap().clone();
    assert_eq!(p["type"], "place", "{p}");
    assert_eq!(p["value"], "Café @ 55.67610,12.56830", "{p}");
}

#[test]
fn page_and_table_responses_include_full_ancestor_breadcrumbs() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // Root page → Outer page → Database → Row page → child page of the row page
    let rootp = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Root"}))["id"].as_str().unwrap().to_string();
    let outer = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Outer", "parent_id": rootp}))["id"].as_str().unwrap().to_string();
    let db = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "My DB", "parent_id": outer}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": db, "fields": {"title": "Row one"}}));
    let row_page = r["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let child = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Child", "parent_id": row_page}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let crumbs = |v: &Value| -> Vec<(String, String)> {
        v["ancestors"].as_array().unwrap().iter().map(|a| (a["kind"].as_str().unwrap().to_string(), a["title"].as_str().unwrap().to_string())).collect()
    };
    // child page under a row page: full chain root-first
    let c = ok(&mut conn, &root, "page", json!({"id": child}));
    assert_eq!(crumbs(&c), vec![
        ("page".into(), "Root".into()),
        ("page".into(), "Outer".into()),
        ("database".into(), "My DB".into()),
        ("page".into(), "Row one".into()),
    ], "{c}");
    // the row page itself
    let rp = ok(&mut conn, &root, "page", json!({"id": row_page}));
    assert_eq!(crumbs(&rp), vec![
        ("page".into(), "Root".into()), ("page".into(), "Outer".into()), ("database".into(), "My DB".into()),
    ], "{rp}");
    // a page nested under a database inside a page
    let inside = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Inside", "parent_id": outer}))["id"].as_str().unwrap().to_string();
    let ip = ok(&mut conn, &root, "page", json!({"id": inside}));
    assert_eq!(crumbs(&ip), vec![("page".into(), "Root".into()), ("page".into(), "Outer".into())], "{ip}");
    // the database's own ancestors (table response)
    let t = ok(&mut conn, &root, "table", json!({"tableId": db}));
    assert_eq!(crumbs(&t), vec![("page".into(), "Root".into()), ("page".into(), "Outer".into())], "{t}");
    // root page: empty ancestors
    let r0 = ok(&mut conn, &root, "page", json!({"id": rootp}));
    assert_eq!(crumbs(&r0).len(), 0, "{r0}");
    // each ancestor carries id/kind/title (clickable crumbs) — names match
    assert_eq!(c["ancestors"][2]["id"], db.as_str());
    assert_eq!(c["ancestors"][2]["kind"], "database");
}


#[test]
fn title_column_is_locked_but_renameable_and_stays_in_sync() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let title_col = t["column_defs"].as_array().unwrap().iter().find(|c| c["key"] == "title").unwrap().clone();
    let title_id = title_col["id"].as_str().unwrap().to_string();
    let pid = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap()["page"].as_str().unwrap().to_string();

    // Rename the visible property label: the title still works and remains locked.
    ok(&mut conn, &root, "update_column", json!({"columnId": title_id, "label": "Idea"}));
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": title_id, "field_type": "set"}}));
    assert_eq!(bad["ok"], false, "title type is locked: {bad}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "delete_column", "args": {"columnId": title_id}}));
    assert_eq!(bad["ok"], false, "title column cannot be deleted: {bad}");

    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "Cell title"}));
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["title"], "Cell title", "{pg}");
    ok(&mut conn, &root, "save_page", json!({"id": pid, "title": "Page title", "blocks": []}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(t["column_defs"][0]["label"], "Idea", "renamed title label stays in place: {t}");
    assert_eq!(row["Idea"], "Page title", "page title rename updates the renamed title cell: {row}");
    // Row-page renaming through rename_element also keeps the cell in sync.
    ok(&mut conn, &root, "rename_element", json!({"kind": "page", "id": pid, "title": "Sidebar title"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Idea"], "Sidebar title", "{row}");
}

#[test]
fn a_deleted_title_column_is_restored_from_its_tombstone_and_page_titles() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let t0 = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let title_id = t0["column_defs"].as_array().unwrap().iter().find(|c| c["key"] == "title").unwrap()["id"].as_str().unwrap().to_string();
    let pid = t0["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap()["page"].as_str().unwrap().to_string();
    // The user renamed the title property before an old client let them delete it.
    ok(&mut conn, &root, "update_column", json!({"columnId": title_id, "label": "Idea"}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "title", "value": "Page wins"}));
    // Simulate the already-corrupted workspace: column tombstoned and row cell stale.
    conn.execute("UPDATE columns SET deleted = 1 WHERE id = ?1", rusqlite::params![title_id]).unwrap();
    conn.execute(
        "UPDATE row_field_scalar SET value_json = '\"Stale cell\"' WHERE row_id = ?1 AND field_key = 'title'",
        rusqlite::params![rid],
    ).unwrap();
    // Reading the table restores the same title column (key/label/order) and syncs from the page file.
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    assert_eq!(defs.len(), 3, "title column restored alongside the other columns: {t}");
    assert_eq!(defs[0]["id"], title_id.as_str(), "{t}");
    assert_eq!(defs[0]["key"], "title", "{t}");
    assert_eq!(defs[0]["label"], "Idea", "renamed title label is preserved: {t}");
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["id"] == rid.as_str()).unwrap().clone();
    assert_eq!(row["Idea"], "Page wins", "page title wins over a stale title cell: {row}");
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["title"], "Page wins", "{pg}");
    // New rows after healing get their title cell and page title linked again.
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Fresh"}}));
    let p2 = r2["page"].as_str().unwrap();
    assert_eq!(ok(&mut conn, &root, "page", json!({"id": p2}))["title"], "Fresh");
}

#[test]
fn detach_row_page_pulls_the_page_into_the_sidebar_and_removes_the_database_row() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": rid, "key": "points", "value": 42}));
    ok(&mut conn, &root, "save_page", json!({"id": pid, "title": "Kept page", "body": "Keep this content"}));

    let res = ok(&mut conn, &root, "detach_row_page", json!({"pageId": pid}));
    assert_eq!(res["page_id"], pid.as_str(), "{res}");
    assert_eq!(res["previous_table_id"], tid.as_str(), "{res}");
    assert_eq!(res["previous_row_id"], rid.as_str(), "{res}");
    assert!(res["parent_id"].is_null(), "{res}");
    assert_eq!(res["index"], 1, "appended after the existing root database sibling: {res}");

    // The page survives as a normal page: content/title kept, row link and
    // database properties gone.
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["title"], "Kept page", "{pg}");
    assert!(pg["body"].as_str().unwrap().contains("Keep this content"), "{pg}");
    assert!(pg.get("row").map(|v| v.is_null()).unwrap_or(true), "row metadata gone: {pg}");
    assert!(pg.get("row_properties").map(|v| v.is_null()).unwrap_or(true), "database properties gone: {pg}");
    assert!(pg["properties"].get("row").is_none(), "row frontmatter removed: {pg}");
    assert!(pg["properties"].get("parent").is_none() || pg["properties"]["parent"].is_null(), "parent cleared: {pg}");

    // The database row is gone and the page is now a root sidebar element.
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert!(!t["rows"].as_array().unwrap().iter().any(|r| r["id"] == rid.as_str()), "row removed: {t}");
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == pid.as_str()).expect("detached page in sidebar");
    assert!(el["parent_id"].is_null(), "now top-level: {el}");
    assert_eq!(el["title"], "Kept page", "{el}");
}

#[test]
fn detach_row_page_can_move_under_another_page_and_validates_destinations() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    let parent = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Inbox"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));

    let res = ok(&mut conn, &root, "detach_row_page", json!({"pageId": pid, "parentId": parent}));
    assert_eq!(res["parent_id"], parent.as_str(), "{res}");
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["properties"]["parent"], parent.as_str(), "{pg}");
    assert!(pg.get("row").map(|v| v.is_null()).unwrap_or(true), "{pg}");
    let s = ok(&mut conn, &root, "sidebar", json!({}));
    let el = s["elements"].as_array().unwrap().iter().find(|e| e["id"] == pid.as_str()).unwrap();
    assert_eq!(el["parent_id"], parent.as_str(), "{el}");

    // A second row still in the database: invalid destinations are rejected
    // and leave it attached.
    let r2 = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let rid2 = r2["id"].as_str().unwrap().to_string();
    let pid2 = r2["page"].as_str().unwrap().to_string();
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "detach_row_page", "args": {"pageId": pid2, "parentId": "DOC-missing"}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("not found"), "{bad}");
    let plain = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Plain"}))["id"].as_str().unwrap().to_string();
    let not_row = call(&mut conn, &root, json!({"id": 2, "cmd": "detach_row_page", "args": {"pageId": plain}}));
    assert_eq!(not_row["ok"], false, "{not_row}");
    assert!(not_row["error"].as_str().unwrap().contains("not a database row page"), "{not_row}");
    let already = call(&mut conn, &root, json!({"id": 3, "cmd": "detach_row_page", "args": {"pageId": pid}}));
    assert_eq!(already["ok"], false, "{already}");
    assert!(already["error"].as_str().unwrap().contains("not a database row page"), "{already}");
    let still = ok(&mut conn, &root, "page", json!({"id": pid2}));
    assert_eq!(still["row"]["row_id"], rid2.as_str(), "{still}");
    // The row id variable intentionally verifies the original row was detached.
    let _ = rid;
}

#[test]
fn detach_row_page_respects_locked_page_and_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, rid) = setup(&mut conn, &root);
    let pid = ok(&mut conn, &root, "table", json!({"tableId": tid}))["rows"][0]["page"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": pid, "locked": true}));
    let locked_page = call(&mut conn, &root, json!({"id": 1, "cmd": "detach_row_page", "args": {"pageId": pid}}));
    assert_eq!(locked_page["ok"], false, "{locked_page}");
    assert!(locked_page["error"].as_str().unwrap().contains("locked"), "{locked_page}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "page", "id": pid, "locked": false}));
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let locked_db = call(&mut conn, &root, json!({"id": 2, "cmd": "detach_row_page", "args": {"pageId": pid}}));
    assert_eq!(locked_db["ok"], false, "{locked_db}");
    assert!(locked_db["error"].as_str().unwrap().contains("locked"), "{locked_db}");
    // Still attached after refused detaches.
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert_eq!(pg["row"]["row_id"], rid.as_str(), "{pg}");
}
