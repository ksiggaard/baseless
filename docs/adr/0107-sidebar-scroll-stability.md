# ADR-0107: Sidebar scroll stability when clicking and re-rendering items

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

Clicking a page in the expanded sidebar while scrolled down moved the list by a
few pixels. Full app re-renders and item-only refreshes rebuilt the scrollable
`.sidebar-sections` subtree and then called
`active.scrollIntoView({ block: "nearest" })`. `scrollIntoView` repositions the
list even for a row that is partly clipped at the viewport edge, and replacing
the list resets `scrollTop` to `0` before the next frame.

## Decision

- **Preserve exact scroll position** across every sidebar item refresh
  (`refreshSidebarItems` captures and restores `scrollTop`) and across full
  `render()` rebuilds (restore the previous `.sidebar-sections` scrollTop
  immediately after replacing the frame).
- **Reveal only when completely outside:** `sidebarRowScrollDelta` in
  `electron/renderer/sidebar-model.js` returns `0` whenever any part of the row
  intersects the scroller viewport, and a minimal padded delta only when the row
  is entirely above or below it. `ensureSidebarRowVisible` applies that delta
  instead of `scrollIntoView`.
- **Clicks never scroll visible rows:** clicking a fully or partially visible
  item leaves `scrollTop` byte-for-byte unchanged; off-screen navigation (search,
  links, history) still brings the active row minimally into view.
- **Tests/docs:** `test/sidebar-scroll.test.ts` pins the pure delta model and
  renderer wiring; guide `05-search.md` documents the behavior.
