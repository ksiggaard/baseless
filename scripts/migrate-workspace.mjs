#!/usr/bin/env node
// Safe workspace migration check / dry run / apply via baseless-core.
//
// Default is a dry run: the core copies the workspace to a temp folder and
// runs pending migrations there, never touching the original. `--apply`
// backs up the workspace next to itself first (unless --no-backup) and then
// applies all pending migrations.
//
// Usage:
//   node scripts/migrate-workspace.mjs --root /path/to/workspace [--dry-run]
//   node scripts/migrate-workspace.mjs --root /path/to/workspace --apply [--no-backup]

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { backupWorkspace } from "../electron/workspace-backup.js";

/** Parse CLI args (exported for node:test). */
export function parseMigrateOptions(argv) {
  const out = { root: null, apply: false, backup: true, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") { out.help = true; continue; }
    if (a === "--apply") { out.apply = true; continue; }
    if (a === "--dry-run") { out.apply = false; continue; }
    if (a === "--no-backup") { out.backup = false; continue; }
    if (a === "--root") {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error("--root requires a workspace folder");
      out.root = v;
      continue;
    }
    if (a.startsWith("--root=")) {
      const v = a.slice("--root=".length);
      if (!v) throw new Error("--root requires a workspace folder");
      out.root = v;
      continue;
    }
    throw new Error(`unknown option: ${a}`);
  }
  return out;
}

function usage() {
  return [
    "Usage: node scripts/migrate-workspace.mjs --root <workspace> [options]",
    "",
    "  --root <folder>   workspace folder to inspect/migrate (required)",
    "  --dry-run         run migrations on a temporary copy; original untouched (default)",
    "  --apply           back up the workspace, then apply pending migrations in place",
    "  --no-backup       with --apply, skip the automatic sibling backup",
    "  --help            show this help",
  ].join("\n");
}

function resolveCore(repoRoot) {
  const exe = process.platform === "win32" ? "baseless-core.exe" : "baseless-core";
  const candidates = [
    process.env.BASELESS_CORE,
    join(repoRoot, "core/target/release", exe),
    join(repoRoot, "core/target/debug", exe),
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(`baseless-core binary not found (build it with cargo build --release --manifest-path core/Cargo.toml)`);
}

function runCore(coreBin, root, cmd, args = {}) {
  const res = spawnSync(coreBin, ["--root", root], {
    encoding: "utf8",
    input: JSON.stringify({ id: 1, cmd, args }) + "\n",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`baseless-core exited (${res.status}): ${String(res.stderr || "").trim()}`);
  const lines = String(res.stdout || "").split(/\r?\n/).filter((l) => l.trim());
  const msg = JSON.parse(lines[lines.length - 1] || "{}");
  if (!msg.ok) throw new Error(msg.error || "core error");
  return msg.result;
}

export function main(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseMigrateOptions(argv);
  } catch (e) {
    console.error(`${e.message}\n\n${usage()}`);
    return 2;
  }
  if (opts.help) { console.log(usage()); return 0; }
  if (!opts.root) { console.error(`--root is required\n\n${usage()}`); return 2; }
  const root = opts.root;
  if (!existsSync(root)) { console.error(`Workspace folder not found: ${root}`); return 1; }
  try {
    const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
    const coreBin = resolveCore(repoRoot);
    const status = runCore(coreBin, root, "workspace_migrations");
    console.log(`Workspace: ${root}`);
    console.log(`Schema version: ${status.schema_version} (this build supports ${status.latest})`);
    if (status.newer) {
      console.error(`This workspace needs a newer Baseless version (schema ${status.schema_version} > ${status.latest}).`);
      return 1;
    }
    if (!Array.isArray(status.pending) || status.pending.length === 0) {
      console.log("Workspace is up to date — no pending migrations.");
      return 0;
    }
    console.log(`Pending migrations (${status.pending.length}):`);
    for (const m of status.pending) {
      console.log(`  - v${m.version} (${m.app_version}) ${m.title}${m.data_loss_risk ? " [may affect data]" : ""}`);
      if (m.description) console.log(`    ${m.description}`);
    }
    if (!opts.apply) {
      const res = runCore(coreBin, root, "workspace_migrate", { dry_run: true });
      const would = Array.isArray(res.wouldApply) ? res.wouldApply : [];
      console.log(`Dry run passed: migration${would.length === 1 ? "" : "s"} ${would.join(", ")} would apply cleanly. The original workspace was not changed.`);
      return 0;
    }
    if (opts.backup) {
      const b = backupWorkspace(root);
      if (!b.ok) { console.error(`Backup failed: ${b.error}`); return 1; }
      console.log(`Backup: ${b.path}`);
    }
    const res = runCore(coreBin, root, "workspace_migrate");
    const applied = Array.isArray(res.applied) ? res.applied : [];
    console.log(`Applied migration${applied.length === 1 ? "" : "s"}: ${applied.join(", ") || "none"}. Workspace is now at schema version ${res.schemaVersion}.`);
    return 0;
  } catch (e) {
    console.error(`Migration check failed: ${String((e && e.message) || e)}`);
    return 1;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = main();
}
