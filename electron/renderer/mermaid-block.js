// Pure helpers for Mermaid code-block previews (no DOM, no Mermaid import so
// node:test can use them; the renderer lazily loads the bundled library).

export const MERMAID_LANG = "mermaid";

/** True when a code block language (case-insensitive) requests a Mermaid diagram. */
export function isMermaidLang(lang) {
  return String(lang ?? "").trim().toLowerCase() === MERMAID_LANG;
}

/** Mermaid theme name matching the app's light/dark general scheme. */
export function mermaidThemeName(dark) {
  return dark ? "dark" : "default";
}

/** Turn a Mermaid parse/render error into a short, user-facing message. */
export function mermaidErrorText(error) {
  const raw = error && typeof error === "object" && "message" in error
    ? String(error.message || "")
    : String(error ?? "");
  const msg = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^at\s/.test(line) && !/^\s*at\s/.test(line))
    .slice(0, 4)
    .join(" ")
    .trim();
  return msg ? `Could not render diagram: ${msg}` : "Could not render diagram.";
}

/** Starter diagram inserted by the /mermaid slash command. */
export const MERMAID_TEMPLATE = "graph TD\n  A[Start] --> B[End]";
