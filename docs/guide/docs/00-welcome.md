---
id: DOC-GUIDE-WELCOME
title: Baseless Guide
created_at: "2026-12-19T12:00:00Z"
updated_at: "2026-12-19T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:menu_book"
icon_color: blue
order: 0
summary: How Baseless works — from basics to internals.
tags: [guide, overview]
---
# Welcome to Baseless

Baseless is a local-first, file-driven **notes + database** app. Everything
you write lives as plain files in one folder you choose, and an optional
SQLite index makes it fast to query and search.

This guide is a **read-only workspace** bundled with the app. It is always
kept in step with the version you are running. Open it any time from the
workspace menu in the bottom-left corner (**Documentation**).

## What you can do

- **Pages** — markdown notes with a block editor, images, links, covers,
  icons, properties and nested pages.
- **Databases** — tables with typed columns (text, numbers, sets of tags,
  relations, rollups, ordered lists). Edit rows and cells inline.
- **Relations & rollups** — a relation column points at rows or pages of
  another table or page; a rollup column aggregates values over a relation.
- **Search** — `Ctrl/Cmd + P` fuzzy-finds pages and databases, including
  their body text and row values.
- **Workspaces** — every workspace has a small `workspace.json` meta file
  (pretty name, read-only flag, version). You can lock a single page or
  database, or make the whole workspace read-only.

## Where to go next

- [Getting started](DOC-GUIDE-GETTING-STARTED) — open the app, pick a
  workspace, create your first page and database.
- [Pages & editing](DOC-GUIDE-PAGES) — blocks, formatting, images, links,
  covers, icons, properties and page trees.
- [Databases](DOC-GUIDE-DATABASES) — tables, columns, rows, cells, relations
  and rollups.
- [Search](DOC-GUIDE-SEARCH) — the fuzzy finder and the SQL console.
- [Workspace & files](DOC-GUIDE-WORKSPACE) — `workspace.json`, the folder
  layout, read-only workspaces and per-page/database locks.
- [Commands & protocol](DOC-GUIDE-COMMANDS) — every command the core accepts.
- [Architecture](DOC-GUIDE-ARCHITECTURE) — how the Rust core, SQLite index
  and Electron shell fit together.
