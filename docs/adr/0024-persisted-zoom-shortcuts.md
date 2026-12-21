# ADR-0024: In-app zoom shortcuts persisted per install

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

## Context

Native Wayland scaling (ADR-0021) fixes automatic scale matching the
compositor (including fractional scales such as 1.25/1.6), but users also need
a manual way to shrink/grow the interface without changing their monitor
scale. Electron's built-in `zoomIn`/`zoomOut`/`resetZoom` menu roles do not
handle all `Ctrl/Cmd + =` variants consistently, do not apply to every window
on creation, and do not persist a per-install zoom factor across restarts.

## Decision

- Add `electron/zoom.js` (+ `.d.ts`, `test/zoom.test.ts`) with pure helpers:
  - `ZOOM_STEPS` standard levels 0.5–3.0 (50%–300%), `normalizeZoomFactor`
    clamping/rounding, `nextZoomFactor` stepping, `zoomAction(input, platform)`
    mapping Electron `before-input-event` inputs (`Ctrl/Cmd + =`/`+` in,
    `-`/`_` out, `0` reset, ignoring key-up/Alt/other keys), and
    `readZoomFactor`/`writeZoomFactor` for `<userData>/baseless/zoom.json`
    (atomic tmp/rename, missing/corrupt → 1).
- `electron/main.js` loads the saved factor, applies it on window creation and
  `did-finish-load` to every window, handles the shortcuts via
  `webContents.before-input-event`, and `zoomBy(action)` persists and applies
  the new factor to all open windows.
- `electron/app-menu.js` builds the View zoom items with
  `registerAccelerator: false` so the `before-input-event` handler owns
  matching (including `Ctrl+=` and `Ctrl+Shift+=`) even when the menu bar is
  hidden; menu labels still show the accelerator hints. Clicking a menu item
  calls `zoomBy`.
- Native Wayland vs X11 selection and OS display scaling remain covered by
  ADR-0021 (`electron/launch-args.js`).

## Consequences

- Positive: fractional Wayland scaling matches the compositor automatically;
  users can zoom 50–300% per install across all windows/restarts; works with
  the application menu hidden.
- Negative / costs: a per-install zoom factor is not carried between machines
  or workspaces; the shortcuts rely on the main-process input handler.
- Invariants: `test/zoom.test.ts` pins shortcut matching, level stepping and
  persistence; `zoom.json` corrupt/missing falls back to 1;
  `test/app-menu.test.ts` pins the View menu items.

## Alternatives considered

- **Electron menu `zoomIn`/`zoomOut`/`resetZoom` roles only**: relies on
  Chromium's default accelerators (Ctrl+= variant is inconsistent) and offers
  no persisted per-install zoom factor across windows/restarts.
- **CSS `zoom` in the renderer**: scales layout but not crisp device-pixel
  rendering/text metrics, and interacts poorly with fixed overlays and maps.
