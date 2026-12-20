//! Database row limit and table paging (Load more): limit/offset, total/loaded/has_more,
//! grouped paging with group_counts (ADR-0017 §8).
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

/// People table: 130 rows, name "P-001".., age = index, city alternating Aarhus/Copenhagen.
fn seed(conn: &mut rusqlite::Connection, root: &std::path::Path) -> String {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "People"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "age", "label": "Age", "field_type": "scalar"}));
    ok(conn, root, "add_column", json!({"tableId": tid, "key": "city", "label": "City", "field_type": "scalar"}));
    for i in 0..130 {
        let city = if i % 2 == 0 { "Aarhus" } else { "Copenhagen" };
        let r = ok(conn, root, "add_row", json!({"tableId": tid, "fields": {"title": format!("P-{i:03}"), "age": i, "city": city}}));
        assert!(r["id"].is_string(), "{r}");
    }
    tid
}

fn names(t: &Value) -> Vec<String> {
    t["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap().to_string()).collect()
}

#[test]
fn row_limit_setting_round_trip_and_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["row_limit"], Value::Null);
    assert_eq!(t["row_limit"], Value::Null);

    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 50}));
    assert_eq!(r["row_limit"], 50);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["row_limit"], 50);
    assert_eq!(t["row_limit"], 50);
    // custom
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 7}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["row_limit"], 7);
    // unlimited (null clears)
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": null}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["row_limit"], Value::Null);
    // invalid
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 0}));
    assert!(e.contains("row_limit"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": -5}));
    assert!(e.contains("row_limit"), "{e}");
    // persists across replay
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 200}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["row_limit"], 200);
    // page/table kinds share set_view_options; page gets no row_limit field
    let pid = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "P"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_view_options", json!({"kind": "page", "id": pid, "density": "compact"}));
    let p = ok(&mut conn, &root, "page", json!({"id": pid}));
    assert!(p["view"].get("row_limit").is_none(), "{p}");
}

#[test]
fn table_paging_limit_offset_total_loaded_has_more() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    // default: no limit → all rows, has_more false
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t["total"], 130);
    assert_eq!(t["loaded"], 130);
    assert_eq!(t["has_more"], false);
    assert_eq!(names(&t).len(), 130);
    // page 1 of 50
    let p1 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "limit": 50}));
    assert_eq!(p1["total"], 130);
    assert_eq!(p1["loaded"], 50);
    assert_eq!(p1["has_more"], true);
    assert_eq!(names(&p1)[0], "P-000");
    assert_eq!(names(&p1)[49], "P-049");
    // page 2
    let p2 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "limit": 50, "offset": 50}));
    assert_eq!(p2["loaded"], 50);
    assert_eq!(p2["has_more"], true);
    assert_eq!(names(&p2)[0], "P-050");
    assert_eq!(names(&p2)[49], "P-099");
    // page 3
    let p3 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "limit": 50, "offset": 100}));
    assert_eq!(p3["loaded"], 30);
    assert_eq!(p3["has_more"], false);
    assert_eq!(names(&p3)[29], "P-129");
    // offset past end: empty page, has_more false
    let p4 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "limit": 50, "offset": 500}));
    assert_eq!(p4["loaded"], 0);
    assert_eq!(p4["has_more"], false);
    // database row_limit is the default limit when raw is false
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "row_limit": 50}));
    let d = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(d["loaded"], 50);
    assert_eq!(d["total"], 130);
    assert_eq!(d["has_more"], true);
    assert_eq!(d["row_limit"], 50);
    // but raw:true without limit ignores row_limit
    let r = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(r["loaded"], 130);
    assert_eq!(r["has_more"], false);
    // limit arg overrides the database setting
    let l = ok(&mut conn, &root, "table", json!({"tableId": tid, "limit": 10}));
    assert_eq!(l["loaded"], 10);
    assert_eq!(l["has_more"], true);
    // limit 0 / negative rejected
    assert!(err(&mut conn, &root, "table", json!({"tableId": tid, "limit": 0})).contains("limit"));
    assert!(err(&mut conn, &root, "table", json!({"tableId": tid, "offset": -1})).contains("offset"));
}

#[test]
fn paging_happens_after_filter_sort_and_group_with_counts() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);

    // filter (age < 20 → 20 rows) then page of 8
    let filter = json!({"combinator":"and","children":[{"field":"age","op":"<","value":20}]});
    let p1 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "filter": filter, "limit": 8}));
    assert_eq!(p1["total"], 20, "total is the filtered count");
    assert_eq!(p1["loaded"], 8);
    assert_eq!(p1["has_more"], true);
    assert_eq!(names(&p1)[0], "P-000");
    let p3 = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true, "filter": filter, "limit": 8, "offset": 16}));
    assert_eq!(p3["loaded"], 4);
    assert_eq!(p3["has_more"], false);
    assert_eq!(names(&p3)[3], "P-019");

    // saved view: group by city + sort age desc, page 10 rows total
    let v = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "ByCity", "group_by": {"field": "city"}, "sort": [{"field": "age", "direction": "desc"}]}));
    let vid = v["id"].as_str().unwrap().to_string();
    let g = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid, "limit": 10}));
    assert_eq!(g["total"], 130);
    assert_eq!(g["loaded"], 10);
    assert_eq!(g["has_more"], true);
    let groups = g["groups"].as_array().unwrap();
    // groups are ordered by key (aarhus, copenhagen); only 10 rows total across them
    let page_rows: usize = groups.iter().map(|x| x["rows"].as_array().unwrap().len()).sum();
    assert_eq!(page_rows, 10);
    // group_counts covers every group with its full row count (Aarhus 65, Copenhagen 65)
    let counts = g["group_counts"].as_array().unwrap();
    assert_eq!(counts.len(), 2, "{g}");
    assert_eq!(counts[0]["label"], "Aarhus");
    assert_eq!(counts[0]["total_rows"], 65);
    assert_eq!(counts[1]["label"], "Copenhagen");
    assert_eq!(counts[1]["total_rows"], 65);
    // within each group, sort desc is applied; Aarhus rows are the even ages, so 128,126,...
    assert_eq!(groups[0]["rows"][0]["Name"], "P-128");
    assert_eq!(groups[0]["rows"][0]["Age"], 128);
    assert_eq!(groups[0]["rows"][1]["Name"], "P-126");
    // each group in the page carries total_rows too
    assert_eq!(groups[0]["total_rows"], 65);
    // second page appends (offset 10): 65 Aarhus rows means page 2 still in Aarhus (rows 10..19 → 109..91)
    let g2 = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid, "limit": 10, "offset": 10}));
    let gs2 = g2["groups"].as_array().unwrap();
    assert_eq!(gs2.len(), 1);
    assert_eq!(gs2[0]["label"], "Aarhus");
    assert_eq!(gs2[0]["rows"][0]["Name"], "P-108");

    // hidden groups: group_counts still lists them; visible page excludes hidden groups
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "ByCity", "hidden_groups": ["copenhagen"]}));
    let g3 = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": vid, "limit": 200}));
    let gs3 = g3["groups"].as_array().unwrap();
    assert_eq!(gs3.len(), 1);
    assert_eq!(gs3[0]["label"], "Aarhus");
    assert_eq!(g3["group_counts"].as_array().unwrap().len(), 2);
}

#[test]
fn group_by_relation_array_titles() {
    // A relation column's projected value is an array of titles; grouping by
    // its key must put the row under each title (not "No value").
    let defs = vec![("client".to_string(), "Client".to_string())];
    let rows = vec![
        json!({"id": "r1", "Name": "A", "Client": ["Acme Industries"]}),
        json!({"id": "r2", "Name": "B", "Client": ["Umbrella Corp"]}),
        json!({"id": "r3", "Name": "C", "Client": []}),
        json!({"id": "r4", "Name": "D", "Client": Value::Null}),
    ];
    let groups = baseless_core::filters::group_rows(&rows, &json!({"field": "client"}), &defs);
    let summary: Vec<(String, Vec<String>)> = groups
        .iter()
        .map(|g| (g["label"].as_str().unwrap().to_string(), g["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap().to_string()).collect()))
        .collect();
    assert_eq!(summary, vec![
        ("Acme Industries".to_string(), vec!["A".to_string()]),
        ("Umbrella Corp".to_string(), vec!["B".to_string()]),
        ("No value".to_string(), vec!["C".to_string(), "D".to_string()]),
    ]);
}

#[test]
fn view_icon_round_trip_and_clear() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    let v = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Minors", "icon": "material:child_care"}));
    let vid = v["id"].as_str().unwrap().to_string();
    assert_eq!(v["icon"], "material:child_care");
    let vs = ok(&mut conn, &root, "views", json!({"tableId": tid}));
    assert_eq!(vs["views"][0]["icon"], "material:child_care");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t["views"][0]["icon"], "material:child_care");
    // update keeps the icon when absent; emoji allowed; null clears
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "Minors 2"}));
    assert_eq!(u["icon"], "material:child_care");
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "icon": "🧒"}));
    assert_eq!(u["icon"], "🧒");
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "icon": null}));
    assert_eq!(u["icon"], Value::Null);
    // fresh replay
    ok(&mut conn, &root, "upsert_view", json!({"id": vid, "icon": "material:group"}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let vs = ok(&mut fresh, &root, "views", json!({"tableId": tid}));
    assert_eq!(vs["views"][0]["icon"], "material:group");
    // invalid icon (non-string, non-null) rejected
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "icon": 42}));
    assert!(e.contains("icon"), "{e}");
}

#[test]
fn view_tabs_settings_round_trip_and_validation() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "DB"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view"]["view_tabs_position"], "left");
    assert_eq!(t["view"]["view_tabs_visibility"], "visible");
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "view_tabs_position": "top", "view_tabs_visibility": "auto"}));
    assert_eq!(r["view_tabs_position"], "top");
    assert_eq!(r["view_tabs_visibility"], "auto");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view_tabs_position"], "top");
    assert_eq!(t["view_tabs_visibility"], "auto");
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "view_tabs_visibility": "hidden"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["view_tabs_visibility"], "hidden");
    assert_eq!(t["view_tabs_position"], "top", "position kept when only visibility changes");
    // validation
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "view_tabs_position": "right"}));
    assert!(e.contains("view_tabs_position"), "{e}");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "view_tabs_visibility": "sometimes"}));
    assert!(e.contains("view_tabs_visibility"), "{e}");
    // persists across replay
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["view_tabs_position"], "top");
    assert_eq!(t2["view_tabs_visibility"], "hidden");
}

#[test]
fn group_by_with_explicit_null_date_number_still_groups_by_value() {
    // The UI's normalizeGroupBy writes `{field, date: null, number: null}`;
    // null date must not trigger date-bucket mode (which turned every row
    // into "No value").
    let defs = vec![("category".to_string(), "Category".to_string())];
    let rows = vec![
        json!({"Name": "A", "Category": "Cloud"}),
        json!({"Name": "B", "Category": "Cloud"}),
        json!({"Name": "C", "Category": "Language"}),
    ];
    let groups = baseless_core::filters::group_rows(&rows, &json!({"field": "category", "date": null, "number": null}), &defs);
    let labels: Vec<(String, usize)> = groups.iter().map(|g| (g["label"].as_str().unwrap().to_string(), g["rows"].as_array().unwrap().len())).collect();
    assert_eq!(labels, vec![("Cloud".to_string(), 2), ("Language".to_string(), 1)]);
}

#[test]
fn view_order_hide_all_rows_and_default_first_tab() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    // two views, named so alphabetical order is A then B
    let va = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Alpha"}))["id"].as_str().unwrap().to_string();
    let vb = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Beta"}))["id"].as_str().unwrap().to_string();
    let names = |vs: &Value| -> Vec<String> { vs["views"].as_array().unwrap().iter().map(|v| v["name"].as_str().unwrap().to_string()).collect() };
    // default: active_view_id resolves to the first tab — All rows is first, so null
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["active_view_id"], Value::Null, "first tab is All rows by default");
    assert_eq!(t["hide_all_rows"], false);
    assert_eq!(names(&t), vec!["Alpha", "Beta"]);
    // hide All rows: default becomes the first view tab
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "hide_all_rows": true}));
    assert_eq!(r["hide_all_rows"], true);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["hide_all_rows"], true);
    assert_eq!(t["active_view_id"], va, "first tab is now Alpha");
    // reorder: Beta first → Beta is default
    let r = ok(&mut conn, &root, "reorder_views", json!({"tableId": tid, "ids": [vb, va]}));
    assert_eq!(r["ids"], json!([vb, va]));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(names(&t), vec!["Beta", "Alpha"]);
    assert_eq!(t["active_view_id"], vb);
    // explicit choice sticks (even Beta later moved second)
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": va}));
    ok(&mut conn, &root, "reorder_views", json!({"tableId": tid, "ids": [vb, va]}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["active_view_id"], va);
    // explicit All rows is stored as such, not "unset"
    let r = ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": null}));
    assert_eq!(r["active_view_id"], Value::Null);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["active_view_id"], Value::Null, "explicit All rows, not the first tab");
    // hide_all_rows ignored (no effect) when no views exist: fresh table
    let tid2 = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Empty"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid2, "hide_all_rows": true}));
    let t2 = ok(&mut conn, &root, "table", json!({"tableId": tid2}));
    assert_eq!(t2["active_view_id"], Value::Null);
    // fresh replay keeps order + hide_all_rows
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t3 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(names(&t3), vec!["Beta", "Alpha"]);
    assert_eq!(t3["hide_all_rows"], true);
    // validation
    let e = err(&mut conn, &root, "reorder_views", json!({"tableId": tid, "ids": "nope"}));
    assert!(e.contains("ids"), "{e}");
    // reordering with unknown ids ignores them (keeps known ones in given order)
    let r = ok(&mut conn, &root, "reorder_views", json!({"tableId": tid, "ids": [va, "VIEW-nope", vb]}));
    assert_eq!(r["ids"], json!([va, vb]));
}

#[test]
fn view_row_counts_and_show_view_counts_setting() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root); // 130 rows, age 0..129, city alternates
    let filter_young = json!({"combinator":"and","children":[{"field":"age","op":"<","value":20}]}); // 20 rows
    let filter_aarhus = json!({"combinator":"and","children":[{"field":"city","op":"=","value":"Aarhus"}]}); // 65 rows
    let v1 = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Young", "filter": filter_young}))["id"].as_str().unwrap().to_string();
    let v2 = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Aarhus", "filter": filter_aarhus, "group_by": {"field": "city"}}))["id"].as_str().unwrap().to_string();
    let v3 = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "All"}))["id"].as_str().unwrap().to_string();
    // default: show_view_counts true
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t["show_view_counts"], true);
    assert_eq!(t["all_rows_count"], 130);
    let counts = |t: &Value| -> Vec<(String, i64)> {
        t["views"].as_array().unwrap().iter().map(|v| (v["name"].as_str().unwrap().to_string(), v["count"].as_i64().unwrap_or(-1))).collect()
    };
    assert_eq!(counts(&t), vec![
        ("Aarhus".to_string(), 65),
        ("All".to_string(), 130),
        ("Young".to_string(), 20),
    ]);
    // counts independent of the active view / paging: default view is All rows (first tab)
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": v1}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "limit": 5}));
    assert_eq!(t["loaded"], 5);
    assert_eq!(t["total"], 20, "active view filter applied");
    assert_eq!(counts(&t), vec![
        ("Aarhus".to_string(), 65),
        ("All".to_string(), 130),
        ("Young".to_string(), 20),
    ]);
    let _ = (v2, v3);
    // setting can be turned off
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "show_view_counts": false}));
    assert_eq!(r["show_view_counts"], false);
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
    assert_eq!(t["show_view_counts"], false);
    // fresh replay
    ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "show_view_counts": true}));
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["show_view_counts"], true);
    assert_eq!(counts(&t2), vec![
        ("Aarhus".to_string(), 65),
        ("All".to_string(), 130),
        ("Young".to_string(), 20),
    ]);
}

#[test]
fn view_layout_table_list_and_all_rows_layout() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    // default layout: table
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "table");
    // create a list view
    let v = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Titles", "layout": "list"}));
    assert_eq!(v["layout"], "list");
    let vid = v["id"].as_str().unwrap().to_string();
    // table applies the view's layout when the view is active
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "list");
    assert_eq!(t["views"][0]["layout"], "list");
    // explicit viewId uses that view's layout
    let va = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Grid"}))["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": va}));
    assert_eq!(t["layout"], "table");
    // update layout of existing view
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": va, "layout": "list"}));
    assert_eq!(u["layout"], "list");
    let u = ok(&mut conn, &root, "upsert_view", json!({"id": va, "name": "Grid 2"}));
    assert_eq!(u["layout"], "list", "layout kept when absent");
    // invalid layout rejected
    let e = err(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "Bad", "layout": "calendar"}));
    assert!(e.contains("layout"), "{e}");
    // All rows layout: database table layout
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": null}));
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "layout": "list"}));
    assert_eq!(r["layout"], "list");
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["layout"], "list");
    assert_eq!(t["view"]["layout"], "list");
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "layout": "gallery"}));
    assert!(e.contains("layout"), "{e}");
    // fresh replay
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["layout"], "list");
    assert_eq!(t2["views"].as_array().unwrap().iter().find(|x| x["id"] == vid).unwrap()["layout"], "list");
}

#[test]
fn view_list_items_round_trip_validation_and_default() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = seed(&mut conn, &root);
    // default: no list_items (renderer defaults to title only)
    let v = ok(&mut conn, &root, "upsert_view", json!({"tableId": tid, "name": "List", "layout": "list"}));
    assert_eq!(v["list_items"], Value::Null);
    let vid = v["id"].as_str().unwrap().to_string();
    let items = json!([
        {"kind": "column", "key": "title"},
        {"kind": "column", "key": "age"},
        {"kind": "spacer", "width": 16},
        {"kind": "flex"},
        {"kind": "separator"},
        {"kind": "column", "key": "city", "hidden": true}
    ]);
    let v = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "List", "list_items": items}));
    assert_eq!(v["list_items"], items);
    // exposed on table.views and applied for the active view
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": vid}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["views"][0]["list_items"], items);
    assert_eq!(t["list_items"], items);
    // update keeps list_items when absent
    let v = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "name": "List 2"}));
    assert_eq!(v["list_items"], items);
    // validation
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "list_items": [{"kind": "bogus"}]}));
    assert!(e.contains("list"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "list_items": [{"kind": "column"}]}));
    assert!(e.contains("key"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "list_items": [{"kind": "spacer", "width": 0}]}));
    assert!(e.contains("width"), "{e}");
    let e = err(&mut conn, &root, "upsert_view", json!({"id": vid, "list_items": "nope"}));
    assert!(e.contains("list_items"), "{e}");
    // clear with null
    let v = ok(&mut conn, &root, "upsert_view", json!({"id": vid, "list_items": null}));
    assert_eq!(v["list_items"], Value::Null);
    // All rows list_items on the database via set_view_options
    ok(&mut conn, &root, "set_view", json!({"tableId": tid, "viewId": null}));
    let r = ok(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "list_items": [{"kind": "column", "key": "title"}, {"kind": "separator"}, {"kind": "column", "key": "age"}]}));
    assert_eq!(r["list_items"], json!([{"kind": "column", "key": "title"}, {"kind": "separator"}, {"kind": "column", "key": "age"}]));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    assert_eq!(t["list_items"], json!([{"kind": "column", "key": "title"}, {"kind": "separator"}, {"kind": "column", "key": "age"}]));
    let e = err(&mut conn, &root, "set_view_options", json!({"kind": "database", "id": tid, "list_items": [{"kind": "column"}]}));
    assert!(e.contains("key"), "{e}");
    // fresh replay
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId": tid}));
    assert_eq!(t2["list_items"], json!([{"kind": "column", "key": "title"}, {"kind": "separator"}, {"kind": "column", "key": "age"}]));
}
