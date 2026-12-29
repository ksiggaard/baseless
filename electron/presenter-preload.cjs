const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("baselessPresenter", {
  ready: () => ipcRenderer.invoke("slides:presenter-ready"),
  onState: (cb) => ipcRenderer.on("slides:presenter-state", (_e, state) => cb(state)),
  command: (cmd) => ipcRenderer.invoke("slides:presenter-command", cmd || {}),
  close: () => ipcRenderer.invoke("slides:presenter-close-window"),
});
