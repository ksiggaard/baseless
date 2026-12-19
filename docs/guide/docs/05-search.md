---
id: DOC-GUIDE-SEARCH
title: Search & SQL console
parent: DOC-GUIDE-WELCOME
order: 5
icon: "material:search"
---
# Search & SQL console

## Fuzzy finder

`Ctrl/Cmd + P` opens the fuzzy finder. It searches:

- page titles, paths, frontmatter properties and **body markdown**;
- database names, column labels/keys and row values.

Every query word must match; title matches score higher than body matches.
Each hit shows a snippet; the right side previews the page blocks or a
small table of the database rows. `Enter` opens it, `Ctrl/Cmd + Enter`
opens in a new tab.

## SQL console

The SQL console runs **read-only** SQL against the disposable SQLite index.
Useful helper: `jd(value_json)` unwraps a JSON-encoded scalar into a native
SQLite value.

```sql
SELECT id, title FROM refs WHERE kind = 'page' AND active = 1;

SELECT r.from_id, r.to_id, refs.title AS target
FROM edges r LEFT JOIN refs ON refs.entity_id = r.to_id
WHERE r.relation = 'project' AND r.deleted = 0;

SELECT row_id, value_json FROM row_field_rollup WHERE field_key = 'total';
```

Commands: `query { sql }`.

## Views

`view { viewId }` materializes a saved view: it resolves the view's
`query_json` (raw `sql` or an `ast` with `source`, `filters`, `sort`,
`select`), runs it and projects it through `visible_columns_json`.
`tables` and `views` list databases and views for the sidebar.
