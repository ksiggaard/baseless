import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

test("Git work shows a sliding bottom progress dock inside the content area (not over the sidebar)", () => {
  const app = readRendererSource();
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
  const renderer = app + gitView + appShell;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(renderer, /renderGitProgressDock/);
  assert.match(renderer, /updateGitBusyDom/);
  assert.match(renderer, /git-progress-dock/);
  assert.match(renderer, /git-progress-fill/);
  assert.match(renderer, /git-progress-label/);
  // Rendered as part of the main content column (which excludes the sidebar).
  assert.match(renderer, /\{ class: "content" \},[\s\S]{0,1600}renderGitProgressDock\(\)/);
  const dock = /\.git-progress-dock\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(dock, /position:\s*absolute/, "dock is positioned within .content, not fixed over the sidebar");
  assert.match(dock, /transition:/, "dock slides in/out with a transition");
  assert.ok(!/position:\s*fixed/.test(dock));
  assert.match(css, /\.git-progress-dock\.visible/);
  assert.match(css, /\.git-progress-fill\s*\{[^}]*animation:/);
  // Hidden dock must not keep compositor animations running while idle.
  assert.match(css, /\.git-progress-dock:not\(\.visible\)\s+\.git-spinner[^{]*\{[^}]*animation:\s*none/);
  assert.match(css, /\.git-progress-dock:not\(\.visible\)\s+\.git-progress-fill[^{]*\{[^}]*animation:\s*none/);
  assert.match(css, /\.git-progress-dock\.visible\s+\.git-spinner[^{]*\{[^}]*animation:/);
  assert.match(css, /\.git-progress-dock\.visible\s+\.git-progress-fill[^{]*\{[^}]*animation:/);
  assert.match(guide, /bottom progress bar|progress bar/i);
});
