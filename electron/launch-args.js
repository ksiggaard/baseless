// Electron browser-process switches chosen before launch (Ozone must be picked
// via argv, not app.commandLine). Kept pure so node:test can pin the choice.

/** On Linux run natively on Wayland when the session is Wayland so Electron
 *  follows monitor scaling (including fractional scales). KDE Wayland with
 *  NVIDIA stays on X11 because Electron's Wayland backend has rendering issues
 *  there (e.g. CachyOS); other Wayland desktops (Omarchy/Hyprland) keep
 *  Wayland even on NVIDIA. BASELESS_OZONE_PLATFORM=x11|wayland overrides. */
export function linuxElectronArgs({ platform = process.platform, env = process.env, nvidia = false } = {}) {
  if (platform !== "linux") return [];
  const override = String(env.BASELESS_OZONE_PLATFORM || "").toLowerCase();
  const waylandSession = env.XDG_SESSION_TYPE === "wayland" || !!env.WAYLAND_DISPLAY;
  const desktop = `${env.XDG_CURRENT_DESKTOP || ""} ${env.XDG_SESSION_DESKTOP || ""}`.toLowerCase();
  const kdeNvidia = nvidia && desktop.includes("kde");
  const backend = override === "wayland" || override === "x11"
    ? override
    : (waylandSession && !kdeNvidia ? "wayland" : "x11");
  return [`--ozone-platform=${backend}`, "--disable-gpu"];
}
