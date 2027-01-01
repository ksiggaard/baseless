---
id: DOC-DEV-CHARTS
title: Chart gallery
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:insert_chart"
icon_color: orange
order: 4
section: SEC-DEV-FEATURES
summary: Every chart type from the showcase databases.
tags: [dev, charts]
---
# Chart gallery

Chart blocks are live views over a database: they read the rows and aggregate the selected columns. Every chart type is shown here.

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Budget by project",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "title",
  "y": "budget",
  "type": "bar"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Budget trend",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "title",
  "y": "budget",
  "type": "line"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Budget by status",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "status",
  "y": "budget",
  "type": "stacked"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Points by task",
  "tableId": "TBL-DEV-TASKS",
  "x": "title",
  "y": "points",
  "type": "pie"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Points share (donut)",
  "tableId": "TBL-DEV-TASKS",
  "x": "title",
  "y": "points",
  "type": "donut"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Progress radar",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "title",
  "y": "progress",
  "type": "radar"
}
```

```chart
{
  "v": 1,
  "value2": "",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Budget vs progress",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "budget",
  "y": "progress",
  "type": "scatter"
}
```

```chart
{
  "v": 1,
  "value2": "progress",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Bubble: budget & progress",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "title",
  "y": "budget",
  "type": "bubble"
}
```

```chart
{
  "v": 1,
  "value2": "progress",
  "size": "",
  "aggregation": "sum",
  "groupBy": "",
  "filter": null,
  "palette": "default",
  "legend": true,
  "legendPosition": "bottom",
  "stacked": false,
  "title": "Mixed bar + line",
  "tableId": "TBL-DEV-PROJECTS",
  "x": "title",
  "y": "budget",
  "type": "mixed"
}
```

