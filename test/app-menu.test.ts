import assert from "node:assert/strict";
import { test } from "node:test";
import { viewMenuItems } from "../electron/app-menu.js";

test("View menu has Reload, DevTools, zoom controls and fullscreen", () => {
  const actions: string[] = [];
  const items = viewMenuItems({ platform: "linux", toggleAccelerator: "CmdOrCtrl+Shift+M", zoomBy: (a) => actions.push(a) });
  const roles = items.map((i) => i.role).filter((r): r is string => typeof r === "string");
  assert.deepEqual(roles, ["reload", "toggleDevTools", "togglefullscreen"]);

  const zoom = items.filter((i) => ["Zoom In", "Zoom Out", "Reset Zoom"].includes(i.label || ""));
  assert.deepEqual(zoom.map((i) => i.label), ["Zoom In", "Zoom Out", "Reset Zoom"]);
  assert.deepEqual(zoom.map((i) => i.accelerator), ["CmdOrCtrl+=", "CmdOrCtrl+-", "CmdOrCtrl+0"]);
  assert.ok(zoom.every((i) => i.registerAccelerator === false), "zoom uses before-input-event, not menu accelerators");
  for (const item of zoom) item.click?.();
  assert.deepEqual(actions, ["in", "out", "reset"]);
});

test("View menu includes the menu-bar toggle on Linux/Windows but omits it on macOS", () => {
  const clicked: string[] = [];
  const linux = viewMenuItems({ platform: "linux", toggleAppMenuBar: () => clicked.push("linux") });
  const toggleLinux = linux.find((i) => i.label === "Toggle application menu bar");
  assert.ok(toggleLinux);
  assert.equal(toggleLinux.accelerator, "CmdOrCtrl+Shift+M");
  assert.equal(typeof toggleLinux.click, "function");
  toggleLinux.click?.();
  assert.deepEqual(clicked, ["linux"]);

  const mac = viewMenuItems({ platform: "darwin" });
  assert.equal(mac.some((i) => i.label === "Toggle application menu bar"), false);
});
