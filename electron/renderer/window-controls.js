// Where the custom top bar's window controls (minimize, maximize, close) sit,
// and which visual style they use. Pure and DOM-free: the renderer and tests
// agree on one rule.

/** Built-in window-control looks. Order is the selector order. */
export const WINDOW_CONTROL_STYLES = Object.freeze(["baseless", "windows", "gnome", "kde", "mac"]);

/**
 * Normalise a stored `windowControlsStyle` to a known style id.
 * @param {unknown} value
 * @returns {"baseless" | "windows" | "gnome" | "kde" | "mac"}
 */
export function normalizeWindowControlsStyle(value) {
  return WINDOW_CONTROL_STYLES.includes(/** @type {any} */ (value)) ? value : "baseless";
}

/**
 * Button order per look: the array index is the visual left→right order.
 * Windows / KDE / GNOME (left): minimize, maximize (restore), close.
 * Emulations on the right side flip the order so the close button sits at
 * the outer edge, like real GNOME (left: close, maximize, minimize) and the
 * macOS traffic lights (left: close, minimize, maximize).
 */
const ORDERS = Object.freeze({
  baseless: ["min", "max", "close"],
  windows: ["min", "max", "close"],
  kde: ["min", "max", "close"],
  gnome: ["min", "max", "close"],
  mac: ["close", "min", "max"],
  gnomeLeft: ["close", "max", "min"],
  kdeLeft: ["close", "max", "min"],
  macRight: ["min", "max", "close"],
});

/**
 * Resolve the stored preference to the side the buttons are drawn on.
 * Only Linux lets the user choose; Windows keeps right, and macOS uses its
 * native traffic lights (null) unless the user picks an in-app look
 * (`windowControlsStyle` other than the default) to put them in the bar.
 * @param {unknown} value stored `windowControlsSide`
 * @param {string} [platform] process platform
 * @param {unknown} [style] stored `windowControlsStyle`
 * @returns {"left" | "right" | null}
 */
export function resolveWindowControlsSide(value, platform = process.platform, style = undefined) {
  const macLook = style !== undefined && normalizeWindowControlsStyle(style) === "mac";
  if (platform === "darwin") return macLook ? "left" : null;
  if (platform !== "linux") return "right";
  return value === "left" ? "left" : "right";
}

/**
 * Whether the settings UI should offer the window controls choices.
 * Linux (side + look), and on macOS/Windows the look selector is shown (the
 * native traffic lights stay unless one of the built-in looks is picked).
 * @param {string} [platform]
 * @returns {boolean}
 */
export function canChooseWindowControlsSide(platform = process.platform) {
  return platform === "linux";
}

/**
 * Whether the custom top bar draws its own controls for this platform + look.
 * macOS keeps the native traffic lights for the default look.
 * @param {string} [platform]
 * @param {unknown} [style]
 * @returns {boolean}
 */
export function drawsWindowControls(platform = process.platform, style = undefined) {
  if (platform === "darwin") return normalizeWindowControlsStyle(style) === "mac";
  return true;
}

/**
 * Visual order (left→right) of the three control buttons for a look + side.
 * @param {unknown} style
 * @param {"left" | "right" | null} side
 * @returns {Array<"min" | "max" | "close">}
 */
export function windowControlsOrder(style, side) {
  const s = normalizeWindowControlsStyle(style);
  if (s === "mac") return side === "right" ? ORDERS.macRight : ORDERS.mac;
  if (s === "gnome" && side === "left") return ORDERS.gnomeLeft;
  if (s === "kde" && side === "left") return ORDERS.kdeLeft;
  return ORDERS[s] || ORDERS.baseless;
}
