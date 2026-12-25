// Pure helpers for following the active Omarchy desktop theme palette.
// No Node APIs here so both the Electron main process and node:test can use it.

function hexRgb(hex) {
  const h = String(hex || "").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function normalHex(value, fallback = null) {
  const h = String(value ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) return `#${h.slice(0, 6).toLowerCase()}`;
  return fallback;
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  if (!ca || !cb) return a;
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  return rgbHex(ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k);
}

function relLuminance(hex) {
  const rgb = hexRgb(hex);
  if (!rgb) return 0.5;
  const c = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Parse a simple Omarchy `colors.toml` into key -> string values. */
export function parseOmarchyColors(text) {
  const out = {};
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (quote === '"' || quote === "'") {
      const end = value.indexOf(quote, 1);
      value = end > 0 ? value.slice(1, end) : value.slice(1);
    } else {
      const comment = value.search(/\s#/);
      if (comment >= 0) value = value.slice(0, comment).trim();
    }
    out[key] = value.trim();
  }
  return out;
}

/** Map Omarchy palette keys to Baseless general + code color schemes. */
export function omarchyThemeSchemes(colors) {
  if (!colors || typeof colors !== "object") return null;
  const rawBg = colors.background || colors.color0 || colors.dark_background;
  const bg = normalHex(rawBg);
  if (!bg) return null;
  const mode = String(colors.mode || colors.theme_type || "").trim().toLowerCase();
  const dark = mode === "light" ? false : mode === "dark" ? true : relLuminance(bg) < 0.4;
  const fg = normalHex(colors.foreground || colors.color7 || colors.light_foreground || colors.bright_foreground, dark ? "#e6e8ee" : "#1f232a");
  const brightFg = normalHex(colors.bright_foreground || colors.light_foreground || fg, fg);
  const muted = normalHex(colors.muted || colors.dark_foreground || colors.bright_black || colors.color8, mixHex(fg, bg, 0.45));
  const accent = normalHex(colors.accent || colors.blue || colors.color4, "#6f8cff");
  const selection = normalHex(colors.selection || colors.selection_background || colors.lighter_background, mixHex(accent, bg, 0.72));
  const darkBg = normalHex(colors.dark_background || colors.darker_background, mixHex(bg, "#000000", dark ? 0.35 : 0.1));
  const lightBg = normalHex(colors.lighter_background || colors.light_background, mixHex(bg, fg, dark ? 0.09 : 0.04));

  const red = normalHex(colors.red || colors.bright_red || colors.color1, "#e06c75");
  const green = normalHex(colors.green || colors.bright_green || colors.color2, "#98c379");
  const yellow = normalHex(colors.yellow || colors.bright_yellow || colors.color3, "#e5c07b");
  const blue = normalHex(colors.blue || colors.bright_blue || colors.color4, "#61afef");
  const magenta = normalHex(colors.magenta || colors.purple || colors.bright_magenta || colors.color5, "#c678dd");
  const cyan = normalHex(colors.cyan || colors.bright_cyan || colors.color6, "#56b6c2");
  const orange = normalHex(colors.orange, mixHex(red, yellow, 0.5));
  const brown = normalHex(colors.brown, mixHex(orange, bg, 0.45));

  const panel = mixHex(bg, lightBg, 0.6);
  const panelAlt = mixHex(bg, darkBg, 0.55);
  const topbar = mixHex(bg, lightBg, 0.35);
  const input = mixHex(bg, lightBg, 0.45);
  const hover = mixHex(bg, lightBg, 0.4);
  const chip = mixHex(bg, selection, 0.55);
  const selected = mixHex(chip, accent, 0.18);
  const line = mixHex(bg, fg, dark ? 0.18 : 0.16);
  const lineStrong = mixHex(bg, fg, dark ? 0.3 : 0.28);
  const lineSoft = mixHex(bg, fg, dark ? 0.12 : 0.1);
  const bgDeep = mixHex(bg, darkBg, 0.65);

  const codeBg = dark ? mixHex(bg, "#000000", 0.16) : bg;
  const gutter = dark ? mixHex(codeBg, "#000000", 0.25) : mixHex(codeBg, fg, 0.04);
  const general = {
    id: "system", name: "System (Omarchy)", dark,
    bg, panel, line, text: fg, muted, accent, chip, hover, selected,
    topbar, panelAlt, lineStrong, input, lineSoft, bgDeep,
  };
  const code = {
    id: "system", name: "System (Omarchy)",
    bg: codeBg, gutter, text: fg,
    keyword: magenta, string: green, number: orange, comment: muted,
    func: blue, type: yellow, tag: red, attr: orange,
    params: fg, operator: cyan, meta: blue, property: cyan, deletion: red,
  };
  // Keep derived vars referenced even when future themes add keys.
  void brightFg; void brown;
  return { general, code };
}
