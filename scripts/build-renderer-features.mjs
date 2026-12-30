#!/usr/bin/env node
// Compile the typed feature-slice sources (electron/renderer/features/*.ts)
// to browser-ready ES modules next to them. Type checking is `tsc`; esbuild
// only strips types and preserves ES imports. Generated .js files are ignored
// by git and built by tests/start/packaging.
import { build, context } from "esbuild";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const featuresDir = join(here, "..", "electron", "renderer", "features");

export async function buildRendererFeatures({ watch = false, logLevel = "warning" } = {}) {
  const entryPoints = readdirSync(featuresDir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))
    .map((f) => join(featuresDir, f));
  if (!entryPoints.length) return null;
  const options = {
    entryPoints,
    outdir: featuresDir,
    format: "esm",
    target: "es2022",
    platform: "browser",
    bundle: false,
    charset: "utf8",
    sourcemap: false,
    logLevel,
  };
  if (watch) {
    const ctx = await context(options);
    await ctx.watch();
    return ctx;
  }
  await build(options);
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildRendererFeatures({ watch: process.argv.includes("--watch") });
}
