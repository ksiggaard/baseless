# ADR-0020: Native Wayland for fractional scaling and in-app zoom shortcuts

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

## Context

On Omarchy/Hyprland the laptop panel runs at fractional scale 1.6. The
launcher forced Electron's X11 ozone backend (`--ozone-platform=x11`), and
XWayland/Electron reported a device pixel ratio of 2 for that 1.6 monitor
(screen 1280x800 CSS instead of 1600x1000). The UI rendered ~25% oversized
and could not match the compositor scale. The owner asked for either the app
to correct scaling or in-app scaling shortcuts.

Native Wayland (`--ozone-platform=wayland`) reports `devicePixelRatio: 1.6`
and the correct 1600x1000 logical screen, so fractional scaling matches the
compositor. Separate from automatic scaling, users need a manual way to
shrink/grow the interface without changing their monitor scale.

## Decision

- Linux launch args are chosen in `scripts/launch-args.mjs`: when
  `WAYLAND_DISPLAY` is set or `XDG_SESSION_TYPE=wayland`, start Electron with
  `--ozone-platform=wayland`; otherwise keep `--ozone-platform=x11`. Keep
  `--disable-gpu` on Linux as before.
- Add in-app zoom shortcuts Ctrl/Cmd + `=`/`+` (in), `-`/`_` (out) and `0`
  (reset), plus matching **View** menu items (Zoom In, Zoom Out, Actual Size).
  `electron/main.js` handles shortcuts through `webContents`
  `before-input-event`, using pure helpers in `electron/zoom.js` that step
  through standard levels 50%–300% and persist the factor per install in
  `<userData>/baseless/zoom.json`.
- Menu items use `registerAccelerator: false` so the `before-input-event`
  handler owns matching (including Ctrl+= and Ctrl+Shift+=) even when the
  menu bar is hidden; the menu still displays the accelerator hints.
- Every window gets the saved zoom factor on creation and zoom changes apply
  to all open windows. The bundled guide documents the shortcuts and
  `<userData>` storage.

## Consequences

- Positive: fractional Wayland scaling (1.25, 1.5, 1.6, etc.) matches the
  compositor automatically; users can still zoom 50–300% per install; works
  with the application menu hidden.
- Negative / costs: native Wayland relies on the Wayland session; X11
  sessions keep the old backend. A per-install zoom factor is not carried
  between machines or workspaces.
- Invariants: `test/launch-args.test.ts` pins Wayland/X11 selection;
  `test/zoom.test.ts` pins shortcut matching, level stepping and persistence;
  `zoom.json` corrupt/missing falls back to 1.

## Alternatives considered

- **Keep X11 and pass `--force-device-scale-factor=1.6`**: hardcodes one
  monitor's scale, breaks multi-monitor or scale changes, and requires
  querying Hyprland (not portable).
- **Only add zoom shortcuts, keep X11**: shortcuts paper over the wrong
  default scale instead of fixing it; native Wayland was already available.
- **Electron menu `zoomIn`/`zoomOut`/`resetZoom` roles only**: relies on
  Chromium's default accelerators (Ctrl+= variant is inconsistent) and offers
  no persisted per-install zoom factor across windows/restarts.
- **CSS `zoom` in the renderer**: scales layout but not crisp device-pixel
  rendering/text metrics, and interacts poorly with fixed overlays and maps.
