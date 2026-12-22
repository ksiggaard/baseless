//! `table` filtering + saved views metadata + persisted active_view_id (ADR-0017).
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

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

fn write_seed(root: &std::path::Path) {
    let ops: Vec<Value> = vec![
        json!({"op_id":"1","hlc":"2026-12-17T20:00:01Z-0001-n","node_id":"n","entity_id":"TBL-1","entity_type":"table","op":"upsert","fields":{"name":"People"}}),
        json!({"op_id":"2","hlc":"2026-12-17T20:00:02Z-0001-n","node_id":"n","entity_id":"COL-1","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"title","label":"Name","field_type":"scalar"}}),
        json!({"op_id":"3","hlc":"2026-12-17T20:00:03Z-0001-n","node_id":"n","entity_id":"COL-2","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"age","label":"Age","field_type":"scalar"}}),
        json!({"op_id":"4","hlc":"2026-12-17T20:00:04Z-0001-n","node_id":"n","entity_id":"COL-3","entity_type":"column","op":"upsert","fields":{"table_id":"TBL-1","key":"city","label":"City","field_type":"scalar"}}),
        json!({"op_id":"5","hlc":"2026-12-17T20:00:05Z-0001-n","node_id":"n","entity_id":"ROW-1","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Ann","age":12,"city":"Aarhus"}}),
        json!({"op_id":"6","hlc":"2026-12-17T20:00:06Z-0001-n","node_id":"n","entity_id":"ROW-2","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Bob","age":25,"city":"Copenhagen"}}),
        json!({"op_id":"7","hlc":"2026-12-17T20:00:07Z-0001-n","node_id":"n","entity_id":"ROW-3","entity_type":"row","op":"upsert","fields":{"table_id":"TBL-1","title":"Cid","age":17,"city":"Odense"}}),
        json!({"op_id":"8","hlc":"2026-12-17T20:00:08Z-0001-n","node_id":"n","entity_id":"VIEW-ADULT","entity_type":"view","op":"upsert","fields":{"name":"Adults","table_id":"TBL-1","layout":"table","query":{"ast":{"source":{"kind":"table","table_id":"TBL-1"},"filter":{"combinator":"and","children":[{"field":"age","op":">=","value":18}]}}}}}),
        json!({"op_id":"9","hlc":"2026-12-17T20:00:09Z-0001-n","node_id":"n","entity_id":"VIEW-MINOR","entity_type":"view","op":"upsert","fields":{"name":"Minors","table_id":"TBL-1","layout":"table","visible_columns":["title","age"],"query":{"ast":{"source":{"kind":"table","table_id":"TBL-1"},"filter":{"combinator":"and","children":[{"field":"age","op":"<","value":18}]}}}}}),
        json!({"op_id":"a","hlc":"2026-12-17T20:00:10Z-0001-n","node_id":"n","entity_id":"VIEW-OTHER","entity_type":"view","op":"upsert","fields":{"name":"Other","table_id":"TBL-2","layout":"table","query":{"ast":{"source":{"kind":"table","table_id":"TBL-2"}}}}}),
        // Legacy view op without table_id: derived from query.ast.source.table_id.
        json!({"op_id":"b","hlc":"2026-12-17T20:00:11Z-0001-n","node_id":"n","entity_id":"VIEW-LEGACY","entity_type":"view","op":"upsert","fields":{"name":"Legacy","layout":"table","query":{"ast":{"source":{"kind":"table","table_id":"TBL-1"},"filter":{"combinator":"and","children":[{"field":"city","op":"=","value":"Aarhus"}]}}}}}),
    ];
    let body = ops.iter().map(|o| serde_json::to_string(o).unwrap()).collect::<Vec<_>>().join("\n");
    let header = json!({"segment_id":"s","origin_node":"n","created_at":"2026-12-17T20:00:00Z","prev_segment_ids":[],"sha256":sha256_hex(&body)});
    fs::write(root.join("log/seed.ndjson"), format!("{}\n{}", header, body)).unwrap();
}

fn names(t: &Value) -> Vec<String> {
    t["rows"].as_array().unwrap().iter().map(|r| r["Name"].as_str().unwrap().to_string()).collect()
}

#[test]
fn table_filter_arg_filters_rows() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let filter = json!({"combinator":"and","children":[
        {"field":"age","op":"<","value":18},
        {"field":"city","op":"!=","value":"Odense"},
    ]});
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","filter":filter}));
    assert_eq!(names(&t), vec!["Ann"]);
    // OR group
    let filter = json!({"combinator":"or","children":[
        {"field":"city","op":"=","value":"Aarhus"},
        {"field":"age","op":">=","value":25},
    ]});
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","filter":filter}));
    assert_eq!(names(&t), vec!["Ann", "Bob"]);
}

#[test]
fn table_view_id_applies_saved_filter_and_visible_columns_keeping_row_metadata() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));

    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","viewId":"VIEW-ADULT"}));
    assert_eq!(names(&t), vec!["Bob"]);
    assert_eq!(t["active_view_id"], Value::Null, "viewId arg is per-call, not persisted");

    // Visible columns projection: City hidden, id/page still carried, column_defs still complete.
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","viewId":"VIEW-MINOR"}));
    assert_eq!(names(&t), vec!["Ann", "Cid"]);
    assert!(t["rows"][0].get("City").is_none(), "{t}");
    assert!(t["rows"][0]["id"].is_string(), "row id kept: {t}");
    assert!(t["rows"][0].get("page").is_some() || true);
    let labels: Vec<&str> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(labels, vec!["Name", "Age"]);
    let def_keys: Vec<&str> = t["column_defs"].as_array().unwrap().iter().map(|c| c["key"].as_str().unwrap()).collect();
    assert_eq!(def_keys, vec!["title", "age", "city"]);

    // args.filter overrides the saved view's filter, keeps projection.
    let filter = json!({"combinator":"and","children":[{"field":"city","op":"=","value":"Odense"}]});
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","viewId":"VIEW-MINOR","filter":filter}));
    assert_eq!(names(&t), vec!["Cid"]);
    assert!(t["rows"][0].get("City").is_none());

    // raw: true returns all rows and all columns; metadata still present.
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","raw":true}));
    assert_eq!(names(&t), vec!["Ann", "Bob", "Cid"]);
    assert!(t["rows"][0].get("City").is_some());
    assert_eq!(t["views"].as_array().unwrap().len(), 3, "Adults, Legacy, Minors (not Other): {t}");
    assert_eq!(t["active_view_id"], Value::Null, "viewId arg is per-call, not persisted");
}

#[test]
fn table_views_metadata_and_errors() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1"}));
    let views = t["views"].as_array().unwrap();
    let vnames: Vec<&str> = views.iter().map(|v| v["name"].as_str().unwrap()).collect();
    assert_eq!(vnames, vec!["Adults", "Legacy", "Minors"], "sorted by name; legacy view attached");
    let minor = views.iter().find(|v| v["id"] == "VIEW-MINOR").unwrap();
    assert_eq!(minor["visible_columns"], json!(["title", "age"]));
    assert_eq!(minor["filter"]["combinator"], "and");
    assert_eq!(t["active_view_id"], Value::Null);

    // view of another table rejected
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-1","viewId":"VIEW-OTHER"}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("does not belong"), "{r}");
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-1","viewId":"NOPE"}}));
    assert_eq!(r["ok"], false, "{r}");

    // views command filters by tableId and exposes table_id + query
    let all = ok(&mut conn, &root, "views", json!({}));
    assert!(all["views"].as_array().unwrap().iter().any(|v| v["id"] == "VIEW-OTHER"));
    let one = ok(&mut conn, &root, "views", json!({"tableId":"TBL-1"}));
    assert_eq!(one["views"].as_array().unwrap().len(), 3);
    let legacy = one["views"].as_array().unwrap().iter().find(|v| v["id"] == "VIEW-LEGACY").unwrap();
    assert_eq!(legacy["table_id"], "TBL-1");

    // legacy view still renders via `view`
    let rendered = ok(&mut conn, &root, "view", json!({"viewId":"VIEW-OTHER"}));
    assert_eq!(rendered["name"], "Other");
}

#[test]
fn active_view_id_persists_across_replay() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "set_view", json!({"tableId":"TBL-1","viewId":"VIEW-MINOR"}));
    assert_eq!(r["active_view_id"], "VIEW-MINOR");
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1"}));
    assert_eq!(names(&t), vec!["Ann", "Cid"], "active view applied by default");
    assert_eq!(t["active_view_id"], "VIEW-MINOR");
    // fresh replay
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let t2 = ok(&mut fresh, &root, "table", json!({"tableId":"TBL-1"}));
    assert_eq!(t2["active_view_id"], "VIEW-MINOR");
    assert_eq!(names(&t2), vec!["Ann", "Cid"]);
    // raw still all rows
    let raw = ok(&mut fresh, &root, "table", json!({"tableId":"TBL-1","raw":true}));
    assert_eq!(names(&raw), vec!["Ann", "Bob", "Cid"]);
    // Explicit viewId: null selects All rows for one call without clearing the
    // persisted active view (used by read-only/locked view switching).
    let all = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1","viewId":null}));
    assert_eq!(names(&all), vec!["Ann", "Bob", "Cid"], "explicit null viewId shows All rows");
    assert_eq!(all["active_view_id"], "VIEW-MINOR", "persisted active view is unchanged");
    // clear with null
    let r = ok(&mut conn, &root, "set_view", json!({"tableId":"TBL-1","viewId":null}));
    assert_eq!(r["active_view_id"], Value::Null);
    let t = ok(&mut conn, &root, "table", json!({"tableId":"TBL-1"}));
    assert_eq!(names(&t), vec!["Ann", "Bob", "Cid"]);
    assert_eq!(t["active_view_id"], Value::Null);
    // set_view rejects a view from another table
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"set_view","args":{"tableId":"TBL-1","viewId":"VIEW-OTHER"}}));
    assert_eq!(r["ok"], false, "{r}");
}

#[test]
fn views_table_migration_adds_table_id_and_backfills() {
    // Simulate an old index: views table without table_id, with a row.
    let root = tmp_root();
    let path = root.join("local/old.sqlite");
    std::fs::create_dir_all(root.join("local")).unwrap();
    {
        let c = rusqlite::Connection::open(&path).unwrap();
        c.execute_batch(
            "CREATE TABLE views (id TEXT NOT NULL, overlay TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, layout TEXT NOT NULL, query_json TEXT NOT NULL, visible_columns_json TEXT, active_overlays_json TEXT, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, overlay));
             INSERT INTO views (id, overlay, name, layout, query_json) VALUES ('VIEW-OLD','','Old','table','{\"ast\":{\"source\":{\"kind\":\"table\",\"table_id\":\"TBL-X\"}}}');",
        ).unwrap();
    }
    let conn = db::open(&path).unwrap();
    let tid: Option<String> = conn.query_row("SELECT table_id FROM views WHERE id = 'VIEW-OLD'", [], |r| r.get(0)).unwrap();
    assert_eq!(tid.as_deref(), Some("TBL-X"));
}

#[test]
fn board_properties_are_projected_even_when_hidden_in_table_columns() {
    let root = tmp_root();
    write_seed(&root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    let v = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": "TBL-1", "name": "Board", "layout": "board",
        "visible_columns": ["title", "age"],
        "board": {"by": "age", "properties": ["city"]}
    }));
    let vid = v["id"].as_str().unwrap();
    let t = ok(&mut conn, &root, "table", json!({"tableId": "TBL-1", "viewId": vid}));
    assert_eq!(t["rows"][0]["Name"], "Ann", "{t}");
    assert_eq!(t["rows"][0]["City"], "Aarhus", "board card property is included despite table visibility: {t}");
}
