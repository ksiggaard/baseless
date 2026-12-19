---
id: DOC-3
title: Querying
created_at: "2026-12-17T21:41:25Z"
updated_at: "2026-12-19T11:52:58Z"
created_by: kasper
last_edited_by: kasper
full_width: false
icon: "material:accessible_menu"
icon_color: red
order: 2
summary: A JSON AST for views, plus a SQL escape hatch over the materialized tables.
tags: [design, query]
---
Views carry a `QueryDef`:

- `ast` — source (table / doc_ref / join), filters**, group_by, aggregates, sort, limit**
  - sql — when present and non-empty, runs directly against SQLite and the AST is ignored
  - 

There is no silent blending of the two query specs.

[[DOC-3dfa021ff8d7]]
