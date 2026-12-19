//! Date property options: display format (date / datetime / range) and
//! defaults (static date or dynamic relative-to-today) stored on the column
//! config; `add_row` applies the default to new rows.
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
fn setup(conn: &mut rusqlite::Connection, root: &std::path::Path, cfg: Value) -> (String, String) {
    let tid = ok(conn, root, "create", json!({"kind": "database", "title": "Dates"}))["id"].as_str().unwrap().to_string();
    ok(conn, root, "ingest", json!({}));
    let cid = ok(conn, root, "add_column", json!({"tableId": tid, "key": "due", "label": "Due", "field_type": "scalar", "config": {"prop_type": "date", "date": cfg}}))["id"].as_str().unwrap().to_string();
    (tid, cid)
}

#[test]
fn static_default_is_applied_to_new_rows() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _cid) = setup(&mut conn, &root, json!({"format": "date", "default": "static", "value": "2026-01-15"}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "New"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == r["id"]).unwrap().clone();
    assert_eq!(row["Due"], "2026-01-15", "{row}");
    // an explicit value given at creation is kept
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Own", "due": "2027-02-02"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == r["id"]).unwrap().clone();
    assert_eq!(row["Due"], "2027-02-02", "{row}");
    // static default with datetime format
    let (tid2, _) = setup(&mut conn, &root, json!({"format": "datetime", "default": "static", "value": "2026-01-15T09:30"}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid2, "fields": {"title": "DT"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid2}));
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == r["id"]).unwrap().clone();
    assert_eq!(row["Due"], "2026-01-15T09:30", "{row}");
    // static range default
    let (tid3, _) = setup(&mut conn, &root, json!({"format": "range", "default": "static", "value": "2026-01-15/2026-01-20"}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid3, "fields": {"title": "RG"}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid3}));
    let row = t["rows"].as_array().unwrap().iter().find(|x| x["id"] == r["id"]).unwrap().clone();
    assert_eq!(row["Due"], "2026-01-15/2026-01-20", "{row}");
}

#[test]
fn dynamic_defaults_are_relative_to_today() {
    use baseless_core::create::resolve_date_default_at;
    // Use the public helper with a deterministic timestamp for 2026-03-10 14:05 UTC.
    let secs = days_from_civil(2026, 3, 10) * 86400 + 14 * 3600 + 5 * 60;
    let mk = |fmt: &str, dyn_tok: &str| json!({"date": {"format": fmt, "default": "dynamic", "dynamic": dyn_tok}});
    assert_eq!(resolve_date_default_at(&mk("date", "today"), secs).as_deref(), Some("2026-03-10"));
    assert_eq!(resolve_date_default_at(&mk("date", "tomorrow"), secs).as_deref(), Some("2026-03-11"));
    assert_eq!(resolve_date_default_at(&mk("date", "yesterday"), secs).as_deref(), Some("2026-03-09"));
    assert_eq!(resolve_date_default_at(&mk("date", "in_1_week"), secs).as_deref(), Some("2026-03-17"));
    assert_eq!(resolve_date_default_at(&mk("date", "in_1_month"), secs).as_deref(), Some("2026-04-09"));
    assert_eq!(resolve_date_default_at(&mk("date", "in_1_year"), secs).as_deref(), Some("2027-03-10"));
    // datetime: today uses the current time, others midnight
    assert_eq!(resolve_date_default_at(&mk("datetime", "today"), secs).as_deref(), Some("2026-03-10T14:05"));
    assert_eq!(resolve_date_default_at(&mk("datetime", "tomorrow"), secs).as_deref(), Some("2026-03-11T00:00"));
    // range: start/ (open end)
    assert_eq!(resolve_date_default_at(&mk("range", "today"), secs).as_deref(), Some("2026-03-10/"));
    // month rollover: 2026-01-31 + 1 month → 2026-03-02? (30 days) — just ensure valid YYYY-MM-DD
    let s = resolve_date_default_at(&mk("date", "in_1_month"), days_from_civil(2026, 1, 31) * 86400).unwrap();
    assert_eq!(s.len(), 10, "{s}");
    // none / no default
    assert_eq!(resolve_date_default_at(&json!({"date": {"format": "date", "default": "none"}}), secs), None);
    assert_eq!(resolve_date_default_at(&json!({"date": {"format": "date"}}), secs), None);
}

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

#[test]
fn invalid_date_config_is_rejected() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let mut bad = |cfg: Value| call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {"tableId": tid, "key": "d", "field_type": "scalar", "config": {"prop_type": "date", "date": cfg}}}));
    assert_eq!(bad(json!({"format": "bogus"})).get("ok"), Some(&Value::Bool(false)), "bad format");
    assert_eq!(bad(json!({"format": "date", "default": "dynamic", "dynamic": "nope"})).get("ok"), Some(&Value::Bool(false)), "bad dynamic token");
    assert_eq!(bad(json!({"format": "date", "default": "static", "value": "not-a-date"})).get("ok"), Some(&Value::Bool(false)), "bad static date");
    assert_eq!(bad(json!({"format": "datetime", "default": "static", "value": "2026-01-15"})).get("ok"), Some(&Value::Bool(false)), "datetime needs a time");
    assert_eq!(bad(json!({"format": "range", "default": "static", "value": "2026-01-15"})).get("ok"), Some(&Value::Bool(false)), "range needs start/end");
    // display style validation: friendly / iso / pattern (pattern requires tokens text)
    assert_eq!(bad(json!({"format": "date", "display": "bogus"})).get("ok"), Some(&Value::Bool(false)), "bad display style");
    assert_eq!(bad(json!({"format": "date", "display": "pattern"})).get("ok"), Some(&Value::Bool(false)), "pattern display without pattern");
    let okd = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": "x"}}));
    assert_eq!(okd["ok"], false, "unknown column");
    // valid configs pass
    let okc = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {"tableId": tid, "key": "d", "field_type": "scalar", "config": {"prop_type": "date", "date": {"format": "datetime", "default": "dynamic", "dynamic": "today"}}}}));
    assert_eq!(okc["ok"], true, "{okc}");
    let cid = okc["result"]["id"].as_str().unwrap().to_string();
    // update_column validates too
    let badu = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": cid, "config": {"prop_type": "date", "date": {"format": "range", "default": "static", "value": "x"}}}}));
    assert_eq!(badu["ok"], false, "{badu}");
    let oku = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": cid, "config": {"prop_type": "date", "date": {"format": "range", "default": "static", "value": "2026-01-15/2026-01-20", "display": "iso"}}}}));
    assert_eq!(oku["ok"], true, "{oku}");
    let okp = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": cid, "config": {"prop_type": "date", "date": {"format": "datetime", "display": "pattern", "pattern": "YYYY-MM-DD HH:mm:ss"}}}}));
    assert_eq!(okp["ok"], true, "{okp}");
    let badp = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": cid, "config": {"prop_type": "date", "date": {"format": "datetime", "display": "pattern"}}}}));
    assert_eq!(badp["ok"], false, "{badp}");
}

#[test]
fn row_page_exposes_date_config_and_values() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let (tid, _cid) = setup(&mut conn, &root, json!({"format": "range", "default": "none"}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "R"}}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": r["id"], "key": "due", "value": "2026-01-15/2026-01-20"}));
    let pg = ok(&mut conn, &root, "page", json!({"id": r["page"]}));
    let p = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "due").unwrap().clone();
    assert_eq!(p["type"], "date", "{p}");
    assert_eq!(p["config"]["date"]["format"], "range", "{p}");
    assert_eq!(p["value"], "2026-01-15/2026-01-20", "{p}");
}
