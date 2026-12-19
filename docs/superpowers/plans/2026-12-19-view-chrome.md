# Unified Page/Database View Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page and database view gets one shared chrome: top bar (breadcrumbs left; favorite + ⋯ menu right), optional cover image, optional icon, collapsible properties, then content.

**Architecture:** A new pure module `electron/renderer/view-chrome.js` holds `breadcrumbChain()` (parent chain walking, cycle-safe). Renderer adds `renderViewChrome(sel, opts)` building top bar/cover/icon/properties around supplied content, used by page editor and database view. Rust core gains `cover TEXT` on `tables` + `set_cover { kind, id, cover }` protocol command (pages: frontmatter; databases: table upsert op), and exposes `cover` in `sidebar` and `table` responses.

**Tech Stack:** Rust core (rusqlite), vanilla ESM renderer, node:test.

**Spec:** `docs/superpowers/specs/2026-12-19-view-chrome-design.md`

## Global Constraints

- Page cover stored as frontmatter key `cover` (asset path string, null/missing = none); database cover stored as `tables.cover` TEXT via `write_table_fields_segment` upsert.
- Protocol command: `set_cover { kind: "page"|"database", id, cover: string|null }` → `{ id, cover }`.
- `sidebar` elements and `table` response include `cover` (string|null).
- Cover image upload reuses `api.pickImage()` / `store_asset` (existing `assets:pick-image` IPC and `store_asset` core command); stored path is the returned `assets/..` path.
- Breadcrumbs built from `parent_id` links in `state.elements`; cycle-safe; clicking an ancestor calls `openElement(kind, id)`.
- Properties collapsible section is hidden when no user-defined properties exist; default expanded (`state.propsExpandedOpen !== false`).
- Top bar stays within the page container's content width (narrow/full); no visual change to `renderTopStrip` (tabs/nav).

## Review Focus

- A page with a parent chain A → B → C shows "A › B › C" with C as editable title; clicking A or B opens it; a cycle in parent_id (corrupt data) must not loop forever.
- A root page/database shows just its title as the single breadcrumb.
- Cover present + icon present: icon overlaps cover bottom; removing cover puts icon in normal flow.
- Database view has favorite star + ⋯ menu; toggling favorite works and persists after reload.
- Properties section with zero user properties renders no toggle header at all; with properties it starts expanded and the chevron collapses/expands without losing scroll/content.
- Changing cover while on a page updates the banner immediately and after reopen.

---

### Task 1: Backend cover storage + protocol

**Files:**
- Modify: `core/src/db.rs` (add `cover` to tables CREATE TABLE + ALTER migration list; include cover in upsert handler for `table` entity if fields-driven)
- Modify: `core/src/create.rs` (`set_cover`, include `cover` in `sidebar()` page + db rows)
- Modify: `core/src/protocol.rs` (`"set_cover"` handler; add `cover` to `"table"` response select)
- Test: `core/tests/cover.rs`

**Interfaces:**
- `pub fn set_cover(sync_root: &Path, conn: &mut Connection, kind: &str, id: &str, cover: Option<&str>) -> Result<Value, String>`:
  - page: `save_page(..., overrides = {"cover": cover_json})` then `scan_docs` (mirror `set_favorite`).
  - database: `database_exists` check, `write_table_fields_segment(sync_root, id, json!({"cover": cover}))`, `ingest_log`.
  - returns `json!({"id": id, "cover": cover})`.
- Protocol: `set_cover { kind, id, cover? }` (absent/null clears).
- `sidebar` page row: `"cover": props.get("cover")...`; database row: `"cover": r.get cover`.

- [ ] **Step 1:** Write failing tests `core/tests/cover.rs`: page set_cover writes frontmatter `cover` and `page` response `properties.cover` matches, sidebar element has cover; set null clears; DB set_cover then `table` response has cover and sidebar db element has cover; unknown id errors.
- [ ] **Step 2:** `cargo test --manifest-path core/Cargo.toml --test cover` → FAIL.
- [ ] **Step 3:** Implement migration + functions + handlers.
- [ ] **Step 4:** PASS + full `cargo test`.
- [ ] **Step 5:** Commit.

### Task 2: `view-chrome.js` breadcrumb helper

**Files:**
- Create: `electron/renderer/view-chrome.js`, `electron/renderer/view-chrome.d.ts`
- Test: `test/view-chrome.test.ts`

**Interfaces:**
- `breadcrumbChain(elements, kind, id) -> Array<{ kind, id, title }>` — walks `elements` by `parent_id` from current element up to root, reversing to root→current; if current id not found returns `[{ kind, id, title: "" }]`; stops at any cycle (visited set) or missing parent.
- Test file: assert chain order, missing parent stops, self-parent cycle terminates, unknown id returns single.

- [ ] **Step 1:** Write `test/view-chrome.test.ts` tests as above.
- [ ] **Step 2:** `npm run test:ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `view-chrome.js` + `.d.ts`; PASS.
- [ ] **Step 4:** `npm run typecheck`; commit.

### Task 3: Shared chrome renderer for page + database

**Files:**
- Modify: `electron/renderer/app.js` (import `breadcrumbChain`; new `renderViewChrome(sel, { title, titleEditable, iconKind, iconEl, propertiesNode, fullWidth, menuKind })`; rewrite `renderPageEditor` to use it; rewrite database branch in `renderMainContent` to use it; database `⋯` menu `renderDbMenu` reusing `renderPageMenu` structure; cover add/change/remove handlers calling `set_cover`; favorite via `favoriteStarButton`; `state.propsExpandedOpen` default true)
- Modify: `electron/renderer/styles.css` (`.view-topbar`, `.breadcrumbs`, `.crumb`, `.crumb-sep`, `.view-cover`, `.view-cover-actions`, `.view-cover-add`, `.view-icon-row`, `.view-icon-row.over-cover`, `.view-props`, `.view-props-head`, `.view-props-body`; adjust `.page-container` so topbar/cover are inside content width)
- Modify: `electron/renderer/app.js` close-page-menu click handler to also cover db menu.

**Interfaces:**
- Consumes: Task 1 `set_cover`, Task 2 `breadcrumbChain`, existing `favoriteStarButton`, `openIconPicker`, `openElement`, `api.pickImage`, `api.request("store_asset")`, `renderProperties`, `renderPropsPanel`.
- Produces: `async function setViewCover(kind, id, coverPathOrNull)` (calls `set_cover`, updates sidebar `state.elements` row + selection data cover, re-render), `renderBreadcrumbs(sel, titleInput)`.

- [ ] **Step 1:** Implement breadcrumbs/top bar/cover/icon/properties composition in `renderViewChrome`, and wire page & database views to it (remove old `.topbar` markup and old `.icon-row` placement; title moves to breadcrumb end).
- [ ] **Step 2:** Cover UI: "Add cover" hover affordance + `⋯` menu items (Add/Change cover, Remove cover); picker → `store_asset` → `setViewCover`; render `<img class="view-cover-img">` when cover exists; icon gets `over-cover` class when cover present.
- [ ] **Step 3:** Properties toggle: wrapper with head button (chevron + "Properties") + body showing `renderProperties(...)`; if `renderProperties` returns null hide the whole section.
- [ ] **Step 4:** Database menu: `⋯` button on right opens menu with Show/Hide properties panel + Clean unused assets (+ favorite star already there); ensure close-on-outside-click includes `.main-menu-btn` or reuse `.page-more-btn`.
- [ ] **Step 5:** `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`; relaunch app and spot-check both views.
- [ ] **Step 6:** Commit.
