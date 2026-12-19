# Library (flat list of all pages & databases) and orphans — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every workspace a flat **Library** view listing all pages and databases (with a Source column, and **Parentless** / **Unreferenced** orphan filters), and add an `orphan` delete mode beside today's `cascade`.

**Architecture:** Core adds a derived `page_links` table (body `[[id]]` links) rebuilt in `scan_docs`, and `create::library(conn)` that classifies candidates as parentless/unreferenced from `doc_ref` + `tables` + `page_links` + `edges` + parent fields, and an optional `mode` on `delete_element`. The renderer adds a `library` tab kind (with pure helpers in `electron/renderer/library-model.js`) and a two-button delete dialog when descendants exist. No op-log / frontmatter / workspace.json format change; no persisted orphan state.

**Tech Stack:** Rust (`rusqlite`, `serde_json`), vanilla JS Electron renderer (ES modules), Node test runner with `tsx` for TS/JS tests, `node:test` + TS typecheck (`npm run typecheck`).

**Spec:** `docs/superpowers/specs/2026-12-19-library-and-orphans-design.md`

## Global Constraints

- No change to `log/*.ndjson`, `docs/*.md` frontmatter, or `workspace.json` formats. Parentless = page frontmatter `parent` absent/empty, `tables.parent_id` NULL/empty.
- `page_links` is derived SQLite read-model data, rebuilt on `scan_docs`, never persisted to the op-log; it is `CREATE TABLE IF NOT EXISTS` in `core/src/db.rs::SCHEMA` (existing indexes get it on next `db::open`).
- `library` is a read-only protocol command: add `"library"` to `protocol.rs::is_read_only` so it works in a read-only workspace and never writes.
- Row pages (frontmatter `row: ROW-…` whose parent is a live table and whose row is live — use the existing `page_row_link(conn, &fm)`) are excluded from the Library list and from orphan candidates.
- `delete_element` default mode is `"cascade"` (existing behaviour unchanged). Invalid mode is an error.
- `delete_element` orphan mode never scrubs `[[id]]` links from other pages, never deletes non-row descendants; it clears descendants' parents (page: remove `parent`; database: `parent_id` = `""`). Locked descendants are skipped (parent not written, not in `orphaned_ids`).
- TDD: for every task, write the failing test, run it, observe the expected failure, implement, run the full suites (`cargo test --manifest-path core/Cargo.toml`, `npm run test:ts`, `npm run typecheck`), then commit one logical change.
- Existing conventions: `create::write_and_ingest`, `create::local_op_node`, `create::save_page` (override null removes a frontmatter property), `create::write_table_fields_segment` (private to `create.rs`), `db::scan_docs`. Never stamp `"local"` or manual `prev_segment_ids`.
- Guide (`docs/guide/docs/`) and a new ADR land in the final task; bump `docs/guide/workspace.json` `version` and `package.json` `version` (currently both `0.1.50` → `0.1.51`).
- Do not commit `core/target/`, `node_modules/`, `*.sqlite*`, `.baseless/`, `dist/`, or `samples/acme` local data. (The working tree may already contain untracked sample data — never `git add -A`; add only the files named in each commit.)

## Review Focus

- Row pages of a database that is orphan-deleted: rows and row pages must still be deleted, while a non-row child page/database under that database must survive parentless (not deleted, not link-scrubbed).
- Locked child page or database under an orphan-deleted parent: it must not be modified (stays with its old parent) and must not appear in `orphaned_ids`.
- Unreferenced fixpoint with cycles: two child pages linking only to each other are both unreferenced; a page linked only by one of them is also unreferenced; a page linked by a sidebar root page (parentless/sectioned) is referenced.
- Relation edges from a row: a row's `edge_ref` value pointing at a page means that page is referenced (source = the row's owning database), even if that database is itself only parent-linked; a deleted row's edge (`edges.deleted = 1`) must not count.
- Empty / missing inputs: `library` on an empty workspace returns `{elements: []}`; title-less or NULL-title pages/databases sort deterministically (title `""`, then id) and never panic.
- `delete_element` orphan when the element has no descendants: works like a normal delete (returns `orphaned_ids: []`), and deleting a missing element errors as before.

---

### Task 1: Derived `page_links` table in `scan_docs`

**Files:**
- Modify: `core/src/db.rs` (SCHEMA around line 92; `struct Doc` and `scan_docs` around lines 1219–1358)
- Create: `core/tests/library.rs` (first test only)

**Interfaces:**
- Consumes: `scan_docs(conn, sync_root)`, `db::open`, `create::create_page`, `create::save_page`.
- Produces: SQLite table `page_links (from_id TEXT NOT NULL, to_id TEXT NOT NULL, PRIMARY KEY (from_id, to_id))`; `db::extract_page_links(body: &str) -> Vec<String>` (pub, chars alphanumeric/`-`/`_` inside `[[…]]`, deduped, order-preserving).

- [ ] **Step 1: Write the failing test** in `core/tests/library.rs`

```rust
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
fn call(conn: &mut rusqlite::Connection, root: &std::path::Path, req: Value) -> Value {
    handle_request(conn, root, &req)
}
fn ok(conn: &mut rusqlite::Connection, root: &std::path::Path, cmd: &str, args: Value) -> Value {
    let r = call(conn, root, json!({"id": 1, "cmd": cmd, "args": args}));
    assert_eq!(r["ok"], true, "{cmd}: {r}");
    r["result"].clone()
}

#[test]
fn scan_docs_indexes_body_page_links_and_refreshes_on_edit() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "A"}))["id"].as_str().unwrap().to_string();
    let b = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "B"}))["id"].as_str().unwrap().to_string();
    let c = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "C"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": a, "title": "A", "body": format!("See [[{b}]] and [[{c}]] twice [[{b}]] not [[bad id]].\n")}));
    let links = |conn: &rusqlite::Connection, from: &str| -> Vec<String> {
        conn.prepare("SELECT to_id FROM page_links WHERE from_id = ?1 ORDER BY to_id").unwrap()
            .query_map([from], |r| r.get::<_, String>(0)).unwrap().filter_map(|r| r.ok()).collect()
    };
    assert_eq!(links(&conn, &a), vec![b.clone(), c.clone()]);
    // body edit removes old links and adds new ones; self-link allowed
    ok(&mut conn, &root, "save_page", json!({"id": a, "title": "A", "body": format!("Only [[{a}]] now.\n")}));
    assert_eq!(links(&conn, &a), vec![a.clone()]);
    // db::extract_page_links dedupes and filters ids
    assert_eq!(db::extract_page_links("[[DOC-1]] [[DOC-1]] [[DOC-2]] [[x y]] [[]]"), vec!["DOC-1".to_string(), "DOC-2".to_string()]);
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --manifest-path core/Cargo.toml --test library`
Expected: FAIL — compile error `cannot find function extract_page_links` (or no such table `page_links`).

- [ ] **Step 3: Implement**

In `core/src/db.rs`:
- Add to `SCHEMA` right after `CREATE INDEX IF NOT EXISTS idx_refs_active ...`:
  `CREATE TABLE IF NOT EXISTS page_links (from_id TEXT NOT NULL, to_id TEXT NOT NULL, PRIMARY KEY (from_id, to_id));`
- Add `pub fn extract_page_links(body: &str) -> Vec<String>`: scan for `[[`, find matching `]]`, trim; keep ids that are non-empty and every char `is_ascii_alphanumeric() || c == '-' || c == '_'`; dedupe preserving first-seen order. Use `char_indices`/byte offsets safely (skip malformed openings rather than panicking).
- In `scan_docs`: keep the body text already parsed (`let (valid, fm, body) = crate::frontmatter::parse(&text);` — rename `_body` to `body` and add `body_links: Vec<String>` to `struct Doc`, filled with `extract_page_links(body)` for every doc with a non-empty id, including losing conflict copies; the winner's links are used).
- Inside the existing `tx` after the `doc_ref` upserts: `tx.execute("DELETE FROM page_links", [])?;` then for each id group's winner doc insert `(from_id = winner.id, to_id)` for each link with `INSERT OR IGNORE`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path core/Cargo.toml --test library` and `cargo test --manifest-path core/Cargo.toml`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add core/src/db.rs core/tests/library.rs
git commit -m "feat(db): index page-body [[id]] links in derived page_links table"
```

---

### Task 2: `create::library(conn)` and the `library` protocol command (parentless + unreferenced)

**Files:**
- Modify: `core/src/create.rs` (new functions after `sidebar`, around line 260; `pub fn page_row_link` is at line 1960 — declare/expose as needed)
- Modify: `core/src/protocol.rs` (add `"library"` to `is_read_only`; add `"library" => crate::create::library(conn),` next to `"sidebar"`)
- Modify: `core/tests/library.rs` (append tests)

**Interfaces:**
- Consumes: `page_links` table (Task 1), `doc_ref`, `tables`, `edges`, `page_row_link(conn, &fm)`.
- Produces: `pub fn create::library(conn: &Connection) -> Result<Value, String>` returning `{"elements": [ ... ]}`; each element object:
  `{id, kind: "page"|"database", title, parent_id: string|null, parent_title: string|null, parent_kind: "page"|"database"|null, created_at: string|null, updated_at: string|null, parentless: bool, unreferenced: bool, icon, icon_image, icon_color, favorite: bool}`
  sorted by `title.to_lowercase()` then `id` (missing/NULL title = `""`). Read command `library` with `{}`.
- Reference edges (source → target): parent edge (parent id → child id, when parent is a candidate/parent element), `page_links.from_id → page_links.to_id`, live `edges` (`deleted = 0 AND overlay = ''`) with source = `from_id` if `from_id` is a live page, else (from_id is a live row) the row's live `tables.id` in `rows`, target = `to_id`. Only edges whose source and target are both candidates participate; a row's `from_id` is mapped to its owning table's candidate id first, and a source that is a row page is ignored (row pages are not candidates and their rows' edges are already attributed to the owning database).
- Anchored elements (seed): candidates that are parentless (`parent_id` null/empty) or have a non-empty `section` (root sidebar membership). Fixpoint: `orphans = all candidates not anchored`; loop until no change: remove `x` from `orphans` if some edge `s → x` has `s ∉ orphans`. `unreferenced` = id in `orphans`.
- `parentless` = `parent_id` null or empty string. `unreferenced` = id in `orphans`.

- [ ] **Step 1: Write the failing tests** in `core/tests/library.rs`

```rust
fn lib(conn: &mut rusqlite::Connection, root: &std::path::Path) -> Vec<Value> {
    ok(conn, root, "library", json!({}))["elements"].as_array().unwrap().clone()
}
fn lib_item(conn: &mut rusqlite::Connection, root: &std::path::Path, id: &str) -> Value {
    lib(conn, root).into_iter().find(|e| e["id"] == id).unwrap_or_else(|| panic!("{id} not in library"))
}

#[test]
fn library_lists_pages_and_databases_with_parent_and_flags() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Alpha"}))["id"].as_str().unwrap().to_string();
    let child = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Beta child", "parent_id": a}))["id"].as_str().unwrap().to_string();
    let dbid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Gamma DB"}))["id"].as_str().unwrap().to_string();
    let els = lib(&mut conn, &root);
    let ids: Vec<&str> = els.iter().map(|e| e["id"].as_str().unwrap()).collect();
    assert!(ids.contains(&a.as_str()) && ids.contains(&child.as_str()) && ids.contains(&dbid.as_str()), "{ids:?}");
    // sorted by title lowercase
    assert_eq!(ids, vec![a.as_str(), child.as_str(), dbid.as_str()]);
    let ca = lib_item(&mut conn, &root, &a);
    assert_eq!(ca["kind"], "page");
    assert_eq!(ca["parent_id"], Value::Null);
    assert_eq!(ca["parent_title"], Value::Null);
    assert_eq!(ca["parent_kind"], Value::Null);
    assert_eq!(ca["parentless"], true, "{ca}");
    assert!(ca["created_at"].is_string(), "{ca}");
    let cc = lib_item(&mut conn, &root, &child);
    assert_eq!(cc["parent_id"], a.as_str());
    assert_eq!(cc["parent_title"], "Alpha");
    assert_eq!(cc["parent_kind"], "page");
    assert_eq!(cc["parentless"], false);
    let cd = lib_item(&mut conn, &root, &dbid);
    assert_eq!(cd["kind"], "database");
    assert_eq!(cd["parentless"], true);
    // Root (parentless) and Database (parentless) are anchored seed -> referenced; the child is referenced via its parent edge.
    assert_eq!(ca["unreferenced"], false, "{ca}");
    assert_eq!(cc["unreferenced"], false, "{cc}");
    assert_eq!(cd["unreferenced"], false, "{cd}");
    // empty workspace
    let empty_root = tmp_root();
    let mut econn = db::open(&empty_root.join("local/index.sqlite")).unwrap();
    assert!(lib(&mut econn, &empty_root).is_empty());
}

#[test]
fn library_excludes_row_pages() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Tasks"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    let r = ok(&mut conn, &root, "add_row", json!({"tableId": tid}));
    let pid = r["page"].as_str().unwrap().to_string();
    let els = lib(&mut conn, &root);
    assert!(els.iter().any(|e| e["id"] == tid.as_str()), "db listed");
    assert!(!els.iter().any(|e| e["id"] == pid.as_str()), "row page hidden: {els:?}");
}

#[test]
fn library_unreferenced_ignores_links_from_unreferenced_sources() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    // A parent cycle (p1.parent = p2, p2.parent = p1) with no parentless/sectioned member is unanchored.
    let p1 = "DOC-P1".to_string();
    let p2 = "DOC-P2".to_string();
    let c = "DOC-CHILD".to_string();
    fs::write(root.join("docs").join(format!("{p1}.md")), format!("---\nid: {p1}\ntitle: P1\nparent: {p2}\n---\n[[{c}]]\n")).unwrap();
    fs::write(root.join("docs").join(format!("{p2}.md")), format!("---\nid: {p2}\ntitle: P2\nparent: {p1}\n---\n")).unwrap();
    fs::write(root.join("docs").join(format!("{c}.md")), format!("---\nid: {c}\ntitle: Child\nparent: {p1}\n---\n")).unwrap();
    ok(&mut conn, &root, "ingest", json!({}));
    // p1/p2 have parents (not anchored); the p1<->p2 cycle has no anchored member => unreferenced; c is linked only by p1 and parented by p1 => unreferenced.
    for id in [&p1, &p2, &c] {
        assert_eq!(lib_item(&mut conn, &root, id)["unreferenced"], true, "{id}");
    }
    // An anchored page (parentless) links to p1: p1 becomes referenced, then p2 (parent edge p1 -> p2) and c (link p1 -> c).
    let anchor = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Anchor"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": anchor, "title": "Anchor", "body": format!("[[{p1}]]")}));
    for id in [&p1, &p2, &c] {
        assert_eq!(lib_item(&mut conn, &root, id)["unreferenced"], false, "{id}");
    }
    assert_eq!(lib_item(&mut conn, &root, &anchor)["unreferenced"], false);
}

#[test]
fn library_unreferenced_cycle_stays_unreferenced() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let x = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "X"}))["id"].as_str().unwrap().to_string();
    let y = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Y"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "save_page", json!({"id": x, "title": "X", "body": format!("[[{y}]]")}));
    ok(&mut conn, &root, "save_page", json!({"id": y, "title": "Y", "body": format!("[[{x}]]")}));
    // Both are parentless (anchored) => referenced.
    assert_eq!(lib_item(&mut conn, &root, &x)["unreferenced"], false);
    assert_eq!(lib_item(&mut conn, &root, &y)["unreferenced"], false);
}

#[test]
fn row_relation_edges_reference_their_target_from_the_owning_database() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let target = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Target"}))["id"].as_str().unwrap().to_string();
    let tid = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Links"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "ingest", json!({}));
    ok(&mut conn, &root, "add_column", json!({"tableId": tid, "key": "rel", "label": "Rel", "field_type": "edge_ref"}));
    let row = ok(&mut conn, &root, "add_row", json!({"tableId": tid}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": row, "key": "rel", "value": [target]}));
    // Links is referenced by a page; Target is referenced via the row's relation (source = Links); the row page is hidden and does not count as a reference.
    let hub = ok(&mut conn, &root, "create", json!({"kind": "page", "title": "Hub"}))["id"].as_str().unwrap().to_string();
    let seed = ok(&mut conn, &root, "create", json!({"kind": "database", "title": "Seed"}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "add_column", json!({"tableId": seed, "key": "rel", "label": "Rel", "field_type": "edge_ref"}));
    let srow = ok(&mut conn, &root, "add_row", json!({"tableId": seed}))["id"].as_str().unwrap().to_string();
    ok(&mut conn, &root, "set_cell", json!({"rowId": srow, "key": "rel", "value": [hub]}));
    ok(&mut conn, &root, "save_page", json!({"id": hub, "title": "Hub", "body": format!("[[{tid}]]")}));
    // Seed is parentless (anchored) -> its row edge references Hub -> Hub links Links -> Links' row edge references Target.
    assert_eq!(lib_item(&mut conn, &root, &seed)["unreferenced"], false);
    assert_eq!(lib_item(&mut conn, &root, &hub)["unreferenced"], false);
    assert_eq!(lib_item(&mut conn, &root, &tid)["unreferenced"], false);
    assert_eq!(lib_item(&mut conn, &root, &target)["unreferenced"], false);
    // Deleting a row's edge (tombstone / deleted edge) makes Target unreferenced again.
    ok(&mut conn, &root, "set_cell", json!({"rowId": row, "key": "rel", "value": []}));
    assert_eq!(lib_item(&mut conn, &root, &target)["unreferenced"], true, "deleted row edge does not count");
}

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path core/Cargo.toml --test library`
Expected: FAIL — `library` command unknown (`ok` assertion fails: `library: {"ok":false,...}`).

- [ ] **Step 3: Implement**

In `core/src/protocol.rs`: add `"library"` to the `is_read_only` `matches!` list; add `"library" => crate::create::library(conn),` after the `"sidebar"` arm.

In `core/src/create.rs`, add:

Function: `pub fn library(conn: &Connection) -> Result<Value, String>`.

Steps inside: query `doc_ref WHERE active = 1` (id, title, properties_json) and `tables WHERE deleted = 0 AND overlay = ''` (id, name, icon, icon_image, icon_color, favorite, parent_id, section). Also read each active page's `section` from its properties. For each page parse `properties_json`; skip if `page_row_link(conn, &fm_props)` matches (note `page_row_link` takes a `serde_json::Map`; build one from the properties object — it only needs `row` and `parent`). Build candidate records `(id, kind, title, parent_id, created_at, updated_at, icon, icon_image, icon_color, favorite)`. Database `created_at` may be NULL (tables schema has no created_at; use `Value::Null`). Title fallback `""`. Build id→index map; resolve `parent_title`/`parent_kind` from candidates (None when parent null/empty or not a live candidate). Build edge list: parent edges (parent → child); `page_links` edges; `edges WHERE deleted = 0 AND overlay = ''` with source mapping: if `from_id` is a candidate page id → itself; else look up `SELECT table_id FROM rows WHERE id = ?1 AND deleted = 0 AND overlay = ''` → candidate table id; ignore if none. Keep edges whose both ends are candidate ids. Fixpoint as above (`BTreeSet` of orphan ids; loop). Set `parentless = parent_id.is_none_or(|p| p.is_empty())`, `unreferenced = orphans.contains(id)`. Sort by `(title.to_lowercase(), id)`. Return `json!({"elements": ...})`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path core/Cargo.toml --test library` and full `cargo test --manifest-path core/Cargo.toml`
Expected: PASS. (Read-only workspace: `library` must still work — add a tiny assertion in a test by setting `workspace.json` readonly via `baseless_core::workspace::set_readonly(root, true)` if such helper exists; otherwise skip.)

- [ ] **Step 5: Commit**

```bash
git add core/src/create.rs core/src/protocol.rs core/tests/library.rs docs/guide/docs/07-commands.md
git commit -m "feat(library): flat library command with parentless and unreferenced flags"
```

---

### Task 3: `delete_element` mode `cascade` | `orphan`

**Files:**
- Modify: `core/src/create.rs` (`delete_element` at line 835)
- Modify: `core/src/protocol.rs` (`"delete_element"` arm at line ~298)
- Modify: `core/tests/delete.rs` (append tests)

**Interfaces:**
- Consumes: `delete_element(sync_root, conn, kind, id)` existing behaviour; `child_elements`, `page_row_link`, `clear_row_page`, `save_page`, `write_table_fields_segment`, `write_segment_ops`, `local_op_node`.
- Produces: `pub fn delete_element_mode(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, mode: &str) -> Result<Value, String>` and keep `pub fn delete_element(...)` as a wrapper calling it with `"cascade"`. Protocol `delete_element` reads optional `args.mode` (string; default `"cascade"`; anything else → Err `"unknown delete mode: <m>"`). Response gains `"orphaned_ids": [..]` for orphan mode (`[]` for cascade; `"deleted_ids"` lists only actually deleted ids). Orphan mode: delete only the target element (page file removed + row-page link cleared via `clear_row_page` as today; database → table `del` segment as today, which does NOT delete its rows/row pages by itself — implement deleting the database's own rows and row pages explicitly: for each `rows` of that table, write `row del` op + remove its row page file; do not touch non-row descendants). Then for every descendant of the target (collected with the existing `child_elements` recursion, excluding row pages): if not locked, clear its parent (page: `save_page` with override `{"parent": Value::Null}` and same title/body; database: `write_table_fields_segment(..., {"parent_id": ""})`), add to `orphaned_ids`; if locked skip. No `cleanup_links_to_deleted` call in orphan mode (links to the target itself also remain — `orphan` never scrubs). Still ingest/scan docs after. Cascade path unchanged except response now includes `orphaned_ids: []`.

- [ ] **Step 1: Write the failing tests** in `core/tests/delete.rs`

```rust
#[test]
fn deleting_a_page_in_orphan_mode_keeps_children_parentless_and_keeps_links() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None, "");
    let b = mk_page(&mut conn, &root, "B", Some(&a), "body b");
    let db = call(&mut conn, &root, json!({"id":3,"cmd":"create","args":{"kind":"database","title":"DB child","parent_id": b}}))["result"]["id"].as_str().unwrap().to_string();
    let link = mk_page(&mut conn, &root, "Link", None, &format!("see [[{b}]]"));
    call(&mut conn, &root, json!({"id":4,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": a, "mode":"orphan"}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["deleted"], true);
    let deleted: Vec<&str> = r["result"]["deleted_ids"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
    assert_eq!(deleted, vec![a.as_str()]);
    let orphaned: Vec<&str> = r["result"]["orphaned_ids"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
    assert!(orphaned.contains(&b.as_str()) && orphaned.contains(&db.as_str()), "{orphaned:?}");
    // a is gone, b and db still exist and are now parentless
    assert_eq!(call(&mut conn, &root, json!({"id":11,"cmd":"page","args":{"id": a}}))["ok"], false);
    let pg = call(&mut conn, &root, json!({"id":12,"cmd":"page","args":{"id": b}}));
    assert_eq!(pg["ok"], true, "{pg}");
    assert!(pg["result"]["properties"].get("parent").map(|v| v.is_null()).unwrap_or(true), "parent cleared: {pg}");
    let t = call(&mut conn, &root, json!({"id":13,"cmd":"table","args":{"tableId": db}}));
    assert_eq!(t["ok"], true, "{t}");
    let els = call(&mut conn, &root, json!({"id":14,"cmd":"sidebar"}))["result"]["elements"].as_array().unwrap().clone();
    let db_el = els.iter().find(|e| e["id"] == db.as_str()).unwrap();
    assert!(db_el["parent_id"].is_null(), "db parent cleared: {db_el}");
    // links to b kept in the link page body
    let lp = call(&mut conn, &root, json!({"id":15,"cmd":"page","args":{"id": link}}));
    assert!(lp["result"]["body"].as_str().unwrap().contains(&format!("[[{b}]]")), "{lp}");
}

#[test]
fn deleting_a_database_in_orphan_mode_removes_rows_and_keeps_non_row_children() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let did = call(&mut conn, &root, json!({"id":1,"cmd":"create","args":{"kind":"database","title":"DB"}}))["result"]["id"].as_str().unwrap().to_string();
    call(&mut conn, &root, json!({"id":2,"cmd":"ingest"}));
    let row = call(&mut conn, &root, json!({"id":3,"cmd":"add_row","args":{"tableId": did}}))["result"].clone();
    let row_page = row["page"].as_str().unwrap().to_string();
    let child = "DOC-CHILDDB".to_string();
    fs::write(root.join("docs").join(format!("{child}.md")), format!("---\nid: {child}\ntitle: Kid\nparent: {did}\n---\n")).unwrap();
    call(&mut conn, &root, json!({"id":4,"cmd":"ingest"}));
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"database","id": did, "mode":"orphan"}}));
    assert_eq!(r["ok"], true, "{r}");
    // db gone, row + row page gone, child page survives parentless
    assert_eq!(call(&mut conn, &root, json!({"id":11,"cmd":"table","args":{"tableId": did}}))["ok"], false);
    assert_eq!(call(&mut conn, &root, json!({"id":12,"cmd":"page","args":{"id": row_page}}))["ok"], false, "row page removed with the database");
    let cp = call(&mut conn, &root, json!({"id":13,"cmd":"page","args":{"id": child}}));
    assert_eq!(cp["ok"], true, "{cp}");
    assert!(cp["result"]["properties"].get("parent").map(|v| v.is_null()).unwrap_or(true), "{cp}");
}

#[test]
fn deleting_in_orphan_mode_skips_locked_children_and_rejects_unknown_mode() {
    let root = tmp_root();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let a = mk_page(&mut conn, &root, "A", None, "");
    let b = mk_page(&mut conn, &root, "B", Some(&a), "");
    call(&mut conn, &root, json!({"id":2,"cmd":"set_locked","args":{"kind":"page","id": b, "locked": true}}));
    let r = call(&mut conn, &root, json!({"id":10,"cmd":"delete_element","args":{"kind":"page","id": a, "mode":"orphan"}}));
    assert_eq!(r["ok"], true, "{r}");
    let orphaned = r["result"]["orphaned_ids"].as_array().unwrap();
    assert!(!orphaned.iter().any(|v| v == b.as_str()), "locked child not re-parented: {orphaned:?}");
    let pg = call(&mut conn, &root, json!({"id":11,"cmd":"page","args":{"id": b}}));
    assert_eq!(pg["result"]["properties"]["parent"], a.as_str(), "locked page untouched");
    let bad = call(&mut conn, &root, json!({"id":12,"cmd":"delete_element","args":{"kind":"page","id": b, "mode":"nope"}}));
    assert_eq!(bad["ok"], false, "{bad}");
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --manifest-path core/Cargo.toml --test delete`
Expected: FAIL — orphan mode currently cascades (child page gone / `orphaned_ids` missing), bad mode ignored (`ok: true`).

- [ ] **Step 3: Implement**

In `protocol.rs` `"delete_element"`: `let mode = args.get("mode").and_then(|v| v.as_str()).unwrap_or("cascade"); crate::create::delete_element_mode(sync_root, conn, kind, id, mode)`.

In `create.rs`: keep the existing cascade body; in orphan mode reuse the existence/lock checks for the target, then (a) delete the target: page → remove file (+ `clear_row_page` if `page_row_link`), database → write `table del` op after deleting each live row of the table the same way `delete_row` does (`delete_row` calls `ensure_table_unlocked`/`ensure_page_unlocked` — call it in a loop before the table del, or inline the ops), ingest; (b) collect descendants with `child_elements` recursion *before* deleting anything (so parent links are still visible), filter out row pages (a child page with `page_row_link` — only skip when its parent is a table; simply check `page_row_link(conn, &fm)` where a map is available, else keep), then for each descendant: skip locked; page → read title/body, `save_page(..., Some(&json!({"parent": Value::Null})), None)`; database → `write_table_fields_segment(..., json!({"parent_id": ""}))`; push id to `orphaned_ids`; ingest + `scan_docs`; return `{"id", "deleted": true, "deleted_ids": [id (plus rows? no, only element ids)], "orphaned_ids"}`. Cascade returns the same shape with `"orphaned_ids": []`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --manifest-path core/Cargo.toml --test delete` and full `cargo test --manifest-path core/Cargo.toml`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add core/src/create.rs core/src/protocol.rs core/tests/delete.rs
git commit -m "feat(delete): orphan delete mode keeps descendants parentless in the Library"
```

---

### Task 4: Pure renderer library model (`library-model.js`) + tests

**Files:**
- Create: `electron/renderer/library-model.js`
- Create: `test/library.test.ts`

**Interfaces:**
- Consumes: elements from `library` command (fields above).
- Produces: `filterLibraryElements(elements, { filter = "all", query = "" }) -> elements[]` where `filter` ∈ `"all" | "parentless" | "unreferenced"`, query is a case-insensitive substring match on title or id; `sortLibraryElements(elements) -> elements[]` (title lowercase then id); `libraryFilters() -> [{id,label}]` = `[{id:"all",label:"All"},{id:"parentless",label:"Parentless"},{id:"unreferenced",label:"Unreferenced"}]`; `formatLibraryDate(iso) -> string` (ISO date string → `YYYY-MM-DD`, null/invalid → `"—"`).

- [ ] **Step 1: Write the failing test** `test/library.test.ts`

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { filterLibraryElements, sortLibraryElements, libraryFilters, formatLibraryDate } from "../electron/renderer/library-model.js";

const E = (id: string, title: string, extra: any = {}) => ({ kind: "page", id, title, parent_id: null, parent_title: null, parent_kind: null, parentless: true, unreferenced: true, created_at: null, updated_at: null, ...extra });

test("filterLibraryElements: all / parentless / unreferenced / query", () => {
  const els = [E("a", "Alpha"), E("b", "Beta", { parent_id: "a", parentless: false, unreferenced: false }), E("c", "Gamma", { unreferenced: false, parentless: true })];
  assert.deepEqual(filterLibraryElements(els, { filter: "all" }).map((e: any) => e.id), ["a", "b", "c"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "parentless" }).map((e: any) => e.id), ["a", "c"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "unreferenced" }).map((e: any) => e.id), ["a"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "all", query: "BET" }).map((e: any) => e.id), ["b"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "unreferenced", query: "beta" }), []);
  assert.deepEqual(filterLibraryElements(null, { filter: "all" }), []);
});

test("sortLibraryElements sorts by title lowercase then id, missing title last-safe", () => {
  const els = [E("2", "beta"), E("1", "Beta"), E("3", ""), E("4", null as any)];
  assert.deepEqual(sortLibraryElements(els).map((e: any) => e.id), ["3", "4", "1", "2"]);
});

test("libraryFilters returns the three filters; formatLibraryDate", () => {
  assert.deepEqual(libraryFilters().map((f: any) => f.id), ["all", "parentless", "unreferenced"]);
  assert.equal(formatLibraryDate("2026-12-19T12:34:56Z"), "2026-12-19");
  assert.equal(formatLibraryDate(null), "—");
  assert.equal(formatLibraryDate("garbage"), "—");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:ts`
Expected: FAIL — cannot find module `../electron/renderer/library-model.js`.

- [ ] **Step 3: Implement `electron/renderer/library-model.js`** (plain ES module, same style as `sidebar-model.js`; no DOM).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:ts && npm run typecheck`
Expected: PASS, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add electron/renderer/library-model.js test/library.test.ts
git commit -m "feat(library): pure library filter/sort model with tests"
```

---

### Task 5: Library view in the renderer + delete dialog cascade/orphan choice

**Files:**
- Modify: `electron/renderer/app.js` (import from `./library-model.js` near line 14; `state` around line 160; `deleteElement`/`sidebarAction` around lines 920–975; `renderTopStrip` ~10543, `renderMainContent` ~10607; `openElement`/`switchTab`/`loadElement` ~190–290; initial load ~11650; `defaultTypeIcon` ~1176; `refresh` ~301)
- Modify: `electron/renderer/styles.css` (library table styles; add near other table/list styles)

**Interfaces:**
- Consumes: protocol `library {}` (Task 2), `delete_element {kind, id, mode}` (Task 3), `library-model.js` helpers (Task 4), existing `openElement`, `refresh`, `render`, `el`, `defaultTypeIcon`, `confirmDialog`.
- Produces: `state.library` = `{ elements: [], filter: "all", query: "" }`; `state.selection = { kind: "library" }`; `async function loadLibrary()`; `function renderLibraryView()`; `async function openLibrary()` (creates/activates a `{ kind: "library", id: "library", title: "Library" }` tab); sidebar footer/workspace menu gets a "Library" entry via a sidebar button near the top (e.g. under the search box: a row `Library` calling `openLibrary()`); `openElement`/`loadElement`/`switchTab`/`goHistory`/`reopenSelection`/`syncActiveTabTitle` handle `kind === "library"` (tab title "Library", icon `defaultTypeIcon("library")` or a material icon `library_books`); `deleteElement(kind, id, mode)` sends `mode`; `sidebarAction("delete")` shows a new `confirmDeleteDialog(name, descendantsCount)` returning `"cascade" | "orphan" | null` with two buttons "Delete child elements" and "Keep child elements in Library" (plus Cancel) when `descendants.length > 0`, else the existing single confirm with `mode: "cascade"`.

- [ ] **Step 1: Add UI wiring** as described: `loadLibrary` calls `api.request("library")`, sets `state.library.elements = r.ok ? r.result.elements : []`, then `state.selection = { kind: "library" }`; `renderLibraryView` renders `<main class="main"><div class="page-container" style="max-width:none">` with an `<h1>Library</h1>`, filter chips from `libraryFilters()` reflecting `state.library.filter`, a search input bound to `state.library.query` (re-render list only), and a table with columns Name (icon via `renderIconEl` or `defaultTypeIcon` + title button calling `openElement(e.kind, e.id)`), Source (parent_title or "—"; clicking opens parent), Created (`formatLibraryDate(created_at)`), Last edited (`formatLibraryDate(updated_at)`); rows from `sortLibraryElements(filterLibraryElements(elements, ...))`; show an empty-state message when no elements match. Add `"library"` handling in `renderMainContent` before welcome, in `loadElement` (call `loadLibrary()`), `syncActiveTabTitle` (no-op), `renderTopStrip` (no element lookup needed — icon `defaultTypeIcon("library", "tab-icon-default")`), and ensure `refresh()` also refreshes `state.library.elements` when the active selection is library (or simply always fetch in `refresh()` when `state.library.elements.length >= 0` is too costly — fetch only if `state.selection.kind === "library"` or after mutations; simplest: re-fetch in `refresh()` unconditionally is acceptable for now).
- [ ] **Step 2: Delete dialog**: add `confirmDeleteDialog` in `app.js` next to `confirmDialog` (reuse the `.confirm-overlay/.confirm-dialog` styles, three `.confirm-actions` buttons: Cancel / "Keep child elements in Library" (primary) / "Delete child elements" (`.confirm-danger`)). In `sidebarAction` `action === "delete"`: if `descendants.length > 0` use `confirmDeleteDialog`, then `deleteElement(kind, id, mode)`; else existing `confirmDialog` + `deleteElement(kind, id, "cascade")`. Update `deleteElement(kind, id, mode = "cascade")` to send `{ kind, id, mode }` and to treat `r.result.orphaned_ids` like kept elements (do NOT drop them from tabs).
- [ ] **Step 3: Verify renderer syntax and tests**

Run: `node --check electron/renderer/app.js && node --check electron/renderer/library-model.js && npm run test:ts && npm run typecheck`
Expected: PASS, clean.

- [ ] **Step 4: Commit**

```bash
git add electron/renderer/app.js electron/renderer/styles.css
git commit -m "feat(ui): Library view with parentless/unreferenced filters and orphan delete choice"
```

---

### Task 6: ADR, bundled guide, and version bump

**Files:**
- Create: `docs/adr/0011-library-and-orphan-delete.md` (from `docs/adr/TEMPLATE.md`)
- Modify: `docs/adr/0010-database-rows-reference-pages.md` (consequences bullet about cascade → point to ADR-0011; keep ADR-0010 status `accepted`, do not delete anything)
- Modify: `docs/adr/README.md` (index row 0011)
- Modify: `docs/guide/docs/02-pages.md`, `docs/guide/docs/03-databases.md`, `docs/guide/docs/07-commands.md` (Library section, orphan delete, `library` command row, `delete_element` row mentions `mode: cascade|orphan`)
- Modify: `docs/guide/workspace.json` (`version` → `0.1.51`), `package.json` (`version` → `0.1.51`)

**Interfaces:** none (docs only).

- [ ] **Step 1: Write ADR-0011** recording: Library = flat list of all live pages and databases (row pages excluded); parentless vs unreferenced definitions (edges: parent, page-body `[[id]]`, live relation `edges` with row-sourced edges counting from the owning database); fixpoint rule (root sidebar is the seed: anchored = parentless or sectioned candidates; start orphans = non-anchored candidates, remove any with an inbound edge from a non-orphan; drop a row's edge when the row edge is removed); derived `page_links` rebuilt by `scan_docs`; `library` command shape; `delete_element.mode` orphan semantics (rows/row pages of a deleted database still deleted; locked descendants skipped; links not scrubbed); no on-disk format change; alternatives (replace sidebar root — rejected; persisted orphan flag — rejected; body-link scan on demand — rejected for a derived table).
- [ ] **Step 2: Update ADR-0010 consequence line** ("Deleting a row deletes its page... (same `delete_row` op cascade...)" → note that `delete_element` now offers `cascade` (default) or `orphan` per ADR-0011) and add the README row.
- [ ] **Step 3: Update guide pages** — `02-pages.md` add a `## Library & orphans` section after "Page tree": Library is a flat list of every page and database (own tab), shows Source (parent) and Created/Last edited, filters All / Parentless / Unreferenced; definitions of parentless and unreferenced (including transitive + row relations); deleting an element with children lets you Delete child elements (cascade) or Keep child elements in Library (orphan; parent cleared, links kept); `03-databases.md` mention deleting a database in orphan mode still removes its rows/row pages; `07-commands.md` add `library` row and update `delete_element` row to "delete an element (and its descendants); optional `mode`: `cascade` (default) or `orphan`".
- [ ] **Step 4: Bump versions** in `docs/guide/workspace.json` and `package.json` to `0.1.51`.
- [ ] **Step 5: Run the guide and full suites**

Run: `cargo test --manifest-path core/Cargo.toml && npm run test:ts && npm run typecheck && node --check electron/renderer/app.js`
Expected: all PASS (especially `core/tests/guide_docs.rs`).

- [ ] **Step 6: Commit**

```bash
git add docs/adr/0011-library-and-orphan-delete.md docs/adr/0010-database-rows-reference-pages.md docs/adr/README.md docs/guide/docs/02-pages.md docs/guide/docs/03-databases.md docs/guide/docs/07-commands.md docs/guide/workspace.json package.json
git commit -m "docs: ADR-0011 Library and orphan delete; guide updates; v0.1.51"
```
