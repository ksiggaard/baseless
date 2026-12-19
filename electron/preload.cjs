const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("baseless", {
  request: (cmd, args) => ipcRenderer.invoke("core:request", cmd, args),
  workspaceInfo: () => ipcRenderer.invoke("workspace:info"),
  openWindow: (kind, id) => ipcRenderer.invoke("window:open", kind, id),
  openWorkspace: (root) => ipcRenderer.invoke("workspace:open", root),
  chooseWorkspace: () => ipcRenderer.invoke("workspace:choose"),
  createWorkspace: (opts) => ipcRenderer.invoke("workspace:create", opts || {}),
  openDocumentation: () => ipcRenderer.invoke("workspace:documentation"),
  syncGuide: () => ipcRenderer.invoke("workspace:sync-guide"),
  openPath: (rel) => ipcRenderer.invoke("workspace:open-path", rel),
  pickImage: () => ipcRenderer.invoke("assets:pick-image"),
  onMenuNewPage: (cb) => ipcRenderer.on("menu:new-page", () => cb()),
  onMenuFuzzyFinder: (cb) => ipcRenderer.on("menu:fuzzy-finder", () => cb()),
  onMenuCloseTab: (cb) => ipcRenderer.on("menu:close-tab", () => cb()),
  linkPreview: (url) => ipcRenderer.invoke("links:preview", url),
  openExternal: (url) => ipcRenderer.invoke("links:open", url),
  downloadImage: (url) => ipcRenderer.invoke("links:image", url),
  embedOrigin: () => ipcRenderer.invoke("links:embed-origin"),
});
