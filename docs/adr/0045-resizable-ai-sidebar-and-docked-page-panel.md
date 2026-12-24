# ADR-0045: Resizable right AI sidebar and docked page side panel

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Kasper (project owner)

## Context

The AI assistant can be placed as a right sidebar. Its width was fixed by CSS,
so users could not drag it wider or narrower. In addition, when a row page was
opened in the right-side page panel while the AI right sidebar was open, the
two right-side surfaces did not coordinate: the page panel stayed overlaid at
the screen edge and could cover the AI sidebar. The desired behavior is a
resizable AI sidebar at the right edge, with an open page side panel pushed
inward and docked immediately beside the AI sidebar's left side so both remain
usable.

## Decision

- **AI sidebar width:** `ai-sheet.js` exposes `clampAiPanelWidth(width,
  viewportWidth)` with defaults/limits 360px default, 260px minimum, 760px
  absolute maximum and 60% of viewport width maximum (`AI_PANEL_*` constants).
  The width is stored in `state.ai.panelWidth` and persisted per installation
  in `localStorage` under `baseless.aiPanelWidth`.
- **Drag resizing:** the right-side assistant panel renders a vertical
  `.ai-panel-resizer` separator on its left edge (hidden in bottom-sheet
  placement). Dragging it resizes the panel live, clamping width to the
  viewport; double-click resets to the default; ArrowLeft/ArrowRight adjust in
  24px steps. Pointer drags use pointer capture like the bottom sheet handle.
- **Layout variable:** the resolved width is written to
  `:root --ai-panel-width` so both the panel and the page side panel can align
  to the same edge. The panel also carries the same custom property inline.
- **Coexistence with the page side panel:** when a `.card-modal-overlay.panel`
  page panel is open and the AI right sidebar is open, the AI panel is fixed
  to the right viewport edge above the page overlay (`z-index: 110`) and the
  page panel's `right` offset becomes `var(--ai-panel-width)` with a width
  transition. The page side panel therefore stays anchored to the AI sidebar's
  left side while the AI sidebar remains at the screen edge; closing the AI
  panel lets the page panel slide back to the right edge.
- **Conditional docking and top bar:** the page panel's AI-width right offset
  applies only while the right AI panel is actually open (otherwise the page
  panel stays pinned at `right: 0`). With `#app.has-custom-topbar`, both the
  page side panel and the fixed right AI sidebar start at `top: 36px` and use
  `height: calc(100vh - 36px)` so they sit below the custom top bar instead of
  under it.
- **Docs:** the AI guide documents dragging the right panel edge and the
  side-by-side page side panel behavior; the databases guide documents the
  docked page panel and custom-top-bar offset.

## Consequences

- Positive: right AI sidebar width is adjustable and remembered; both right
  sidebars remain visible and usable together; resizing the AI sidebar moves
  the docked page panel in step.
- Negative / costs: the CSS uses `:has()` to coordinate the body-level page
  overlay with the in-app AI panel; the AI panel switches from flex sibling to
  fixed positioning only while the page panel is open, so content underneath
  the page overlay re-expands behind the scrim.
- Invariants/tests: `test/ai-panel-resize.test.ts` covers clamping, resize
  wiring/persistence and docked CSS; existing AI sheet/UI tests continue to
  cover bottom-sheet behavior.

## Alternatives considered

- **Fixed preset sizes only** — rejected: users need arbitrary widths for long
  code/tables beside a page.
- **Let the page panel cover the AI sidebar** — rejected: users need both
  visible when reviewing a page with the assistant.
- **Move the page panel into `.content-body` as a flex sibling** — rejected:
  the page side panel is an overlay across the whole viewport (and can be
  opened from any view including inside a modal overlay); adjusting its right
  offset keeps that behavior while docking it beside the AI sidebar.
