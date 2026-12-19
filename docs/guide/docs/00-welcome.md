---
id: DOC-GUIDE-WELCOME
title: Documentation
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

This workspace is a **read-only** bundled guide that always matches the app
version you are running. Open it any time from the workspace menu in the
bottom-left corner (**Documentation**).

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

## Try the demo database

This workspace also contains a **demo database** (look for **Demo: Projects**
and **Demo: Tasks** in the sidebar) built with every column type: text,
number, tag sets, a relation and a rollup. It is read-only like the rest of
this workspace, so you can explore it without changing anything.

## Where to go next

[[DOC-GUIDE-GETTING-STARTED]]

[[DOC-GUIDE-PAGES]]

[[DOC-GUIDE-DATABASES]]

[[DOC-GUIDE-SEARCH]]

[[DOC-GUIDE-WORKSPACE]]

[[DOC-GUIDE-COMMANDS]]

[[DOC-GUIDE-ARCHITECTURE]]
