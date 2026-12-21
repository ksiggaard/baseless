// Pure View-menu template builder so node:test can pin menu roles/accelerators
// without importing Electron.
import { APP_MENU_TOGGLE_ACCELERATOR } from "./ui-prefs.js";

export function viewMenuItems({ platform = process.platform, toggleAppMenuBar = () => {}, toggleAccelerator = APP_MENU_TOGGLE_ACCELERATOR } = {}) {
  return [
    { role: "reload" },
    { role: "toggleDevTools" },
    { type: "separator" },
    { role: "zoomIn", label: "Zoom In", accelerator: "CmdOrCtrl+Plus" },
    { role: "zoomOut", label: "Zoom Out", accelerator: "CmdOrCtrl+-" },
    { role: "resetZoom", label: "Reset Zoom", accelerator: "CmdOrCtrl+0" },
    ...(platform === "darwin" ? [] : [
      { type: "separator" },
      { label: "Toggle application menu bar", accelerator: toggleAccelerator, click: toggleAppMenuBar },
    ]),
    { type: "separator" },
    { role: "togglefullscreen" },
  ];
}
