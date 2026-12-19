# Assets Folder + Image Blocks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Insert images into notes by drag-drop, paste, or `/image`; resize proportionally; crop non-destructively; store all files under a content-addressed `assets/` folder with automatic orphan cleanup on delete plus a manual clean action.

**Architecture:** Rust core gains asset storage (`assets/<aa>/<sha>_<name>`), an `image` block in the markdown block model (round-tripped as a standalone `![name](assets/…){width=NNN}` line), and a reference scan used by page deletion and a new `clean_orphaned_assets` command. Renderer adds the image block UI (render, resize handles, crop overlay), insert paths (OS file drop, clipboard paste, `/image` file picker via IPC), and calls the asset/store/clean commands.

**Tech Stack:** Rust core (`baseless_core`, serde_json, rusqlite), vanilla ESM renderer, Electron IPC (`preload.cjs` / `main.js`), node:test for any pure JS helpers.

**Spec:** `docs/superpowers/specs/2026-12-18-assets-and-image-blocks-design.md`

## Global Constraints

- Assets live at `assets/<aa>/<sha256>_<safe-name>` relative to the sync root; same bytes dedupe to one file. `attachments/` icon files untouched.
- Image block markdown is a standalone line: `![name](assets/...)` optionally followed by `{width=NNN}` (px, integer; omitted = natural width up to column width) and `{crop=l,t,r,b}` (fractions of source width/height in 0..1, 3 decimals). Both attributes in one brace group: `{width=320 crop=0.1,0.05,0.1,0.05}`. Renderer never runs inline formatting over an image block.
- Orphan cleanup scans all `docs/*.md` (raw text substring for each `assets/` path) and deletes zero-reference files whose mtime is older than the grace period (24h) on automatic runs; the manual `clean_orphaned_assets` command ignores the grace period (`grace_secs: 0`).
- Crop is non-destructive: original file stays; crop stored in the block's markdown suffix; "Reset crop" removes it.
- Resize is width-only and proportional; clamped to column width in UI.
- Non-image file drops show a toast and do nothing else.
- No new npm dependencies.

## Review Focus

- Pasting an image when no block is focused (focus in title or sidebar) → image block appended at end of the page, not lost.
- Dropping an image onto an existing block row's lower half → inserted after that block; upper half → before it.
- A cropped image re-saved and reopened → identical crop and width shown.
- Two pages referencing the identical image bytes; deleting one page keeps the file; deleting the second removes it (after grace period / manual clean).
- Deleting a page whose markdown mentions a path-like string in prose (e.g. backticked `assets/...`) → file kept (false positive safe).
- `/image` picker cancelled → nothing inserted; picking in a database view does nothing (pages only).

---

### Task 1: Asset storage + protocol commands

**Files:**
- Modify: `core/src/create.rs` (add `store_asset`, `clean_orphaned_assets`, `asset_referenced`)
- Modify: `core/src/protocol.rs` (`"store_asset"`, `"clean_orphaned_assets"` handlers)
- Test: `core/tests/assets.rs`

**Interfaces:**
- `pub fn store_asset(sync_root: &Path, bytes: &[u8], filename: &str) -> Result<String, String>` → relative path `assets/<aa>/<sha>_<safe_name>` (reuse `safe_filename` + sha; create dirs; skip write if exists).
- `pub fn clean_orphaned_assets(sync_root: &Path, grace_secs: u64) -> Result<Vec<String>, String>` → scans `docs/**/*.md` text for occurrences of each file name under `assets/`, deletes unreferenced files older than `grace_secs` (mtime), returns removed relative paths.
- Protocol: `store_asset { filename, data_base64 }` → `{ path }`; `clean_orphaned_assets {}` → `{ removed: [paths] }`.

- [ ] **Step 1:** Write failing tests in `core/tests/assets.rs` (follow `core/tests/move.rs` helpers): storing same bytes twice returns same path; file exists at path; two different names/bytes → different paths; clean removes unreferenced file with grace 0; keeps referenced file (page body contains path); keeps unreferenced file when `grace_secs` large; page `delete_element` runs scan with 24h grace (orphan created now survives; orphan with mtime backdated 2 days is removed).
- [ ] **Step 2:** `cargo test --manifest-path core/Cargo.toml --test assets` → FAIL (function missing).
- [ ] **Step 3:** Implement `store_asset`, `clean_orphaned_assets`; wire `delete_element` page branch to call `clean_orphaned_assets(sync_root, 24*3600)` after removing file & scanning docs; add protocol handlers.
- [ ] **Step 4:** Re-run test → PASS. Run full `cargo test`.
- [ ] **Step 5:** Commit.

### Task 2: Image block in the markdown block model

**Files:**
- Modify: `core/src/blocks.rs` (add `BlockType::Image`; parse standalone image line; serialize in `blocks_to_markdown`)
- Test: `core/tests/image_blocks.rs`

**Interfaces:**
- `BlockType::Image` with `as_str() == "image"`, accepted by `from_str("image")`.
- Parser: a line matching `![…](assets/…)` (optionally followed by `{…}` on the same line) becomes `Block { ty: Image, text: <full original line trimmed>, .. }` — text carries the full markdown so attributes round-trip without new struct fields.
- `blocks_to_markdown` emits image blocks as their `text` line verbatim.
- `block_to_json`/`block_from_json` round-trip `{type:"image", text:"..."}`.

- [ ] **Step 1:** Write failing tests in `core/tests/image_blocks.rs`: `markdown_to_blocks("![a](assets/ab/x.png){width=320}\n")` yields one `image` block with exact text; surrounding paragraphs stay separate; round-trip markdown → blocks → markdown identical; JSON round-trip preserves type/text.
- [ ] **Step 2:** `cargo test --manifest-path core/Cargo.toml --test image_blocks` → FAIL.
- [ ] **Step 3:** Implement in `core/src/blocks.rs`.
- [ ] **Step 4:** PASS + full `cargo test`.
- [ ] **Step 5:** Commit.

### Task 3: Image block renderer + width resize

**Files:**
- Modify: `electron/renderer/app.js` (`renderBlockRow` — handle `type === "image"`; new `parseImageBlock(text)` / `imageBlockMarkdown(path, attrs)` helpers; slash command `/image` entry in slash menu list)
- Modify: `electron/renderer/styles.css` (`.block-image`, `.image-wrap`, `.image-resize-handle`, selected state)
- Create: `electron/renderer/image-block.js` (pure helpers: `parseImageLine(text) -> { path, alt, width, crop }`, `formatImageLine({ path, alt, width, crop })`, clamp `width` to `[40, colWidth]`; ESM, testable in node)
- Test: `test/image-block.test.ts`

**Interfaces:**
- Consumes: existing `el`, `attachmentUrl`-style file URL, block rendering and `blocksCommit`/`rerenderMain`.
- Produces: `parseImageLine` / `formatImageLine` for Tasks 4–5; image block render: `<div class="block-image"><div class="image-wrap"><img src="file://<root>/<assets/...>"></div></div>` — width style = `width` px if present, else `max-width: 100%`; clicking selects (`.selected`) showing right/left/bottom-right handle; dragging handle updates width in DOM live and on mouseup updates `block.text = formatImageLine(...)` + `blocksCommit()`.

- [ ] **Step 1:** Write failing tests `test/image-block.test.ts`: parse plain `![a](assets/1.png)` → `{path:"assets/1.png", alt:"a", width:null, crop:null}`; parse `{width=320}`; parse `{crop=0.1,0.2,0.3,0.4}`; parse both; format round-trips parse output (byte-identical for canonical inputs); invalid/foreign `[x](y)` lines not parsed; `formatImageLine` omits default attrs.
- [ ] **Step 2:** `npm run test:ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `image-block.js` + tests pass. Then wire into `app.js`: import helpers, render image blocks (no contenteditable, no marker; controls still present), add resize handle interaction, add `/image` slash item that opens file picker (Electron `dialog.showOpenDialog` via new IPC in Task 5 — for this task, stub handler calling `api.pickImage()` if present, else console.warn; Task 5 implements it).
- [ ] **Step 4:** `npm run test:ts` and `npm run typecheck` pass; `node --check electron/renderer/app.js`.
- [ ] **Step 5:** Commit.

### Task 4: Insert paths — OS file drop and clipboard paste

**Files:**
- Modify: `electron/renderer/app.js` (block editor container listeners: `dragover`/`drop` for `Files`, `paste` for clipboard images; helper `insertImageBlockAfter(blockOrNull, assetPath, alt, naturalWidth)`)
- Modify: `electron/renderer/styles.css` (`.block-drop-line` gap indicator)

**Interfaces:**
- Consumes: Task 1 `store_asset`, Task 3 `formatImageLine`, Task 5 `api.pickImage` (not used here except base64 read; renderer reads file bytes via `FileReader.readAsDataURL`).
- Produces: `async function insertImageFromFile(file, afterUid|null)`: rejects non-`image/*` with toast "Only images can be inserted here yet"; reads base64; `api.request("store_asset", { filename: file.name, data_base64 })`; loads an `<img>` to read naturalWidth; inserts `{ type:"image", text: formatImageLine({path, alt:file.name}) }` after the target block (or at end if null); commit, rerender, focus new block.
- Drop zone: reuse block row midpoint logic to find insertion index; show indicator line at gap while dragging files over editor.
- Paste: `paste` event on editor; if `e.clipboardData.files` contains an image, preventDefault and insert after the block containing the selection (or last block / end if focus in title/empty).

- [ ] **Step 1:** Add pure `insertIndexForY(rows, y)` (top/bottom half → before/after) test in `test/image-block.test.ts` or new `test/block-drop.test.ts`; run → FAIL; implement in `image-block.js`; PASS.
- [ ] **Step 2:** Wire drop + paste handlers in `app.js`; syntax check.
- [ ] **Step 3:** Run `npm run test:ts`, `npm run typecheck`; commit.

### Task 5: `/image` picker IPC + crop UI + orphan-clean menu

**Files:**
- Modify: `electron/main.js` (IPC `assets:pick-image` → `dialog.showOpenDialog` with image filters → returns path; read file and return `{ name, base64 }`; IPC for clean is just `core:request`)
- Modify: `electron/preload.cjs` (`pickImage`)
- Modify: `electron/renderer/app.js` (slash `/image` uses `api.pickImage()`; crop mode overlay: on selected image, a small "Crop" button activates `.image-cropping` with 8 handles + dim overlay; drag edges to set rect; Apply writes `crop` fractions into block.text; Cancel exits; block menu gets "Reset crop" when present; page `⋯` menu gets "Clean unused assets" calling `clean_orphaned_assets {}` and toast with count)
- Modify: `electron/renderer/styles.css` (crop overlay styles)
- Modify: `electron/renderer/app.js` `renderBlockMenu` — "Reset crop" item for cropped image blocks

**Interfaces:**
- Consumes: Task 3 `formatImageLine/parseImageLine`, Task 1 `clean_orphaned_assets`, existing `showToast`, `renderPageMenu`.
- Produces: `api.pickImage() -> Promise<{ name, base64 } | null>`; crop state `{ l, t, r, b }` fractions; rendered image wrapped in `.image-crop-rect` with CSS `clip-path: inset(...)` or overflow wrapper reflecting crop.

- [ ] **Step 1:** Implement `pickImage` in main/preload; wire slash `/image` to call it and insert via `insertImageFromFile`-equivalent from base64 (`insertImageFromBase64({ name, base64 })` shared with FileReader path from Task 4 — refactor Task 4 helper to take `{name, base64}`).
- [ ] **Step 2:** Implement crop overlay: selecting image shows "Crop" button; entering crop shows rectangle with 8 handles (corners + edges), dim outside, Apply/Cancel bar; applying sets block.text crop attr, commit, rerender; image rendering applies crop via wrapper with `overflow:hidden` + inner img offset/scale (non-destructive).
- [ ] **Step 3:** Menu items: block menu "Reset crop"; page `⋯` "Clean unused assets"; toast "Removed N unused assets".
- [ ] **Step 4:** `npm run test:ts`, `npm run typecheck`, `node --check` all files; relaunch app (`npm start` via launcher) for manual check.
- [ ] **Step 5:** Commit.
