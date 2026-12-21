// Extra Electron launch args for the current platform. Kept separate from
// launch.mjs so node:test can pin them without spawning Electron.
export function platformArgs({ platform = process.platform, env = process.env } = {}) {
  if (platform !== "linux") return [];
  const wayland = !!(env.WAYLAND_DISPLAY || env.XDG_SESSION_TYPE === "wayland");
  return [
    wayland ? "--ozone-platform=wayland" : "--ozone-platform=x11",
    "--disable-gpu",
  ];
}
