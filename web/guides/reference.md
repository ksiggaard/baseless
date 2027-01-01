---
title: Advanced reference
order: 20
summary: You don't need any of this to use Baseless. For the curious — where your files live, how to back up by hand, and how to automate Baseless from scripts.
---
# Advanced reference

Nothing on this page is required to use Baseless — every feature works with
the mouse and keyboard. It's for the curious: where your data actually lives,
how to back up or move a workspace by hand, and the small command line that
lets scripts talk to Baseless.

## Where your files live

A workspace is an ordinary folder on your computer. That's the whole secret:

```folder-map
workspace.json : Name, icon, read-only flag, layout, content rules and optional S3 storage settings.
docs/ : Your pages as readable Markdown files, one per page.
log/ : Database changes, saved as small change files that combine cleanly.
assets/ : Images, audio, video, files and icons — one central media library.
attachments/ : Older uploads, still read and listed in the Media view.
ai/ : Optional shared AI instructions and skills (can travel with Git).
local/ : Temporary search cache. Safe to delete; rebuilt automatically.
.baseless/ : Private settings, S3 keys and AI chats — never synced.
```

Because it's just files, **copying the folder is a complete backup**, and
moving to a new computer is copying it there and opening it in Baseless.
The **Back up workspace…** and **Restore workspace from backup…** actions do
the same thing for you.

![The Baseless Home view: your pages and databases in the sidebar, recent items and upcoming dates](img/app-home.webp)

## What's inside a page

Pages are Markdown files in `docs/` with a small settings header. Each page
keeps a stable id in its header, so renaming it never renames the file. That
keeps links intact when you sync through Git.

- **Databases** are stored as change files in `log/`, so edits from two
  computers usually combine without conflicts.
- **Charts, diagrams and formula summaries** are ordinary fenced code blocks
  in the page — no extra files or tables are created.
- **Drawings** live in the page as a compact fenced block, too.
- **Buttons** are a database column or a fenced block; both stay readable.

> **Note:** an older version of Baseless refuses a workspace written by a
> newer one. Keep a copy before upgrading if you might need to go back.

## Backing up and upgrading

Most of the time you never think about this: Baseless applies any required
workspace migrations automatically and shows a warning first when a release
changes the folder format. The warning dialog offers **Back up workspace**,
which creates a sibling folder named `<workspace>-backup-YYYYMMDD-HHMMSS`
(skipping the disposable `local/` cache).

![The Tasks database with checkboxes and progress bars — each row is a page you can open, with its notes and properties](img/app-tasks.webp)

If you prefer a terminal, a bundled script can inspect or migrate a workspace
(requires Node.js — you only need this if you develop Baseless or script
migrations):

```sh
# Dry run (default): try the migration on a temporary copy, original untouched
npm run migrate:workspace -- --root /path/to/workspace

# Back up first, then apply pending migrations in place
npm run migrate:workspace -- --root /path/to/workspace --apply
```

## Syncing without the app

A Git workspace is a normal Git repository. You can commit, branch, push and
pull with any Git tool — Baseless simply writes readable files so diffs make
sense. Non-secret S3 settings live in `workspace.json` and travel with the
workspace; **access keys stay on your computer** in
`.baseless/storage-auth.json`.

![The Baseless workspace with projects, tasks and linked people — the files behind it are plain Markdown and small change files](img/app-board.webp)

## Command line and automation

Baseless has a local command interface for scripts. It reads one JSON request
per line and returns one JSON response per line. Read commands and workspace
information keep working in a read-only workspace; edits to a locked page or
database are refused. The app's built-in **Documentation** workspace has the
complete list of commands under *Advanced reference*.

```sh
baseless-core <<'EOF'
{"cmd":"search","args":{"query":"budget"}}
EOF
```

Automation areas:

- **Workspace** — read settings, make a workspace read-only, manage sidebar sections and migrations.
- **Pages** — read and save pages, create, rename, duplicate or lock items, and manage media.
- **Databases** — add columns and rows, views, templates, relations, rollups, formulas and extensions.
- **Querying** — run formulas, search everything, run read-only SQL and write a portable snapshot.

> **Tip:** for day-to-day use you'll never need any of this. Open the in-app
> **Documentation** from the workspace menu whenever you want the full
> reference alongside the app.
