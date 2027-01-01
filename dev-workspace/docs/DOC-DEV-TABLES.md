---
id: DOC-DEV-TABLES
title: Table blocks and inline databases
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:table_chart"
icon_color: green
order: 3
section: SEC-DEV-FEATURES
summary: Table blocks (merge, headers, column types) and inline databases with page-local views.
tags: [dev, tables]
---
# Table blocks and inline databases

A **table block** is a self-contained grid stored in the page. Each column can be text, number, select, multi-select, date, URL or email; cells can be merged and headers toggled.

```table
{"columns":[{"key":"dev-tbl-c1"},{"key":"dev-tbl-c2"},{"key":"dev-tbl-c3"},{"key":"dev-tbl-c4"}],"rows":[{"id":"dev-tbl-r1"},{"id":"dev-tbl-r2"},{"id":"dev-tbl-r3"},{"id":"dev-tbl-r4"}],"headerRow":true,"headerCol":true,"cells":{"dev-tbl-r1|dev-tbl-c1":"Step","dev-tbl-r1|dev-tbl-c2":"Owner","dev-tbl-r1|dev-tbl-c3":"Estimate","dev-tbl-r1|dev-tbl-c4":"Done","dev-tbl-r2|dev-tbl-c1":"Design","dev-tbl-r2|dev-tbl-c2":"Maya","dev-tbl-r2|dev-tbl-c3":"4h","dev-tbl-r2|dev-tbl-c4":"yes","dev-tbl-r3|dev-tbl-c1":"Build","dev-tbl-r3|dev-tbl-c2":"Jonas","dev-tbl-r3|dev-tbl-c3":"8h","dev-tbl-r3|dev-tbl-c4":"no","dev-tbl-r4|dev-tbl-c1":"Review","dev-tbl-r4|dev-tbl-c2":"Sofia","dev-tbl-r4|dev-tbl-c3":"2h","dev-tbl-r4|dev-tbl-c4":"no"},"merges":[]}
```

An **inline database** embeds a database with page-local views. This one shows the **Projects** database with an **Active projects** table view, a **By status** board and a **Roadmap** timeline:

```inline-database
{
  "v": 1,
  "id": "INL-DEV-1",
  "table_id": "TBL-DEV-PROJECTS",
  "views": [
    {
      "id": "VI-DEV-1",
      "table_id": "TBL-DEV-PROJECTS",
      "name": "Active projects",
      "layout": "table",
      "filter": {
        "combinator": "and",
        "children": [
          {
            "field": "status",
            "op": "=",
            "value": "Active"
          }
        ]
      },
      "visible_columns": [
        "title",
        "status",
        "budget",
        "progress",
        "due"
      ],
      "hidden_columns": [],
      "sort": [
        {
          "field": "budget",
          "direction": "desc"
        }
      ],
      "group_by": null,
      "hidden_groups": [],
      "hide_ungrouped": false,
      "group_order": [],
      "icon": null,
      "list_items": null,
      "board": null,
      "calendar": null,
      "dashboard": null,
      "timeline": null,
      "row_formatting": null,
      "summaries": {},
      "open_mode": null
    },
    {
      "id": "VI-DEV-2",
      "table_id": "TBL-DEV-PROJECTS",
      "name": "By status",
      "layout": "board",
      "filter": {
        "combinator": "and",
        "children": []
      },
      "visible_columns": [
        "title",
        "status",
        "progress"
      ],
      "hidden_columns": [],
      "sort": null,
      "group_by": null,
      "hidden_groups": [],
      "hide_ungrouped": false,
      "group_order": [],
      "icon": null,
      "list_items": null,
      "board": {
        "by": "status",
        "card_size": "small",
        "properties": [
          "progress"
        ],
        "colored_cards": true
      },
      "calendar": null,
      "dashboard": null,
      "timeline": null,
      "row_formatting": null,
      "summaries": {},
      "open_mode": null
    },
    {
      "id": "VI-DEV-3",
      "table_id": "TBL-DEV-PROJECTS",
      "name": "Roadmap",
      "layout": "timeline",
      "filter": {
        "combinator": "and",
        "children": []
      },
      "visible_columns": [
        "title",
        "start",
        "due"
      ],
      "hidden_columns": [],
      "sort": null,
      "group_by": null,
      "hidden_groups": [],
      "hide_ungrouped": false,
      "group_order": [],
      "icon": null,
      "list_items": null,
      "board": null,
      "calendar": null,
      "dashboard": null,
      "timeline": {
        "v": 1,
        "start": "start",
        "end": "due",
        "zoom": "month",
        "color_by": "status"
      },
      "row_formatting": null,
      "summaries": {},
      "open_mode": null
    }
  ],
  "active_view_id": "VI-DEV-1",
  "layout": "table",
  "list_items": null,
  "board": null,
  "calendar": null,
  "dashboard": null,
  "timeline": null,
  "row_formatting": null,
  "summaries": {},
  "open_mode": null,
  "view_tabs_position": "left",
  "view_tabs_visibility": "visible",
  "hide_all_rows": false,
  "show_view_counts": true,
  "row_limit": null,
  "full_width": false
}
```
