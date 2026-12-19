# Fuzzy Finder (Ctrl/Cmd+P) — Design

**Date:** 2026-12-19
**Scope:** Backend full-text search command + renderer overlay with fuzzy result list, live rendered preview, and open-in-new-tab.

## Intent

Like VS Code's Ctrl+P: a keyboard-first overlay to find and jump to any page or database across the workspace (full-text), with a preview pane on the right.

## Goals

- **Shortcut**: `Ctrl/Cmd+P` opens the overlay (renderer keydown + native app menu accelerator fallback, same pattern as New page). Also a menu item in the app menu. `Esc` closes.
- **Overlay layout**: centered modal near the top, max-width ~1000px, height ~70vh:
  - top: search input (`placeholder: "Search pages and databases…"`)
  - body: left column = result list, right column = preview pane.
  - Below a width breakpoint (~720px viewport width or less), the preview pane is hidden (list only, full width).
- **Matching**: full text — a new core command `search { query, limit? }` scans all active `doc_ref` rows (title + path + summary) and the page markdown file bodies (or DB table names + column/row scalar values) for all query terms (case-insensitive), returning `[{ kind: "page"|"database", id, title, icon, icon_image, icon_color, path (page rel path or null), snippet (surrounding text, ~80 chars), score }]` ordered by score (title hit > body hit, earlier match higher). Empty query → most recently… simplest: all elements from `state.elements` (no backend call).
  - Fuzzy: the query is split on whitespace; every token must match a substring (case-insensitive) of the document text — plus for single-token queries, a simple subsequence fallback on the title so "rkt" finds "Rocket notes".
  - Renderer can do the title fuzzy ranking on top of the backend hits (re-rank by title fuzzy score).
- **Result list**: each row = icon + title, with a muted subtitle (parent breadcrumb path or snippet/hit context). Highlight matched characters in the title when the match is on the title. Arrow Up/Down moves selection (wraps, keeps the selected row scrolled into view). Enter opens the selected result **navigating in the current tab** (`openElement`); `Ctrl/Cmd+Enter` (or Shift+Enter) opens it **in a new tab** (`openElement(kind, id, { newTab: true })`). Buttons/hints at the bottom show these shortcuts. Mouse click navigates, middle-click or the small "open in new tab" action on hover opens a new tab.
- **Preview pane**: when a result is selected/highlighted, load it (debounced ~120ms) and render read-only:
  - Page: icon + title header, then the rendered blocks (headings, paragraphs, lists, quotes, code, images, dividers) reusing the existing block/preview rendering but non-editable (no controls, no contenteditable; new lightweight rendering helper that reuses `renderInlineHtml`).
  - Database: icon + name header, row count, then a small read-only table (first ~8 rows × all columns via existing `table` command + `renderTable`-like markup).
  - Loading / error states in the preview.
- **Data freshness**: results come from the `search` command at the time the overlay opens and on each input change (debounced ~100ms, ignore stale responses by request sequence).

## Non-goals

- Command mode (`>` prefix in VS Code), file creation from the finder.
- Highlighting matches in the preview, scrolling the preview to the match.
- Persisting history of opened items.

## Approaches

- **Full-text search via new core command `search`** (chosen): scans doc files on disk (small workspace, <ms–tens of ms) plus tables/columns/row scalars in SQLite; no new index/migration. Alternative: precomputed FTS table (more complexity, must stay in sync with file edits) — rejected for now.
  - Scan: for each active page `doc_ref` row, build a searchable text = title + "\n" + file body (read from `docs/<path>`). For each table (not deleted): name + column labels/keys + row scalar values + set values (if table is lightweight). Match tokens, compute score: title match +100, word-boundary title +20, body match count × 5, earlier position bonus. Snippet = ~40 chars before and after first body match with "…" padding.
- **Renderer overlay** (chosen): a single `.fuzzy-overlay` in `document.body`, DOM built imperatively; reuses `renderInlineHtml`, `renderIconEl`, `attachmentUrl`. Alternative: reuse existing `linkPagePicker` — it's a different interaction (annotation link) and doesn't support previews/new tab; standalone overlay is cleaner and testable.
- **Pure ranking helper** in `electron/renderer/fuzzy.js`: `fuzzyScore(query, text) -> { score, positions } | null` (substring/subsequence match with matched-char positions for highlighting), `rankResults(query, items)` — unit-tested in node.

## Parts decided

- Enter → navigate current tab; Ctrl/Cmd+Enter → new tab; mouse click → navigate; middle click → new tab.
- Preview pane hidden at `max-width: 720px` (CSS media query) — "smaller devices" = narrow window.
- Results include pages and databases; pages matched by body text too; databases matched by name + column + row values.
- Search query empty: show the sidebar elements list (sidebar order) without calling backend.

## Left to the builder

- Exact debounce values, score weights, snippet length.
- Read-only preview markup/classes (`.fuzzy-preview-blocks` etc.) and truncation (e.g. max 20 blocks / 8 rows).
- Whether to show the path crumbs in the preview header or below the title.
- Styling to match the existing dark theme (`--panel`, `--line`, `--accent`).
