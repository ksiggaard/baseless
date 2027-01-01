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

test("site CSS keeps every section's content on one centred column", () => {
  const css = read("web/styles.css");
  // Regression: `main > section > * { max-width; margin-inline: auto }` zeroed
  // the margin of *every* child (headings, nav, grids), pushing them left.
  assert.doesNotMatch(css, /section\s*>\s*\*\s*\{[^}]*margin-left:\s*auto/, "no blanket margin reset on all section children");
  assert.match(css, /\.wrap\s*\{[^}]*max-width/, "sections use a shared .wrap container for alignment");
  assert.match(css, /\.wrap\s*\{[^}]*margin-inline:\s*auto/, ".wrap is centred");
  const html = read("web/index.html");
  const sections = html.match(/<section\b[\s\S]*?<\/section>/g) || [];
  assert.ok(sections.length >= 5, "one-pager has its sections");
  for (const s of sections) assert.match(s, /class="wrap/, "each section wraps its content in .wrap");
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

test("markdown renderer handles wrapped lists, quotes and skips the guide title", async () => {
  const { renderMarkdown } = await import("../scripts/build-site.mjs");
  // Continuation lines of a list item stay inside the <li> (no split blocks).
  const list = renderMarkdown("- **Item** starts\n  and continues here.\n- Second\n");
  assert.equal((list.match(/<li>/g) || []).length, 2);
  assert.match(list, /<li>.*continues here\./);
  // Blockquote with continuing paragraph.
  const quote = renderMarkdown("> **Note:** one\ncontinued.\n\nAfter");
  assert.match(quote, /<blockquote>.*one continued\./);
  assert.match(quote, /<p>After<\/p>/);
  // The standalone page passes skipTitle so the H1 is not repeated.
  const body = renderMarkdown("# Repeated title\n\nBody text.\n", { skipTitle: true });
  assert.doesNotMatch(body, /Repeated title/);
  assert.match(body, /Body text/);
});

test("site guides are end-user material covering the advanced topics", () => {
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
  const index = read("web/index.html");
  assert.doesNotMatch(index, /\b(NDJSON|SQLite|Rust|Electron)\b/, "one-pager avoids developer jargon");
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

test("SEO and a11y basics are in place on the one-pager and subpages", async () => {
  const index = read("web/index.html");
  assert.match(index, /<html lang="en">/);
  assert.match(index, /<meta name="viewport"/);
  assert.match(index, /<link rel="canonical" href="https:\/\/ksiggaard\.github\.io\/baseless\/">/, "canonical URL");
  assert.match(index, /<meta property="og:url"/);
  assert.match(index, /<meta name="twitter:card"/);
  assert.match(index, /application\/ld\+json/, "structured data for search engines");
  assert.match(index, /"@type":\s*"SoftwareApplication"/);
  assert.match(index, /"operatingSystem"/);
  assert.match(index, /"offers"/);
  assert.match(index, /<a class="skip" href="#main">/, "skip link");
  assert.match(index, /aria-label="Main"/, "main nav is labelled");
  assert.match(index, /aria-current="page"/, "current nav item is marked");
  // Every image has an alt attribute and every button-ish link has text.
  for (const img of index.match(/<img\b[^>]*>/g) || []) assert.match(img, /\balt="/, `img has alt: ${img}`);
  // Decorative icon alt is empty; the logo has a name.
  assert.match(index, /<a class="brand[^"]*"[^>]*aria-label="Baseless home"|class="brand[^"]*"[^>]*>[\s\S]*?<span[^>]*>Baseless/);

  const { buildSite } = await import("../scripts/build-site.mjs");
  const { mkdtempSync, readFileSync: r, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const out = mkdtempSync(join(tmpdir(), "baseless-seo-"));
  try {
    await buildSite(out, { fetchRelease: false });
    const doc = r(join(out, "docs", "git-sync.html"), "utf8");
    assert.match(doc, /<link rel="canonical" href="https:\/\/ksiggaard\.github\.io\/baseless\/docs\/git-sync\.html">/);
    assert.match(doc, /<meta name="description"/);
    assert.match(doc, /<a class="skip" href="#main">/);
    assert.match(doc, /<main id="main"/);
    // Same main navigation on every page as on the one-pager.
    const menu = (html: string) => /<nav class="site-nav"[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0] || "";
    const strip = (nav: string) => nav.replace(/\.\.\//g, "").replace(/ (<a[^>]*?) aria-current="page"/g, "$1").replace(/\s+/g, " ").trim();
    const indexNav = menu(r(join(out, "index.html"), "utf8"));
    assert.ok(indexNav.includes('href="index.html#features"') && indexNav.includes('href="index.html#downloads"'), "one-pager has the main menu");
    assert.equal(strip(menu(doc)), strip(indexNav), "every subpage shares the same main menu as the one-pager");
    assert.match(r(join(out, "robots.txt"), "utf8"), /Sitemap: https:\/\/ksiggaard\.github\.io\/baseless\/sitemap\.xml/);
    const sitemap = r(join(out, "sitemap.xml"), "utf8");
    assert.match(sitemap, /<loc>https:\/\/ksiggaard\.github\.io\/baseless\/docs\/git-sync\.html<\/loc>/);
    assert.match(sitemap, /<loc>https:\/\/ksiggaard\.github\.io\/baseless\/docs\/reference\.html<\/loc>/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("docs sidebar, scroll spy, mobile menu behaviour and responsive breakpoints exist", () => {
  const js = read("web/web.js");
  assert.match(js, /function initScrollSpy/, "scroll spy is implemented");
  assert.match(js, /IntersectionObserver|scroll/, "scroll spy tracks the viewport");
  assert.match(js, /aria-current/, "scroll spy marks the active heading");
  assert.match(js, /initMobileMenu|aria-expanded/, "mobile menu toggle is wired");
  const css = read("web/styles.css");
  assert.match(css, /\.doc-layout\s*\{[^}]*grid-template-columns/, "docs use a sidebar layout");
  assert.match(css, /@media\s*\(max-width:\s*\d+px\)/, "responsive breakpoints exist");
  assert.match(css, /\.toc-link\.active|\.toc-link\[aria-current/, "active TOC item is styled");
  assert.match(css, /prefers-reduced-motion/, "reduced motion is respected");
});

test("site shows real app screenshots from the dev workspace", async () => {
  for (const shot of ["app-home", "app-board", "app-charts", "app-formula", "app-blocks"]) {
    assert.ok(exists(`web/img/${shot}.webp`), `web/img/${shot}.webp exists`);
  }
  const index = read("web/index.html");
  const hero = /<img class="hero-shot"[^>]*>/.exec(index)?.[0] || "";
  assert.ok(hero, "hero has a product screenshot");
  assert.match(hero, /src="img\/app-home\.webp"/);
  assert.match(hero, /alt="[^"]{10,}"/, "hero screenshot has descriptive alt text");
  assert.match(hero, /width="\d+"/, "hero screenshot has dimensions (no layout shift)");
  // Screenshot gallery in the features section.
  const gallery = /<section[^>]+id="tour"[\s\S]*?<\/section>/.exec(index)?.[0] || "";
  assert.ok(gallery, "screenshots section exists");
  for (const shot of ["app-board", "app-charts", "app-formula", "app-blocks"]) {
    assert.ok(gallery.includes(`img/${shot}.webp`), `gallery shows ${shot}`);
  }
  for (const img of gallery.match(/<img\b[^>]*>/g) || []) {
    assert.match(img, /\balt="[^"]{10,}"/, `gallery image has descriptive alt: ${img.slice(0, 60)}`);
    assert.match(img, /\bloading="lazy"/, "below-the-fold screenshots are lazy-loaded");
    assert.match(img, /\bwidth="\d+"/, "images declare dimensions");
  }
  // Guide subpages that have a matching screenshot show it in their header.
  const { buildSite } = await import("../scripts/build-site.mjs");
  const { mkdtempSync, readFileSync: r, rmSync, readdirSync, existsSync: e2 } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const out = mkdtempSync(join(tmpdir(), "baseless-shots-"));
  try {
    await buildSite(out, { fetchRelease: false });
    for (const [slug, shot] of [["databases-and-views", "app-board"], ["relations-rollups-formulas", "app-formula"], ["pages-and-writing", "app-blocks"]]) {
      const doc = r(join(out, "docs", `${slug}.html`), "utf8");
      assert.ok(doc.includes(`../img/${shot}.webp`), `${slug} shows ${shot}`);
    }
    assert.ok(e2(join(out, "img", "app-home.webp")), `screenshots are copied into the build (${out} -> ${readdirSync(out).join(",")})`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("site build writes pages, doc subpages with a sidebar, and downloads snapshot", async () => {
  const { buildSite } = await import("../scripts/build-site.mjs");
  const { mkdtempSync, readFileSync: r, existsSync: e, rmSync, readdirSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const out = mkdtempSync(join(tmpdir(), "baseless-site-"));
  try {
    await buildSite(out, { fetchRelease: false });
    assert.ok(e(join(out, "index.html")));
    assert.ok(e(join(out, "icon.svg")));
    assert.ok(e(join(out, ".nojekyll")));
    assert.ok(e(join(out, "downloads.json")), "static snapshot of release info is emitted");
    assert.ok(e(join(out, "docs", "reference.html")), "advanced reference page is built");
    assert.ok(e(join(out, "docs", "git-sync.html")), "guide subpages are built");
    assert.ok(readdirSync(join(out, "docs")).length >= 9, "one page per guide");

    const snapshot = JSON.parse(r(join(out, "downloads.json"), "utf8"));
    assert.ok(snapshot.generatedAt);
    assert.ok(Array.isArray(snapshot.assets));
    const index = r(join(out, "index.html"), "utf8");
    assert.match(index, /<section[^>]+id="downloads"/);
    assert.match(index, /<section[^>]+id="docs"/);
    assert.match(index, /class="guide-grid"/, "one-pager guides render as a card grid");
    assert.match(index, /class="doc-nav"/, "guide tabs are present");

    const doc = r(join(out, "docs", "git-sync.html"), "utf8");
    assert.match(doc, /class="wrap doc-layout"/, "subpage has a sidebar layout");
    assert.match(doc, /<nav class="doc-sidebar"/, "subpage has a sidebar navigation");
    assert.match(doc, /class="doc-toc"/, "subpage has an in-page table of contents");
    assert.equal((doc.match(/<h1\b/g) || []).length, 1, "subpage title is shown once, not repeated");
    assert.match(doc, /aria-current="page"/, "active guide is marked in the sidebar");

    // Heading ids must be unique per page: the TOC scroll spy looks them up by
    // id, so duplicates silently pin the active link to the wrong heading.
    for (const file of readdirSync(join(out, "docs"))) {
      const html = r(join(out, "docs", file), "utf8");
      const ids = [...html.matchAll(/<h[1-4][^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      const dupes = ids.filter((x, i) => ids.indexOf(x) !== i);
      assert.deepEqual(dupes, [], `${file} has duplicate heading ids`);
      const tocTargets = [...html.matchAll(/data-toc="([^"]+)"/g)].map((m) => m[1]);
      for (const t of tocTargets) assert.ok(ids.includes(t), `${file} TOC target #${t} is a heading id on the page`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
