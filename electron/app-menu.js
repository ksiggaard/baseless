// Pure View-menu template builder so node:test can pin menu roles/accelerators
// without importing Electron.
import { APP_MENU_TOGGLE_ACCELERATOR } from "./ui-prefs.js";

export function viewMenuItems({ platform = process.platform, toggleAppMenuBar = () => {}, toggleAccelerator = APP_MENU_TOGGLE_ACCELERATOR, zoomBy = () => {} } = {}) {
  return [
    { role: "reload" },
    { role: "toggleDevTools" },
    { type: "separator" },
    // Custom zoom items drive the per-install persisted factor in zoom.js via
    // before-input-event; registerAccelerator:false keeps Electron's default
    // role accelerators from double-firing (and Ctrl+= works).
    { label: "Zoom In", accelerator: "CmdOrCtrl+=", registerAccelerator: false, click: () => zoomBy("in") },
    { label: "Zoom Out", accelerator: "CmdOrCtrl+-", registerAccelerator: false, click: () => zoomBy("out") },
    { label: "Reset Zoom", accelerator: "CmdOrCtrl+0", registerAccelerator: false, click: () => zoomBy("reset") },
    ...(platform === "darwin" ? [] : [
      { type: "separator" },
      { label: "Toggle application menu bar", accelerator: toggleAccelerator, click: toggleAppMenuBar },
    ]),
    { type: "separator" },
    { role: "togglefullscreen" },
  ];
}
