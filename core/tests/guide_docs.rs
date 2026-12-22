//! The bundled guide workspace (`docs/guide`) must load cleanly through the
//! core and its command reference must cover every protocol command. This is
//! the drift guard for "docs always up to date with the code".
use baseless_core::db;
use baseless_core::protocol::handle_request;
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

fn guide_src() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../docs/guide")
}

fn copy_dir(src: &std::path::Path, dst: &std::path::Path) {
    fs::create_dir_all(dst).unwrap();
    for e in fs::read_dir(src).unwrap() {
        let e = e.unwrap();
        let p = e.path();
        if p.is_dir() {
            copy_dir(&p, &dst.join(e.file_name()));
        } else {
            fs::copy(&p, dst.join(e.file_name())).unwrap();
        }
    }
}

fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}

/// All guide markdown text concatenated.
fn guide_text() -> String {
    let mut out = String::new();
    let docs = guide_src().join("docs");
    let mut stack = vec![docs];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.extension().and_then(|s| s.to_str()) == Some("md") {
                out.push_str(&fs::read_to_string(&p).unwrap_or_default());
                out.push('\n');
            }
        }
    }
    out
}

/// Command names from the top-level `dispatch` match arms in protocol.rs.
fn protocol_commands() -> Vec<String> {
    let src = fs::read_to_string(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/protocol.rs")).unwrap();
    // Only the top-level `dispatch` function: from `fn dispatch(` to the next
    // top-level `fn `.
    let start = src.find("fn dispatch(").expect("dispatch fn");
    let rest = &src[start..];
    let end = rest[1..].find("\nfn ").map(|i| i + 1).unwrap_or(rest.len());
    let dispatch = &rest[..end];
    let mut out = Vec::new();
    // Arms are indented 8 spaces exactly at the dispatch level.
    for line in dispatch.lines() {
        let trimmed = line.trim_start_matches(' ');
        if line.len() - trimmed.len() == 8 {
            if let Some(rest) = trimmed.strip_prefix('"') {
                if let Some(name) = rest.split('"').next() {
                    if !name.is_empty() && name.chars().all(|c| c.is_ascii_lowercase() || c == '_') {
                        out.push(name.to_string());
                    }
                }
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

#[test]
fn guide_loads_cleanly_as_a_readonly_workspace() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("guide");
    copy_dir(&guide_src(), &root);
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let r = call(&mut conn, &root, json!({"id":1,"cmd":"ingest"}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["quarantined"], 0, "{r}");
    assert_eq!(r["result"]["doc_conflicts"], 0, "{r}");
    assert!(r["result"]["docs_indexed"].as_u64().unwrap() >= 8, "{r}");

    // Workspace meta: readonly + name + version + sidebar sections.
    let meta = baseless_core::workspace::meta(&root);
    assert!(meta.readonly, "guide workspace must be read-only");
    assert_eq!(meta.name, "Documentation");
    assert!(meta.version.is_some());
    let sections = baseless_core::workspace::sections(&root);
    let section_names: Vec<&str> = sections.iter().filter_map(|s| s["name"].as_str()).collect();
    assert_eq!(section_names, vec!["Welcome", "Documentation", "Demos"], "guide sidebar sections: {sections:?}");
    let welcome_page = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-GUIDE-WELCOME"}}));
    assert_eq!(welcome_page["result"]["properties"]["section"], "SEC-WELCOME");

    // The 10 visible guide pages (row pages are counted separately below).
    let q = call(&mut conn, &root, json!({"id":1,"cmd":"query","args":{"sql":"SELECT id, title FROM doc_ref WHERE active = 1 AND COALESCE(json_extract(properties_json, '$.row'), '') = '' ORDER BY id"}}));
    let rows = q["result"]["rows"].as_array().unwrap();
    let ids: Vec<&str> = rows.iter().map(|r| r["id"].as_str().unwrap()).collect();
    assert_eq!(rows.len(), 10, "guide pages indexed: {ids:?}");
    assert!(ids.contains(&"DOC-GUIDE-WELCOME"), "{ids:?}");
    for id in &ids {
        let p = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id": id}}));
        assert_eq!(p["ok"], true, "{p}");
        let res = &p["result"];
        assert!(!res["body"].as_str().unwrap_or("").trim().is_empty(), "page {id} has content");
        assert!(!res["locked"].as_bool().unwrap_or(true), "page {id} is not individually locked");
    }
    // The guide is flat: every page is a root page (no `parent`).
    for row in rows {
        let id = row["id"].as_str().unwrap();
        let p = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id": id}}));
        assert!(p["result"]["properties"].get("parent").is_none(), "page {id} must not be nested: {}", p["result"]["properties"]);
    }
    // Links between pages use real page-link blocks (standalone `[[DOC-id]]`
    // lines) that the app renders as clickable cards, not markdown links.
    let welcome = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id":"DOC-GUIDE-WELCOME"}}));
    let wblocks = welcome["result"]["blocks"].as_array().unwrap();
    let linked: Vec<&str> = wblocks
        .iter()
        .filter(|b| b["type"] == "pagelink")
        .filter_map(|b| b["text"].as_str())
        .collect();
    assert!(linked.contains(&"[[DOC-GUIDE-GETTING-STARTED]]"), "welcome links to getting started as a pagelink: {linked:?}");
    assert!(linked.contains(&"[[DOC-GUIDE-AI]]"), "welcome links to the AI guide as a pagelink: {linked:?}");
    assert!(linked.len() >= 8, "welcome links every guide page as pagelinks: {linked:?}");
    assert!(!welcome["result"]["body"].as_str().unwrap().contains("](DOC-GUIDE-"), "no markdown-link syntax to page ids");

    // The guide demos features: a demo database with a relation and a rollup.
    let tables = call(&mut conn, &root, json!({"id":1,"cmd":"tables","args":{}}));
    let names: Vec<&str> = tables["result"]["tables"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).collect();
    assert!(
        names.contains(&"Clients")
            && names.contains(&"People")
            && names.contains(&"Projects")
            && names.contains(&"Tasks"),
        "demo databases present: {names:?}"
    );
    let sidebar = call(&mut conn, &root, json!({"id":1,"cmd":"sidebar","args":{}}));
    let side = sidebar["result"]["elements"].as_array().unwrap();
    for id in ["TBL-DEMO-CLIENTS", "TBL-DEMO-PEOPLE", "TBL-DEMO-PROJECTS", "TBL-DEMO-TASKS"] {
        let el = side.iter().find(|e| e["id"] == id).expect("demo database in sidebar");
        assert_eq!(el["section"], "SEC-DEMOS", "demo database in Demos section: {el}");
    }
    let demo_page = side.iter().find(|e| e["id"] == "DOC-GUIDE-ARCHITECTURE").expect("demo tour page");
    assert_eq!(demo_page["section"], "SEC-DEMOS", "demo tour page in Demos section: {demo_page}");

    let row_pages = call(&mut conn, &root, json!({"id":1,"cmd":"query","args":{"sql":"SELECT id FROM doc_ref WHERE active = 1 AND json_extract(properties_json, '$.row') IS NOT NULL ORDER BY id"}}));
    assert_eq!(row_pages["result"]["rows"].as_array().unwrap().len(), 30, "every demo row has a row page: {row_pages}");

    let clients = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-CLIENTS"}}));
    let ccols = clients["result"]["column_defs"].as_array().unwrap();
    assert!(ccols.iter().any(|c| c["key"] == "location" && c["config"]["prop_type"] == "place"), "demo place column: {ccols:?}");
    let c1 = clients["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEMO-C1").expect("demo client row");
    assert_eq!(c1["Project value"], 27000, "client project value rollup (18000 + 9000): {c1}");
    assert_eq!(c1["Projects"], 2, "client project count rollup: {c1}");
    assert!(c1["Location"].as_str().unwrap_or("").contains("Copenhagen"), "client location value: {c1}");
    let c1_page = c1["page"].as_str().expect("demo client row has a clickable page");
    assert_eq!(c1_page, "DOC-DEMO-CLIENT-01");
    let cp = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id": c1_page}}));
    assert_eq!(cp["ok"], true, "{cp}");
    assert_eq!(cp["result"]["row"]["table_id"], "TBL-DEMO-CLIENTS");
    assert_eq!(cp["result"]["row"]["row_id"], "ROW-DEMO-C1");
    let cviews = call(&mut conn, &root, json!({"id":1,"cmd":"views","args":{"tableId":"TBL-DEMO-CLIENTS"}}));
    assert!(cviews["result"]["views"].as_array().unwrap().iter().any(|v| v["name"] == "Industries" && v["layout"] == "board"), "client board view present: {cviews}");

    let people = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-PEOPLE"}}));
    let maya = people["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEMO-PERSON1").expect("demo person row");
    assert_eq!(maya["Assigned tasks"], 2, "person assigned tasks rollup: {maya}");
    let pviews = call(&mut conn, &root, json!({"id":1,"cmd":"views","args":{"tableId":"TBL-DEMO-PEOPLE"}}));
    let team = pviews["result"]["views"].as_array().unwrap().iter().find(|v| v["name"] == "Team").expect("people Team view");
    assert_eq!(team["layout"], "list", "people list view present: {pviews}");
    assert_eq!(team["group_by"]["field"], "role", "Team view is grouped by Role: {team}");
    let team_table = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-PEOPLE","viewId":"VIEW-DEMO-PEOPLE-TEAM"}}));
    assert_eq!(team_table["ok"], true, "{team_table}");
    assert_eq!(team_table["result"]["layout"], "list", "{team_table}");
    assert_eq!(team_table["result"]["total"], 16, "people list is long enough for grouping: {team_table}");
    let groups = team_table["result"]["groups"].as_array().expect("grouped Team rows");
    let group_counts: Vec<(&str, u64)> = groups.iter().map(|g| (g["label"].as_str().unwrap_or(""), g["total_rows"].as_u64().unwrap_or(0))).collect();
    assert_eq!(groups.len(), 4, "four role groups: {group_counts:?}");
    assert!(group_counts.contains(&("Designer", 4)), "{group_counts:?}");
    assert!(group_counts.contains(&("Developer", 5)), "{group_counts:?}");
    assert!(group_counts.contains(&("Project manager", 3)), "{group_counts:?}");
    assert!(group_counts.contains(&("Client contact", 4)), "{group_counts:?}");

    let proj = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-PROJECTS"}}));
    let prow = proj["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEMO-P1").expect("demo project row");
    assert_eq!(prow["Total points"], 8, "demo rollup sums task points (3 + 5): {prow}");
    let pcols = proj["result"]["column_defs"].as_array().unwrap();
    let status_col = pcols.iter().find(|c| c["key"] == "status").expect("demo status column");
    let opts = status_col["config"]["options"].as_array().expect("demo status options");
    assert!(opts.iter().any(|o| o["name"] == "Active" && o["color"] == "blue"), "demo select options have colors: {status_col}");
    assert!(pcols.iter().any(|c| c["key"] == "due"), "demo date column present: {pcols:?}");
    let proj_views = call(&mut conn, &root, json!({"id":1,"cmd":"views","args":{"tableId":"TBL-DEMO-PROJECTS"}}));
    assert!(proj_views["result"]["views"].as_array().unwrap().iter().any(|v| v["name"] == "Board" && v["layout"] == "board"), "demo board view present: {proj_views}");
    assert!(proj_views["result"]["views"].as_array().unwrap().iter().any(|v| v["name"] == "Active projects"), "demo filtered project view present: {proj_views}");
    // Viewing a saved view is read-only and works in the read-only guide:
    // explicit viewId selects it for this call; explicit null returns All rows.
    let board = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-PROJECTS","viewId":"VIEW-DEMO-PROJECTS-BOARD"}}));
    assert_eq!(board["ok"], true, "{board}");
    assert_eq!(board["result"]["layout"], "board", "{board}");
    assert_eq!(board["result"]["board"]["by"], "status", "{board}");
    let all_rows = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-PROJECTS","viewId":null}}));
    assert_eq!(all_rows["ok"], true, "{all_rows}");
    assert_eq!(all_rows["result"]["layout"], "table", "{all_rows}");
    let tasks = call(&mut conn, &root, json!({"id":1,"cmd":"table","args":{"tableId":"TBL-DEMO-TASKS"}}));
    let trow = tasks["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEMO-T1").expect("demo task row");
    assert_eq!(trow["Project"], json!(["Website redesign"]), "demo relation resolves the target title: {trow}");
    assert_eq!(trow["Assignee"], json!(["Maya Chen"]), "demo person relation resolves: {trow}");
    assert_eq!(trow["Tags"], json!(["design"]), "demo set column: {trow}");
    let trow_page = trow["page"].as_str().expect("demo task row has a clickable page");
    assert_eq!(trow_page, "DOC-DEMO-TASK-01");
    let tp = call(&mut conn, &root, json!({"id":1,"cmd":"page","args":{"id": trow_page}}));
    assert_eq!(tp["ok"], true, "{tp}");
    assert_eq!(tp["result"]["row"]["row_id"], "ROW-DEMO-T1");
    assert_eq!(trow["Remaining"], 0, "demo formula column computes a done task: {trow}");
    let t2 = tasks["result"]["rows"].as_array().unwrap().iter().find(|r| r["id"] == "ROW-DEMO-T2").expect("demo task row 2");
    assert_eq!(t2["Remaining"], 5, "demo formula column computes an open task: {t2}");
    let tviews = call(&mut conn, &root, json!({"id":1,"cmd":"views","args":{"tableId":"TBL-DEMO-TASKS"}}));
    assert!(tviews["result"]["views"].as_array().unwrap().iter().any(|v| v["name"] == "Open tasks"), "demo filtered view present: {tviews}");

    // Mutations are rejected in the read-only guide workspace.
    let w = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"page","title":"X"}}));
    assert_eq!(w["ok"], false, "{w}");
    assert!(w["error"].as_str().unwrap().contains("read-only"), "{w}");
}

#[test]
fn guide_command_reference_covers_every_protocol_command() {
    let text = guide_text();
    let cmds = protocol_commands();
    assert!(cmds.len() >= 30, "parser found too few commands: {cmds:?}");
    for cmd in &cmds {
        // The command reference page lists commands as `cmd` in table rows /
        // inline code; require a word-boundary mention.
        let needle = format!("`{cmd}`");
        assert!(
            text.contains(&needle) || text.contains(&format!("{cmd} ")) || text.contains(&format!("{cmd}\n")),
            "docs/guide is missing protocol command `{cmd}` — update docs/guide/docs/07-commands.md"
        );
    }
    // Mention locking + read-only rules somewhere in the guide.
    assert!(text.contains("readonly"), "guide mentions workspace readonly");
    assert!(text.contains("set_locked"), "guide mentions locking");
    assert!(text.contains("locked"), "guide mentions locked pages/databases");
}
