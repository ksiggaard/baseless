# ADR-0090: Inline text formatting shortcuts and selection preservation

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** page block editor inline markdown formatting and the selection formatting toolbar

## Context

The page editor supports inline bold, italic, underline, strikethrough, inline
code, highlight, text color and clear formatting through the selection toolbar,
and the guides already mentioned `Ctrl/Cmd + B / I / U`. There was no explicit
keyboard-shortcut handler for these styles, and applying formatting (notably
native/contenteditable bold through `execCommand` and the live inline
re-render in the block `oninput` handler) collapsed the selection to a caret.
Users need fast keyboard styling while keeping the selected text active so
multiple styles can be stacked without reselecting.

## Decision

- **Shortcut map:** `electron/renderer/inline-format-shortcuts.js` (pure, tested)
  exports `INLINE_FORMAT_SHORTCUTS` and `inlineFormatAction(e)` using the
  platform primary modifier (Ctrl on Linux/Windows, Cmd on macOS) with no Alt:
  - `Ctrl/Cmd + B` — bold
  - `Ctrl/Cmd + I` — italic
  - `Ctrl/Cmd + U` — underline
  - `Ctrl/Cmd + Shift + X` — strikethrough (avoids the Git sync Shift+S
    shortcut)
  - `Ctrl/Cmd + Shift + H` — default highlight color
  - `Ctrl/Cmd + Shift + C` — open the text color palette for the selection
  - `Ctrl/Cmd + Shift + E` — clear formatting
- **Renderer wiring:** the global keydown handler calls
  `handleInlineFormatShortcut(e)` before sidebar/Git shortcuts whenever a
  non-collapsed selection exists in a page block editable or spans multiple
  blocks. It ensures the formatting bar exists, prevents the browser default,
  and routes to `applyInlineFormat` (single block) or
  `applyFormatToMultiBlockSelection` (multi-block). Clipboard capture handling
  ignores Shift combinations so `Shift+C`/`Shift+X` are not treated as
  copy/cut.
- **Selection preservation:** `selectionOffsetsInEditable` and
  `selectEditableOffsets` track plain-text start/end offsets. The live inline
  re-render in the block `oninput` handler restores the full non-collapsed
  range (not only a caret offset). Bold/italic/underline/strike capture and
  restore the selection around `document.execCommand`. Clear formatting
  keeps the format bar anchored to the still-active selection instead of
  hiding it. Multi-block formatting restores the cross-block selection
  synchronously after the main re-render.
- **Docs/tests:** `docs/guide/docs/01-getting-started.md` and
  `docs/guide/docs/02-pages.md` list the shortcuts and state that selection
  stays active. `test/inline-format-shortcuts.test.ts` pins the key map,
  shortcut reference, selection-restoration code paths, clipboard precedence,
  guide text and this ADR.

## Consequences

- Positive: text styling works without leaving the keyboard; selection stays
  active across every format and can be stacked; multi-block and toolbar paths
  share the same semantics.
- Negative / costs: `Shift+X/H/C/E` are contextual to selected page text;
  color shortcut opens the existing palette rather than guessing a color. The
  clear-formatting shortcut uses a plain letter (E for erase) instead of the
  backslash key, which is hard to type on Nordic keyboards (ADR-0091).
- Invariants: shortcuts do nothing without a non-collapsed page text selection;
  unsupported/read-only/code blocks are not formatted; selection offsets remain
  plain-text offsets matching markdown serialization.

## Alternatives considered

- **Rely on native contenteditable Ctrl+B/I/U:** rejected — browser-generated
  `<b>`/`<i>` markup differs from Baseless markdown serialization, triggers
  the live re-render that collapsed the selection, and provides no shortcuts
  for highlight/color/clear.
- **Use `Ctrl/Cmd + Shift + S` for strikethrough:** rejected — already bound
  to Git sync.
- **Use `Ctrl/Cmd + \` for clear formatting:** rejected — the backslash key is
  hard to type on Nordic keyboards; `Ctrl/Cmd + Shift + E` is used instead.
- **Format using toolbar clicks only:** rejected — the request is explicitly
  for keyboard shortcuts with active selection.
