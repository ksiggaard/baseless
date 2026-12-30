import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Legacy-style combined renderer source for wiring/source tests: app.js plus
 *  the dedented compiled feature modules (build:renderer runs before tests). */
export function readRendererSource(): string {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "electron", "renderer");
  const app = readFileSync(join(root, "app.js"), "utf8");
  const features = readdirSync(join(root, "features"))
    .filter((name) => name.endsWith(".ts"))
    .sort()
    .map((name) => {
      const js = readFileSync(join(root, "features", name.replace(/\.ts$/, ".js")), "utf8");
      return js;
    });
  return [app, ...features].join("\n");
}
