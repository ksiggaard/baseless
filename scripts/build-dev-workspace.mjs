#!/usr/bin/env node
// Generate the committed `dev-workspace/` ("Baseless Dev") showcase workspace.
//
// Runs deterministically: fixed IDs, fixed timestamps, content-addressed
// assets and a single checksummed seed segment, so re-running yields a
// byte-identical tree. `test/dev-workspace.test.ts` fails if the committed
// workspace drifts from this generator or loses a feature from the inventory.
//
// Usage: node scripts/build-dev-workspace.mjs [--out <dir>]
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WorkspaceBuilder } from "./dev-workspace/build.mjs";
import { addDatabases } from "./dev-workspace/databases.mjs";
import { addPages } from "./dev-workspace/pages.mjs";
import { addSlides } from "./dev-workspace/slides.mjs";
import { addQuizzes } from "./dev-workspace/quizzes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DEV_WORKSPACE_DIR = join(here, "..", "dev-workspace");

/** Build the workspace into `outDir` (replacing its contents). */
export function buildDevWorkspace(outDir = DEFAULT_DEV_WORKSPACE_DIR) {
  const b = new WorkspaceBuilder();
  addDatabases(b);
  addPages(b);
  addSlides(b);
  addQuizzes(b);
  b.write(outDir);
  return outDir;
}

const args = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outIdx = args.indexOf("--out");
  const out = outIdx >= 0 && args[outIdx + 1] ? resolve(args[outIdx + 1]) : DEFAULT_DEV_WORKSPACE_DIR;
  buildDevWorkspace(out);
  console.log(`wrote ${out}`);
}
