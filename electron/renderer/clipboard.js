// Clipboard write helper shared by renderer features.
//
// In the Electron app `navigator.clipboard.writeText` is denied by the
// permission handlers in main.js, so writes go through the native bridge
// (`window.baseless.copyText`, which calls Electron's clipboard module).
// The browser web client has no bridge and uses the async Clipboard API.
//
// Resolves `true` when the text was actually written, `false` otherwise, so
// callers only show "copied" feedback on success.
export async function copyClipboardText(text, opts = {}) {
  const value = String(text == null ? "" : text);
  const bridge = opts.bridge !== undefined
    ? opts.bridge
    : (typeof window !== "undefined" ? window.baseless : null);
  if (bridge && typeof bridge.copyText === "function") {
    try {
      const res = await bridge.copyText(value);
      return !!(res && res.ok !== false);
    } catch {
      return false;
    }
  }
  const nav = opts.navigator !== undefined ? opts.navigator : (typeof navigator !== "undefined" ? navigator : null);
  if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
    try {
      await nav.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
