import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const renderer = app + slidesPages;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0125-slide-transition-performance-and-picker-layer.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("slide background media picker renders above the slide settings popover", () => {
  const overlayRule = /\.media-picker-overlay\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  const z = Number(/z-index:\s*(\d+)/.exec(overlayRule)?.[1] ?? 0);
  const settingsZ = Number(/\.slides-settings-popover\s*\{[^}]*z-index:\s*(\d+)/.exec(css)?.[1] ?? 0);
  assert.ok(z > settingsZ && z >= 500, `media picker z-index (${z}) is above slide settings popover (${settingsZ})`);
});

test("slide transitions reuse the live canvas instead of cloning or re-rendering and avoid expensive paint effects", () => {
  assert.match(renderer, /function detachSlideTransitionCanvas\(/);
  assert.doesNotMatch(renderer, /cloneSlideTransitionGhost/);
  const goStart = renderer.indexOf("const goToSlide = (");
  const goEnd = renderer.indexOf("const openOverview = (", goStart);
  const go = goStart >= 0 && goEnd > goStart ? renderer.slice(goStart, goEnd) : "";
  assert.ok(go, "found goToSlide");
  assert.match(go, /detachSlideTransitionCanvas\(oldCanvas, rect\)/);
  assert.doesNotMatch(go, /cloneNode\(/, "transition outgoing canvas is the live DOM, not a deep clone");
  assert.doesNotMatch(go, /renderSlideCanvas\(currentSlide\(\)\.blocks/, "transition ghost reuses the live canvas DOM");

  for (const name of ["fade", "zoom", "cover"]) {
    const branch = new RegExp(`if \\(transition === "${name}"\\)[\\s\\S]*?\\} else if`).exec(go)?.[0] ?? "";
    assert.ok(branch, `found ${name} transition branch`);
    assert.doesNotMatch(branch, /filter:/, `${name} avoids expensive full-slide filter animation`);
  }

  const controlsRule = /\.slides-player-controls\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(controlsRule, "found controls rule");
  assert.doesNotMatch(controlsRule, /backdrop-filter:\s*blur/, "controls avoid live backdrop blur during transitions");

  const stepRule = /\.slide-step-enter\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(stepRule, "found step rule");
  assert.match(stepRule, /animation:/);
  const stepKeyframes = /@keyframes slide-step-in\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
  assert.ok(stepKeyframes, "found step keyframes");
  assert.doesNotMatch(stepKeyframes, /filter:/, "step reveal stays compositor-friendly");

  const contentRule = /\.slide-content-enter\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(contentRule, "found content enter rule");
  assert.doesNotMatch(contentRule, /animation:[^;]*filter|filter:/, "content enter does not animate full-slide filters");

  assert.match(css, /\.slide-transition-ghost\s*\{[^}]*contain:\s*layout paint/);
  assert.match(css, /\.slide-transition-active\s*\{[^}]*will-change:\s*transform,\s*opacity/);
});

test("content choreography is capped to a few direct groups and cleans up its animations", () => {
  const entranceStart = renderer.indexOf("const playSlideEntrance = (");
  const entranceEnd = renderer.indexOf("const overlay = el(", entranceStart);
  const entrance = entranceStart >= 0 && entranceEnd > entranceStart ? renderer.slice(entranceStart, entranceEnd) : "";
  assert.ok(entrance, "found playSlideEntrance");
  assert.match(entrance, /inner\.children/);
  assert.match(entrance, /slice\(0, 8\)/);
  assert.match(entrance, /\.cancel\(\)/);
});

test("the player pre-renders the next slide during idle and defers presenter snapshots until transitions finish", () => {
  const playerStart = renderer.indexOf("function openSlidesPlayer(");
  const player = playerStart >= 0 ? renderer.slice(playerStart) : "";
  assert.ok(player, "found openSlidesPlayer");
  assert.match(player, /preloadNextSlide/);
  assert.match(player, /requestIdleCallback/);
  assert.match(player, /preloadedSlide/);
  assert.match(player, /transitionAnimating/);
  assert.match(player, /pendingPresenterState/);
  assert.match(player, /detachSlideTransitionCanvas/);
});

test("slide transition performance and picker layering are documented", () => {
  assert.match(guide, /cloned from the live slide|smoothly/i);
  assert.match(adr, /detachSlideTransitionCanvas/);
  assert.match(adr, /requestIdleCallback/);
  assert.match(adr, /z-index:\s*600/);
  assert.match(index, /0125-slide-transition-performance-and-picker-layer\.md/);
});
