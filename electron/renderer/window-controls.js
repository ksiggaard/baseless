// Where the custom top bar's window controls (minimize, maximize, close) sit.
// Pure and DOM-free: the renderer and tests agree on one rule.

/**
 * Resolve the stored preference to the side the buttons are drawn on.
 * Only Linux lets the user choose; Windows keeps right, and macOS uses its
 * native traffic lights (null).
 * @param {unknown} value stored `windowControlsSide`
 * @param {string} [platform] process platform
 * @returns {"left" | "right" | null}
 */
export function resolveWindowControlsSide(value, platform = process.platform) {
  if (platform === "darwin") return null;
  if (platform !== "linux") return "right";
  return value === "left" ? "left" : "right";
}

/**
 * Whether the settings UI should offer the left/right choice (Linux only).
 * @param {string} [platform]
 * @returns {boolean}
 */
export function canChooseWindowControlsSide(platform = process.platform) {
  return platform === "linux";
}
