# ADR-0109: Idle CPU, retained DOM/cache and large-asset resource hardening

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

A resource review of the running desktop app found several unnecessary costs:

1. **Hidden compositor animation:** the persistent Git progress dock is always in
   the DOM with `opacity: 0` and translated off-screen. Its `.git-spinner` and
   `.git-progress-fill` animations kept running continuously on the software
   compositor (CPU ~2% total while idle, GPU process never sleeping).
2. **Retained detached page DOM:** full `render()` replaced the app DOM without
   tearing down the previous page TOC's scroll listener/closure, so a page with
   TOC could stay referenced after navigating to a page without TOC.
3. **Workspace-scoped caches lived forever:** inline database data, drawing
   reference/link caches, chart table payloads and per-workspace table/calendar
   session maps were not released on workspace reload/switch.
4. **Asset protocol buffered whole files:** `baseless-asset` used
   `readFile(abs)` and returned a `Response` with `cache-control: no-cache` and
   no `Range` support. Large recorded videos/audio/images were copied in full
   into main-process memory on each request and re-fetched on every render;
   media seeking could not stream partial ranges.

## Decision

- **Pause hidden animations:** `.git-progress-dock:not(.visible) .git-spinner`
  and `.git-progress-dock:not(.visible) .git-progress-fill` set
  `animation: none`; animations are explicitly enabled under
  `.git-progress-dock.visible`. The Git settings card/revision loading spinner
  still animates normally. Idle CPU measured 0.00% across main, renderer, GPU,
  utility and core processes after the change.
- **Release page TOC on full render:** `render()` calls `teardownPageToc()`
  before rebuilding, and the TOC's deferred setup checks `wrap.isConnected`
  so a stale animation frame cannot attach a listener to the new main panel.
- **Release workspace caches:** `reload()` clears inline table/config caches,
  drawing caches and button column defs alongside chart table data.
  `resetWorkspaceCaches()` on workspace switch clears all workspace-scoped
  session maps and caches before loading the new workspace.
- **Stream assets with ranges and immutable caching:** new pure module
  `electron/asset-response.js` exports `parseRangeHeader(value, size)` and
  `assetCacheControl(rel)`. The `baseless-asset` protocol handler stats the
  file, serves `Readable.toWeb(createReadStream(...))` (no full-file
  `readFile`), supports `HEAD`, `Accept-Ranges`, `206` byte ranges and `416`
  for unsatisfiable ranges, and marks content-addressed `assets/` and
  `attachments/` paths `public, max-age=31536000, immutable` (other paths stay
  `no-cache`). On-demand S3 local files are still ensured before streaming.
- **Tests:** `test/git-progress-dock.test.ts`, `test/toc.test.ts`,
  `test/asset-response.test.ts` and `test/resource-usage.test.ts` pin these
  behaviors; Electron smoke verified image/audio loading, byte-range responses
  and idle CPU at 0.00%.

## Consequences

- Positive: idle app uses no measurable CPU; detached page trees and stale
  workspace caches are eligible for GC promptly; large media is streamed from
  disk with seeking support instead of buffered in the main process and can be
  served from Chromium's cache on repeat renders.
- Negative / costs: asset paths must stay content-addressed for immutable
  caching (true for `store_asset`/`store_attachment`); range responses use
  Node streams through Electron's protocol bridge.
- Invariants: progress dock still slides/fades with the same transition and
  spinner while a Git action is active; image/icon/audio/video URLs unchanged;
  no workspace file format or protocol command changes.
