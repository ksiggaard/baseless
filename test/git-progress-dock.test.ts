import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("Git work shows a sliding bottom progress dock inside the content area (not over the sidebar)", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(app, /renderGitProgressDock/);
  assert.match(app, /updateGitBusyDom/);
  assert.match(app, /git-progress-dock/);
  assert.match(app, /git-progress-fill/);
  assert.match(app, /git-progress-label/);
  // Rendered as part of the main content column (which excludes the sidebar).
  assert.match(app, /\{ class: "content" \},[\s\S]{0,1600}renderGitProgressDock\(\)/);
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
