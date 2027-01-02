//! The committed `dev-workspace/` ("Baseless Dev") showcase must load cleanly
//! through the core: zero quarantine, no doc conflicts, a checksum-valid seed
//! segment, and live values for the featured databases (relations, rollups,
//! formulas, IDs, views and row pages). `test/dev-workspace.test.ts` guards
//! generator drift and the feature inventory; this guards that the data is
//! actually valid and computes correctly.
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

fn dev_src() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../dev-workspace")
}

fn copy_dir(src: &std::path::Path, dst: &std::path::Path) {
    fs::create_dir_all(dst).unwrap();
    for e in fs::read_dir(src).unwrap() {
        let e = e.unwrap();
        let p = e.path();
        if p.is_dir() {
            // Skip the disposable local index (and its WAL/SHM files): it is
            // runtime state created when the app or a test opens the workspace,
            // never committed, and would make the seed segment look already
            // applied.
            if e.file_name() == "local" {
                continue;
            }
            copy_dir(&p, &dst.join(e.file_name()));
        } else {
            fs::copy(&p, dst.join(e.file_name())).unwrap();
        }
    }
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

#[test]
fn dev_workspace_loads_cleanly_and_computes_the_showcase() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("dev-workspace");
    copy_dir(&dev_src(), &root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"ingest"}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["quarantined"], 0, "{r}");
    assert_eq!(r["result"]["doc_conflicts"], 0, "{r}");
    assert_eq!(r["result"]["applied"], 1, "one seed segment: {r}");
    assert_eq!(r["result"]["docs_indexed"], 12, "{r}");

    // Workspace meta: name, sections, home pin.
    let meta = baseless_core::workspace::meta(&root);
    assert_eq!(meta.name, "Baseless Dev");
    assert!(!meta.readonly);
    let section_names: Vec<String> = baseless_core::workspace::sections(&root).iter().filter_map(|s| s["name"].as_str().map(|x| x.to_string())).collect();
    assert_eq!(section_names, vec!["Start here", "Features", "Databases", "Slides & quizzes", "Drawings & media"]);
    let home = baseless_core::workspace::home_config(&root);
    assert!(home["pinned"].as_array().unwrap().iter().any(|p| p["id"] == "DOC-DEV-OVERVIEW"), "{home}");

    // Databases and their views.
    let tables = call(&mut conn, &root, json!({"id":1,"cmd":"tables","args":{}}));
    let names: Vec<&str> = tables["result"]["tables"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).collect();
    for want in ["Team", "Projects", "Tasks", "Metrics"] {
        assert!(names.contains(&want), "showcase database {want} present: {names:?}");
    }
    let sidebar = call(&mut conn, &root, json!({"id":1,"cmd":"sidebar","args":{}}));
    let side = sidebar["result"]["elements"].as_array().unwrap();
    for id in ["TBL-DEV-TEAM", "TBL-DEV-PROJECTS", "TBL-DEV-TASKS", "TBL-DEV-METRICS"] {
        let el = side.iter().find(|e| e["id"] == id).unwrap_or_else(|| panic!("{id} in sidebar"));
        assert_eq!(el["section"], "SEC-DEV-DATA", "{el}");
    }

    // Projects: relations, rollups, formulas, ID, all view layouts.
    let projects = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-PROJECTS"}}));
    assert_eq!(projects["ok"], true, "{projects}");
    assert_eq!(projects["result"]["total"], 4, "{projects}");
    let rows = projects["result"]["rows"].as_array().unwrap();
    let p1 = rows.iter().find(|r| r["id"] == "ROW-DEV-P1").expect("ROW-DEV-P1");
    assert_eq!(p1["ID"], "PRJ-DEV-P1-DEV", "ID property: {p1}");
    assert_eq!(p1["Client"], json!(["Maya Chen"]), "relation resolves target title: {p1}");
    assert_eq!(p1["Points"], 10, "rollup sums task points (3 + 5 + 2): {p1}");
    assert_eq!(p1["Task count"], 3, "rollup count: {p1}");
    assert_eq!(p1["Largest task"], 5, "rollup max: {p1}");
    assert_eq!(p1["Open points"], 7, "formula traverses open tasks (5 + 2): {p1}");
    assert_eq!(p1["Budget/task"], 16000, "formula over relation list (48000 / 3): {p1}");
    assert_eq!(p1["Health"], "🟡 Watch", "styled formula with ifs: {p1}");
    assert_eq!(p1["page"], "DOC-DEV-ROW-P1", "row page link: {p1}");
    let pviews = call(&mut conn, &root, json!({"id":1,"cmd":"views","args":{"tableId":"TBL-DEV-PROJECTS"}}));
    let layouts: Vec<&str> = pviews["result"]["views"].as_array().unwrap().iter().filter_map(|v| v["layout"].as_str()).collect();
    for want in ["table", "list", "board", "calendar", "dashboard", "timeline"] {
        assert!(layouts.contains(&want), "Projects has a {want} view: {layouts:?}");
    }
    let board = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-PROJECTS","viewId":"VIEW-DEV-PROJECTS-BOARD"}}));
    assert_eq!(board["result"]["layout"], "board", "{board}");
    assert_eq!(board["result"]["board"]["by"], "status", "{board}");
    let timeline = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-PROJECTS","viewId":"VIEW-DEV-PROJECTS-TIMELINE"}}));
    assert_eq!(timeline["result"]["layout"], "timeline", "{timeline}");
    let dashboard = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-PROJECTS","viewId":"VIEW-DEV-PROJECTS-DASHBOARD"}}));
    assert_eq!(dashboard["result"]["layout"], "dashboard", "{dashboard}");

    // Team: inbound rollups and the explicit text property.
    let team = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-TEAM"}}));
    let t1 = team["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEV-T1").expect("ROW-DEV-T1");
    assert_eq!(t1["Tasks"], 2, "inbound rollup count: {t1}");
    assert_eq!(t1["Points"], 5, "inbound rollup sum: {t1}");
    assert_eq!(t1["ID"], "TEAM-DEV-T1", "ID with prefix: {t1}");
    assert_eq!(t1["Nickname"], "maya", "explicit text property: {t1}");
    assert_eq!(t1["Initials"], "MC", "formula over list/split: {t1}");

    // Tasks: formulas and styled values.
    let tasks = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-TASKS"}}));
    let k2 = tasks["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEV-K2").expect("ROW-DEV-K2");
    assert_eq!(k2["Remaining"], 5, "formula: {k2}");
    assert_eq!(k2["Weighted"], 7.5, "formula round: {k2}");
    assert_eq!(k2["Owner"], "Jonas Lindqvist", "formula over relation: {k2}");
    assert_eq!(k2["Project budget"], 48000, "formula traverses relation forward: {k2}");

    // Metrics: number formats and styled formulas.
    let metrics = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEV-METRICS"}}));
    assert_eq!(metrics["result"]["total"], 6, "{metrics}");
    let m1 = metrics["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEV-M1").expect("ROW-DEV-M1");
    assert_eq!(m1["Δ"], "+12450.5", "formula: {m1}");

    // Row pages resolve their row and the pages keep their block content.
    let rp = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-DEV-ROW-P1"}}));
    assert_eq!(rp["ok"], true, "{rp}");
    assert_eq!(rp["result"]["row"]["row_id"], "ROW-DEV-P1", "{rp}");
    let blocks = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-DEV-BLOCKS"}}));
    let types: Vec<&str> = blocks["result"]["blocks"].as_array().unwrap().iter().filter_map(|b| b["type"].as_str()).collect();
    for want in ["h1", "h2", "h3", "h4", "paragraph", "bullet", "numbered", "todo", "quote", "code", "divider", "step", "image", "audio", "video", "link", "pagelink", "table", "inlinedb", "drawing", "math", "graph", "spoiler"] {
        assert!(types.contains(&want), "DOC-DEV-BLOCKS has a {want} block: {types:?}");
    }
    assert!(blocks["result"]["blocks"].as_array().unwrap().iter().any(|b| b["columns"].as_u64().unwrap_or(0) >= 2), "columns blocks present");
    let quiz = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-DEV-QUIZ"}}));
    assert_eq!(quiz["result"]["properties"]["page_type"], "quiz", "{quiz}");
    let slides = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-DEV-SLIDES"}}));
    assert_eq!(slides["result"]["properties"]["page_type"], "slides", "{slides}");
}
