import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** Legacy-style combined renderer source for wiring/source tests: app.js plus
 *  the dedented compiled feature modules (build:renderer runs before tests). */
export function readRendererSource(): string {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "electron", "renderer");
  const app = readFileSync(join(root, "app.js"), "utf8");
  const features = readdirSync(join(root, "features"))
    .filter((name) => name.endsWith(".ts"))
    .sort()
    .map((name) => {
      const tsPath = join(root, "features", name);
      const tsSource = readFileSync(tsPath, "utf8");
      if (name === "app-runtime.ts") return legacyRuntimeSource(tsSource);
      return readFileSync(join(root, "features", name.replace(/\.ts$/, ".js")), "utf8");
    });
  return [app, ...features].join("\n");
}

/** The migrated app runtime was lifted from app.js; source tests assert on its
 *  original JS formatting, so read the TS source with type stripping edits and
 *  the factory wrapper dedented instead of the reprinting esbuild output. */
function legacyRuntimeSource(tsSource: string): string {
  const sf = ts.createSourceFile("app-runtime.ts", tsSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const edits: Array<{ start: number; end: number }> = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node)) && node.type) {
      const colon = tsSource.lastIndexOf(":", node.type.getStart(sf));
      if (colon >= 0) edits.push({ start: colon, end: node.type.getEnd() });
    }
    if (ts.isAsExpression(node)) edits.push({ start: node.expression.getEnd(), end: node.getEnd() });
    ts.forEachChild(node, visit);
  };
  visit(sf);
  edits.sort((a, b) => b.start - a.start);
  let stripped = tsSource;
  for (const e of edits) stripped = stripped.slice(0, e.start) + stripped.slice(e.end);
  return stripped.split("\n").map((line) => (line.startsWith("  ") ? line.slice(2) : line)).join("\n");
}
