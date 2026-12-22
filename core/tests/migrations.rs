//! Workspace database migrations: versioned, bundled in the latest build,
//! applied sequentially with resumable schema_version tracking (ADR-0025).
use baseless_core::db;
use baseless_core::migrations::{self, Migration};
use baseless_core::protocol::handle_request;
use baseless_core::workspace;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

fn tmp_root(name: &str) -> PathBuf {
    let d = tempfile::tempdir().unwrap().keep();
    let root = d.join(name);
    fs::create_dir_all(root.join("log")).unwrap();
    fs::create_dir_all(root.join("docs")).unwrap();
    root
}

fn append_trace(root: &Path, line: &str) -> Result<(), String> {
    use std::io::Write;
    let mut f = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(root.join("trace.txt"))
        .map_err(|e| e.to_string())?;
    writeln!(f, "{line}").map_err(|e| e.to_string())
}

fn migrate_one(root: &Path) -> Result<(), String> {
    append_trace(root, "one")
}

fn migrate_three(root: &Path) -> Result<(), String> {
    let trace = fs::read_to_string(root.join("trace.txt")).unwrap_or_default();
    if !trace.contains("one") {
        return Err("migration three ran before one".into());
    }
    append_trace(root, "three")
}

fn migrate_second_gated(root: &Path) -> Result<(), String> {
    if !root.join("unblock").exists() {
        return Err("broken step".into());
    }
    append_trace(root, "two")
}

static SKIP_MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        app_version: "0.2.51",
        title: "First migration",
        description: "Adds the first shape.",
        data_loss_risk: true,
        run: migrate_one,
    },
    Migration {
        version: 3,
        app_version: "0.2.53",
        title: "Third migration",
        description: "Converts the third shape.",
        data_loss_risk: false,
        run: migrate_three,
    },
];

static FAIL_MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        app_version: "0.2.51",
        title: "First migration",
        description: "Adds the first shape.",
        data_loss_risk: true,
        run: migrate_one,
    },
    Migration {
        version: 2,
        app_version: "0.2.52",
        title: "Second migration",
        description: "Fails until unblocked.",
        data_loss_risk: true,
        run: migrate_second_gated,
    },
];

#[test]
fn pending_migrations_are_all_versions_newer_than_workspace_schema() {
    let root = tmp_root("pending");
    assert_eq!(workspace::schema_version(&root), 0, "missing schema_version is 0");
    let pending = migrations::pending(&root, SKIP_MIGRATIONS);
    assert_eq!(pending.iter().map(|m| m.version).collect::<Vec<_>>(), vec![1, 3]);

    // A workspace last migrated at version 1 skips version 1 but still gets 3
    // (intermediate client upgrades may have been skipped).
    workspace::set_schema_version(&root, 1).unwrap();
    let pending = migrations::pending(&root, SKIP_MIGRATIONS);
    assert_eq!(pending.iter().map(|m| m.version).collect::<Vec<_>>(), vec![3]);

    // Version 2 never existed in any release; the latest build still applies 3.
    workspace::set_schema_version(&root, 2).unwrap();
    let pending = migrations::pending(&root, SKIP_MIGRATIONS);
    assert_eq!(pending.iter().map(|m| m.version).collect::<Vec<_>>(), vec![3]);

    // Up-to-date workspace: no pending migrations, so the UI must not warn.
    workspace::set_schema_version(&root, 3).unwrap();
    assert!(migrations::pending(&root, SKIP_MIGRATIONS).is_empty());
    assert_eq!(migrations::latest_version(SKIP_MIGRATIONS), 3);
}

#[test]
fn apply_runs_pending_migrations_in_order_and_records_each_success() {
    let root = tmp_root("apply");
    let applied = migrations::apply(&root, SKIP_MIGRATIONS).unwrap();
    assert_eq!(applied, vec![1, 3]);
    assert_eq!(workspace::schema_version(&root), 3);
    assert_eq!(fs::read_to_string(root.join("trace.txt")).unwrap(), "one\nthree\n");
    assert!(migrations::pending(&root, SKIP_MIGRATIONS).is_empty());

    // Re-applying is a no-op: already applied migrations never run twice.
    let applied_again = migrations::apply(&root, SKIP_MIGRATIONS).unwrap();
    assert!(applied_again.is_empty());
    assert_eq!(fs::read_to_string(root.join("trace.txt")).unwrap(), "one\nthree\n");
}

#[test]
fn failed_migration_keeps_last_successful_version_and_can_be_retried() {
    let root = tmp_root("retry");
    let err = migrations::apply(&root, FAIL_MIGRATIONS).unwrap_err();
    assert!(err.contains("broken step"), "error should include cause: {err}");
    assert!(err.contains("Second migration"), "error should name migration: {err}");
    assert_eq!(workspace::schema_version(&root), 1, "only successful migration recorded");
    let pending = migrations::pending(&root, FAIL_MIGRATIONS);
    assert_eq!(pending.iter().map(|m| m.version).collect::<Vec<_>>(), vec![2]);

    fs::write(root.join("unblock"), "ok").unwrap();
    let applied = migrations::apply(&root, FAIL_MIGRATIONS).unwrap();
    assert_eq!(applied, vec![2]);
    assert_eq!(workspace::schema_version(&root), 2);
    assert_eq!(fs::read_to_string(root.join("trace.txt")).unwrap(), "one\ntwo\n");
}


#[test]
fn dry_run_applies_pending_migrations_on_a_copy_only() {
    let root = tmp_root("dryrun");
    let would = migrations::dry_run(&root, SKIP_MIGRATIONS).unwrap();
    assert_eq!(would, vec![1, 3], "runs every pending migration on the copy in order");
    assert_eq!(workspace::schema_version(&root), 0, "original workspace version untouched");
    assert!(!root.join("trace.txt").exists(), "migration did not touch original files");
    assert_eq!(migrations::pending(&root, SKIP_MIGRATIONS).iter().map(|m| m.version).collect::<Vec<_>>(), vec![1, 3]);

    let failed = migrations::dry_run(&root, FAIL_MIGRATIONS).unwrap_err();
    assert!(failed.contains("broken step"), "dry run surfaces migration failure: {failed}");
    assert_eq!(workspace::schema_version(&root), 0);
    assert!(!root.join("trace.txt").exists());

    workspace::set_schema_version(&root, 3).unwrap();
    assert!(migrations::dry_run(&root, SKIP_MIGRATIONS).unwrap().is_empty());
}

#[test]
fn validate_rejects_duplicate_or_out_of_order_migration_versions() {
    static BAD: &[Migration] = &[
        Migration { version: 2, app_version: "0.2.52", title: "Two", description: "x", data_loss_risk: false, run: migrate_one },
        Migration { version: 2, app_version: "0.2.52", title: "Two again", description: "x", data_loss_risk: false, run: migrate_one },
    ];
    assert!(migrations::validate(BAD).is_err());
    static DESC: &[Migration] = &[
        Migration { version: 3, app_version: "0.2.53", title: "Three", description: "x", data_loss_risk: false, run: migrate_one },
        Migration { version: 1, app_version: "0.2.51", title: "One", description: "x", data_loss_risk: false, run: migrate_one },
    ];
    assert!(migrations::validate(DESC).is_err());
    assert!(migrations::validate(SKIP_MIGRATIONS).is_ok());
    assert!(migrations::validate(migrations::builtin_migrations()).is_ok());
}

#[test]
fn workspace_schema_version_is_persisted_without_clobbering_meta() {
    let root = tmp_root("meta");
    fs::write(root.join("workspace.json"), r#"{"name":"Keep","readonly":true,"icon":"🚀"}"#).unwrap();
    workspace::set_schema_version(&root, 7).unwrap();
    assert_eq!(workspace::schema_version(&root), 7);
    let m = workspace::meta(&root);
    assert_eq!(m.name, "Keep");
    assert!(m.readonly);
    assert_eq!(m.icon.as_deref(), Some("🚀"));
    let raw: Value = serde_json::from_str(&fs::read_to_string(root.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(raw["schema_version"], 7);
}

#[test]
fn protocol_reports_pending_migrations_and_gates_migration_on_read_only() {
    let root = tmp_root("protocol");
    fs::write(root.join("workspace.json"), r#"{"name":"P","readonly":true}"#).unwrap();
    let mut conn = db::open(&root.join("local/index.sqlite")).unwrap();
    let status = handle_request(&mut conn, &root, &json!({"id":1,"cmd":"workspace_migrations","args":{}}));
    assert_eq!(status["ok"], true, "{status}");
    assert_eq!(status["result"]["schema_version"], 0, "{status}");
    assert_eq!(status["result"]["latest"], migrations::latest_version(migrations::builtin_migrations()));
    let pending = status["result"]["pending"].as_array().unwrap();
    assert_eq!(pending.len(), 1);
    assert_eq!(pending[0]["version"], 1);
    assert_eq!(status["result"]["newer"], false);

    // Migrating is a write and must be rejected on a read-only workspace.
    let r = handle_request(&mut conn, &root, &json!({"id":2,"cmd":"workspace_migrate","args":{}}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("read-only"), "{r}");
    // A dry run only touches a temporary copy, so it is allowed on read-only workspaces.
    let dr = handle_request(&mut conn, &root, &json!({"id":3,"cmd":"workspace_migrate","args":{"dry_run":true}}));
    assert_eq!(dr["ok"], true, "{dr}");
    assert_eq!(dr["result"]["dry_run"], true, "{dr}");

    // A freshly created workspace can be stamped current without running migrations.
    let fresh = tmp_root("fresh");
    let mut fresh_conn = db::open(&fresh.join("local/index.sqlite")).unwrap();
    let r = handle_request(&mut fresh_conn, &fresh, &json!({"id":1,"cmd":"workspace_migrate","args":{"fresh":true}}));
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["result"]["schemaVersion"], migrations::latest_version(migrations::builtin_migrations()));
    let raw: Value = serde_json::from_str(&fs::read_to_string(fresh.join("workspace.json")).unwrap()).unwrap();
    assert_eq!(raw["schema_version"], migrations::latest_version(migrations::builtin_migrations()));
}

#[test]
fn bundled_guide_is_stamped_with_the_latest_schema_version() {
    let raw: Value = serde_json::from_str(include_str!("../../docs/guide/workspace.json")).unwrap();
    let guide_version = raw.get("schema_version").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
    assert_eq!(guide_version, migrations::latest_version(migrations::builtin_migrations()));
}

#[test]
fn builtin_migration_moves_volatile_page_metadata_to_local_meta() {
    let root = tmp_root("volatile-meta");
    fs::write(
        root.join("docs/a.md"),
        "---\nid: DOC-A\ntitle: Alpha\ncreated_at: \"2026-12-01T10:00:00Z\"\nupdated_at: \"2026-12-02T11:00:00Z\"\ncreated_by: alice\nlast_edited_by: bob\ntags: [x]\n---\n# Alpha\n",
    ).unwrap();
    fs::write(
        root.join("docs/b.md"),
        "---\nid: DOC-B\ntitle: Beta\ncreated_at: \"2026-12-01T10:00:00Z\"\n---\n# Beta\n",
    ).unwrap();
    workspace::set_schema_version(&root, 0).unwrap();
    let applied = migrations::apply(&root, migrations::builtin_migrations()).unwrap();
    assert_eq!(applied, vec![1]);
    let a = fs::read_to_string(root.join("docs/a.md")).unwrap();
    assert!(!a.contains("updated_at:"), "{a}");
    assert!(!a.contains("last_edited_by:"), "{a}");
    assert!(a.contains("created_at:"), "{a}");
    assert!(a.contains("created_by: alice"), "{a}");
    assert!(a.contains("# Alpha"), "{a}");
    let b = fs::read_to_string(root.join("docs/b.md")).unwrap();
    assert_eq!(b, "---\nid: DOC-B\ntitle: Beta\ncreated_at: \"2026-12-01T10:00:00Z\"\n---\n# Beta\n");
    let meta = db::read_page_meta(&root);
    assert_eq!(meta.get("DOC-A").and_then(|v| v["updated_at"].as_str()), Some("2026-12-02T11:00:00Z"));
    assert_eq!(meta.get("DOC-A").and_then(|v| v["last_edited_by"].as_str()), Some("bob"));
}
