---
id: DOC-2
title: Hej
created_at: "2026-12-17T20:57:15Z"
updated_at: "2026-12-19T12:31:39Z"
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
{"columns":[{"key":"cmxue8g7h1","width":227},{"key":"cmxue8g7h2","width":250},{"key":"cmxue8g7h3","width":344}],"rows":[{"id":"rmxue8g7h4"},{"id":"rmxue8g7h5","height":85},{"id":"rmxue8g7h6"}],"headerRow":false,"headerCol":false,"cells":{"rmxue8g7h5|cmxue8g7h3":"Hej"},"merges":[]}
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
