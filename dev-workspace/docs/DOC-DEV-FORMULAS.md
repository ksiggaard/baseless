---
id: DOC-DEV-FORMULAS
title: Formula cookbook
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:functions"
icon_color: purple
order: 2
section: SEC-DEV-FEATURES
summary: Formula columns, rollups and the functions the showcase uses.
tags: [dev, formulas]
---
# Formula cookbook

Formula columns calculate values from the row's own properties and its related rows. The **Projects**, **Team**, **Tasks** and **Metrics** databases in this workspace contain working formula columns.

## Functions used in the showcase

```table
{"columns":[{"key":"dev-fx-c1"},{"key":"dev-fx-c2"},{"key":"dev-fx-c3"}],"rows":[{"id":"dev-fx-r1"},{"id":"dev-fx-r2"},{"id":"dev-fx-r3"},{"id":"dev-fx-r4"},{"id":"dev-fx-r5"},{"id":"dev-fx-r6"}],"headerRow":true,"headerCol":false,"cells":{"dev-fx-r1|dev-fx-c1":"Feature","dev-fx-r1|dev-fx-c2":"Example","dev-fx-r1|dev-fx-c3":"Result","dev-fx-r2|dev-fx-c1":"Arithmetic","dev-fx-r2|dev-fx-c2":"round((Budget - 1000) / 4, 0)","dev-fx-r2|dev-fx-c3":"—","dev-fx-r3|dev-fx-c1":"Logic","dev-fx-r3|dev-fx-c2":"ifs(Status == \"Done\", \"✅\", Progress >= 50, \"🟡\", \"🔵\")","dev-fx-r3|dev-fx-c3":"—","dev-fx-r4|dev-fx-c1":"Text","dev-fx-r4|dev-fx-c2":"upper(title) + \" (\" + Status + \")\"","dev-fx-r4|dev-fx-c3":"—","dev-fx-r5|dev-fx-c1":"List","dev-fx-r5|dev-fx-c2":"join(Tags, \", \")","dev-fx-r5|dev-fx-c3":"—","dev-fx-r6|dev-fx-c1":"Relation","dev-fx-r6|dev-fx-c2":"sum(Tasks.map(current.Points))","dev-fx-r6|dev-fx-c3":"—"},"merges":[]}
```

## Styles

`style(text, "bold", "blue", "red_background")` colours formula results. Look at the **Health**, **Status** and **Good?** columns in the **Tasks** and **Metrics** databases.

## Relation traversal

- `Tasks.map(current.title)` — the titles of every linked task.
- `sum(Tasks.map(current.Points))` — total task points (also available as the **Points** rollup).
- `Tasks.filter(not current.Done).map(current.Points)` — only open tasks.
- `Tasks.filter(not current.Done)` — relation results render as clickable chips.

## Rollups and relations

- **Projects → Points** sums the `points` field of tasks that point at the project (inbound rollup).
- **Team → Tasks** counts and sums the tasks assigned to each person (inbound rollup through `assignee`).
- **Projects → Client / Members** are one-to-one and one-to-many relations; **Tasks → Project** is the reverse edge.

> Open the **Projects** database and switch to **By status** to see conditional row formatting in action.
