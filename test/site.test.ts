import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const exists = (rel: string) => existsSync(new URL(`../${rel}`, import.meta.url));

test("marketing site lives in web/ with a one-pager and build script", () => {
  assert.ok(exists("web/index.html"), "web/index.html exists");
  assert.ok(exists("web/styles.css"), "web/styles.css exists");
  assert.ok(exists("web/web.js"), "web/web.js exists");
  assert.ok(exists("scripts/build-site.mjs"), "scripts/build-site.mjs exists");
  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.scripts["build:site"], "npm run build:site exists");
});

test("site command reference is generated from the bundled guide (no drift)", async () => {
  const { renderCommandsSection } = await import("../scripts/build-site.mjs");
  const guide = read("docs/guide/docs/07-commands.md");
  const html = renderCommandsSection(guide);
  assert.match(html, /<table/, "command reference renders as a table");
  const rows = [...html.matchAll(/<tr><td><code>([a-z][a-z0-9_]+)<\/code><\/td>/g)].map((m) => m[1]);
  assert.ok(rows.length > 20, "command table lists the protocol commands");
  for (const row of rows) assert.ok(guide.includes("`" + row + "`"), `command ${row} comes from the guide`);
  for (const must of ["save_page", "add_column", "query", "compact"]) assert.ok(rows.includes(must), `command table has ${must}`);
});

test("site pages are end-user material covering the advanced topics", () => {
  const docsDir = "web/guides/";
  for (const page of [
    "getting-started.md",
    "pages-and-writing.md",
    "databases-and-views.md",
    "relations-rollups-formulas.md",
    "git-sync.md",
    "s3-storage.md",
    "sharing-and-ai.md",
    "workspace-and-backup.md",
  ]) {
    assert.ok(exists(docsDir + page), `web/guides/${page} exists`);
  }
  const all = ["web/index.html", "web/web.js", ...["getting-started", "pages-and-writing", "databases-and-views", "relations-rollups-formulas", "git-sync", "s3-storage", "sharing-and-ai", "workspace-and-backup"].map((p) => `web/guides/${p}.md`)]
    .map(read)
    .join("\n");
  for (const topic of ["Git", "S3", "formula", "Rollup", "Relation"]) {
    assert.match(all, new RegExp(topic, "i"), `marketing copy/docs explain ${topic}`);
  }
  // Developer jargon stays out of user-facing marketing copy.
  const index = read("web/index.html");
  assert.doesNotMatch(index, /\b(NDJSON|SQLite|Rust|Electron)\b/, "one-pager avoids developer jargon");
  // No leftover Baseless guide wikilinks in the site docs.
  for (const page of ["getting-started", "pages-and-writing", "databases-and-views", "relations-rollups-formulas", "git-sync", "s3-storage", "sharing-and-ai", "workspace-and-backup"]) {
    assert.doesNotMatch(read(`web/guides/${page}.md`), /\[\[DOC-/, `${page} uses real links, not guide wikilinks`);
  }
});

test("download section is refreshed from the GitHub Releases API", () => {
  const webJs = read("web/web.js");
  assert.match(webJs, /api\.github\.com\/repos\/\$\{REPO\}\/releases\/latest/);
  assert.match(webJs, /Baseless-.*\.AppImage|AppImage/);
  assert.match(webJs, /\.dmg/);
  assert.match(webJs, /Setup/);
  assert.match(webJs, /releases\/latest/, "falls back to the latest release page");
  const index = read("web/index.html");
  assert.match(index, /id="downloads"/, "download section anchor exists");
  assert.match(index, /SHA256SUMS/, "checksums are linked");
});

test("GitHub Pages workflow publishes the site and refreshes on releases", () => {
  const wf = read(".github/workflows/pages.yml");
  assert.match(wf, /pages: write/);
  assert.match(wf, /id-token: write/);
  assert.match(wf, /actions\/deploy-pages/);
  assert.match(wf, /node scripts\/build-site\.mjs/);
  assert.match(wf, /workflow_run:/, "redeploys after the Release workflow succeeds");
  assert.match(wf, /schedule:/, "refreshes the latest release info on a schedule");
  assert.match(wf, /release-\*/);
});

test("site build copies the app icon and writes redirects/404/nojekyll", async () => {
  const { buildSite } = await import("../scripts/build-site.mjs");
  const { mkdtempSync, readFileSync: r, existsSync: e, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const out = mkdtempSync(join(tmpdir(), "baseless-site-"));
  try {
    await buildSite(out, { fetchRelease: false });
    assert.ok(e(join(out, "index.html")));
    assert.ok(e(join(out, "icon.svg")));
    assert.ok(e(join(out, ".nojekyll")));
    assert.ok(e(join(out, "downloads.json")), "static snapshot of release info is emitted");
    const snapshot = JSON.parse(r(join(out, "downloads.json"), "utf8"));
    assert.ok(snapshot.generatedAt);
    assert.ok(Array.isArray(snapshot.assets));
    const index = r(join(out, "index.html"), "utf8");
    assert.match(index, /<section[^>]+id="downloads"/);
    assert.match(index, /<section[^>]+id="docs"/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
