import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const renderer = app + sidebarView;

test("the sidebar reload button shows an active/expanded state while its dropdown is open", () => {
  assert.match(css, /\.workspace-reload-btn\.active\b|\.workspace-reload-btn\[aria-expanded="true"\]/, "CSS has an active/expanded style for the reload button");
  assert.match(renderer, /aria-expanded/, "the button exposes aria-expanded");
  assert.match(renderer, /classList\.add\("active"\)/, "opening the menu adds the active class");
  assert.match(renderer, /classList\.remove\("active"\)/, "closing the menu removes the active class");
});

test("git dirty badge keeps high contrast across themes", () => {
  const badge = /\.workspace-sync-badge\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(badge, "found git sync badge style");
  assert.match(badge, /background:\s*#ffc04d/, "uses a fixed high-contrast amber");
  assert.match(badge, /color:\s*#15171c/, "uses dark text on the badge");
  assert.match(badge, /border:\s*1px solid rgba\(0,\s*0,\s*0,\s*0\.65\)/, "has a dark outline");
  assert.match(badge, /box-shadow:\s*0 0 0 1px var\(--panel\)/, "separates the badge from any surface");
  assert.match(css, /\.workspace-reload-btn\.needs-sync \.workspace-reload-glyph\s*\{[^}]*color:\s*var\(--text\)/, "glyph stays readable instead of relying on the warning colour");
});

test("git documentation warns that repositories may not be private and large files bloat Git history", () => {
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const text of [guide, readme]) {
    assert.match(text, /not necessarily private|might not be private|may be public|public or shared/i);
    assert.match(text, /large (files|images|attachments|binaries)|big files/i);
    assert.match(text, /history|repository size/i);
  }
});
