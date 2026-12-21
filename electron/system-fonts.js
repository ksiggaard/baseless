// Enumerate fonts actually installed on the system (currently via fontconfig's
// `fc-list` on Linux) and classify them for the Themes font pickers. Falls
// back to the curated stacks in themes.js when enumeration is unavailable.
import { execFile } from "node:child_process";
import { FONT_OPTIONS } from "./renderer/themes.js";

const FILTER_RE = /emoji|signwriting|symbols?|dingbats?|icon|font\s*awesome|material\s*(icons|symbols)/i;
const MONO_RE = /mono|code|console|terminal|fixed|courier|menlo|consolas|inconsolata|iosevka|cascadia|jetbrains|victor|writer/i;
const SERIF_RE = /serif|roman|times|georgia|garamond|baskerville|palatino|bookman|playfair|lora|merriweather|crimson|literata|newsreader|charter|iowan|cambria|constantia|sitka|minion|caslon|didot|bodoni|cormorant|spectral|slab|antiqua|book/i;

/** Parse `fc-list --format "%{family}\t%{spacing}\n"` into sorted unique
 *  families with their maximum fontconfig spacing (>=90 = mono/dual/charcell). */
export function parseFcList(output) {
  const byFamily = new Map();
  for (const line of String(output || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [familyField = "", spacingField = ""] = line.split("\t");
    const family = familyField.split(",")[0].trim().replace(/\s+/g, " ");
    if (!family || FILTER_RE.test(family)) continue;
    const spacing = Number(spacingField) || 0;
    const prev = byFamily.get(family);
    if (prev == null || spacing > prev) byFamily.set(family, spacing);
  }
  return [...byFamily.entries()]
    .map(([family, spacing]) => ({ family, spacing }))
    .sort((a, b) => a.family.localeCompare(b.family));
}

export function classifyFamily(family, spacing = 0) {
  if (spacing >= 90 || MONO_RE.test(family)) return "mono";
  if (/sans/i.test(family)) return "sans";
  if (SERIF_RE.test(family)) return "serif";
  return "sans";
}

function fontId(family, used) {
  let base = `sys-${family.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "font"}`;
  let id = base;
  let i = 2;
  while (used.has(id)) id = `${base}-${i++}`;
  used.add(id);
  return id;
}

function safeStack(family, fallback) {
  const escaped = family.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}", ${fallback}`;
}

/** Build `{mono, serif, sans}` font option lists from fc-list output. */
export function systemFontsFromFcList(output) {
  const groups = { mono: [], serif: [], sans: [] };
  const used = { mono: new Set(), serif: new Set(), sans: new Set() };
  for (const { family, spacing } of parseFcList(output)) {
    const kind = classifyFamily(family, spacing);
    groups[kind].push({
      id: fontId(family, used[kind]),
      label: family,
      stack: safeStack(family, FONT_OPTIONS[kind][0].stack),
    });
  }
  return groups;
}

function currentFontsLinux() {
  return new Promise((resolve) => {
    execFile("fc-list", ["--format", "%{family}\t%{spacing}\n"], { maxBuffer: 8 * 1024 * 1024, timeout: 4000 }, (err, stdout) => {
      if (err) { resolve(null); return; }
      const groups = systemFontsFromFcList(stdout);
      resolve(groups.mono.length + groups.serif.length + groups.sans.length ? groups : null);
    });
  });
}

/** Installed fonts for the theme pickers; `{ source, groups }` or null. */
export async function listSystemFonts() {
  if (process.platform !== "linux") return null;
  const groups = await currentFontsLinux();
  return groups ? { source: "fc-list", groups } : null;
}
