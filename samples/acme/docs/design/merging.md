---
id: DOC-2
title: Hej
created_at: "2026-12-17T20:57:15Z"
updated_at: "2026-12-19T11:55:27Z"
created_by: kasper
last_edited_by: kasper
density: compact
favorite: true
font: serif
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

[[DOC-a98a299cc22c]]
