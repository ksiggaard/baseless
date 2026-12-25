# ADR-0047: Mermaid SVG export, hidden source and fullscreen viewer

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

ADR-0038 introduced Mermaid diagrams as ordinary `code` blocks with
`lang: "mermaid"` and a preview under the code. Readers want to use a diagram
as a chart rather than edit its source every time, save it as a standalone
SVG, and inspect large diagrams comfortably. The source must remain
plain-text markdown and the on-disk format must stay backward compatible.

## Decision

- **Hidden source is persisted as a fence flag:** a code block gains an
  optional `preview_only` field, serialized as the `preview` token in the
  fence info (alongside the existing `linenos` token, in deterministic order
  `language linenos preview`) and as `"preview_only": true` in block JSON.
  Markdown renders it as ```` ```mermaid preview ```` for Mermaid code blocks.
  The renderer exposes an icon-only **Hide code / Show code** toolbar button
  (`code_off` / `code` icons with tooltip and `aria-label`; plus a matching
  block-menu item) on Mermaid blocks; the code body is hidden via
  `.code-block.code-hidden` while the toolbar and preview stay visible. The
  flag is ignored for non-Mermaid blocks; changing the language away from
  Mermaid clears it. Clipboard snapshots/markdown copy preserve the flag and
  the renderer paste parser reads `linenos` / `preview` tokens.
- **Background menu:** Mermaid blocks and the fullscreen viewer have an
  icon-only **Background color** (`format_color_fill`) button that opens a
  dropdown menu with **Light**, **Dark** and **Default** choices. The current
  choice shows a checkmark (`✓`), and items expose `role="menuitemradio"` /
  `aria-checked`. The selected mode is runtime per-block state (`__mermaidBg`,
  intentionally not written to markdown) using `light`/`dark`/empty for
  default; it sets `data-mermaid-bg` on the preview/fullscreen viewport (CSS
  paints `#ffffff`, `#000000` or the theme background) and is used by SVG
  export. The fullscreen menu also updates the inline preview behind it.
- **SVG export:** the rendered Mermaid SVG is made standalone by
  `mermaidSvgForExport` (XML declaration, `xmlns`, explicit pixel width/height
  from the viewBox, background rect from `mermaidBackgroundColor`) and saved
  through a native save dialog handled by `diagram:export-svg` in
  `electron/main.js` (exposed as `exportDiagramSvg` in `preload.cjs`).
  Filenames come from the page title via `mermaidExportFileName`. A
  blob-download fallback is kept for non-Electron contexts.
- **Fullscreen viewer:** the **Full screen** button (`fullscreen` icon) opens a fixed
  overlay (`openMermaidFullscreen`) with a toolbar of icon-only buttons with
  tooltips/`aria-label`s holding zoom out, a live percentage readout, zoom in,
  **Fit**, **100%**, the background menu, **Save SVG** and **Close**. The chart is shown
  in a transformable stage inside a clipped viewport: dragging pans,
  scrolling without Ctrl pans, `Ctrl/Cmd` + wheel zooms around the pointer,
  keyboard `+`/`-`/`0` zooms/fits, and `Esc` closes and restores prior focus.
  Zoom/fit/pan math lives in pure helpers in `electron/renderer/mermaid-block.js`
  (`clampMermaidZoom`, `mermaidFitView`, `mermaidZoomView`, `mermaidPanView`)
  with zoom clamped to 0.1–8×.
- **UI styling:** Mermaid-only toolbar buttons are visible (subtly) rather
  than hover-only so hide/export/fullscreen are discoverable; the fullscreen
  overlay follows the active theme via CSS variables.

## Consequences

- Positive: diagrams become presentable content without losing editable
  markdown; saved SVGs are self-contained and readable on other backgrounds;
  large charts are usable full screen with predictable zoom/pan; existing
  pages are unchanged because the `preview` token is optional.
- Negative / costs: one more fence info token and block JSON field to keep in
  sync across Rust parsing/serialization, renderer clipboard/markdown paste,
  and source tests; fullscreen clones the rendered SVG and does not live-update
  while open (editing happens in the page).
- Invariants/tests: `core/tests/blocks.rs` pins `preview` parsing,
  JSON round-trip and `linenos preview` ordering; `test/mermaid.test.ts` pins
  the pure export/zoom helpers, toolbar/fullscreen wiring, IPC names, CSS
  hooks, guide text and ADR index; `test/md-blocks.test.ts` pins paste parsing
  of code fence flags.

## Alternatives considered

- **Persist hidden source only in localStorage/UI state:** rejected; the page
  would still show the code after reopening or on another machine, and the
  preference would not travel with Git.
- **Add a new `diagram` block type:** rejected for the same reasons as
  ADR-0038; a `preview` fence token keeps the code block model and markdown
  readable.
- **Use `<a download>` only for SVG export:** rejected for the desktop app
  because a native save dialog lets the user choose the destination and
  confirms the write result; the anchor fallback remains for web contexts.
- **Use CSS-only scaling/HTML fullscreen API:** rejected; native full-window
  overlay with explicit transform state works consistently in Electron,
  supports pan/zoom around the pointer and keeps the app chrome unaffected.
