import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const renderer = app + slidesPages;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("outgoing slide layers exit quickly and fully, with incoming slide above them", () => {
  const goStart = renderer.indexOf("const goToSlide = (");
  const goEnd = renderer.indexOf("const openOverview = (", goStart);
  const go = goStart >= 0 && goEnd > goStart ? renderer.slice(goStart, goEnd) : "";
  assert.ok(go, "found goToSlide");

  const outMs = Number(/const OUT_MS = (\d+)/.exec(go)?.[1] ?? 0);
  const inMs = Number(/const IN_MS = (\d+)/.exec(go)?.[1] ?? 0);
  assert.ok(outMs > 0 && outMs <= 280, `outgoing transition duration (${outMs}ms) is quick`);
  assert.ok(inMs > outMs && inMs <= 420, `incoming transition settles shortly after (${inMs}ms)`);

  const ghostAnimations = [...go.matchAll(/add\(ghost, \[([\s\S]*?)\], \{ duration: ([^,]+),/g)];
  assert.ok(ghostAnimations.length >= 8, `found outgoing animations for each transition (${ghostAnimations.length})`);
  for (const match of ghostAnimations) {
    const frames = match[1] ?? "";
    const durationExpr = match[2] ?? "";
    assert.match(frames, /opacity: 0/, "outgoing layer ends fully transparent");
    assert.doesNotMatch(durationExpr, /IN_MS/, "outgoing animation does not wait for incoming duration");
  }

  const detach = /function detachSlideTransitionCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(detach, "found detachSlideTransitionCanvas");
  assert.match(detach, /ghost\.style\.zIndex = "1"/, "outgoing layer sits below the incoming slide");
  const activeRule = /\.slide-transition-active\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(activeRule, /position:\s*relative/, "incoming canvas participates in stacking");
  assert.match(activeRule, /z-index:\s*2/, "incoming canvas sits above the outgoing layer");
});
