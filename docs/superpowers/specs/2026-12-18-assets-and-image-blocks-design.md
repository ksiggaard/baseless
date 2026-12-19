# Assets folder + image blocks — Design

**Date:** 2026-12-18
**Scope:** Project-sized: backend (Rust core, markdown block model, storage + orphan GC) and renderer (image block, insert/crop/resize UI).

## Intent

Notes need images: drag a file into a note, paste from the clipboard, or use `/image` to pick a file. Images are resizable (proportionally) and crop-able (non-destructively). Underneath, files live in a general **assets folder** (any file type; images are the first consumer; notes and databases will reference other files later), and unreferenced files are cleaned up.

## Goals

- `assets/<aa>/<sha256>_<safe-name>` under the sync root (content-addressed, deduped). Existing `attachments/` icon images left as-is for now.
- New block type `image` stored in markdown so it round-trips: a standalone line `![name](assets/..){width=NNN crop=l,t,r,b}` (attribute suffix optional; `width` in px, `crop` as fractions or px — builder picks a format but must be stable and tested round-trip).
- Insert paths:
  - Drag a file from the OS into a note → ghost/gap indicator between blocks → image block at drop position. Only image files create image blocks; other files are rejected with a toast for now (DB references come later).
  - Paste an image from the clipboard into a focused block → image block inserted after it.
  - `/image` slash item → native file picker (`dialog.showOpenDialog` filtered to images) → image block inserted at the caret block.
- Resize: selecting an image shows handles on left/right edges (and corners); drag changes width proportionally, clamped to column width; height follows aspect ratio. Width persists in the block markdown.
- Crop: non-destructive. Selected image offers "Crop"; crop mode overlays a draggable/resizable crop rectangle on the image with Apply/Cancel; applied crop is stored on the block (original file untouched) and can be reset via the block menu. The markdown for a cropped image still points at the original asset.
- Duplicate insert of the same file dedupes to one asset file.
- Orphan cleanup: deleting a page (and removing an image block) triggers a reference scan across `docs/*.md` bodies and frontmatter (plus DB rows once they reference assets); any `assets/` file with zero references and older than a grace period (e.g. 24h or "not created in the last N minutes") is deleted. Also expose a "Clean unused assets" action (page `⋯` menu or workspace) that runs the same scan with a 0 grace period on explicit ask.
- Deleting a block that is the last reference removes the file only via the orphan scan, not directly (shared/deduped files stay).

## Non-goals (this change)

- Non-image file attachment blocks / database attachment fields (design room left: assets are type-agnostic, references are found by scanning text for `assets/` paths).
- Migrating `attachments/` icons to `assets/`.
- Inline images inside paragraphs.
- Sharing/export.

## Constraints

- Assets referenced by path string in markdown; keep `attachmentUrl`-style file URLs (`file://` to workspace root) for rendering.
- Content addressing unchanged: `sha256` + safe filename; same bytes = same path.
- No new npm dependencies; renderer is vanilla JS; crop/resize via DOM + canvas not needed (CSS transform/clip + stored numbers).
- Rust core earns tests for storage, markdown round-trip, reference scan, orphan deletion; TS/node tests for sidebar-style pure logic where possible.

## Approaches

- **Storage** — (2) chosen: new `assets/<aa>/<sha>_<name>`, leave `attachments/` untouched. Simpler than migrating icons; hash dedup makes "same image twice" one file, so references are many→one and the scan is required. Alternatives rejected: reuse `attachments/` (misleading name, conflates icon lifecycle); per-page folders (no dedup, breaks on move).
- **Orphan cleanup** — chosen: scan-on-delete + explicit clean action, with grace period for automatic; scan all `docs/*.md` for `assets/` occurrences (simple substring match is safe: deleting a referenced file is the harmful error, false positives only leak). Alternatives: refcount table (more machinery, must stay in sync with raw markdown edits); immediate delete on last ref check (races with concurrent windows).
- **Crop/resize storage** — chosen: attributes in the image block markdown line (portable, survives file edits, no sidecar). Alternative: crop produces a new attachment file (destructive, loses original).

## Parts decided

- Markdown image line format is the single source of truth; the block parser produces an `image` block with `text` = markdown line, keeping the existing Block struct minimal (reuse `text`/add fields only if the builder finds it necessary).
- Paste handler in the block editor checks `clipboardData.files` / `items` for images only.
- Drag/drop on the block editor distinguishes internal block drag (existing) from OS file drop (`dataTransfer.types` has `Files`).
- Drop position uses block gap detection (midpoint of block rows), reusing the pattern from block drag.
- Server round-trip: add a core command to store an asset from base64 bytes + filename (reuse `store_attachment` style), returning the relative path; renderer reads image files via FileReader/dataTransfer as base64. A core command `clean_orphaned_assets` returns removed paths; page delete calls the scan internally.

## Left to the builder

- Exact markdown suffix syntax (pick one, e.g. `![alt](assets/...){width=320}` and `{crop=0.1,0.2,0.3,0.4}` or `{crop=10,20,30,40}`), and whether alt text is filename or empty.
- Whether crop UI is a modal overlay or inline handles; minimal viable version: overlay rectangle + drag + Apply/Cancel buttons, integer px/percentage stored.
- Where "Clean unused assets" action lives (page menu is fine; a workspace-level toolbar button acceptable).
- Exact grace period duration constant.
- Markdown escaping of the `{...}` suffix in inline rendering (the image block is standalone; renderer must not run inline formatting over it).
- How existing tests bootstrap Rust DB (`core/tests/*.rs`) — follow `core/tests/move.rs` patterns.
