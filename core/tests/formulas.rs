//! Formula property type (ADR-0019): database-like expressions evaluated per
//! row in the core, stored in the read model, exposed via `table`/`page`.
use baseless_core::db;
use baseless_core::formula::{eval_source, parse, Ctx, RowRef, Val};
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::collections::HashMap;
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

struct MapCtx {
    props: HashMap<String, Val>,
    now: f64,
}
impl Ctx for MapCtx {
    fn prop(&self, _row: &Option<RowRef>, name: &str) -> Option<Val> {
        self.props.get(name).cloned()
    }
    fn now_ms(&self) -> f64 {
        self.now
    }
}

fn ev(src: &str) -> Val {
    let ctx = MapCtx {
        props: HashMap::from([
            ("Reach".to_string(), Val::Num(10.0)),
            ("Impact".to_string(), Val::Num(2.0)),
            ("Confidence".to_string(), Val::Num(0.5)),
            ("Effort".to_string(), Val::Num(4.0)),
            ("Name".to_string(), Val::Text("  Ada Lovelace  ".to_string())),
            ("Status".to_string(), Val::Text("Done".to_string())),
            ("Done".to_string(), Val::Bool(true)),
            ("tags".to_string(), Val::List(vec![Val::Text("a".into()), Val::Text("b".into())])),
            ("nums".to_string(), Val::List(vec![Val::Num(3.0), Val::Num(1.0), Val::Num(2.0)])),
        ]),
        now: 1_700_000_000_000.0, // 2023-11-14T22:13:20Z
    };
    eval_source(src, &ctx, None).unwrap_or_else(|e| panic!("eval {src}: {e}"))
}

#[test]
fn formula_engine_arithmetic_text_logic_and_functions() {
    assert_eq!(ev("1 + 2 * 3"), Val::Num(7.0));
    assert_eq!(ev("(1 + 2) * 3"), Val::Num(9.0));
    assert_eq!(ev("2 ^ 3 ^ 2"), Val::Num(512.0));
    assert_eq!(ev("-4 + 10 % 3"), Val::Num(-3.0));
    assert_eq!(ev("Reach * Impact * Confidence / Effort"), Val::Num(2.5));
    assert_eq!(ev("sqrt(16) + round(1.236, 2) + floor(1.9) + ceil(0.1)"), Val::Num(4.0 + 1.24 + 1.0 + 1.0));
    assert_eq!(ev("min(3, 1, 2)"), Val::Num(1.0));
    assert_eq!(ev("max([3, 1, 2])"), Val::Num(3.0));
    assert_eq!(ev("sum(1, 2, 3) + mean([2, 4]) + median([1, 2, 4])"), Val::Num(6.0 + 3.0 + 2.0));
    assert_eq!(ev("abs(-5) + sign(-2) + pow(2, 4) + mod(7, 4)"), Val::Num(5.0 - 1.0 + 16.0 + 3.0));
    assert_eq!(ev("toNumber(\"12.5\") * 2"), Val::Num(25.0));
    assert_eq!(ev("pi() > 3 and e() < 3"), Val::Bool(true));
    assert_eq!(ev("\"a\" + \"b\" + 1"), Val::Text("ab1".into()));
    assert_eq!(ev("upper(lower(Name))"), Val::Text("  ADA LOVELACE  ".into()));
    assert_eq!(ev("trim(Name)"), Val::Text("Ada Lovelace".into()));
    assert_eq!(ev("length(trim(Name))"), Val::Num(12.0));
    assert_eq!(ev("substring(\"Baseless\", 0, 3)"), Val::Text("Bas".into()));
    assert_eq!(ev("contains(Name, \"Lovelace\")"), Val::Bool(true));
    assert_eq!(ev("contains(\"Ada\", \"Love\")"), Val::Bool(false));
    assert_eq!(ev("contains(\"Lovelace\", \"Love\")"), Val::Bool(true));
    assert_eq!(ev("test(\"abc123\", \"\\\\d+\")"), Val::Bool(true));
    assert_eq!(ev("match(\"a1 b22\", \"\\\\d+\")"), Val::List(vec![Val::Text("1".into()), Val::Text("22".into())]));
    assert_eq!(ev("replaceAll(\"a-b-c\", \"-\", \"_\")"), Val::Text("a_b_c".into()));
    assert_eq!(ev("replace(\"a-a\", \"a\", \"x\")"), Val::Text("x-a".into()));
    assert_eq!(ev("repeat(\"ab\", 2)"), Val::Text("abab".into()));
    assert_eq!(ev("if(Done, \"yes\", \"no\")"), Val::Text("yes".into()));
    assert_eq!(ev("ifs(false, 1, Status == \"Done\", 2, 3)"), Val::Num(2.0));
    assert_eq!(ev("Done ? \"x\" : \"y\""), Val::Text("x".into()));
    assert_eq!(ev("not Done or false"), Val::Bool(false));
    assert_eq!(ev("!Done && Done"), Val::Bool(false));
    assert_eq!(ev("empty(\"\")"), Val::Bool(true));
    assert_eq!(ev("empty(0)"), Val::Bool(true));
    assert_eq!(ev("empty(\"x\")"), Val::Bool(false));
    assert_eq!(ev("Status == \"Done\""), Val::Bool(true));
    assert_eq!(ev("Status != \"Done\""), Val::Bool(false));
    assert_eq!(ev("Reach > 5 && Reach <= 10"), Val::Bool(true));
    assert_eq!(ev("if(Reach > 5, \"big\", \"small\")"), Val::Text("big".into()));
    assert_eq!(ev("1 + 2 == 3 ? \"ok\" : \"no\""), Val::Text("ok".into()));
}

#[test]
fn formula_engine_lists_let_and_lambdas() {
    assert_eq!(ev("length(tags)"), Val::Num(2.0));
    assert_eq!(ev("tags.length()"), Val::Num(2.0));
    assert_eq!(ev("includes(tags, \"b\")"), Val::Bool(true));
    assert_eq!(ev("join(tags, \", \")"), Val::Text("a, b".into()));
    assert_eq!(ev("split(\"a,b,c\", \",\")"), Val::List(vec![Val::Text("a".into()), Val::Text("b".into()), Val::Text("c".into())]));
    assert_eq!(ev("first(nums)"), Val::Num(3.0));
    assert_eq!(ev("last(nums)"), Val::Num(2.0));
    assert_eq!(ev("at(nums, 1)"), Val::Num(1.0));
    assert_eq!(ev("slice(nums, 1)"), Val::List(vec![Val::Num(1.0), Val::Num(2.0)]));
    assert_eq!(ev("concat([1, 2], [3])"), Val::List(vec![Val::Num(1.0), Val::Num(2.0), Val::Num(3.0)]));
    assert_eq!(ev("sort(nums)"), Val::List(vec![Val::Num(1.0), Val::Num(2.0), Val::Num(3.0)]));
    assert_eq!(ev("reverse([1, 2, 3])"), Val::List(vec![Val::Num(3.0), Val::Num(2.0), Val::Num(1.0)]));
    assert_eq!(ev("unique([1, 2, 1, 3])"), Val::List(vec![Val::Num(1.0), Val::Num(2.0), Val::Num(3.0)]));
    assert_eq!(ev("flat([[1, 2], [3]])"), Val::List(vec![Val::Num(1.0), Val::Num(2.0), Val::Num(3.0)]));
    assert_eq!(ev("map([1, 2, 3], current * 2)"), Val::List(vec![Val::Num(2.0), Val::Num(4.0), Val::Num(6.0)]));
    assert_eq!(ev("map([10, 20], current + index)"), Val::List(vec![Val::Num(10.0), Val::Num(21.0)]));
    assert_eq!(ev("filter([1, 2, 3, 4], current > 2)"), Val::List(vec![Val::Num(3.0), Val::Num(4.0)]));
    assert_eq!(ev("some(nums, current == 3)"), Val::Bool(true));
    assert_eq!(ev("every(nums, current > 0)"), Val::Bool(true));
    assert_eq!(ev("find([1, 5, 9], current > 4)"), Val::Num(5.0));
    assert_eq!(ev("findIndex([1, 5, 9], current > 4)"), Val::Num(1.0));
    assert_eq!(ev("findIndex([1, 5, 9], current > 100)"), Val::Num(-1.0));
    assert_eq!(ev("nums.filter(current > 2).length()"), Val::Num(1.0));
    assert_eq!(ev("let(x, 2, x * x) + 1"), Val::Num(5.0));
    assert_eq!(ev("lets(a, 2, b, 3, a * b)"), Val::Num(6.0));
    // ternary + map with current as a value
    assert_eq!(ev("join(map(nums, format(current * 10)), \",\")"), Val::Text("30,10,20".into()));
    // 0.1 + 0.2 style floats
    assert_eq!(ev("round(0.1 + 0.2, 1)"), Val::Num(0.3));
}

#[test]
fn formula_engine_dates() {
    // parseDate + date functions (UTC).
    assert_eq!(ev("year(parseDate(\"2023-07-10\"))"), Val::Num(2023.0));
    assert_eq!(ev("month(parseDate(\"2023-07-10\"))"), Val::Num(7.0));
    assert_eq!(ev("date(parseDate(\"2023-07-10\"))"), Val::Num(10.0));
    assert_eq!(ev("day(parseDate(\"2023-07-10\"))"), Val::Num(1.0));
    assert_eq!(ev("hour(parseDate(\"2023-07-10T17:35Z\"))"), Val::Num(17.0));
    assert_eq!(ev("minute(parseDate(\"2023-07-10T17:35Z\"))"), Val::Num(35.0));
    assert_eq!(ev("dateAdd(parseDate(\"2023-07-10\"), 1, \"days\")"), Val::Date(1_689_033_600_000.0));
    assert_eq!(ev("dateSubtract(parseDate(\"2023-07-11\"), 1, \"days\")"), Val::Date(1_688_947_200_000.0));
    assert_eq!(ev("dateBetween(parseDate(\"2023-07-20\"), parseDate(\"2023-07-10\"), \"days\")"), Val::Num(10.0));
    assert_eq!(ev("formatDate(parseDate(\"2023-07-10\"), \"DD/MM/YYYY\")"), Val::Text("10/07/2023".into()));
    assert_eq!(ev("timestamp(parseDate(\"2023-07-10\"))"), Val::Num(1_688_947_200_000.0));
    assert_eq!(ev("format(today())"), Val::Text("2023-11-14T00:00:00Z".into()));
    assert!(matches!(ev("now()"), Val::Date(_)));
}

#[test]
fn invalid_formula_syntax_is_rejected() {
    assert!(parse("1 +").is_err());
    assert!(parse("if(1, 2").is_err());
    assert!(parse("").is_err());
    assert!(parse("1 $ 2").is_err());
    assert!(parse("\"unterminated").is_err());
    assert!(parse("a b").is_err());
}

#[test]
fn formula_columns_compute_and_expose_values_in_table_and_row_page() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Deals"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "amount", "label": "Amount", "field_type": "scalar", "config": {"prop_type": "number"}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "stage", "label": "Stage", "field_type": "scalar", "config": {"prop_type": "select", "options": [{"name": "Open"}, {"name": "Won"}]}}));
    ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Alpha", "amount": 100, "stage": "Won"}}));
    ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Beta", "amount": 250, "stage": "Open"}}));

    // Add a formula column.
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "label", "label": "Label", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "upper(Stage) + \": \" + format(Amount * 2)"}}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let defs = t["column_defs"].as_array().unwrap();
    let def = defs.iter().find(|d| d["key"] == "label").unwrap();
    assert_eq!(def["config"]["prop_type"], "formula");
    let rows = t["rows"].as_array().unwrap();
    let r1 = rows.iter().find(|r| r["Name"] == "Alpha").unwrap();
    let r2 = rows.iter().find(|r| r["Name"] == "Beta").unwrap();
    assert_eq!(r1["Label"], "WON: 200", "{r1}");
    assert_eq!(r2["Label"], "OPEN: 500", "{r2}");

    // Formula updates when the row changes.
    let beta_id = r2["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": beta_id, "key": "amount", "value": 10}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": tid}));
    let r2 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Beta").unwrap();
    assert_eq!(r2["Label"], "OPEN: 20", "{r2}");

    // Row page exposes it as a read-only formula property with the computed value.
    let pid = r2["page"].as_str().unwrap().to_string();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let prop = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "label").unwrap();
    assert_eq!(prop["type"], "formula", "{prop}");
    assert_eq!(prop["value"], "OPEN: 20", "{prop}");

    // eval_formula preview for a row.
    let ev = ok(&mut conn, &root, "eval_formula", json!({"tableId": tid, "rowId": beta_id, "expr": "Amount / 4"}));
    assert_eq!(ev["value"], json!(2.5), "{ev}");
    assert_eq!(ev["type"], "number");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "eval_formula", "args": {"tableId": tid, "rowId": beta_id, "expr": "Amount +"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}

#[test]
fn formula_columns_read_related_rows_and_can_be_filtered() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let emp = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Employees"}))["id"].as_str().unwrap().to_string();
    let proj = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": emp, "key": "level", "label": "Level", "field_type": "scalar", "config": {"prop_type": "text"}}));
    let ada = ok(&mut conn, &root, "add_row", json!({"tableId": emp, "fields": {"title": "Ada", "level": "Senior"}}))["id"].as_str().unwrap().to_string();
    let bob = ok(&mut conn, &root, "add_row", json!({"tableId": emp, "fields": {"title": "Bob", "level": "Junior"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead", "label": "Lead", "field_type": "edge_ref", "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one"}}}));
    let p1 = ok(&mut conn, &root, "add_row", json!({"tableId": proj, "fields": {"title": "P1"}}))["id"].as_str().unwrap().to_string();
    let p2 = ok(&mut conn, &root, "add_row", json!({"tableId": proj, "fields": {"title": "P2"}}))["id"].as_str().unwrap().to_string();
    let _ada = ada.clone();
    let _ = bob.clone();
    ok(&mut conn, &root, "set_cell", json!({"rowId": p1, "key": "lead", "value": [ada]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": p2, "key": "lead", "value": [bob]}));
    // Formula following the relation: lead's Level.
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_level", "label": "Lead Level", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead\").first().Level"}}}));
    // Formula counting relation items and joining names.
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_title", "label": "Lead Title", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "join(map(Lead, current.title), \", \")"}}}));
    // row.prop("X") method form on a related row also works
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_level2", "label": "Lead Level 2", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead\").first().prop(\"Level\")"}}}));
    let evd = call(&mut conn, &root, json!({"id": 1, "cmd": "eval_formula", "args": {"tableId": proj, "rowId": p1, "expr": "prop(\"Lead\")"}}));
    let q = ok(&mut conn, &root, "query", json!({"sql": "SELECT row_id, field_key, value FROM row_field_set WHERE field_key = 'lead'"}));
    eprintln!("rows in set => {q}");
    let q2 = ok(&mut conn, &root, "query", json!({"sql": "SELECT entity_id, kind, table_id, title, active FROM refs WHERE kind = 'row'"}));
    eprintln!("refs => {q2}");
    eprintln!("EVAL prop(Lead) => {evd}");
    let evd2 = call(&mut conn, &root, json!({"id": 1, "cmd": "eval_formula", "args": {"tableId": proj, "rowId": p1, "expr": "prop(\"Lead\").first().Level"}}));
    eprintln!("EVAL first.Level => {evd2}");
    let t = ok(&mut conn, &root, "table", json!({"tableId": proj}));
    let r1 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "P1").unwrap().clone();
    let r2 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "P2").unwrap().clone();
    assert_eq!(r1["Lead Level"], "Senior", "{r1}");
    assert_eq!(r2["Lead Level"], "Junior", "{r2}");
    assert_eq!(r1["Lead Title"], "Ada", "{r1}");
    assert_eq!(r1["Lead Level 2"], "Senior", "{r1}");

    // Changing the related row recomputes the formula on the referring row.
    let ada_row = ok(&mut conn, &root, "table", json!({"tableId": emp}))["rows"][0]["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": ada_row, "key": "level", "value": "Principal"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": proj}));
    let r1 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "P1").unwrap().clone();
    assert_eq!(r1["Lead Level"], "Principal", "{r1}");

    // Filters work on formula columns (values in rows).
    let f = json!({"combinator": "and", "children": [{"field": "lead_level", "op": "=", "value": "Principal"}]});
    let tf = ok(&mut conn, &root, "table", json!({"tableId": proj, "filter": f}));
    assert_eq!(tf["rows"].as_array().unwrap().len(), 1, "{tf}");
    assert_eq!(tf["rows"][0]["Name"], "P1");

    // Invalid formula config is rejected with a message.
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "add_column", "args": {"tableId": proj, "key": "bad", "label": "Bad", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "1 +"}}}}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("invalid formula"), "{bad}");
    let bad2 = call(&mut conn, &root, json!({"id": 1, "cmd": "update_column", "args": {"columnId": "COL-NOPE", "config": {"prop_type": "formula", "formula": {"expr": ""}}}}));
    assert_eq!(bad2["ok"], false, "{bad2}");
}

#[test]
fn formula_engine_style_and_unstyle() {
    // style(text, ...) returns styled text; JSON carries {$style, text}.
    let v = ev("style(\"Overdue\", \"red\", \"b\")");
    assert_eq!(v, Val::Styled("Overdue".into(), vec!["red".into(), "b".into()]));
    assert_eq!(v.to_json(), json!({"$style": ["red", "b"], "text": "Overdue"}));
    assert_eq!(v.to_text(), "Overdue");
    assert_eq!(v.type_name(), "text");
    // style names accept bold/italic/underline/code/strikethrough aliases
    assert_eq!(ev("style(\"x\", \"bold\", \"italic\", \"underline\", \"code\", \"strikethrough\")"), Val::Styled("x".into(), vec!["b".into(), "i".into(), "u".into(), "c".into(), "s".into()]));
    // background colours with the _background suffix
    assert_eq!(ev("style(\"x\", \"gray_background\")"), Val::Styled("x".into(), vec!["gray_background".into()]));
    // non-text values are converted to text
    assert_eq!(ev("style(12, \"b\")"), Val::Styled("12".into(), vec!["b".into()]));
    // styled values still behave like text
    // concatenating text onto styled text keeps the style
    assert_eq!(ev("style(\"hi\", \"b\") + \"!\""), Val::Styled("hi!".into(), vec!["b".into()]));
    assert_eq!(ev("format(style(\"hi\", \"b\"))"), Val::Text("hi".into()));
    assert_eq!(ev("length(style(\"hi\", \"b\"))"), Val::Num(2.0));
    assert_eq!(ev("style(\"hi\", \"b\") == \"hi\""), Val::Bool(true));
    assert_eq!(ev("format(style(\"hi\", \"b\"))"), Val::Text("hi".into()));
    // restyling replaces / merges
    assert_eq!(ev("style(style(\"x\", \"b\"), \"red\")"), Val::Styled("x".into(), vec!["b".into(), "red".into()]));
    // unstyle removes all or the listed styles
    assert_eq!(ev("unstyle(style(\"x\", \"b\", \"red\"))"), Val::Text("x".into()));
    assert_eq!(ev("unstyle(style(\"x\", \"b\", \"red\"), \"b\")"), Val::Styled("x".into(), vec!["red".into()]));
    // unknown styles are an error
    let ctx = MapCtx { props: HashMap::new(), now: 0.0 };
    assert!(eval_source("style(\"x\", \"sparkly\")", &ctx, None).is_err());
}

#[test]
fn formula_related_row_jumps_and_formatting() {
    // Booking -> Project -> Client (two relation hops) then format the value.
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let clients = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Clients"}))["id"].as_str().unwrap().to_string();
    let projects = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    let bookings = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Bookings"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": clients, "key": "country", "label": "Country", "field_type": "scalar", "config": {"prop_type": "text"}}));
    let cl = ok(&mut conn, &root, "add_row", json!({"tableId": clients, "fields": {"title": "Acme Ltd", "country": "Denmark"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column", json!({"tableId": projects, "key": "client", "label": "Client", "field_type": "edge_ref", "config": {"prop_type": "relation", "relation": {"target_table": clients, "cardinality": "one"}}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": projects, "key": "budget", "label": "Budget", "field_type": "scalar", "config": {"prop_type": "number"}}));
    let pr = ok(&mut conn, &root, "add_row", json!({"tableId": projects, "fields": {"title": "Legacy Modernization"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": pr, "key": "client", "value": [cl]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": pr, "key": "budget", "value": 1200000}));
    ok(&mut conn, &root, "add_column", json!({"tableId": bookings, "key": "project", "label": "Project", "field_type": "edge_ref", "config": {"prop_type": "relation", "relation": {"target_table": projects, "cardinality": "one"}}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": bookings, "key": "fte", "label": "Allocation", "field_type": "scalar", "config": {"prop_type": "number", "number": {"decimals": 2, "suffix": " FTE"}}}));
    let bk = ok(&mut conn, &root, "add_row", json!({"tableId": bookings, "fields": {"title": "Anders → Legacy"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": bk, "key": "project", "value": [pr]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": bk, "key": "fte", "value": 0.75}));

    // Jump Booking -> Project -> Client and format client name, country and project budget.
    let expr = "upper(prop(\"Project\").first().Client.first().Name) + \" (\" + prop(\"Project\").first().Client.first().Country + \") – \" + prop(\"Project\").first().Name + \": \" + format(prop(\"Project\").first().Budget / 1000) + \"k\"";
    ok(&mut conn, &root, "add_column", json!({"tableId": bookings, "key": "client_line", "label": "Client Line", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": expr}}}));
    // Styled version: bold red for the client name.
    let styled = "style(upper(prop(\"Project\").first().Client.first().Name), \"b\", \"red\") + \" · \" + format(prop(\"Allocation\"))";
    ok(&mut conn, &root, "add_column", json!({"tableId": bookings, "key": "client_styled", "label": "Client Styled", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": styled}}}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": bookings}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Anders → Legacy").unwrap().clone();
    assert_eq!(row["Client Line"], "ACME LTD (Denmark) – Legacy Modernization: 1200k", "{row}");
    assert_eq!(row["Client Styled"], json!({"$style": ["b", "red"], "text": "ACME LTD · 0.75"}), "{row}");

    // Styled formula values still filter as text.
    let f = json!({"combinator": "and", "children": [{"field": "client_styled", "op": "contains", "value": "ACME"}]});
    let tf = ok(&mut conn, &root, "table", json!({"tableId": bookings, "filter": f}));
    assert_eq!(tf["rows"].as_array().unwrap().len(), 1, "{tf}");

    // Changing a third-hop value (the client's country) recomputes through both hops.
    ok(&mut conn, &root, "set_cell", json!({"rowId": cl, "key": "country", "value": "Sweden"}));
    let t = ok(&mut conn, &root, "table", json!({"tableId": bookings}));
    let row = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "Anders → Legacy").unwrap().clone();
    assert_eq!(row["Client Line"], "ACME LTD (Sweden) – Legacy Modernization: 1200k", "{row}");
}

#[test]
fn formula_columns_can_return_relation_refs() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let emp = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Employees"}))["id"].as_str().unwrap().to_string();
    let proj = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Projects"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": emp, "key": "level", "label": "Level", "field_type": "scalar", "config": {"prop_type": "text"}}));
    let ada = ok(&mut conn, &root, "add_row", json!({"tableId": emp, "fields": {"title": "Ada", "level": "Senior"}}))["id"].as_str().unwrap().to_string();
    let bob = ok(&mut conn, &root, "add_row", json!({"tableId": emp, "fields": {"title": "Bob", "level": "Junior"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead", "label": "Lead", "field_type": "edge_ref", "config": {"prop_type": "relation", "relation": {"target_table": emp, "cardinality": "one"}}}));
    let p1 = ok(&mut conn, &root, "add_row", json!({"tableId": proj, "fields": {"title": "P1"}}))["id"].as_str().unwrap().to_string();
    let p2 = ok(&mut conn, &root, "add_row", json!({"tableId": proj, "fields": {"title": "P2"}}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": p1, "key": "lead", "value": [ada]}));
    ok(&mut conn, &root, "set_cell", json!({"rowId": p2, "key": "lead", "value": [bob]}));

    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_refs", "label": "Lead Refs", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead\")"}}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_ref", "label": "Lead Ref", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead\").first()"}}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "senior_lead", "label": "Senior Lead", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead Refs\").filter(current.Level == \"Senior\")"}}}));
    ok(&mut conn, &root, "add_column", json!({"tableId": proj, "key": "lead_again", "label": "Lead Again", "field_type": "formula", "config": {"prop_type": "formula", "formula": {"expr": "prop(\"Lead Ref\").Level"}}}));

    let ada_ref = json!({"$row": {"id": ada, "table_id": emp, "title": "Ada"}});
    let bob_ref = json!({"$row": {"id": bob, "table_id": emp, "title": "Bob"}});
    let t = ok(&mut conn, &root, "table", json!({"tableId": proj, "raw": true}));
    let r1 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "P1").unwrap().clone();
    let r2 = t["rows"].as_array().unwrap().iter().find(|r| r["Name"] == "P2").unwrap().clone();
    assert_eq!(r1["Lead Refs"], json!([ada_ref.clone()]), "{r1}");
    assert_eq!(r2["Lead Refs"], json!([bob_ref.clone()]), "{r2}");
    assert_eq!(r1["Lead Ref"], ada_ref, "{r1}");
    assert_eq!(r1["Senior Lead"], json!([ada_ref.clone()]), "{r1}");
    assert_eq!(r2["Senior Lead"], json!([]), "{r2}");
    assert_eq!(r1["Lead Again"], "Senior", "formula relation values can be read by other formulas: {r1}");
    assert_eq!(r2["Lead Again"], "Junior", "{r2}");

    // eval_formula keeps row identity and still shows a friendly display text.
    let ev = ok(&mut conn, &root, "eval_formula", json!({"tableId": proj, "rowId": p1, "expr": "prop(\"Lead\").first()"}));
    assert_eq!(ev["value"], ada_ref, "{ev}");
    assert_eq!(ev["type"], "page", "{ev}");
    assert_eq!(ev["display"], "Ada", "{ev}");
    let evl = ok(&mut conn, &root, "eval_formula", json!({"tableId": proj, "rowId": p1, "expr": "prop(\"Lead\")"}));
    assert_eq!(evl["value"], json!([ada_ref.clone()]), "{evl}");
    assert_eq!(evl["display"], "Ada", "{evl}");

    // The row page exposes the formula value with its refs intact.
    let pid = r1["page"].as_str().unwrap();
    let pg = ok(&mut conn, &root, "page", json!({"id": pid}));
    let prop = pg["row_properties"].as_array().unwrap().iter().find(|p| p["name"] == "lead_ref").unwrap();
    assert_eq!(prop["type"], "formula", "{prop}");
    assert_eq!(prop["value"], ada_ref, "{prop}");

    // Formula relation values filter by their target titles (matching relation columns).
    let f = json!({"combinator": "and", "children": [{"field": "lead_refs", "op": "=", "value": "Ada"}]});
    let tf = ok(&mut conn, &root, "table", json!({"tableId": proj, "filter": f}));
    assert_eq!(tf["rows"].as_array().unwrap().len(), 1, "{tf}");
    assert_eq!(tf["rows"][0]["Name"], "P1");
    let f2 = json!({"combinator": "and", "children": [{"field": "lead_ref", "op": "contains", "value": "Bob"}]});
    let tf2 = ok(&mut conn, &root, "table", json!({"tableId": proj, "filter": f2}));
    assert_eq!(tf2["rows"].as_array().unwrap().len(), 1, "{tf2}");
    assert_eq!(tf2["rows"][0]["Name"], "P2");
}

#[test]
fn eval_formula_supports_temporary_button_variables() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "T"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let rid = ok(&mut conn, &root, "add_row", json!({"tableId": tid, "fields": {"title": "Row"}}))["id"].as_str().unwrap().to_string();
    let ev = ok(&mut conn, &root, "eval_formula", json!({
        "tableId": tid, "rowId": rid,
        "expr": "if(flag, base * 2 + bonus, 0)",
        "vars": {"base": 10, "bonus": 5, "flag": true}
    }));
    assert_eq!(ev["value"], 25, "{ev}");
    let ev2 = ok(&mut conn, &root, "eval_formula", json!({
        "tableId": "", "rowId": "", "expr": "upper(name) + \"-\" + count",
        "vars": {"name": "ada", "count": 2}
    }));
    assert_eq!(ev2["value"], "ADA-2", "{ev2}");
    let bad = call(&mut conn, &root, json!({"id": 1, "cmd": "eval_formula", "args": {"expr": "missing_var + 1", "vars": {}}}));
    assert_eq!(bad["ok"], false, "{bad}");
}
