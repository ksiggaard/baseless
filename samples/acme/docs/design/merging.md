---
id: DOC-2
title: Hej
created_at: "2026-12-17T20:57:15Z"
updated_at: "2026-12-19T13:02:14Z"
created_by: kasper
last_edited_by: kasper
density: normal
favorite: true
font: sans
full_width: false
icon: "material:1k"
icon_color: orange
order: 0
parent: DOC-3
summary: Scalar LWW by HLC, add-wins sets, soft deletes, ordered lists by fractional index.
tags: [design, sync]
---
```
Scalars: last-writer-wins on `(hlc, node_id)`.
```

```xml
<html>
<head>
  <img src="hej" />
</head>
```

> Sets: an element is live when its add beats its tombstone. upsert unions; it never

[[DOC-a98a299cc22c]]

overwrites a set. Removing is an explicit tombstone op.

```table
{"columns":[{"key":"cmxue8g7h1","width":227},{"key":"cmxue8g7h2","width":250},{"key":"cmxue8g7h3","width":344},{"key":"cmxuffd8l1"}],"rows":[{"id":"rmxue8g7h4"},{"id":"rmxue8g7h5","height":85},{"id":"rmxuedp8i2"},{"id":"rmxuedlam1"},{"id":"rmxue8g7h6"},{"id":"rmxuer8r11"}],"headerRow":true,"headerCol":false,"cells":{"rmxue8g7h5|cmxue8g7h3":"Hej","rmxue8g7h4|cmxue8g7h1":"Name","rmxue8g7h4|cmxue8g7h2":"Type","rmxue8g7h4|cmxue8g7h3":"Date","rmxuedlam1|cmxue8g7h1":"asd","rmxuedp8i2|cmxue8g7h1":"Hej ","rmxuedp8i2|cmxue8g7h2":"Hej","rmxuedp8i2|cmxue8g7h3":"AS","rmxuedlam1|cmxue8g7h3":"ASSA","rmxuedlam1|cmxue8g7h2":"AS","rmxue8g7h5|cmxue8g7h2":"hEJSA","rmxue8g7h5|cmxue8g7h1":"hEJ","rmxue8g7h5|cmxuffd8l1":"asd","rmxuer8r11|cmxuffd8l1":"asd","rmxue8g7h6|cmxuffd8l1":"asd","rmxuedp8i2|cmxuffd8l1":"asd"},"merges":[]}
```

[[DOC-a98a299cc22c]]

1. Hej
  1. Hej
2. Hej
3. Hejsa
  1. Hejsa igen
    1. HGejsa

- [x] Hejsa
- [x] Hejsa
- [ ] Hejsa igen
- [x] Hej sa

Hejsa 
