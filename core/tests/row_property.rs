//! Deterministic generated scenarios over hostile rows/views: checks row
//! metadata, hidden-field projection, mutation addressing and fresh replay.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        self.0 >> 11
    }
    fn pick<'a, T>(&mut self, list: &'a [T]) -> &'a T {
        &list[(self.next() as usize) % list.len()]
    }
}

fn tmp_root() -> std::path::PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    fs::create_dir_all(d.join("log")).unwrap();
    fs::create_dir_all(d.join("docs")).unwrap();
    d
}

fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = handle_request(conn, root, &json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd} {args}: {r}");
    r["result"].clone()
}

#[test]
fn generated_hostile_schemas_and_views_preserve_invariants() {
    for seed in 1u64..=12 {
        let root = tmp_root();
        let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
        let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": format!("Prop {seed}")}))["id"]
            .as_str().unwrap().to_string();
        ok(&mut conn, &root, "ingest", json!({}));
        for (key, label, cfg) in [
            ("id", "ID", json!({"prop_type": "id", "id": {"prefix": "", "suffix": ""}})),
            ("code", "Code", json!({"prop_type": "text"})),
            ("stage", "Stage", json!({"prop_type": "select", "options": [{"name": "Todo", "color": "gray"}, {"name": "Doing", "color": "blue"}]})),
            ("start", "Start", json!({"prop_type": "date", "date": {"format": "date", "default": "none"}})),
            ("owner", "Owner", json!({"prop_type": "text"})),
            ("page_2", "Page", json!({"prop_type": "text"})),
            ("num", "Number", json!({"prop_type": "number"})),
        ] {
            ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": key, "label": label, "field_type": "scalar", "config": cfg}));
        }
        let n = 3 + (seed % 3) as usize;
        let mut known: HashMap<String, (String, String, String)> = HashMap::new(); // id -> (ID, Code, Stage)
        for i in 0..n {
            let code = format!("C{seed}-{i}");
            let stage = if i % 2 == 0 { "Todo" } else { "Doing" };
            let start = format!("2026-12-{:02}", (i % 28) + 1);
            let r = ok(&mut conn, &root, "add_row", json!({
                "tableId": tid,
                "fields": {
                    "title": format!("Row {seed}-{i}"), "code": code, "stage": stage,
                    "start": start, "owner": format!("Owner{i}"), "page_2": format!("p{i}"),
                    "num": (i as i64) * 10
                }
            }));
            let rid = r["id"].as_str().unwrap().to_string();
            let generated = rid.strip_prefix("ROW-").unwrap().to_ascii_uppercase();
            known.insert(rid, (generated, code, stage.to_string()));
        }
        let raw = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
        assert_eq!(raw["rows"].as_array().unwrap().len(), n);
        for row in raw["rows"].as_array().unwrap() {
            let rid = row["id"].as_str().unwrap();
            let (generated, code, stage) = known.get(rid).expect("returned real ROW id");
            assert_eq!(row["ID"].as_str(), Some(generated.as_str()), "seed {seed}: {row}");
            assert_eq!(row["Code"].as_str(), Some(code.as_str()), "seed {seed}: {row}");
            assert_eq!(row["Stage"].as_str(), Some(stage.as_str()), "seed {seed}: {row}");
            assert!(row["page"].as_str().unwrap().starts_with("DOC-"), "seed {seed}: {row}");
        }

        let mut rng = Rng(seed * 7919 + 17);
        let layouts = ["table", "list", "board", "calendar", "timeline", "dashboard"];
        let filter_fields = ["id", "code", "stage"];
        let sort_fields = ["id", "code", "start"];
        let visible_pool = ["code", "id", "owner", "page_2", "num"];
        for vi in 0..4 {
            let layout = *rng.pick(&layouts);
            let mut visible: Vec<String> = vec!["title".into()];
            let count = 1 + (rng.next() % 2) as usize;
            for _ in 0..count {
                let k = *rng.pick(&visible_pool);
                if !visible.iter().any(|x| x == k) { visible.push(k.into()); }
            }
            let filter_field = *rng.pick(&filter_fields);
            let sample_id = known.keys().next().unwrap().clone();
            let (sample_gen, sample_code, sample_stage) = known[&sample_id].clone();
            let filter_value = match filter_field {
                "id" => sample_gen.clone(),
                "code" => sample_code.clone(),
                _ => sample_stage.clone(),
            };
            let expected_matches = known.values().filter(|(g, c, s)| match filter_field {
                "id" => *g == filter_value,
                "code" => *c == filter_value,
                _ => *s == filter_value,
            }).count();
            let sort_field = *rng.pick(&sort_fields);
            let mut view = json!({
                "tableId": tid, "name": format!("V{seed}-{vi}"), "layout": layout,
                "visible_columns": visible,
                "filter": {"combinator": "and", "children": [{"field": filter_field, "op": "=", "value": filter_value}]},
                "sort": [{"field": sort_field, "direction": "asc"}],
            });
            match layout {
                "list" => view["list_items"] = json!([{"kind": "column", "key": "owner", "hidden": false}]),
                "board" => view["board"] = json!({"by": "stage", "properties": ["owner"]}),
                "dashboard" => view["dashboard"] = json!({"widgets": [{"id": "W-1", "kind": "metric", "aggregation": "sum", "field": "num"}]}),
                _ => {}
            }
            if rng.next() % 2 == 0 {
                view["group_by"] = json!({"field": "stage"});
            }
            let v = ok(&mut conn, &root, "upsert_view", view);
            let t = ok(&mut conn, &root, "table", json!({"tableId": tid, "viewId": v["id"]}));
            let rows = t["rows"].as_array().unwrap();
            assert_eq!(rows.len(), expected_matches, "seed {seed} view {vi} layout {layout}: {t}");
            for row in rows {
                let rid = row["id"].as_str().expect("row metadata id");
                let (generated, code, stage) = known.get(rid).unwrap_or_else(|| panic!("seed {seed}: bad row id {rid}: {row}"));
                assert!(row["page"].as_str().map(|p| p.starts_with("DOC-")).unwrap_or(false), "{row}");
                // The filter field must be carried (label-keyed) for client filtering.
                let label = match filter_field { "id" => "ID", "code" => "Code", _ => "Stage" };
                let expected_filter_cell = match filter_field { "id" => generated, "code" => code, _ => stage };
                assert_eq!(row[label], expected_filter_cell.as_str(), "seed {seed} view {vi}: {row}");
                match layout {
                    "list" => assert!(row["Owner"].is_string(), "{row}"),
                    "board" => assert!(row["Stage"].is_string() && row["Owner"].is_string(), "{row}"),
                    "calendar" | "timeline" => assert!(row["Start"].as_str().unwrap().starts_with("2026-"), "{row}"),
                    "dashboard" => assert!(row["Number"].is_number(), "{row}"),
                    _ => {}
                }
            }
            // Mutations addressed by the returned metadata id.
            if let Some(row) = rows.first() {
                let rid = row["id"].as_str().unwrap();
                ok(&mut conn, &root, "set_cell", json!({"tableId": tid, "rowId": rid, "key": "owner", "value": format!("Owner {seed}-{vi}")}));
                ok(&mut conn, &root, "move_row", json!({"tableId": tid, "rowId": rid, "index": rng.next() as usize % (n + 1)}));
            }
        }

        // Random delete + safe rename, then fresh replay converges.
        let ids: Vec<String> = known.keys().cloned().collect();
        let victim = ids[(rng.next() as usize) % ids.len()].clone();
        ok(&mut conn, &root, "delete_row", json!({"tableId": tid, "rowId": victim, "confirm": true}));
        known.remove(&victim);
        let defs = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}))["column_defs"].clone();
        let code_col = defs.as_array().unwrap().iter().find(|c| c["key"] == "code").unwrap()["id"].as_str().unwrap().to_string();
        ok(&mut conn, &root, "update_column", json!({"columnId": code_col, "label": "Code Renamed"}));
        let final_raw = ok(&mut conn, &root, "table", json!({"tableId": tid, "raw": true}));
        let final_rows = final_raw["rows"].as_array().unwrap();
        assert_eq!(final_rows.len(), known.len(), "seed {seed}: deleted row removed");
        assert!(final_rows.iter().all(|r| !known.contains_key(r["id"].as_str().unwrap_or("")) || r["Code Renamed"].is_string()));
        for row in final_rows {
            assert!(known.contains_key(row["id"].as_str().unwrap()), "seed {seed}: remaining rows are real: {row}");
            assert!(row["page"].as_str().map(|p| p.starts_with("DOC-")).unwrap_or(false), "{row}");
        }
        let mut fresh = db::open(&root.join("local/fresh.sqlite")).unwrap();
        ok(&mut fresh, &root, "ingest", json!({}));
        let fresh_raw = ok(&mut fresh, &root, "table", json!({"tableId": tid, "raw": true}));
        let final_ids: Vec<&str> = final_raw["rows"].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap()).collect();
        let fresh_ids: Vec<&str> = fresh_raw["rows"].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap()).collect();
        assert_eq!(fresh_ids, final_ids, "seed {seed}: fresh replay row order/ids match");
        for row in fresh_raw["rows"].as_array().unwrap() {
            assert!(row["ID"].is_string() && row["Code Renamed"].is_string(), "seed {seed}: {row}");
        }
    }
}
