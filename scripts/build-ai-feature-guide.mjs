#!/usr/bin/env node
// Generate `core/src/ai_feature_guide.json` — the shared feature playbook
// exposed to MCP clients via the read-only `read_feature_guide` tool. The
// content is the single source of truth in `electron/ai-feature-guide.js`
// (the built-in AI assistant's playbook); this script serializes it so the
// Rust MCP server (baseless-core --mcp) can serve the same topics, including
// the `quizzes` skill.
//
// Usage: node scripts/build-ai-feature-guide.mjs
// `test/ai-feature-guide.test.ts` fails if the committed JSON drifts.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AI_FEATURE_GUIDE_TOPICS,
  featureGuideFor,
  buildFeatureGuideIndex,
} from "../electron/ai-feature-guide.js";

const here = dirname(fileURLToPath(import.meta.url));
export const AI_FEATURE_GUIDE_JSON_PATH = join(here, "..", "core", "src", "ai_feature_guide.json");

/** Build the serialized guide payload (topics in declaration order + index). */
export function buildAiFeatureGuideData() {
  const guide = featureGuideFor(AI_FEATURE_GUIDE_TOPICS.map((t) => t.id));
  const byId = new Map(guide.sections.map((s) => [s.id, s]));
  return {
    index: buildFeatureGuideIndex(),
    topics: AI_FEATURE_GUIDE_TOPICS.map((t) => ({
      id: t.id,
      title: t.title,
      summary: t.summary,
      content: byId.get(t.id)?.content ?? "",
    })),
  };
}

/** Serialized JSON text written to the core data file. */
export function renderAiFeatureGuideJson() {
  return JSON.stringify(buildAiFeatureGuideData(), null, 2) + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(AI_FEATURE_GUIDE_JSON_PATH, renderAiFeatureGuideJson());
  console.log(`wrote ${AI_FEATURE_GUIDE_JSON_PATH}`);
}
