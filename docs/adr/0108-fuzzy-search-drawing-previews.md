# ADR-0108: Fuzzy search previews drawings and keeps drawing payloads out of search

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

The Ctrl/Cmd+P fuzzy finder previewed page blocks with a simple text renderer.
Drawing blocks (` ```baseless-drawing ` compressed payloads) fell through to a
generic paragraph, so previewing a drawing page showed a wall of compressed
base64 text instead of the diagram. The core search index also indexed the raw
drawing fence and payload as page body text, causing result list snippets to
display the same blob (and letting random payload text match queries).

## Decision

- **Strip drawing payloads from indexing:** `core/src/search.rs`
  `strip_drawing_payloads` removes complete ` ```baseless-drawing ` fenced
  blocks from page body text before storing it in `search_docs`. Drawing
  payloads and the fence label are not searchable and never appear in snippets;
  surrounding page text and row property text remain searchable as before.
- **Visual drawing preview:** `renderPreviewBlocks` in `app.js` handles
  `drawing` blocks through `renderFuzzyDrawingBlock`, which parses the payload
  with `parseDrawingBlock`, resolves embedded drawing references through the
  existing `loadDrawingRef` cache (refreshing the preview when they arrive),
  and renders the scene with `renderDrawingSvg` fitted inside a bordered
  `.fuzzy-pv-drawing` box. Invalid, empty and loading drawings show readable
  placeholders.
- **Link preview repair:** the fuzzy preview `link` branch now renders a
  compact link card using `parseLinkLine` instead of the invalid early return
  that referenced editor-only helpers.
- **Docs/tests:** `test/fuzzy.test.ts` pins the preview wiring and styles;
  `core/tests/search.rs` pins that drawing payloads are unsearchable and absent
  from snippets. Guide `05-search.md` describes drawing previews.
