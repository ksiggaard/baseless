# ADR-0095: Progressive-disclosure advanced feature playbook for the internal AI

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0031 (optional AI assistant), ADR-0053 (AI modes), ADR-0055/0056/0057 (AI page tables, databases, drawings), ADR-0082 (inline button/formula assist), ADR-0094 (slides page type)

## Context

The internal AI assistant could read and write pages, databases, views and
drawings, but its always-loaded prompt and tool descriptions did not explain
Baseless's advanced authoring surfaces in enough depth. Requests to build
advanced button flows, formula columns, recurring dates, chart/summary blocks,
dashboards, timelines, calendar views, list views, table layouts, columns,
inline databases, drawings or Slides pages risked the model guessing JSON
keys, inventing config shapes or falling back to plain text.

Putting every full schema and recipe in the system prompt would bloat every
request (including simple questions) and make the model spend context on
irrelevant reference material. Tool descriptions likewise must stay concise.

## Decision

- **Bundled progressive-disclosure playbook:** `electron/ai-feature-guide.js`
  (with `.d.ts`) exports:
  - `AI_FEATURE_GUIDE_TOPICS` — compact metadata (`id`, `title`, `summary`)
    for nine topics: `pages-blocks`, `databases`, `formulas`,
    `dates-recurrence`, `buttons`, `views`, `charts-summaries`, `drawings`
    and `slides`.
  - `featureGuideFor(input)` — resolves one or more topic ids to detailed
    guide sections (unknown ids are reported separately).
  - `buildFeatureGuideIndex()` — a compact always-on map with topic ids,
    one-line summaries and always-on routing rules. It explicitly tells the
    model this is progressive disclosure: call `read_feature_guide` for
    advanced work, load multiple topics together when needed, follow the
    loaded schemas exactly and never guess JSON keys.
  - Detailed guides cover: page markdown blocks, `::: columns`, pipe tables,
    inline databases and page links; typed databases, relations, rollups and
    formulas; the complete formula language and formula-column creation;
    date/datetime/range configs and recurring-event rules; full button block
    and button-property action JSON including dialogs, nested branches,
    queries, batch actions, block appends, variables and flow patterns;
    `upsert_view` configs for table/list/board/calendar/dashboard/timeline
    layouts including filters, list items, summaries, conditional formatting
    and dashboard widgets; chart/summary/sparkline block JSON; `create_drawing`
    nodes/groups/connections; and Slides page authoring plus adaptive layouts.
- **Always-on compact prompt:** `buildSystemPrompt` includes the
  `Advanced feature playbook (progressive disclosure)` index section after
  the mode prompt. Workspace instructions/memory/skills remain highest
  priority. The base prompt grows only by the compact map, not the full
  reference text.
- **Read-only tool:** new `read_feature_guide` AI tool accepts a `topics`
  array and returns the selected guide sections. It is a read-only tool
  allowed in Plan, Build and Web modes; the renderer executes it purely from
  the bundled guide (no workspace mutation, no core request). Calling it with
  no topics returns the available topic list; unknown topics return a clear
  error with valid ids.
- **Tool schemas made capable:** `create_page` accepts `properties` (so the
  assistant can create `page_type:"slides"` pages directly); `update_page`
  documents advanced block fences and slides; `upsert_view` exposes
  `calendar`, `dashboard`, `timeline`, `list_items`, `board`, summaries,
  row formatting, group controls and open mode; create/add/update column
  descriptions mention formula/date-recurrence/button configs. AI database
  normalization recognises the `button` property type and does not try to
  write row values for computed/action columns (formula, rollup, button).
- **Guide docs:** `docs/guide/docs/09-ai.md` documents the built-in advanced
  feature playbook/`read_feature_guide`, progressive disclosure, and the
  range of advanced features the assistant can build.

## Consequences

- Positive: the AI can reliably author advanced buttons, formulas, recurring
  events, charts, summaries, dashboards, timelines, calendars, lists, tables,
  complex blocks, drawings and Slides while simple chat requests stay lean;
  schemas and recipes are versioned with the app and available offline in all
  modes; tool calls remain the single mutation/confirmation path.
- Negative / costs: the model must spend one extra read-only tool call when
  building an advanced feature (latency/tokens on those requests); the
  feature guide must be kept in sync with feature/schema changes (tests pin
  key schema tokens and the ADR documents the ownership); very large
  multi-topic loads are clipped by the normal AI tool-output clip.
- Invariants: the playbook contains no user data, never mutates the
  workspace, and does not bypass mode permissions or destructive-action
  confirmations. The always-on index is bounded and must not inline full
  schemas.

## Alternatives considered

- **Put the complete reference in the system prompt:** rejected — bloats every
  request (even simple plan/read questions) and buries the current context.
- **Store the playbook as workspace AI skills:** rejected as the default —
  skills are user-editable workspace files and may not exist in new
  workspaces; a bundled read-only playbook guarantees coverage everywhere
  while user skills continue to layer workspace-specific rules on top.
- **Only expand tool descriptions:** rejected — tool descriptions are also
  always loaded and too small for complete action/JSON/property schemas; a
  small tool description plus on-demand topic guide balances both.
- **Rely on the bundled guide docs via the filesystem:** rejected — the AI
  tool layer operates through exact workspace reads and has no generic file
  reader; a dedicated read-only tool returns structured, curated guide text
  with no MCP/filesystem exposure.
