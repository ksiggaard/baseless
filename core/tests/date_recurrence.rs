//! Optional recurring date config: validation and round-trip on column config.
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
fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value { handle_request(conn, root, &req) }
fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

#[test]
fn date_recurrence_config_round_trips_and_validates() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Dates"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));

    let additions = ok(&mut conn, &root, "add_column", json!({
        "tableId": tid, "key": "birthday", "label": "Birthday", "field_type": "scalar",
        "config": {"prop_type": "date", "date": {"format": "date", "recurrence": {"every": 1, "unit": "year"}}}
    }));
    let cid = additions["id"].as_str().unwrap().to_string();
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let def = t["column_defs"].as_array().unwrap().iter().find(|d| d["id"] == cid.as_str()).unwrap().clone();
    assert_eq!(def["config"]["date"]["recurrence"], json!({"every": 1, "unit": "year"}), "{def}");

    // Absent or null recurrence remains valid (optional).
    let no_rec = call(&mut conn, &root, json!({
        "id": 1, "cmd": "add_column", "args": {
            "tableId": tid, "key": "plain", "field_type": "scalar",
            "config": {"prop_type": "date", "date": {"format": "date"}}
        }
    }));
    assert_eq!(no_rec["ok"], true, "{no_rec}");
    let null_rec = call(&mut conn, &root, json!({
        "id": 1, "cmd": "add_column", "args": {
            "tableId": tid, "key": "nullrec", "field_type": "scalar",
            "config": {"prop_type": "date", "date": {"format": "date", "recurrence": null}}
        }
    }));
    assert_eq!(null_rec["ok"], true, "{null_rec}");

    // Valid updates for every unit and multiple intervals.
    for (every, unit) in [(1, "day"), (2, "week"), (3, "month"), (10, "year")] {
        let r = call(&mut conn, &root, json!({
            "id": 1, "cmd": "update_column", "args": {
                "columnId": cid,
                "config": {"prop_type": "date", "date": {"format": "date", "recurrence": {"every": every, "unit": unit}}}
            }
        }));
        assert_eq!(r["ok"], true, "{r}");
    }

    // Invalid recurrence shapes/units/intervals are rejected.
    let bad_recs = vec![
        json!("yearly"),
        json!({"every": 1, "unit": "century"}),
        json!({"every": 1}),
        json!({"unit": "year"}),
        json!({"every": 0, "unit": "day"}),
        json!({"every": -1, "unit": "day"}),
        json!({"every": 1.5, "unit": "month"}),
        json!({"every": "2", "unit": "week"}),
        json!({"every": 10000, "unit": "year"}),
    ];
    for rec in bad_recs {
        let r = call(&mut conn, &root, json!({
            "id": 1, "cmd": "update_column", "args": {
                "columnId": cid,
                "config": {"prop_type": "date", "date": {"format": "date", "recurrence": rec}}
            }
        }));
        assert_eq!(r["ok"], false, "should reject {rec}: {r}");
    }
}
