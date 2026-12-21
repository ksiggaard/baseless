# ADR-0021: Native Wayland backend on Wayland sessions for OS display scaling

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

## Context

On Omarchy (Hyprland), monitor scaling is configured per output, often with
fractional scales (e.g. 1.25, 1.6). XWayland runs with `force_zero_scaling =
true` and Omarchy sets `GDK_SCALE` for GTK/X11 apps, but Electron forced onto
the X11 ozone backend reports `scaleFactor: 1` and ignores the compositor's
monitor scale, so the whole app stays physically small at the default in-app
zoom. Electron's native Wayland backend reports the display `scaleFactor` from
the compositor (e.g. 1.25) and renders `devicePixelRatio` accordingly, so the
UI follows OS scaling while in-app zoom (View menu) stays relative to it.

Electron requires the ozone platform to be chosen on the command line before
the browser process starts; `app.commandLine` is too late.

## Decision

- Add pure helper `linuxElectronArgs({ platform, env, nvidia })` in
  `electron/launch-args.js`. On Linux it returns
  `--ozone-platform=wayland --disable-gpu` when `XDG_SESSION_TYPE=wayland` or
  `WAYLAND_DISPLAY` is set, except on KDE Wayland with an NVIDIA driver
  detected (`/proc/driver/nvidia/version` or `/dev/nvidiactl` and
  `XDG_CURRENT_DESKTOP`/`XDG_SESSION_DESKTOP` mentioning KDE), which keeps
  `--ozone-platform=x11 --disable-gpu` to avoid Electron's known rendering
  issues there (CachyOS KDE Wayland on NVIDIA). Non-KDE Wayland desktops such
  as Omarchy/Hyprland keep native Wayland on NVIDIA. `BASELESS_OZONE_PLATFORM=x11`
  or `=wayland` overrides the detection. Non-Wayland sessions stay on X11;
  other platforms return `[]`.
- `scripts/launch.mjs` appends `linuxElectronArgs({ nvidia })` to the Electron
  argv instead of forcing X11. Packaged builds already inherit Omarchy's
  `OZONE_PLATFORM=wayland` in the session environment.
- Keep `--disable-gpu` and `app.disableHardwareAcceleration()`; software
  rendering under native Wayland still reports the compositor scale factor
  (`devicePixelRatio` 1.25 at monitor scale 1.25).
- The in-app View zoom roles (`zoomIn` / `zoomOut` / `resetZoom`) remain
  unchanged and compose on top of the OS scale.

## Consequences

- Positive: the app scales with the desktop's monitor scaling (including
  fractional scale) at default in-app zoom; text and layout are crisp at the
  compositor's pixel density.
- Negative / costs: Wayland sessions use Electron's Wayland backend (X11-only
  automation/features do not apply there); X11 sessions and KDE Wayland on
  NVIDIA keep the X11 backend (those users can opt in with
  `BASELESS_OZONE_PLATFORM=wayland` if their setup works).
- Invariants: `linuxElectronArgs` picks Wayland for Wayland sessions except
  KDE + NVIDIA, X11 on X11 sessions, and honours `BASELESS_OZONE_PLATFORM`
  (`test/launch-args.test.ts`); in-app zoom is independent of the OS scale.

## Alternatives considered

- **Keep forcing X11 and apply `GDK_SCALE`**: Electron's X11 backend does not
  use GDK scaling for its whole UI, and `GDK_SCALE` is an integer while
  Omarchy monitor scales are often fractional (1.25, 1.6).
- **Pass `--force-device-scale-factor` from Hyprland state**: couples the app
  to Hyprland internals, does not update live when scaling changes, and
  overrides rather than composes with the compositor.
- **CSS zoom / transform in the renderer**: breaks pixel-based layout and is
  indistinguishable from in-app zoom, violating "when the in-app zoom is
  default".
