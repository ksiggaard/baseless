import assert from "node:assert/strict";
import { test } from "node:test";
import { platformArgs } from "../scripts/launch-args.mjs";

test("Linux Wayland sessions use native Wayland so fractional scaling matches the compositor", () => {
  const args = platformArgs({ platform: "linux", env: { WAYLAND_DISPLAY: "wayland-1" } });
  assert.ok(args.includes("--ozone-platform=wayland"), `expected native Wayland args, got ${args}`);
  assert.ok(!args.includes("--ozone-platform=x11"));
  assert.ok(args.includes("--disable-gpu"));
});

test("Wayland is also detected from XDG_SESSION_TYPE when WAYLAND_DISPLAY is absent", () => {
  const args = platformArgs({ platform: "linux", env: { XDG_SESSION_TYPE: "wayland" } });
  assert.ok(args.includes("--ozone-platform=wayland"));
});

test("Linux X11 sessions keep the X11 backend", () => {
  const args = platformArgs({ platform: "linux", env: { DISPLAY: ":0" } });
  assert.ok(args.includes("--ozone-platform=x11"));
  assert.ok(!args.includes("--ozone-platform=wayland"));
  assert.ok(args.includes("--disable-gpu"));
});

test("non-Linux platforms get no extra launch args", () => {
  assert.deepEqual(platformArgs({ platform: "darwin", env: { WAYLAND_DISPLAY: "wayland-1" } }), []);
  assert.deepEqual(platformArgs({ platform: "win32", env: {} }), []);
});
