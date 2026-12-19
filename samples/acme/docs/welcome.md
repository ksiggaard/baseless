---
id: DOC-1
title: Welcome to Baseless
created_at: "2026-12-17T20:57:55Z"
updated_at: "2026-12-18T21:33:52Z"
created_by: kasper
last_edited_by: kasper
full_width: false
icon: "material:house_siding"
icon_color: yellow
order: 3
summary: A local-first, file-driven database for people who think in markdown.
tags: [start, overview]
---
# Welcome to Baseless

Everything here lives in plain files under this folder:

- `log/*.ndjson` — immutable, checksummed op segments (the structured database)
- `docs/*.md` — human-editable notes with YAML frontmatter (the documents)
- `attachments/` — content-addressed binaries (not used yet)

The local SQLite index under `local/` is a **disposable cache** — delete it and
the app rebuilds everything from the files on the next scan.

/page
