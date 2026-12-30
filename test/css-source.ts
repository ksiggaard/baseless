import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Combined renderer CSS in cascade order (styles.css imports split files). */
export function readCssSource(): string {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "electron", "renderer");
  const entry = readFileSync(join(root, "styles.css"), "utf8");
  const imports = [...entry.matchAll(/@import url\("\.\/(styles\/[^"]+)"\);/g)].map((m) => m[1]!);
  const files = imports.length ? imports : ["styles.css"];
  return files.map((rel) => readFileSync(join(root, rel), "utf8")).join("\n");
}
