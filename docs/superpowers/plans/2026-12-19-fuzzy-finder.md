# Fuzzy Finder (Ctrl/Cmd+P) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Ctrl/Cmd+P` opens a VS Code–style fuzzy finder over all pages and databases (full-text), with a result list on the left and a live rendered preview on the right; Enter navigates, Ctrl/Cmd+Enter opens in a new tab; the preview is hidden on narrow windows.

**Architecture:** New core command `search { query, limit? }` scans active `doc_ref` page bodies (from disk) plus `tables` names/columns/row scalars and returns scored hits with snippets. New pure ESM module `electron/renderer/fuzzy.js` does token matching + matched-char positions + ranking (tested in node). Renderer adds a `.fuzzy-overlay` built imperatively, with preview loaded via existing `page`/`table` commands and rendered read-only using `renderInlineHtml`.

**Tech Stack:** Rust core (rusqlite), vanilla ESM renderer, node:test, Electron menu accelerator IPC.

**Spec:** `docs/superpowers/specs/2026-12-19-fuzzy-finder-design.md`

## Global Constraints

- Protocol: `search { query: string, limit?: number }` → `{ results: [{ kind: "page"|"database", id, title, icon, icon_image, icon_color, path, snippet, score }] }` (also `common_parent_id` not needed).
- Matching is case-insensitive; every whitespace-separated token must appear in the searchable text (title + body for pages; name + columns + row values for databases). Scoring: title hit +100 (word-start +20), body hits +5 each, earlier position bonus + max(0, 10 - pos/10).
- Renderer re-ranks backend hits with `fuzzyScore(query, title)` (substring or subsequence with matched positions) — title matches first, then score, then title alphabetical.
- `Ctrl/Cmd+P` opens the finder (renderer keydown + native app menu accelerator `CmdOrCtrl+P` → IPC `menu:fuzzy-finder`). Esc closes. Ignored while typing inside `<input>/<textarea>` (except the finder's own input).
- Enter → `openElement(kind, id)` (current tab); Ctrl/Cmd+Enter or Shift+Enter → `openElement(kind, id, { newTab: true })`; click → navigate; middle-click → new tab.
- Preview pane hidden via CSS `@media (max-width: 720px)`.
- Empty query shows `state.elements` in sidebar order without calling `search`.
- No new npm dependencies.

## Review Focus

- Typing quickly (fast successive keystrokes) → out-of-order `search` responses must not overwrite newer results (sequence guard).
- Esc while preview `page`/`table` request is still in flight → no error/toast, overlay closed cleanly, no preview DOM applied after close.
- Result selected then filtered away by a new query → selection resets to first result or none; preview updates to the new selection.
- Page with only an image block or empty body → preview renders without crashing; database with zero columns/rows → preview shows header and "No rows".
- `search` when no pages/docs exist or query has only whitespace → returns all elements (empty query) / no results (whitespace-only treated as empty), never errors.

---

### Task 1: Backend `search` command

**Files:**
- Modify: `core/src/create.rs` (add `search_elements(sync_root, conn, query, limit)`)
- Modify: `core/src/protocol.rs` (`"search"` handler)
- Test: `core/tests/search.rs`

**Interfaces:**
- `pub fn search_elements(sync_root: &Path, conn: &Connection, query: &str, limit: usize) -> Result<Vec<Value>, String>` → each hit: `{"kind":"page"|"database","id","title","icon","icon_image","icon_color","path" (page rel path / null),"snippet","score"}` sorted by score desc, title asc; max `limit` (default 20).
- Page: title from `doc_ref`, body read from `sync_root/docs/<path>`; searchable text = title + "\n" + body; snippet from body match ±40 chars with "…" — or "" if matched only in title.
- Database: `SELECT id, name, icon, icon_image, icon_color FROM tables WHERE deleted = 0 AND overlay = ''`; searchable text = name + column labels/keys (`columns` table) + row scalar values (`row_field_scalar.value_json`) + set values (`row_field_set.value_json` if the table exists). Read `db.rs` schema for actual table/column names before writing queries.
- Handler `"search"` → `json!({"results": hits})`.

- [ ] **Step 1:** Write failing tests `core/tests/search.rs`: page matched by body word case-insensitively with snippet containing the word; page matched by title only scores higher than body-only; multi-token query requires all tokens; database matched by row value; limit respected; no match → empty array; unknown/blank query → returns all elements or empty per spec (whitespace-only → empty results).
- [ ] **Step 2:** `cargo test --manifest-path core/Cargo.toml --test search` → FAIL.
- [ ] **Step 3:** Implement `search_elements` + handler.
- [ ] **Step 4:** PASS + full `cargo test`.
- [ ] **Step 5:** Commit.

### Task 2: `fuzzy.js` pure ranking helpers

**Files:**
- Create: `electron/renderer/fuzzy.js`, `electron/renderer/fuzzy.d.ts`
- Test: `test/fuzzy.test.ts`

**Interfaces:**
- `fuzzyScore(query, text) -> { score, positions } | null`: case-insensitive; if whole query (trimmed) is a substring → score 100 + word-start bonus, positions = matched indices; else if all query chars appear in order in text (subsequence) → score = 40 - gaps, positions = indices, else null.
- `rankResults(query, hits) -> rankedHits`: each hit gets `titleScore`, sorted by `(titleScore != null ? 0 : 1, -(titleScore?.score ?? 0) - (hit.score || 0), title)`; preserves hit fields and attaches `matchPositions` (array of indices in title, or []).
- Tests: substring exact, case-insensitive, subsequence ("rkt" → "Rocket notes"), non-match null, ranking order title-before-body, respects hit.score for body-only results.

- [ ] **Step 1:** Write `test/fuzzy.test.ts` per above.
- [ ] **Step 2:** `npm run test:ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `fuzzy.js` + `.d.ts`; PASS; `npm run typecheck`.
- [ ] **Step 4:** Commit.

### Task 3: Fuzzy finder overlay (list + navigation + shortcuts)

**Files:**
- Modify: `electron/renderer/app.js` (import `rankResults`; `openFuzzyFinder()`, `closeFuzzyFinder()`, keydown handling for Ctrl/Cmd+P, Esc; `api.onMenuFuzzyFinder` subscribe; `search` request debounce + sequence guard; result list rendering with matched-char highlight; selection & keyboard nav; Enter / Ctrl+Enter / Shift+Enter / click / middle-click actions; footer hint bar)
- Modify: `electron/main.js` (menu item "Go to page…" accelerator `CmdOrCtrl+P` → `webContents.send("menu:fuzzy-finder")`)
- Modify: `electron/preload.cjs` (`onMenuFuzzyFinder`)
- Modify: `electron/renderer/styles.css` (`.fuzzy-overlay`, `.fuzzy-panel`, `.fuzzy-input`, `.fuzzy-body`, `.fuzzy-list`, `.fuzzy-item`, `.fuzzy-item.active`, `.fuzzy-item-title`, `.fuzzy-item-sub`, `.fuzzy-mark`, `.fuzzy-empty`, `.fuzzy-foot`, `.fuzzy-kbd`, media query hide preview)

**Interfaces:**
- Consumes: Task 1 `search` command, Task 2 `rankResults`, existing `renderIconEl`, `openElement`, `state.elements`.
- Produces: `openFuzzyFinder()` (public), global state `fuzzy` `{ overlay, input, listEl, previewEl, results, selected, seq, ... }`.

- [ ] **Step 1:** Implement overlay DOM + open/close + input debounce (100ms) calling `api.request("search", { query })`; empty query uses `state.elements.map(...)` shape `{kind,id,title,icon,icon_image,icon_color,score:0}`; guard responses with sequence number.
- [ ] **Step 2:** Render list rows: icon, title with highlighted matched chars (wrap positions in `<mark class="fuzzy-mark">`), subtitle = snippet or breadcrumb path (`breadcrumbChain` from `view-chrome.js`, joined with " › "). Keyboard ↑/↓/Enter/Ctrl+Enter/Shift+Enter, click, middle-click; scroll selected into view.
- [ ] **Step 3:** Wire `Ctrl/Cmd+P` in document keydown (skip if focus in input/textarea; preventDefault), Esc closes, outside click closes; main.js menu accelerator + preload bridge.
- [ ] **Step 4:** `npm run test:ts`, `npm run typecheck`, `node --check` all JS; relaunch and manually check open/search/navigate/new-tab/Esc.
- [ ] **Step 5:** Commit.

### Task 4: Preview pane

**Files:**
- Modify: `electron/renderer/app.js` (`loadFuzzyPreview(hit)` on selection change debounced 120ms, sequence-guarded: page → `api.request("page", { id })` → render icon+title + read-only blocks via a new `renderPreviewBlocks(blocks)` helper reusing `renderInlineHtml` for paragraph/h1–h4/bullet/numbered/todo/quote/code/divider/image (max ~20 blocks, images as `<img>` with `attachmentUrl`); database → `api.request("table", { tableId: id })` → icon+name + row count + read-only table of first 8 rows)
- Modify: `electron/renderer/styles.css` (preview pane styles; `@media (max-width: 720px) { .fuzzy-preview { display: none; } .fuzzy-panel { width: ... } }`)

**Interfaces:**
- Consumes: Task 3 overlay (`fuzzy.previewEl`, `fuzzy.selected`), existing `parseImageLine`, `renderImageBlock` internals (use `parseImageLine` + simple `<img>`), `attachmentUrl`.

- [ ] **Step 1:** Implement `renderPreviewBlocks` (read-only markup: `.fuzzy-preview`, `.fuzzy-pv-head`, `.fuzzy-pv-icon`, `.fuzzy-pv-title`, `.fuzzy-pv-blocks`; headings, paragraphs via `renderInlineHtml`, lists, quote, code `<pre>`, divider `<hr>`, image `<img>`; limit 20 blocks).
- [ ] **Step 2:** Implement `loadFuzzyPreview` with debounce + seq guard for page and database, loading placeholder, error state; call on open + selection change.
- [ ] **Step 3:** CSS + media query for narrow windows.
- [ ] **Step 4:** `npm run test:ts`, `npm run typecheck`, `node --check`; relaunch and check preview for page, db, narrow window hides preview.
- [ ] **Step 5:** Commit.
