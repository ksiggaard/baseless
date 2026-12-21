import assert from "node:assert/strict";
import { test } from "node:test";
import { linuxElectronArgs } from "../electron/launch-args.js";

test("linuxElectronArgs uses native Wayland on Wayland sessions so OS scaling applies", () => {
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "wayland", WAYLAND_DISPLAY: "wayland-1" } }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { WAYLAND_DISPLAY: "wayland-1" } }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "wayland" } }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
});

test("linuxElectronArgs keeps X11 on KDE Wayland with NVIDIA unless overridden", () => {
  const kde = { XDG_SESSION_TYPE: "wayland", WAYLAND_DISPLAY: "wayland-1", XDG_CURRENT_DESKTOP: "KDE" };
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: kde, nvidia: true }),
    ["--ozone-platform=x11", "--disable-gpu"],
  );
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { ...kde, BASELESS_OZONE_PLATFORM: "wayland" }, nvidia: true }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
  // Other Wayland desktops (e.g. Omarchy/Hyprland) keep native Wayland on NVIDIA.
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "wayland", WAYLAND_DISPLAY: "wayland-1", XDG_CURRENT_DESKTOP: "Hyprland" }, nvidia: true }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
});

test("linuxElectronArgs honours explicit backend overrides on Wayland sessions", () => {
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "wayland", BASELESS_OZONE_PLATFORM: "x11" } }),
    ["--ozone-platform=x11", "--disable-gpu"],
  );
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "x11", BASELESS_OZONE_PLATFORM: "wayland" } }),
    ["--ozone-platform=wayland", "--disable-gpu"],
  );
});

test("linuxElectronArgs falls back to X11 on X11 sessions and adds nothing on macOS", () => {
  assert.deepEqual(
    linuxElectronArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "x11" } }),
    ["--ozone-platform=x11", "--disable-gpu"],
  );
  assert.deepEqual(linuxElectronArgs({ platform: "darwin", env: { XDG_SESSION_TYPE: "wayland" } }), []);
});
