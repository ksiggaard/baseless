//! Cross-command row-model contract: hostile column names/labels, every view
//! layout, row metadata projection, and mutation addressing by `row.id`.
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

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}))
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, cmd, args.clone());
    assert_eq!(r["ok"], true, "{cmd} {args}: {r}");
    r["result"].clone()
}

fn err(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> String {
    let r = call(conn, root, cmd, args);
    assert_eq!(r["ok"], false, "{cmd} unexpectedly succeeded: {r}");
    r["error"].as_str().unwrap_or("").to_string()
}

struct Fixture {
    tid: String,
    rows: Vec<Value>,
}

fn hostile_table(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Fixture {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Hostile"}))["id"]
        .as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    for (key, label, ft, cfg) in [
        ("id", "ID", "scalar", json!({"prop_type": "id", "id": {"prefix": "", "suffix": ""}})),
        ("code", "Code", "scalar", json!({"prop_type": "text"})),
        ("stage", "Stage", "scalar", json!({"prop_type": "select", "options": [{"name": "Todo", "color": "gray"}, {"name": "Doing", "color": "blue"}]})),
        ("start", "Start", "scalar", json!({"prop_type": "date", "date": {"format": "date", "default": "none"}})),
        ("owner", "Owner", "scalar", json!({"prop_type": "text"})),
        ("page_2", "Page", "scalar", json!({"prop_type": "text"})),
        ("position_2", "Position", "scalar", json!({"prop_type": "text"})),
        ("table_id_2", "Table id", "scalar", json!({"prop_type": "text"})),
        ("num", "Number", "scalar", json!({"prop_type": "number"})),
        ("private_note", "Private note", "scalar", json!({"prop_type": "long_text"})),
    ] {
        ok(conn, root, "add_column", json!({"tableId": tid, "key": key, "label": label, "field_type": ft, "config": cfg}));
    }
    let mut rows = Vec::new();
    for (i, (title, code, stage)) in [("One", "C1", "Todo"), ("Two", "C2", "Doing")].into_iter().enumerate() {
        let r = ok(conn, root, "add_row", json!({
            "tableId": tid,
            "fields": {
                "title": title, "code": code, "stage": stage, "start": "2026-12-29",
                "owner": if i == 0 { "Ada" } else { "Grace" }, "page_2": format!("p{i}"),
                "position_2": format!("pos{i}"), "table_id_2": format!("t{i}"),
                "num": (i as i64 + 1) * 10, "private_note": format!("secret {i}")
            }
        }));
        rows.push(r);
    }
    Fixture { tid, rows }
}

fn assert_meta(row: &Value, fixture: &Fixture) {
    let rid = row["id"].as_str().expect("row id metadata");
    let expected = fixture.rows.iter().find(|r| r["id"] == rid)
        .unwrap_or_else(|| panic!("row id {rid} must be a real fixture ROW id: {row}"));
    assert!(rid.starts_with("ROW-"), "{rid}");
    assert_eq!(row["page"], expected["page"], "page metadata preserved: {row}");
    if row.get("ID").is_some() {
        let token = rid.strip_prefix("ROW-").unwrap().to_ascii_uppercase();
        assert_eq!(row["ID"], token, "ID column value preserved alongside metadata id: {row}");
    }
}

#[test]
fn hostile_schema_views_layouts_and_mutations_keep_row_identity() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let f = hostile_table(&mut conn, &root);

    // Raw rows expose every user column under its label, never overwriting metadata.
    let raw = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "raw": true}));
    let rows = raw["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 2);
    for row in rows {
        assert_meta(row, &f);
        assert_eq!(row["ID"], row["id"].as_str().unwrap().strip_prefix("ROW-").unwrap().to_ascii_uppercase());
        assert!(row["Code"].is_string() && row["Page"].is_string() && row["Position"].is_string());
        assert!(row["Table id"].is_string() && row["Private note"].is_string());
        assert!(row["Stage"].is_string() && row["Start"].is_string() && row["Owner"].is_string());
    }
    let first = rows.iter().find(|r| r["Name"] == "One").unwrap().clone();
    let first_id = first["id"].as_str().unwrap().to_string();
    let first_generated = first["ID"].as_str().unwrap().to_string();

    // Saved views: projection must carry hidden fields needed by filter/sort/group/layout.
    let table_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "Filtered", "layout": "table",
        "visible_columns": ["code"],
        "filter": {"combinator": "and", "children": [{"field": "id", "op": "=", "value": first_generated}]},
        "sort": [{"field": "id", "direction": "asc"}],
        "group_by": {"field": "stage"}
    }));
    let tv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": table_view["id"]}));
    let tv_rows = tv["rows"].as_array().unwrap();
    assert_eq!(tv_rows.len(), 1);
    assert_meta(&tv_rows[0], &f);
    assert_eq!(tv_rows[0]["Code"], "C1");
    assert_eq!(tv_rows[0]["Stage"], "Todo", "group_by hidden field projected: {tv}");
    // Legacy view command agrees with labels.
    let rendered = ok(&mut conn, &root, "view", json!({"viewId": table_view["id"]}));
    assert_eq!(rendered["columns"], json!(["Code"]));
    assert_eq!(rendered["rows"][0]["Code"], "C1");

    let list_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "List", "layout": "list",
        "visible_columns": ["title"],
        "list_items": [{"kind": "column", "key": "owner", "hidden": false}]
    }));
    let lv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": list_view["id"]}));
    for row in lv["rows"].as_array().unwrap() {
        assert_meta(row, &f);
        assert!(row["Owner"].is_string());
    }

    let board_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "Board", "layout": "board",
        "visible_columns": ["title"],
        "board": {"by": "stage", "properties": ["owner"]}
    }));
    let bv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": board_view["id"]}));
    assert!(bv["rows"].as_array().unwrap().iter().all(|r| r["Stage"].is_string() && r["Owner"].is_string()));

    let cal_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "Calendar", "layout": "calendar",
        "visible_columns": ["title"]
    }));
    let cv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": cal_view["id"]}));
    assert!(cv["rows"].as_array().unwrap().iter().all(|r| r["Start"] == "2026-12-29"));

    let tl_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "Timeline", "layout": "timeline",
        "visible_columns": ["title"]
    }));
    let tlv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": tl_view["id"]}));
    assert!(tlv["rows"].as_array().unwrap().iter().all(|r| r["Start"] == "2026-12-29"));

    let dash_view = ok(&mut conn, &root, "upsert_view", json!({
        "tableId": f.tid, "name": "Dashboard", "layout": "dashboard",
        "visible_columns": ["title"],
        "dashboard": {"widgets": [{"id": "W-1", "kind": "metric", "aggregation": "sum", "field": "num"}]}
    }));
    let dv = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "viewId": dash_view["id"]}));
    assert!(dv["rows"].as_array().unwrap().iter().all(|r| r["Number"].is_number()));

    // Every mutation addressed by the returned row metadata id must work.
    ok(&mut conn, &root, "set_cell", json!({"tableId": f.tid, "rowId": first_id, "key": "code", "value": "C1-updated"}));
    ok(&mut conn, &root, "move_row", json!({"tableId": f.tid, "rowId": first_id, "index": 0}));
    let after = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "raw": true}));
    let updated = after["rows"].as_array().unwrap().iter().find(|r| r["id"] == first_id.as_str()).unwrap();
    assert_eq!(updated["Code"], "C1-updated");
    assert_meta(updated, &f);

    // Duplicating an ID column keeps a distinct safe label/key and both values.
    let raw_defs = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "raw": true}))["column_defs"].clone();
    let id_col = raw_defs.as_array().unwrap().iter().find(|c| c["key"] == "id").unwrap()["id"].as_str().unwrap().to_string();
    let dup = ok(&mut conn, &root, "duplicate_column", json!({"columnId": id_col, "with_data": true}));
    let dup_label = dup["label"].as_str().unwrap();
    assert_ne!(dup_label, "ID");
    let after_dup = ok(&mut conn, &root, "table", json!({"tableId": f.tid, "raw": true}));
    let dup_row = after_dup["rows"].as_array().unwrap().iter().find(|r| r["id"] == first_id.as_str()).unwrap();
    assert_eq!(dup_row[dup_label], first_generated, "duplicated ID column has data: {dup_row}");
    assert_eq!(dup_row["ID"], first_generated);

    // Fresh replay converges to the same rows and metadata.
    let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
    ok(&mut fresh, &root, "ingest", json!({}));
    let fresh_t = ok(&mut fresh, &root, "table", json!({"tableId": f.tid, "raw": true}));
    assert_eq!(fresh_t["rows"].as_array().unwrap().len(), after_dup["rows"].as_array().unwrap().len());
    for row in fresh_t["rows"].as_array().unwrap() {
        assert_meta(row, &f);
    }

    // Extend mutation path: MCP / import / reverse relation all go through add_column/add_row.
    let e = err(&mut conn, &root, "add_column", json!({"tableId": f.tid, "key": "page", "label": "Safe"}));
    assert!(e.contains("reserved"), "{e}");
    let e = err(&mut conn, &root, "add_row", json!({"tableId": f.tid, "fields": {"title": "Bad", "position": 1}}));
    assert!(e.contains("reserved"), "{e}");
    let e = err(&mut conn, &root, "set_cell", json!({"rowId": first_id, "key": "table_id", "value": "bad"}));
    assert!(e.contains("reserved"), "{e}");
    let e = err(&mut conn, &root, "update_column", json!({"columnId": id_col, "label": "private"}));
    assert!(e.contains("reserved"), "{e}");
}
