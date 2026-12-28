# ADR-0105: Smooth page-writing hot path

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

Typing in page blocks felt heavy on long pages and rich blocks. Every `input`
event was doing avoidable synchronous work:

1. `renderInlineHtml(block.text)` ran on every keystroke and compared the
   result to `innerHTML`; because the rendered HTML contains the typed text,
   this always differed and rewrote the whole contenteditable `innerHTML`,
   then restored the caret/selection with TreeWalker passes. That caused DOM
   churn, caret work and visible stutter on every character.
2. Inline tokenization used per-character `slice(i)` substring allocation.
3. `domToMarkdown` recursively walked the DOM even for plain text blocks.
4. Code-block typing synchronously ran highlight.js, updated the gutter and
   measured/set textarea height (`scrollHeight`) on every character.
5. On Slides pages, every keystroke synchronously re-rendered the entire live
   slide preview (which can include inline DB snapshots/drawings/videos).
6. After the 500 ms autosave pause, `scheduleBodySave` triggered two sidebar IPC
   refreshes and rebuilt the sidebar DOM even though body text edits do not
   change sidebar title/order.

## Decision

- **Inline fast path + structural signatures:** Inline rendering helpers split
  into `inlineTokensFor`, `inlineTokenSignature`, `inlineHtmlFromTokens`,
  `setEditableInlineHtml` and `syncEditableInlineRendering`.
  - Plain text blocks with no element children and no inline-marker characters
    (`* ~ < [ ]` or `baseless://`) skip tokenization and DOM work entirely.
  - Other blocks tokenize (new index-based `tokenizeInlineRange`, no
    per-char substring slices) and compare a **structural signature** of
    formatting/link/page-ref/chip flags, ignoring plain text length. The
    contenteditable DOM is only rewritten when the structure actually changes
    (e.g. closing `**` turns typed markers into `<strong>`), then the caret or
    selection is restored as before.
  - Initial editable renders and `commitEditable` keep `editable.__inlineSig`
    in sync; table cell editables use the same sync helper.
  - `convertBaselessLinks` short-circuits when the text does not contain
    `baseless://`.
- **Plain-text DOM read:** Block and table-cell `input` handlers use
  `textContent` directly when the editable has no element children, avoiding a
  recursive `domToMarkdown` walk on plain typing.
- **Keydown fast path:** `onBlockKeydown` returns early for ordinary character
  keys with a collapsed caret, no block selection and no active slash menu;
  `slashQueryAtEnd` scans only the last whitespace-delimited token.
- **Code blocks off the key path:** `scheduleCodeHighlight` coalesces
  highlight/gutter/preview updates with `requestAnimationFrame`; larger code
  blocks (>6k chars, or >3k chars and >120 lines) show plain textarea text
  immediately (`code-live-plain`) and debounce highlight.js until typing pauses
  120 ms. `scheduleCodeAutoSize` coalesces textarea height measurement to one
  layout read per frame. Programmatic Tab/Enter edits in `onCodeKeydown` use
  the same schedulers.
- **Slide preview debounce:** `scheduleSlidesPreviewUpdate` trailing-debounces
  live slide preview rendering by 60 ms so typing/focusing never waits on
  preview layout/content; `updateSlidesPreview` clears any pending timer so
  updates coalesce rather than double-render.
- **Cheaper autosave:** `savePage` accepts `historyOpts.skipRefresh`;
  `scheduleBodySave` passes `skipRefresh: true` and no longer performs a
  duplicate sidebar refresh/sidebar DOM rebuild for body-only text saves.
  `pageSnapshotFrom` shallow-copies flat block fields instead of JSON
  deep-cloning every autosave (history still stringifies once per record).
- **Verification:** `test/writing-perf.test.ts` pins the fast path, structural
  signature helpers, deferred preview/code work and autosave behavior. Electron
  smoke measurements on a 4k-character paragraph and a 500-line code block:
  ~0.34–0.39 ms per simulated key with zero childList mutations for plain and
  formatted blocks, live markdown formatting/persistence intact, and ~0.1 ms
  synchronous code-input work with deferred highlighting.

## Consequences

- Positive: typing stays on native browser editing for ordinary characters;
  no innerHTML/caret churn, no synchronous highlight/layout or slide render per
  key; smoother frames and lower input latency on long pages, formatted blocks,
  code blocks and Slides pages.
- Negative / costs: inline rendering depends on keeping `__inlineSig` accurate
  when the DOM is changed outside `input` (initial render, `commitEditable`
  and formatting actions update it); large-code highlighting appears after a
  short debounce (plain textarea text is shown meanwhile).
- Invariants: markdown source stays in `block.text`; incomplete markdown
  markers stay visible while typing; completed formatting structures render
  live; caret/selection offsets are preserved across structural re-renders;
  autosave still persists and records history; sidebar metadata refresh still
  runs for title/rename/save operations that need it.

## Alternatives considered

- **Debounce all input handlers:** rejected — would delay model updates and
  break native typing feel/undo/formatting; only non-critical rendering work
  should be deferred.
- **Switch to a full rich-text editor framework:** rejected — large behavior
  change; targeted hot-path fixes keep markdown-in-blocks semantics and tests.
- **Use CSS `field-sizing: content` for code textareas:** not relied on because
  of Electron version compatibility; rAF-coalesced measurement is portable.
