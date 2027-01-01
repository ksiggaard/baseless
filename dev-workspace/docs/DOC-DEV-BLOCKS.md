---
id: DOC-DEV-BLOCKS
title: Every block type
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:widgets"
icon_color: blue
order: 1
section: SEC-DEV-FEATURES
summary: Headings, lists, to-dos, quotes, spoilers, code, media, links, math, graphs, mermaid, tables, columns and drawings.
tags: [dev, blocks]
---
# Every block type

Baseless pages are built from blocks. This page shows each block type in the order the editor supports it.

## Headings and text

# Heading 1

## Heading 2

### Heading 3

#### Heading 4

A plain paragraph. Inline **bold**, *italic*, `code`, ~~strikethrough~~, [a link](https://baseless.example) and ==highlight== all work inside text blocks.

> A quote block, for capturing a thought or a citation.

---

A divider separates sections. Below it, a step break (useful in slides):

+++

After the step break.

## Lists

- First bullet
- Second bullet
  - Nested bullet
    - Deeper bullet
      - Deepest bullet
- Back to the root

1. First numbered step
2. Second numbered step
   1. Nested step
   2. Another nested step
3. Third numbered step

- [ ] Open task
- [x] Done task
- [ ] Another open task
  - [x] Nested done task

## Spoiler

```spoiler
Hidden until revealed: the answer is 42.
```

## Code

```js
export function greet(name) {
  return `Hello, ${name}!`;
}
```

A code block with line numbers:

```ts linenos
type Task = { id: string; title: string; done: boolean };

export function remaining(points: number, done: boolean): number {
  return done ? 0 : points;
}
```

A mermaid diagram with a hidden source preview:

```mermaid preview
flowchart LR
  Idea --> Draft --> Review --> Publish
  Review -->|changes| Draft
```

## Math

```math
\int_{-\infty}^{\infty} e^{-x^2} \, dx = \sqrt{\pi}
```

```math preview
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
```

## Graphing calculator

```graph preview
y = sin(x)
y = 0.5 * x
```

```graph
y = x^2 - 2
```

## Images, audio and video

![Sunset over the hills](assets/43/43794f7f5963734f0447e0d428fdfd2880aea99630f30c050f3474402c782e74.png){width=420}
<!-- baseless-caption: The sunset image block with a caption -->

![Avatar](assets/26/263e1f1f853266e2ba9ee62c9e82abec71ed698b6f05af49de96702856af5eec.png){width=120}

![A cropped image]{width=200 crop=0.1,0.1,0.1,0.1}

![Cropped sunset](assets/43/43794f7f5963734f0447e0d428fdfd2880aea99630f30c050f3474402c782e74.png){width=200 crop=0.1,0.1,0.1,0.1}

[audio](assets/75/752f441ba5165ba94e5016fc7ce3223ae3df4673f1f17e957db963fd417e1c04.wav)

[video](assets/fa/faf5cae44c33f1d6355975c38b8acedf7e63fa131379eb7cfc4c37870fbbf1d4.webm)

## Links

[link:card] https://baseless.dev {"title":"Baseless","description":"A calm, private home for notes and databases.","site":"baseless.dev","image":"","videoId":"","fill":"","start":"","end":""}

[link:url] https://example.com/docs {"title":"Docs","description":"","site":"","image":"","videoId":"","fill":"","start":"","end":""}

[link:title] https://example.com/guide {"title":"Guide","description":"","site":"","image":"","videoId":"","fill":"","start":"","end":""}

[link:embed] https://www.youtube.com/watch?v=e9Ru3OYPi04 {"title":"www.youtube.com","description":"","site":"www.youtube.com","image":"","videoId":"e9Ru3OYPi04","fill":"","start":"","end":""}

A page link block:

[[DOC-DEV-CHARTS]]

## Tables

A table block with typed columns, headers and sorting:

```table
{"columns":[{"key":"dev-tbl-c1"},{"key":"dev-tbl-c2"},{"key":"dev-tbl-c3"},{"key":"dev-tbl-c4"}],"rows":[{"id":"dev-tbl-r1"},{"id":"dev-tbl-r2"},{"id":"dev-tbl-r3"},{"id":"dev-tbl-r4"}],"headerRow":true,"headerCol":true,"cells":{"dev-tbl-r1|dev-tbl-c1":"Step","dev-tbl-r1|dev-tbl-c2":"Owner","dev-tbl-r1|dev-tbl-c3":"Estimate","dev-tbl-r1|dev-tbl-c4":"Done","dev-tbl-r2|dev-tbl-c1":"Design","dev-tbl-r2|dev-tbl-c2":"Maya","dev-tbl-r2|dev-tbl-c3":"4h","dev-tbl-r2|dev-tbl-c4":"yes","dev-tbl-r3|dev-tbl-c1":"Build","dev-tbl-r3|dev-tbl-c2":"Jonas","dev-tbl-r3|dev-tbl-c3":"8h","dev-tbl-r3|dev-tbl-c4":"no","dev-tbl-r4|dev-tbl-c1":"Review","dev-tbl-r4|dev-tbl-c2":"Sofia","dev-tbl-r4|dev-tbl-c3":"2h","dev-tbl-r4|dev-tbl-c4":"no"},"merges":[]}
```

A table block with merged cells:

```table
{"columns":[{"key":"dev-mrg-c1"},{"key":"dev-mrg-c2"},{"key":"dev-mrg-c3"}],"rows":[{"id":"dev-mrg-r1"},{"id":"dev-mrg-r2"},{"id":"dev-mrg-r3"}],"headerRow":true,"headerCol":false,"cells":{"dev-mrg-r1|dev-mrg-c1":"Merged banner across three columns","dev-mrg-r2|dev-mrg-c1":"A","dev-mrg-r2|dev-mrg-c2":"B","dev-mrg-r3|dev-mrg-c1":"C","dev-mrg-r3|dev-mrg-c3":"D"},"merges":[{"row":0,"col":0,"rowspan":1,"colspan":3}]}
```

## Inline database

An inline database embeds a saved database with page-local views:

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

## Drawing

```baseless-drawing
N4IgbiBcCMA0IBcCeAHAplEATATgQwHcBLAOwHMR40AbNAWzRIQGcoBtUIrTGgWizRheONAGMElRKgyQQI8ZIAeUACwAGeElUaQBKACY1OgBZRoR+MwQ4A9gGsZIAMQqARgFZRolZIBmRampMJyxXNDxfDEtrezQAdS4EU0h9ADp3eFsAVxIBbkhrLLR4BDRFCVkAJTEEPHJaPxsmAGUiAC8ZaAAOeF8mhDi0IjJjCpBXG2puAF9YTnyQPgEhGmo

iFGYoqXQeQPXNpSgAZkNNbXg9GC6TMwsQK1sHYP08AE4sLt8/AKDZEOhfHg0O5JA9YgksEkDOkSmUxgBRPYbLZ9FrtTpdWbzXb8QT8Ih4OhNbglaSYLAEom5Q6QdRnFJ3S7QABsNxgdzBTz+rhU7iOale30CwUiviOogA7KCYg4IVCUjDEHDMAARMREZhEJqNNEdMzMrEgLg45b8PDMYxoEnbRzyCTwZSQE46LQMnRM67wZKe+4yxwCQFZaj2kD+

YWyax1ZgoPAiJjSx7xRLJNIZX2J5rIBqyLDmy3W7K5K1QQpoQ3G2RLPGx2x6Uk7WQ1mx10O2OhQbGV6i4oR20FcW3DUYgWaIGwdo0LKsrJEHSwDzC0XwSUecxxOI5HFTQdwg6KJuUp9Llqfd01Ngi8URZHBgYv1xwXvxticVxZnvEUwnE/sCTA4IcVxKcdIE7d8ezNC173uBdZCXID01iYIJVEI4gWtNdD2hNNslKTBr1vYsTxNPE1hILZkAbEAy

JRF9QJAR06RAV0WTUUcEBA0BHXcO4WNZVc/WCZkVAlFQulcBNwWTbD91iTMkGzbAbAQUoZjmScSKEXwRDQYw6mtSjHG0tBdP0ml3CY11WQuKAfWSayQBQGxSBYdg2AsjRWQAXVgdzrPMNQfPcz0JUC3zWQ0aBDCC5lTleQKfMQrlnDQXkJX0LZMOk2liK7CDSnKSRDMwAqQ24yz9XdMwLNSfQvSgHjUh6JVCtkAAxHSAAJSoAHRIYgkm6ggbE6mj

WF6fpWj1K4JqYQZAMwEgbBwOg8CCWTkoDPAgxXRKyAA/JS0sEg8BQEscCKaYgA==
```

## Columns

::: columns
::: column
### Left column

Text in the left column.
:::
::: column
### Right column

Text in the right column.
:::
:::
