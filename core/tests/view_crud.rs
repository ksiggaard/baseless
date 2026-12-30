//! View CRUD commands: upsert_view / delete_view / set_view (ADR-0017).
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

fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], false, "{cmd} should fail: {r}");
    r["error"].as_str().unwrap().to_string()
}

/// A People table with name/age rows and a Tasks table.
fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "age", "label": "Age", "field_type": "scalar"}));
    let cols = ok(conn, root, "table", json!({"tableId": tid}))["column_defs"].as_array().unwrap().clone();
    let age_id = cols.iter().find(|c| c["key"] == "age").unwrap()["id"].as_str().unwrap().to_string();
    let _ = age_id;
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Ann", "age": 12}}));
    ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": "Bob", "age": 25}}));
    let tid2 = ok(conn, root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    // store the ids in a file via query? simpler: mark by name lookup below
    let _ = (tid, tid2);
}

fn table_id_named(conn: &mut rusqlite::Connection, root: &std::path::Path, name: &str) -> String {
    let ts = ok(conn, root, "tables", json!({}));
    ts["tables"].as_array().unwrap().iter().find(|t| t["name"] == name).unwrap()["id"].as_str().unwrap().to_string()
}

#[test]
fn upsert_view_creates_updates_and_validates() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed(&mut conn, &root);
    let tid = table_id_named(&mut conn, &root, "People");
    let filter = json!({"combinator":"and","children":[{"field":"age","op":"<","value":18}]});

    let v = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Minors", "filter": filter}));
    let vid = v["id"].as_str().unwrap().to_string();
    assert!(vid.starts_with("VIEW-"), "{vid}");
    assert_eq!(v["table_id"], tid);
    assert_eq!(v["name"], "Minors");
    assert_eq!(v["filter"], filter);
    assert!(v["visible_columns"].is_null());

    // table applies the view; rows filtered
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let names: Vec<&str> = t["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["Ann"]);

    // update name + filter + visible columns
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Adults", "filter": json!({"combinator":"and","children":[{"field":"age","op":">=","value":18}]}), "visible_columns": ["title", "age"]}));
    assert_eq!(u["id"], vid);
    assert_eq!(u["name"], "Adults");
    assert_eq!(u["visible_columns"], json!(["title", "age"]));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    let names: Vec<&str> = t["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["Bob"]);
    assert_eq!(t["columns"], json!(["Name", "Age"]));
    // visible_columns stored both as visible_columns_json and ast.select
    let q = ok(&mut conn, &root, "query", json!({"sql": format!("SELECT query_json, visible_columns_json FROM views WHERE id = '{vid}'")}));
    let qj: Value = serde_json::from_str(q["rows"][0]["query_json"].as_str().unwrap()).unwrap();
    assert_eq!(qj["ast"]["select"], json!(["title", "age"]));
    assert_eq!(q["rows"][0]["visible_columns_json"], "[\"title\",\"age\"]");

    // sort stored and returned
    let s = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Adults", "sort": [{"field":"age","direction":"desc"}]}));
    assert_eq!(s["sort"], json!([{"field":"age","direction":"desc"}]));

    // validation
    assert!(err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": ""})).contains("name"));
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "X", "filter": {"combinator":"and","children":[{"field":"age","op":"nope","value":1}]}}));
    assert!(e.contains("unknown filter op 'nope'"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "X", "sort": [{"field":"age","direction":"sideways"}]}));
    assert!(e.contains("sort direction"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "X", "filter": {"combinator":"xor","children":[]}}));
    assert!(e.contains("unknown filter combinator 'xor'"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": "TBL-nope", "name": "X"}));
    assert!(e.contains("not found"), "{e}");
    // id belonging to another table with a mismatched tableId
    let other = table_id_named(&mut conn, &root, "Tasks");
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "tableId": other, "name": "X"}));
    assert!(e.contains("belongs to table"), "{e}");
    // updating by id alone resolves table
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Adults 2"}));
    assert_eq!(u["table_id"], tid);

    // persisted in op-log: fresh replay sees the view
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let vs = ok(&mut fresh, &root, "views", json!({"tableId": tid}));
    let found = vs["views"].as_array().unwrap().iter().find(|v| v["id"] == vid).unwrap();
    assert_eq!(found["name"], "Adults 2");
    assert_eq!(found["visible_columns"], json!(["title", "age"]));
}

#[test]
fn upsert_view_null_clears_group_by_sort_and_visible_columns() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed(&mut conn, &root);
    let tid = table_id_named(&mut conn, &root, "People");
    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Grouped",
        "group_by": {"field": "age"},
        "sort": [{"field": "age", "direction": "desc"}],
        "visible_columns": ["title", "age"]
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["group_by"]["field"], "age");
    assert_eq!(v["sort"][0]["field"], "age");
    assert_eq!(v["visible_columns"], json!(["title", "age"]));

    // Absent keys keep the stored values.
    let kept = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Grouped 2"}));
    assert_eq!(kept["group_by"]["field"], "age");
    assert_eq!(kept["sort"][0]["field"], "age");
    assert_eq!(kept["visible_columns"], json!(["title", "age"]));

    // Explicit null clears grouping, sorting and visible columns.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({
        "id": vid, "group_by": null, "sort": null, "visible_columns": null
    }));
    assert!(cleared["group_by"].is_null(), "group_by cleared: {cleared}");
    assert!(cleared["sort"].is_null(), "sort cleared: {cleared}");
    assert!(cleared["visible_columns"].is_null(), "visible_columns cleared: {cleared}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid}));
    assert!(t["groups"].is_null(), "grouping no longer applied: {t}");
    assert_eq!(t["rows"].as_array().unwrap().len(), 2);

    // A fresh replay sees the cleared view too.
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let views = ok(&mut fresh, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid).unwrap();
    assert!(found["group_by"].is_null(), "{found}");
    assert!(found["sort"].is_null(), "{found}");
    assert!(found["visible_columns"].is_null(), "{found}");
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn delete_view_clears_active_and_works_with_lock_and_readonly() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed(&mut conn, &root);
    let tid = table_id_named(&mut conn, &root, "People");
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Minors", "filter": {"combinator":"and","children":[{"field":"age","op":"<","value":18}]}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["active_view_id"], vid);

    ok(&mut conn, &root, "delete_view", json!({"id": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["active_view_id"], Value::Null, "deleting the active view clears it");
    assert!(t["views"].as_array().unwrap().is_empty());
    let names: Vec<&str> = t["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap()).collect();
    assert_eq!(names.len(), 2, "all rows again");
    assert!(err(&mut conn, &root, "delete_view", json!({"id": vid})).contains("not found"));

    // locked database rejects view writes
    let vid2 = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "V2"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "V3"}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "delete_view", json!({"id": vid2}));
    assert!(e.contains("locked"), "{e}");
    let e = err(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid2}));
    assert!(e.contains("locked"), "{e}");
    ok(&mut conn, &root, "set_locked", json!({"kind": "database", "id": tid, "locked": false}));

    // readonly workspace rejects
    ok(&mut conn, &root, "set_workspace_readonly", json!({"readonly": true}));
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "V4"}));
    assert!(e.contains("read-only"), "{e}");
    ok(&mut conn, &root, "set_workspace_readonly", json!({"readonly": false}));
}

#[test]
fn filtered_out_rows_stay_real_and_searchable() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed(&mut conn, &root);
    let tid = table_id_named(&mut conn, &root, "People");
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Minors", "filter": {"combinator":"and","children":[{"field":"age","op":"<","value":18}]}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    // table with active view hides Bob
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["rows"].as_array().unwrap().len(), 1);
    // fuzzy finder / search still finds Bob (his row page)
    let s = ok(&mut conn, &root, "search", json!({"query": "Bob"}));
    let results = s["results"].as_array().unwrap();
    assert!(!results.is_empty(), "filtered-out row still found by search: {s}");
    assert!(results.iter().any(|r| r["title"].as_str().unwrap_or("").contains("Bob")), "{s}");
    // raw rows still include Bob
    let raw = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(raw["rows"].as_array().unwrap().len(), 2);
    // view renders its own filter
    let rendered = ok(&mut conn, &root, "view", json!({"viewId": vid}));
    assert_eq!(rendered["rows"].as_array().unwrap().len(), 1);
}

#[test]
fn set_view_validates_targets() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    seed(&mut conn, &root);
    let p = table_id_named(&mut conn, &root, "People");
    let t = table_id_named(&mut conn, &root, "Tasks");
    let vid = ok(&mut conn, &root, "upsert_view", json!({"tableId": t, "name": "T"}))["id"].as_str().unwrap().to_string();
    assert!(err(&mut conn, &root, "set_view", json!({"tableId": p, "viewId": vid})).contains("does not belong"));
    assert!(err(&mut conn, &root, "set_view", json!({"tableId": p, "viewId": "VIEW-nope"})).contains("not found"));
    assert!(err(&mut conn, &root, "set_view", json!({"tableId": "TBL-nope", "viewId": null})).contains("not found"));
}

#[test]
fn view_hidden_columns_and_visible_order_round_trip() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "age", "label": "Age"}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "city", "label": "City"}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "notes", "label": "Notes"}));
    ok(&mut conn, &root, "ingest", json!({}));

    // Create a view with a custom visible order and an ordered hidden list.
    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": tid, "name": "Compact",
        "visible_columns": ["age", "title"],
        "hidden_columns": ["notes", "city"]
    }));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["visible_columns"], json!(["age", "title"]));
    assert_eq!(v["hidden_columns"], json!(["notes", "city"]));

    // The views listing returns both lists.
    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["visible_columns"], json!(["age", "title"]));
    assert_eq!(found["hidden_columns"], json!(["notes", "city"]));

    // Updating only the name keeps visible/hidden columns.
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Tight"}));
    let views = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    let found = views["views"].as_array().unwrap().iter().find(|x| x["id"] == vid.as_str()).unwrap().clone();
    assert_eq!(found["name"], "Tight");
    assert_eq!(found["visible_columns"], json!(["age", "title"]));
    assert_eq!(found["hidden_columns"], json!(["notes", "city"]));

    // The active view projects rows in the visible order (title stays
    // addressable; hidden columns are omitted from the projection).
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Ann", "age": 30, "city": "Oslo", "notes": "x"}}));
    let row_id = row["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let cols: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(cols, vec!["Age", "Name"], "columns follow visible_columns order: {t}");
    let r0 = &t["rows"][0];
    assert_eq!(r0["Age"], 30);
    assert_eq!(r0["Name"], "Ann");
    assert!(r0.get("City").is_none() && r0.get("Notes").is_none(), "hidden columns are not projected: {r0}");
    assert_eq!(r0["id"], row_id.as_str());

    // The legacy `view` command must project by column labels (visible_columns
    // stores keys), not look up key names in label-keyed rows.
    let rendered = ok(&mut conn, &root, "view", json!({"viewId": vid}));
    let rcols: Vec<&str> = rendered["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(rcols, vec!["Age", "Name"], "view projects visible columns as labels: {rendered}");
    let rr = &rendered["rows"][0];
    assert_eq!(rr["Age"], 30, "{rendered}");
    assert_eq!(rr["Name"], "Ann", "{rendered}");
    assert!(rr.get("City").is_none() && rr.get("Notes").is_none(), "{rendered}");

    // hidden_columns must be an array of strings.
    let bad = call(&mut conn, &root, json!({"cmd": "upsert_view", "args": {"id": vid, "hidden_columns": "nope"}}));
    assert!(!bad["ok"].as_bool().unwrap_or(false), "{bad}");
    // null clears the hidden list.
    let cleared = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "visible_columns": ["title", "age"], "hidden_columns": null}));
    assert_eq!(cleared["hidden_columns"], json!([]));
    assert_eq!(cleared["visible_columns"], json!(["title", "age"]));
}

#[test]
fn duplicate_column_copies_values_in_one_segment() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "age", "label": "Age", "field_type": "scalar"}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "tags", "label": "Tags", "field_type": "set", "config": {"prop_type": "multi_select", "options": [{"name": "a"}, {"name": "b"}]}}));
    for i in 0..25 {
        ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": format!("Row {i}"), "age": i, "tags": if i % 2 == 0 { json!(["a", "b"]) } else { json!(["b"]) }}}));
    }
    let defs = ok(&mut conn, &root, "table", json!({"tableId": tid}))["column_defs"].as_array().unwrap().clone();
    let age_id = defs.iter().find(|d| d["key"] == "age").unwrap()["id"].as_str().unwrap().to_string();
    let tags_id = defs.iter().find(|d| d["key"] == "tags").unwrap()["id"].as_str().unwrap().to_string();
    let log_count = || fs::read_dir(root.join("log")).unwrap().filter_map(|e| e.ok()).filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("ndjson")).count();

    let before = log_count();
    let dup = ok(&mut conn, &root, "duplicate_column", json!({"columnId": age_id}));
    assert_eq!(dup["key"], "age_copy");
    let after_age = log_count();
    // One segment for the new column upsert + one batched segment for all copied cells.
    assert_eq!(after_age - before, 2, "duplicate_column should batch cell copies into one segment (log files: {} -> {})", before, after_age);

    let dup_tags = ok(&mut conn, &root, "duplicate_column", json!({"columnId": tags_id}));
    assert_eq!(dup_tags["key"], "tags_copy");

    // Values are copied to the duplicate columns.
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let rows = t["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 25);
    let by_title = |title: &str| rows.iter().find(|r| r["Name"] == title).cloned().unwrap();
    assert_eq!(by_title("Row 4")["Age copy"], 4);
    assert_eq!(by_title("Row 5")["Age copy"], 5);
    assert_eq!(by_title("Row 4")["Tags copy"], json!(["a", "b"]));
    assert_eq!(by_title("Row 5")["Tags copy"], json!(["b"]));

    // with_data: false duplicates the property structure only (no values copied).
    let dup_struct = ok(&mut conn, &root, "duplicate_column", json!({"columnId": age_id, "with_data": false}));
    assert_eq!(dup_struct["key"], "age_copy_2");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let rows2 = t["rows"].as_array().unwrap();
    let r4 = rows2.iter().find(|r| r["Name"] == "Row 4").unwrap().clone();
    assert_eq!(r4["Age copy"], 4);
    assert!(r4["Age copy 2"].is_null(), "structure-only duplicate must have no values: {r4}");
    assert_eq!(dup_struct["with_data"], false);
    assert_eq!(dup["with_data"], true);

    // A duplicate can be deleted without touching the original.
    let dup_id = dup_tags["columnId"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "delete_column", json!({"columnId": dup_id}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let keys: Vec<&str> = t["column_defs"].as_array().unwrap().iter().map(|d| d["key"].as_str().unwrap()).collect();
    assert!(keys.contains(&"tags") && !keys.contains(&"tags_copy"), "{keys:?}");
    assert!(keys.contains(&"age") && keys.contains(&"age_copy"), "{keys:?}");
}
