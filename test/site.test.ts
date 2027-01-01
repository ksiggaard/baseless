import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const exists = (rel: string) => existsSync(new URL(`../${rel}`, import.meta.url));

const GUIDE_SLUGS = [
  "getting-started",
  "pages-and-writing",
  "databases-and-views",
  "relations-rollups-formulas",
  "git-sync",
  "s3-storage",
  "sharing-and-ai",
  "workspace-and-backup",
  "block-types",
  "slides",
  "quizzes",
];
const ALL_DOC_SLUGS = [...GUIDE_SLUGS, "reference"];

async function buildToTemp() {
  const { buildSite } = await import("../scripts/build-site.mjs");
  const out = mkdtempSync(join(tmpdir(), "baseless-site-"));
  await buildSite(out, { fetchRelease: false });
  const r = (rel: string) => readFileSync(join(out, rel), "utf8");
  return { out, r };
}

// ---------------------------------------------------------------------------
// Structure & build
// ---------------------------------------------------------------------------

test("marketing site lives in web/ with a one-pager and build script", () => {
  for (const f of ["web/index.html", "web/styles.css", "web/web.js", "scripts/build-site.mjs"]) assert.ok(exists(f), `${f} exists`);
  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.scripts["build:site"], "npm run build:site exists");
});

test("site CSS keeps every section's content on one centred column", () => {
  const css = read("web/styles.css");
  assert.doesNotMatch(css, /section\s*>\s*\*\s*\{[^}]*margin-left:\s*auto/, "no blanket margin reset on all section children");
  assert.match(css, /\.wrap\s*\{[^}]*max-width/, "sections use a shared .wrap container for alignment");
  assert.match(css, /\.wrap\s*\{[^}]*margin-inline:\s*auto/, ".wrap is centred");
  const html = read("web/index.html");
  const sections = html.match(/<section\b[\s\S]*?<\/section>/g) || [];
  assert.ok(sections.length >= 4, "one-pager has its sections");
  for (const s of sections) assert.match(s, /class="wrap/, "each section wraps its content in .wrap");
});

// ---------------------------------------------------------------------------
// Main menu: Guides links to the guides subpage; no Open source in the menu
// ---------------------------------------------------------------------------

test("main menu links Guides to the guides subpage and has no Open source item", async () => {
  const { out, r } = await buildToTemp();
  try {
    const menuOf = (html: string) => /<nav class="site-nav"[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0] || "";
    const strip = (nav: string) => nav.replace(/\.\.\//g, "").replace(/ (<a[^>]*?) aria-current="page"/g, "$1").replace(/\s+/g, " ").trim();
    const indexNav = menuOf(r("index.html"));
    assert.ok(indexNav, "one-pager has main nav");
    assert.match(indexNav, /class="nav-cta" href="(index\.html)?#downloads"/, "download CTA in menu");
    assert.doesNotMatch(indexNav, /open-source|Open source/i, "Open source is not part of the main menu");
    assert.match(indexNav, /href="guides\.html"/, "Guides menu item points at the guides subpage");
    assert.doesNotMatch(indexNav, /index\.html#docs|href="#docs"/, "Guides menu item no longer points at the one-pager section");
    for (const slug of ALL_DOC_SLUGS) {
      const html = r(`docs/${slug}.html`);
      assert.equal(strip(menuOf(html)), strip(indexNav), `${slug} shares the exact main menu as the one-pager`);
    }
    const guides = r("guides.html");
    assert.equal(strip(menuOf(guides)), strip(indexNav), "guides subpage shares the exact main menu");
    // The open-source blurb remains as a side note on the one-pager.
    assert.match(r("index.html"), /Apache License 2\.0/, "open-source note stays as a side note");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("guides landing page lists every guide and the advanced reference", async () => {
  const { out, r } = await buildToTemp();
  try {
    const html = r("guides.html");
    assert.match(html, /<h1[^>]*>Guides<\/h1>/);
    for (const slug of ALL_DOC_SLUGS) assert.ok(html.includes(`docs/${slug}.html`), `guides landing links docs/${slug}.html`);
    assert.match(html, /class="guide-grid"/, "guides landing uses the card grid");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// One-pager: concise, compact, illustrated
// ---------------------------------------------------------------------------

test("one-pager is short, friendly and shows the screenshots", () => {
  const html = read("web/index.html");
  assert.doesNotMatch(html, /class="doc-reader"/, "the long in-page guide reader is removed from the one-pager");
  assert.match(html, /class="highlights"/, "features are a scannable compact list");
  const sections = html.match(/<section\b/g) || [];
  assert.ok(sections.length <= 6, `one-pager has at most 6 sections (has ${sections.length})`);
  for (const shot of ["app-home", "app-board", "app-charts", "app-formula", "app-blocks", "app-tasks"]) {
    assert.ok(html.includes(`img/${shot}.webp`), `one-pager shows ${shot}`);
    assert.ok(exists(`web/img/${shot}.webp`), `web/img/${shot}.webp exists`);
  }
  assert.match(html, /class="shot-strip"/, "screenshots are a compact horizontal strip");
});

test("screenshots are 1280×800 WebP in the default Baseless theme", () => {
  const shots = ["app-home", "app-board", "app-charts", "app-formula", "app-blocks", "app-tasks"];
  for (const shot of shots) {
    const buf = readFileSync(join(root, "web/img", `${shot}.webp`));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${shot}.webp is a RIFF/WebP file`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${shot}.webp is a WebP file`);
    const kind = buf.subarray(12, 16).toString("ascii");
    if (kind === "VP8X") {
      const w = 1 + buf.readUIntLE(24, 3);
      const h = 1 + buf.readUIntLE(27, 3);
      assert.deepEqual([w, h], [1280, 800], `${shot}.webp is 1280×800`);
    } else if (kind === "VP8 ") {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      assert.deepEqual([w, h], [1280, 800], `${shot}.webp is 1280×800`);
    }
  }
});

// ---------------------------------------------------------------------------
// Advanced reference: curated, illustrated, grouped
// ---------------------------------------------------------------------------

test("advanced reference is curated, illustrated and concise", () => {
  const md = read("web/guides/reference.md");
  assert.doesNotMatch(md, /^\|\s*`[a-z][a-z0-9_]*`\s*\|/m, "reference does not paste raw command tables");
  assert.ok(md.length < 12000, `reference source is concise (is ${md.length} chars)`);
  const imgs = [...md.matchAll(/!\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(imgs.length >= 2, "reference includes at least two screenshots");
  for (const topic of ["workspace.json", "docs/", "log/", "assets/", "Back up", "Command line"]) assert.ok(md.includes(topic), `reference explains ${topic}`);
});

test("reference page renders the folder map cleanly and stays compact", async () => {
  const { out, r } = await buildToTemp();
  try {
    const html = r("docs/reference.html");
    assert.match(html, /class="folder-map"/, "workspace folder section uses a folder-map layout");
    assert.match(html, /<div class="folder-map">[\s\S]*?<dt><code>workspace\.json<\/code><\/dt>\s*<dd>/, "workspace.json is a dt/dd entry");
    assert.doesNotMatch(html, /class="commands"/, "no giant command table on the reference page");
    const textLen = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;
    assert.ok(textLen < 9500, `reference page text is concise (${textLen} chars)`);
    assert.match(html, /<img[^>]+src="\.\.\/img\/[^"]+\.webp"/, "reference page shows screenshots");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("every page has one h1 and every heading id is unique (scroll spy)", async () => {
  const { out } = await buildToTemp();
  try {
    const pages = ["index.html", "guides.html", ...readdirSync(join(out, "docs")).map((f) => `docs/${f}`)];
    for (const page of pages) {
      const html = readFileSync(join(out, page), "utf8");
      assert.equal((html.match(/<h1\b/g) || []).length, 1, `${page} has exactly one h1`);
      const ids = [...html.matchAll(/<h[1-4][^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], `${page} has duplicate heading ids`);
      const tocTargets = [...html.matchAll(/data-toc="([^"]+)"/g)].map((m) => m[1]);
      for (const t of tocTargets) assert.ok(ids.includes(t), `${page} TOC target #${t} is a heading id on the page`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Content & features
// ---------------------------------------------------------------------------

test("site guides cover the advanced topics for end users", () => {
  for (const slug of GUIDE_SLUGS) {
    assert.ok(exists(`web/guides/${slug}.md`), `web/guides/${slug}.md exists`);
    assert.doesNotMatch(read(`web/guides/${slug}.md`), /\[\[DOC-/, `${slug} uses real links, not guide wikilinks`);
    assert.match(read(`web/guides/${slug}.md`), /^---\n[\s\S]*?summary:/, `${slug} has a summary for cards/meta`);
  }
  const all = ["web/index.html", ...GUIDE_SLUGS.map((s) => `web/guides/${s}.md`), "web/guides/reference.md"].map(read).join("\n");
  for (const topic of ["Git", "S3", "formula", "Rollup", "Relation"]) assert.match(all, new RegExp(topic, "i"), `copy explains ${topic}`);
  assert.doesNotMatch(read("web/index.html"), /\b(NDJSON|SQLite|Rust|Electron)\b/, "one-pager avoids developer jargon");
});

test("download section is refreshed from the GitHub Releases API", () => {
  const js = read("web/web.js");
  assert.match(js, /api\.github\.com\/repos\/\$\{REPO\}\/releases\/latest/);
  assert.match(js, /releases\/latest/);
  const index = read("web/index.html");
  assert.match(index, /id="downloads"/);
  assert.match(index, /SHA256SUMS/);
});

test("GitHub Pages workflow publishes on site changes and releases", () => {
  const wf = read(".github/workflows/pages.yml");
  for (const token of ["pages: write", "id-token: write", "actions/deploy-pages", "node scripts/build-site.mjs", "workflow_run:", "schedule:", "release-*", "web/guides/**", "web/reference"]) {
    assert.ok(wf.includes(token), `workflow contains ${token}`);
  }
});

test("site build writes pages, screenshots, sitemap and downloads snapshot", async () => {
  const { buildSite } = await import("../scripts/build-site.mjs");
  const out = mkdtempSync(join(tmpdir(), "baseless-build-"));
  try {
    await buildSite(out, { fetchRelease: false });
    for (const f of ["index.html", "guides.html", "404.html", ".nojekyll", "icon.svg", "downloads.json", "robots.txt", "sitemap.xml", "docs/reference.html", "docs/git-sync.html", "img/app-home.webp"]) {
      assert.ok(existsSync(join(out, f)), `${f} emitted`);
    }
    const sitemap = readFileSync(join(out, "sitemap.xml"), "utf8");
    for (const slug of ALL_DOC_SLUGS) assert.ok(sitemap.includes(`docs/${slug}.html`), `sitemap lists ${slug}`);
    assert.ok(sitemap.includes("guides.html"), "sitemap lists guides landing");
    const snapshot = JSON.parse(readFileSync(join(out, "downloads.json"), "utf8"));
    assert.ok(snapshot.generatedAt && Array.isArray(snapshot.assets));
    // Doc subpages: sidebar, TOC + scroll spy hooks, prev/next pager, screenshot header.
    const doc = readFileSync(join(out, "docs", "databases-and-views.html"), "utf8");
    assert.match(doc, /<nav class="doc-sidebar"/);
    assert.match(doc, /class="toc-link"/);
    assert.match(doc, /class="doc-pager"/);
    assert.match(doc, /aria-current="page"/);
    assert.match(doc, /<figure class="doc-shot">/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// SEO & WCAG 2.2 AA
// ---------------------------------------------------------------------------

test("SEO and accessibility basics on the one-pager and subpages", async () => {
  const index = read("web/index.html");
  for (const token of ['<html lang="en">', '<meta name="viewport"', '<link rel="canonical" href="https://ksiggaard.github.io/baseless/">', 'property="og:url"', 'name="twitter:card"', 'application/ld+json', '"@type": "SoftwareApplication"', '<a class="skip" href="#main">', 'aria-label="Main"', 'aria-current="page"']) {
    assert.ok(index.includes(token), `one-pager contains ${token}`);
  }
  for (const img of index.match(/<img\b[^>]*>/g) || []) assert.match(img, /\balt="/, `img has alt: ${img.slice(0, 50)}`);
  const { out, r } = await buildToTemp();
  try {
    const doc = r("docs/git-sync.html");
    assert.match(doc, /<link rel="canonical" href="https:\/\/ksiggaard\.github\.io\/baseless\/docs\/git-sync\.html">/);
    assert.match(doc, /<meta name="description"/);
    assert.match(doc, /<a class="skip" href="#main">/);
    assert.match(doc, /<main id="main"/);
    assert.match(r("index.html"), /<main id="main"/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("CSS meets WCAG 2.2 AA contrast, focus, target size and motion rules", () => {
  const css = read("web/styles.css");
  const lum = (hex: string) => {
    const v = hex.replace("#", "").match(/../g)!.map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * (v[0] ?? 0) + 0.7152 * (v[1] ?? 0) + 0.0722 * (v[2] ?? 0);
  };
  const ratio = (a: string, b: string) => { const s = [lum(a), lum(b)].sort((p, q) => q - p); return ((s[0] ?? 0) + 0.05) / ((s[1] ?? 0) + 0.05); };
  const token = (name: string, block: string) => new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1] || "";
  const lightBlock: string = css.split("@media (prefers-color-scheme: dark)")[0] ?? "";
  const darkBlock: string = css.split("@media (prefers-color-scheme: dark)")[1] ?? "";
  const tokens = (block: string) => ({ bg: token("--bg", block), surface: token("--surface", block), ink: token("--ink", block), muted: token("--muted", block), accent: token("--accent", block), accentInk: token("--accent-ink", block) });
  for (const [mode, t] of [["light", tokens(lightBlock)], ["dark", tokens(darkBlock)]] as const) {
    for (const [fg, bg] of [["ink", "bg"], ["ink", "surface"], ["muted", "bg"], ["muted", "surface"], ["accent", "bg"], ["accent", "surface"], ["accentInk", "accent"]] as const) {
      const c = ratio(t[fg], t[bg]);
      assert.ok(c >= 4.5, `${mode} ${fg} on ${bg} (${t[fg]} on ${t[bg]}) contrast ${c.toFixed(2)} >= 4.5`);
    }
  }
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*[23]px solid/, "visible focus indicator");
  assert.match(css, /outline-offset:\s*[23]px/, "focus outline offset");
  assert.match(css, /\.btn\s*\{[^}]*min-height:\s*44px/, "buttons are at least 44px tall");
  assert.match(css, /prefers-reduced-motion/, "reduced motion media query");
  assert.match(css, /forced-colors:\s*active/, "forced-colors (high contrast) support");
  // No colour-only meaning for status/labels: link underline in prose.
  assert.match(css, /\.prose a\s*\{[^}]*text-decoration:\s*underline/, "prose links are underlined, not colour-only");
});

test("docs sidebar, scroll spy, mobile menu and responsive breakpoints exist", () => {
  const js = read("web/web.js");
  assert.match(js, /function initScrollSpy/, "scroll spy is implemented");
  assert.match(js, /function initMobileMenu/, "mobile menu is wired");
  assert.match(js, /aria-expanded/);
  const css = read("web/styles.css");
  assert.match(css, /\.doc-layout\s*\{[^}]*grid-template-columns:/, "docs use a sidebar layout");
  assert.match(css, /@media\s*\(max-width:\s*\d+px\)/, "responsive breakpoints exist");
  assert.match(css, /\.toc-link\.active|\.toc-link\[aria-current/, "active TOC item is styled");
});
