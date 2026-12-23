//! baseless-core: NDJSON protocol over stdio.
//! Usage: baseless-core --root <sync-root> [--index <index.sqlite>]
use baseless_core::{db, protocol};
use std::io::{self, BufRead, Write};
use std::path::PathBuf;

fn main() {
    let mut root: Option<PathBuf> = None;
    let mut index = None;
    let mut mcp = false;
    let mut recents = None;
    let mut app_prefs = None;
    let mut active_file = None;
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--root" => root = Some(PathBuf::from(args.next().unwrap_or_default())),
            "--index" => index = args.next().map(PathBuf::from),
            "--mcp" => mcp = true,
            "--recents" => recents = args.next().map(PathBuf::from),
            "--app-prefs" => app_prefs = args.next().map(PathBuf::from),
            "--active-file" => active_file = args.next().map(PathBuf::from),
            _ => {}
        }
    }
    if mcp {
        baseless_core::mcp::run(baseless_core::mcp::McpOptions { root, index, recents, app_prefs, active_file });
        return;
    }
    let root = root.unwrap_or_else(|| PathBuf::from("."));
    let index_path = index.unwrap_or_else(|| root.join("local/index.sqlite"));
    let mut conn = match db::open(&index_path) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("baseless-core: cannot open index {}: {e}", index_path.display());
            std::process::exit(1);
        }
    };

    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let resp = match serde_json::from_str::<serde_json::Value>(&line) {
            Ok(req) => protocol::handle_request(&mut conn, &root, &req),
            Err(e) => serde_json::json!({"id": null, "ok": false, "error": format!("bad json: {e}")}),
        };
        if writeln!(out, "{}", resp).is_err() || out.flush().is_err() {
            break;
        }
    }
}
