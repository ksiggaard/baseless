//! View group-by (sub-tables per distinct/bucketed value) and multi-sort (ADR-0017).
use baseless_core::db;
use baseless_core::filters::{group_rows, sort_rows_multi, validate_group_by};
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;

fn defs() -> Vec<(String, String)> {
    vec![
        ("title".into(), "Name".into()),
        ("age".into(), "Age".into()),
        ("city".into(), "City".into()),
        ("birth".into(), "Birth".into()),
        ("status".into(), "Status".into()),
    ]
}

fn row(id: &str, title: &str, age: Value, city: Value, birth: Value, status: Value) -> Value {
    json!({"id": id, "title": title, "age": age, "city": city, "birth": birth, "status": status})
}

fn sample() -> Vec<Value> {
    vec![
        row("r1", "Alice", json!(17), json!("Aarhus"), json!("1995-03-04"), json!("Open")),
        row("r2", "Bob", json!(25), json!("Copenhagen"), json!("2001-11-20"), json!("Done")),
        row("r3", "Cid", json!(12), Value::Null, json!("1999-07-01"), json!("Open")),
        row("r4", "Dee", json!(85), json!("Aarhus"), Value::Null, Value::Null),
        row("r5", "Eve", json!(25), json!("Odense"), json!("1989-12-31"), json!("Done")),
    ]
}

fn group_summary(groups: &[Value]) -> Vec<(String, Vec<String>)> {
    groups
        .iter()
        .map(|g| {
            (
                g["label"].as_str().unwrap_or("").to_string(),
                g["rows"].as_array().unwrap().iter().map(|r| r["title"].as_str().unwrap().to_string()).collect(),
            )
        })
        .collect()
}

#[test]
fn distinct_grouping_puts_missing_values_last() {
    let groups = group_rows(&sample(), &json!({"field": "city"}), &defs());
    assert_eq!(
        group_summary(&groups),
        vec![
            ("Aarhus".to_string(), vec!["Alice".to_string(), "Dee".to_string()]),
            ("Copenhagen".to_string(), vec!["Bob".to_string()]),
            ("Odense".to_string(), vec!["Eve".to_string()]),
            ("No value".to_string(), vec!["Cid".to_string()]),
        ]
    );
    // group keys are stable: the value for text, "": null for no-value group
    assert_eq!(groups[0]["key"], "aarhus", "group key is the lowercase compare key");
    assert_eq!(groups[3]["key"], Value::Null);
}

#[test]
fn date_buckets_hour_day_month_year_decade_century() {
    let rows = vec![
        row("a", "A", json!(1), json!("x"), json!("2026-12-20T14:35:00Z"), json!("s")),
        row("b", "B", json!(2), json!("x"), json!("2026-12-20T15:05:00Z"), json!("s")),
        row("c", "C", json!(3), json!("x"), json!("1995-03-04"), json!("s")),
        row("d", "D", json!(4), json!("x"), json!("2001-11-20"), json!("s")),
        row("e", "E", json!(5), json!("x"), Value::Null, json!("s")),
    ];
    let labels = |by: Value| -> Vec<String> { group_rows(&rows, &by, &defs()).iter().map(|g| g["label"].as_str().unwrap().to_string()).collect() };
    assert_eq!(labels(json!({"field": "birth", "date": "hour"})), vec!["1995-03-04 00:00", "2001-11-20 00:00", "2026-12-20 14:00", "2026-12-20 15:00", "No value"]);
    assert_eq!(labels(json!({"field": "birth", "date": "day"})), vec!["1995-03-04", "2001-11-20", "2026-12-20", "No value"]);
    assert_eq!(labels(json!({"field": "birth", "date": "month"})), vec!["1995-03", "2001-11", "2026-12", "No value"]);
    assert_eq!(labels(json!({"field": "birth", "date": "year"})), vec!["1995", "2001", "2026", "No value"]);
    assert_eq!(labels(json!({"field": "birth", "date": "decade"})), vec!["1990s", "2000s", "2020s", "No value"]);
    assert_eq!(labels(json!({"field": "birth", "date": "century"})), vec!["1900s", "2000s", "No value"]);
    // default bucket is day
    assert_eq!(group_rows(&rows, &json!({"field": "birth"}), &defs()).len(), 4);
}

#[test]
fn number_grouping_distinct_by_default_and_range_intervals() {
    let distinct = group_rows(&sample(), &json!({"field": "age", "number": {"mode": "distinct"}}), &defs());
    assert_eq!(
        group_summary(&distinct),
        vec![
            ("12".to_string(), vec!["Cid".to_string()]),
            ("17".to_string(), vec!["Alice".to_string()]),
            ("25".to_string(), vec!["Bob".to_string(), "Eve".to_string()]),
            ("85".to_string(), vec!["Dee".to_string()]),
        ]
    );
    let range = group_rows(&sample(), &json!({"field": "age", "number": {"mode": "range", "interval": 10}}), &defs());
    assert_eq!(
        group_summary(&range),
        vec![
            ("10–20".to_string(), vec!["Alice".to_string(), "Cid".to_string()]),
            ("20–30".to_string(), vec!["Bob".to_string(), "Eve".to_string()]),
            ("80–90".to_string(), vec!["Dee".to_string()]),
        ]
    );
}

#[test]
fn sort_applies_within_groups_and_supports_multi_column() {
    let groups = group_rows(&sample(), &json!({"field": "city"}), &defs());
    // sort is applied to rows BEFORE grouping by the caller using sort_rows_multi;
    // verify sort_rows_multi separately: age desc then title asc.
    let mut rows = sample();
    sort_rows_multi(&mut rows, &json!([{"field": "age", "direction": "desc"}, {"field": "title", "direction": "asc"}]), &defs());
    let names: Vec<&str> = rows.iter().map(|r| r["title"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["Dee", "Bob", "Eve", "Alice", "Cid"]);
    // server `table` with a grouped view applies sort within groups
    let root = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = {
        let r = handle_request(&mut conn, &root, &json!({"id": 1, "cmd": "create", "args": {"kind": "database", "title": "People"}}));
        assert_eq!(r["ok"], true, "{r}");
        r["result"]["id"].as_str().unwrap().to_string()
    };
    handle_request(&mut conn, &root, &json!({"id": 2, "cmd": "ingest"}));
    for (k, label, t) in [("age", "Age", "number"), ("city", "City", "text")] {
        let r = handle_request(&mut conn, &root, &json!({"id": 3, "cmd": "add_column", "args": {"tableId": tid, "key": k, "label": k, "field_type": "scalar", "config": {"prop_type": t}}}));
        assert_eq!(r["ok"], true, "{r}");
    }
    for (t, a, c) in [("Alice", 17, "Aarhus"), ("Bob", 25, "Copenhagen"), ("Cid", 12, "Aarhus"), ("Dee", 40, "Aarhus")] {
        let r = handle_request(&mut conn, &root, &json!({"id": 4, "cmd": "add_row", "args": {"tableId": tid, "fields": {"title": t, "age": a, "city": c}}}));
        assert_eq!(r["ok"], true, "{r}");
    }
    let v = handle_request(&mut conn, &root, &json!({"id": 5, "cmd": "upsert_view", "args": {"tableId": tid, "name": "ByCity", "group_by": {"field": "city"}, "sort": [{"field": "age", "direction": "desc"}]}}));
    assert_eq!(v["ok"], true, "{v}");
    let vid = v["result"]["id"].as_str().unwrap().to_string();
    let t = handle_request(&mut conn, &root, &json!({"id": 6, "cmd": "table", "args": {"tableId": tid, "viewId": vid}}));
    assert_eq!(t["ok"], true, "{t}");
    let groups = t["result"]["groups"].as_array().unwrap();
    assert_eq!(groups.len(), 2);
    assert_eq!(groups[0]["label"], "Aarhus");
    let aarhus: Vec<&str> = groups[0]["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap()).collect();
    assert_eq!(aarhus, vec!["Dee", "Alice", "Cid"], "age desc within group");
    assert_eq!(groups[1]["label"], "Copenhagen");
    // views list exposes group_by
    let vs = handle_request(&mut conn, &root, &json!({"id": 7, "cmd": "views", "args": {"tableId": tid}}));
    assert_eq!(vs["result"]["views"][0]["group_by"]["field"], "city");
    // validation
    assert!(validate_group_by(&json!({"field": "city"})).is_ok());
    assert_eq!(validate_group_by(&json!({"field": ""})).unwrap_err(), "group_by requires field");
    assert_eq!(validate_group_by(&json!({"field": "age", "number": {"mode": "range"}})).unwrap_err(), "group_by.number.interval must be a positive number");
    assert_eq!(validate_group_by(&json!({"field": "age", "number": {"mode": "range", "interval": 0}})).unwrap_err(), "group_by.number.interval must be a positive number");
    assert_eq!(validate_group_by(&json!({"field": "birth", "date": "eon"})).unwrap_err(), "unknown group_by date bucket 'eon'");
    let bad = handle_request(&mut conn, &root, &json!({"id": 8, "cmd": "upsert_view", "args": {"tableId": tid, "name": "Bad", "group_by": {"field": "age", "number": {"mode": "range"}}}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("interval"), "{bad}");
    // cleanup dir
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn group_display_fields_hidden_order_and_ungrouped() {
    let root = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let call = |conn: &mut rusqlite::Connection, req: Value| handle_request(conn, &root, &req);
    let tid = call(&mut conn, json!({"id": 1, "cmd": "create", "args": {"kind": "database", "title": "People"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, json!({"id": 2, "cmd": "ingest"}));
    let r = call(&mut conn, json!({"id": 3, "cmd": "add_column", "args": {"tableId": tid, "key": "city", "label": "City", "field_type": "scalar", "config": {"prop_type": "text"}}}));
    assert_eq!(r["ok"], true, "{r}");
    for (t, c) in [("Alice", json!("Aarhus")), ("Bob", json!("Copenhagen")), ("Cid", json!("Odense"))] {
        let r = call(&mut conn, json!({"id": 4, "cmd": "add_row", "args": {"tableId": tid, "fields": {"title": t, "city": c}}}));
        assert_eq!(r["ok"], true, "{r}");
    }
    // Dee has no city (ungrouped / No value): add then clear the cell.
    let r = call(&mut conn, json!({"id": 41, "cmd": "add_row", "args": {"tableId": tid, "fields": {"title": "Dee"}}}));
    assert_eq!(r["ok"], true, "{r}");
    let v = call(&mut conn, json!({"id": 5, "cmd": "upsert_view", "args": {
        "tableId": tid, "name": "ByCity", "group_by": {"field": "city"},
        "hidden_groups": ["copenhagen"], "hide_ungrouped": true, "group_order": ["copenhagen", "aarhus"]
    }}));
    assert_eq!(v["ok"], true, "{v}");
    let res = &v["result"];
    assert_eq!(res["hidden_groups"], json!(["copenhagen"]));
    assert_eq!(res["hide_ungrouped"], true);
    assert_eq!(res["group_order"], json!(["copenhagen", "aarhus"]));
    let vid = res["id"].as_str().unwrap().to_string();

    let t = call(&mut conn, json!({"id": 6, "cmd": "table", "args": {"tableId": tid, "viewId": vid}}));
    assert_eq!(t["ok"], true, "{t}");
    // `groups` carries the visible groups (in group_order first, then defaults);
    // `group_counts` lists every group incl. hidden ones with full counts.
    let groups = t["result"]["groups"].as_array().unwrap();
    let labels: Vec<String> = groups.iter().map(|g| g["label"].as_str().unwrap().to_string()).collect();
    assert_eq!(labels, vec!["Aarhus".to_string(), "Odense".to_string()], "hidden groups excluded, group_order first");
    let counts: Vec<(String, bool)> = t["result"]["group_counts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|g| (g["label"].as_str().unwrap().to_string(), g["hidden"].as_bool().unwrap_or(false)))
        .collect();
    assert_eq!(counts, vec![
        ("Copenhagen".to_string(), true),
        ("Aarhus".to_string(), false),
        ("Odense".to_string(), false),
        ("No value".to_string(), true),
    ], "group_order first, then defaults; hidden flags reflect hidden_groups/hide_ungrouped");
    // raw still includes every row
    let raw = call(&mut conn, json!({"id": 7, "cmd": "table", "args": {"tableId": tid, "raw": true}}));
    assert_eq!(raw["result"]["rows"].as_array().unwrap().len(), 4);
    // views list exposes the fields
    let vs = call(&mut conn, json!({"id": 8, "cmd": "views", "args": {"tableId": tid}}));
    assert_eq!(vs["result"]["views"][0]["hidden_groups"], json!(["copenhagen"]));
    assert_eq!(vs["result"]["views"][0]["hide_ungrouped"], true);
    assert_eq!(vs["result"]["views"][0]["group_order"], json!(["copenhagen", "aarhus"]));
    // validation: non-string entries rejected
    let bad = call(&mut conn, json!({"id": 9, "cmd": "upsert_view", "args": {"tableId": tid, "name": "Bad", "hidden_groups": [1]}}));
    assert_eq!(bad["ok"], false, "{bad}");
    // clearing with null / empty
    let cleared = call(&mut conn, json!({"id": 10, "cmd": "upsert_view", "args": {"id": vid, "name": "ByCity", "hidden_groups": [], "hide_ungrouped": false, "group_order": []}}));
    assert_eq!(cleared["ok"], true, "{cleared}");
    assert_eq!(cleared["result"]["hidden_groups"], json!([]));
    assert_eq!(cleared["result"]["group_order"], json!([]));
    // fresh replay
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    let ing = handle_request(&mut fresh, &root, &json!({"id": 1, "cmd": "ingest"}));
    assert_eq!(ing["ok"], true, "{ing}");
    let vs2 = handle_request(&mut fresh, &root, &json!({"id": 2, "cmd": "views", "args": {"tableId": tid}}));
    assert_eq!(vs2["result"]["views"][0]["name"], "ByCity");
    let _ = fs::remove_dir_all(&root);
}
