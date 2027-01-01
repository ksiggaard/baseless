#!/usr/bin/env node
// Build the static marketing site in `web/` into `web/dist/` for GitHub Pages.
//
// - The one-pager (`web/index.html`) is copied with its Guides section
//   injected (a card grid of the guides + an in-page tabbed reader).
// - `web/guides/*.md` are end-user guides rendered to standalone pages under
//   `docs/` with a sidebar navigation, an in-page table of contents (scroll
//   spy lives in `web/web.js`), prev/next pager and SEO metadata.
// - The protocol command reference table is generated from the bundled guide
//   (`docs/guide/docs/07-commands.md`) so it never drifts from the app.
// - `downloads.json` is a build-time snapshot of the latest GitHub Release
//   (fetched in CI; empty when offline) used as the first paint before the
//   browser refreshes it live from the GitHub Releases API.
// - `sitemap.xml` and `robots.txt` are emitted for search engines.
//
// Usage: node scripts/build-site.mjs [--out web/dist] [--no-fetch]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
export const SITE_SRC = join(root, "web");
export const SITE_OUT = join(SITE_SRC, "dist");
export const REPO = "ksiggaard/baseless";
export const SITE_URL = "https://ksiggaard.github.io/baseless/";
const GUIDE_COMMANDS = join(root, "docs/guide/docs/07-commands.md");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Extract the `| command | description |` tables from the guide's command reference. */
export function parseGuideCommands(guideMarkdown) {
  const cmds = [];
  const seen = new Set();
  let group = "";
  let inFence = false;
  for (const line of guideMarkdown.split(/\r?\n/)) {
    if (/^```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const h = /^##\s+(.+)$/.exec(line);
    if (h) { group = h[1].trim(); continue; }
    const row = /^\|\s*`([a-z][a-z0-9_]*)`\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
    if (!row || seen.has(row[1])) continue;
    seen.add(row[1]);
    cmds.push({ group, name: row[1], desc: row[2] });
  }
  return cmds;
}

/** Render the guide's protocol command reference as an HTML table. */
export function renderCommandsSection(guideMarkdown) {
  const cmds = parseGuideCommands(guideMarkdown);
  const rows = cmds
    .map((c) => `<tr><td><code>${esc(c.name)}</code></td><td>${esc(c.desc)}</td></tr>`)
    .join("\n");
  return `<div class="table-wrap"><table class="commands"><thead><tr><th scope="col">Command</th><th scope="col">What it does</th></tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
}

/** Inline Markdown (code, bold, italic, links) → HTML. Link targets are escaped; only http(s)/relative links allowed. */
function inlineMarkdown(src) {
  return esc(src)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => {
      const safe = /^(https?:|\/|docs\/|#|\.\.?\/)/.test(href) ? href : "#";
      return `<a href="${safe}">${t}</a>`;
    });
}

/** Minimal Markdown → HTML for the site guides (headings, wrapped lists, quotes, code, tables, links). */
export function renderMarkdown(md, { skipTitle = false } = {}) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const startsBlock = (l) => /^(#{1,4}\s|```|>|\s*[-*]\s|\s*\d+\.\s|\s*\|)/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    if (/^```/.test(line)) {
      const lang = line.slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push(`<pre><code${lang ? ` class="language-${esc(lang)}"` : ""}>${esc(body.join("\n"))}</code></pre>`);
      continue;
    }

    const h = /^(#{1,4})\s+(.+)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const text = h[2].replace(/^"(.*)"$/, "$1");
      if (level === 1 && skipTitle) { i++; continue; }
      out.push(`<h${level} id="${slug(text)}">${inlineMarkdown(text)}</h${level}>`);
      i++;
      continue;
    }

    const isTableRow = (l) => /^\s*\|/.test(l) && l.includes("|");
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => inlineMarkdown(c.trim()));
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") +
          `</tbody></table></div>`,
      );
      continue;
    }

    const listMatch = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2]);
      const items = [];
      while (i < lines.length && /^(\s*)([-*]|\d+\.)\s+/.test(lines[i])) {
        const first = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i++]);
        let item = first[3];
        // Continuation lines (indented, not a new list item / block) stay in the item.
        while (i < lines.length && /^\s+\S/.test(lines[i]) && !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) && !startsBlock(lines[i])) {
          item += " " + lines[i++].trim();
        }
        items.push(`<li>${inlineMarkdown(item)}</li>`);
      }
      out.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && lines[i].trim() && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ""));
      // Continuation lines of a wrapped blockquote.
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*[-*]\s|\s*\d+\.\s|\s*\|)/.test(lines[i])) quote.push(lines[i++]);
      const text = quote.join(" ");
      const cls = /^\s*(note|tip|warning|caution)\b/i.test(text) ? ' class="note"' : "";
      out.push(`<blockquote${cls}><p>${inlineMarkdown(text)}</p></blockquote>`);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) para.push(lines[i++]);
    if (para.length) out.push(`<p>${inlineMarkdown(para.join(" "))}</p>`);
    else out.push(`<p>${inlineMarkdown(lines[i++])}</p>`); // never stall on an unrecognised line
  }
  return out.join("\n");
}

/** Pull the `## level-2` headings (with ids) out of rendered HTML for the table of contents. */
export function extractToc(html) {
  const toc = [];
  for (const m of html.matchAll(/<h2[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)) {
    toc.push({ id: m[1], text: m[2].replace(/<[^>]+>/g, "") });
  }
  return toc;
}

/** Parse a site guide's front matter header (`title`, `order`, `summary`). */
export function parseDocHeader(md) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(md);
  const meta = {};
  if (m) {
    for (const line of m[1].split("\n")) {
      const kv = /^(\w+):\s*"?(.*?)"?\s*$/.exec(line);
      if (kv) meta[kv[1]] = kv[2];
    }
  }
  return { meta, body: m ? md.slice(m[0].length) : md };
}

function readDocs() {
  const dir = join(SITE_SRC, "guides");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((file) => {
      const raw = readFileSync(join(dir, file), "utf8");
      const { meta, body } = parseDocHeader(raw);
      const docSlug = file.replace(/\.md$/, "");
      const html = renderMarkdown(body, { skipTitle: true });
      const image = meta.image && existsSync(join(SITE_SRC, "img", `${meta.image}.webp`)) ? `img/${meta.image}.webp` : "";
      return { file, slug: docSlug, title: meta.title || docSlug, order: Number(meta.order ?? 99), summary: meta.summary || "", image, body, html, toc: extractToc(html) };
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

async function fetchLatestRelease(fetchFn = fetch) {
  if (process.env.BASELESS_SITE_OFFLINE === "1") return null;
  try {
    const res = await fetchFn(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "baseless-site-builder" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const r = await res.json();
    return {
      tag: r.tag_name || "",
      version: String(r.tag_name || "").replace(/^release-v?/, ""),
      name: r.name || r.tag_name || "",
      url: r.html_url || `https://github.com/${REPO}/releases/latest`,
      publishedAt: r.published_at || "",
      body: r.body || "",
      assets: (r.assets || []).map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size, downloads: a.download_count })),
    };
  } catch {
    return null;
  }
}

/** The shared main navigation (identical on every page). `base` prefixes links (`""` or `"../"`). */
export function mainNav(base = "", active = "Features") {
  const items = [
    ["features", "Features"],
    ["docs", "Guides"],
    ["open-source", "Open source"],
  ];
  const links = items
    .map(([id, label]) => `<a href="${base}index.html#${id}"${label === active ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("\n      ");
  return `<header class="site-head">
  <div class="wrap">
    <a class="brand" href="${base}index.html" aria-label="Baseless home"><img src="${base}icon.svg" alt="" width="32" height="32"><span>Baseless</span></a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav"><span class="bars" aria-hidden="true"></span>Menu</button>
    <nav class="site-nav" id="site-nav" aria-label="Main">
      ${links}
      <a class="nav-cta" href="${base}index.html#downloads">Download</a>
    </nav>
  </div>
</header>`;
}

function siteFooter(base = "") {
  return `<footer class="site-foot">
  <div class="wrap">
    <p>Baseless is built by Kasper Siggaard and contributors. Made with care for people who would rather own their notes.</p>
    <nav class="foot-links" aria-label="Footer">
      <a href="${base}index.html#docs">Guides</a>
      <a href="${base}index.html#downloads">Download</a>
      <a href="https://github.com/${REPO}">GitHub</a>
      <a href="https://github.com/${REPO}/blob/main/TRADEMARK.md">Name &amp; brand</a>
    </nav>
  </div>
</footer>`;
}

function sidebarNav(items, currentSlug) {
  const guides = items
    .map(
      (it) =>
        `<a class="side-link" href="${it.slug}.html"${it.slug === currentSlug ? ' aria-current="page"' : ""}>${it.num ? `<span class="side-num" aria-hidden="true">${it.num}</span>` : ""}${esc(it.title)}</a>`,
    )
    .join("");
  return `<nav class="doc-sidebar" aria-label="Documentation">
  <div class="side-group">
    <p class="side-title">Guides</p>
    ${guides}
  </div>
  <div class="side-group">
    <p class="side-title">More</p>
    <a class="side-link" href="../index.html#downloads">Download Baseless</a>
    <a class="side-link" href="../index.html#tour">See the app</a>
  </div>
</nav>`;
}

function tocNav(toc, { headingId = "on-this-page" } = {}) {
  if (!toc.length) return "";
  const links = toc
    .map((h) => `<li><a class="toc-link" href="#${h.id}" data-toc="${h.id}">${esc(h.text)}</a></li>`)
    .join("");
  return `<nav class="doc-toc" aria-labelledby="${headingId}"><p class="toc-title" id="${headingId}">On this page</p><ul class="toc-list">${links}</ul></nav>`;
}

function pageShell({ title, description, canonical, base, nav, body, footer }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Baseless</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#4f6ef0" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1017" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Baseless">
<meta property="og:title" content="${esc(title)} · Baseless">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}styles.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${nav}
<main id="main" tabindex="-1">
  <div class="wrap doc-layout">
    ${body.sidebar}
    <div class="doc-main">
      <header class="doc-header">
        <h1>${esc(body.h1)}</h1>
        ${body.summary ? `<p class="lede">${esc(body.summary)}</p>` : ""}
      </header>
      ${body.image ? `<figure class="doc-shot"><img src="../${esc(body.image)}" alt="${esc(body.imageAlt)}" width="1280" height="800" loading="lazy" decoding="async"></figure>` : ""}
      ${body.toc || ""}
      <article class="doc-body prose">
${body.content}
      </article>
      ${body.pager || ""}
    </div>
  </div>
</main>
${footer}
<script src="${base}web.js" type="module"></script>
</body>
</html>
`;
}

/** Build the site into `outDir`. */
export async function buildSite(outDir = SITE_OUT, { fetchRelease = true, fetchFn } = {}) {
  outDir = resolve(outDir);
  // Never wipe the source tree when someone passes web/ by mistake.
  if (outDir === resolve(SITE_SRC)) throw new Error("refusing to build the site into its own source directory");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "docs"), { recursive: true });

  const docs = readDocs();
  const guideCommands = existsSync(GUIDE_COMMANDS) ? readCommandsFromGuide() : "";
  const referenceSource = existsSync(GUIDE_COMMANDS) ? readFileSync(GUIDE_COMMANDS, "utf8").replace(/^---\n[\s\S]*?\n---\n?/, "") : "";
  const referenceHtml = renderMarkdown(referenceSource);
  const refDesc = "Where your data lives and the commands automation can call — for the curious.";
  const referenceBody = `${referenceHtml}\n<h2 id="command-reference">Command reference</h2>\n<p>Every command the app can run through its local automation interface, generated from the built-in guide.</p>\n${guideCommands}`;

  // Numbered guide list (used by the sidebar, one-pager card grid and reader tabs).
  const items = docs.map((d, idx) => ({ ...d, num: String(idx + 1).padStart(2, "0") }));

  // ---- Cards + in-page reader on the one-pager ----
  const cards = items
    .map(
      (d) =>
        `<a class="guide-card" href="docs/${d.slug}.html"><span class="guide-num">${d.num}</span><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p><span class="guide-more">Read the guide →</span></a>`,
    )
    .join("\n");
  const tabs = items
    .map((d, idx) => `<a role="tab" id="tab-${d.slug}" href="#doc-${d.slug}" data-doc="${d.slug}" aria-controls="doc-${d.slug}" aria-selected="${idx === 0}" tabindex="${idx === 0 ? 0 : -1}">${esc(d.title)}</a>`)
    .join("\n");
  const panels = items
    .map(
      (d, idx) =>
        `<article class="doc-panel prose${idx === 0 ? " active" : ""}" id="doc-${d.slug}" data-doc="${d.slug}" role="tabpanel" aria-labelledby="tab-${d.slug}"${idx === 0 ? "" : " hidden"}>\n${d.html}\n<p class="doc-more"><a href="docs/${d.slug}.html">Open “${esc(d.title)}” as its own page →</a></p>\n</article>`,
    )
    .join("\n");
  const docsHtml = `<div class="guide-grid">${cards}</div>
<div class="doc-reader">
  <nav class="doc-nav" aria-label="Guides" role="tablist">${tabs}<a class="doc-ref-link" href="docs/reference.html">Advanced reference →</a></nav>
  <div class="doc-panels">${panels}</div>
</div>`;

  // ---- Standalone guide pages ----
  const all = [...items, { slug: "reference", num: "", title: "Advanced reference" }];
  items.forEach((d, idx) => {
    const prev = items[idx - 1];
    const next = items[idx + 1] || (idx === items.length - 1 ? { slug: "reference", title: "Advanced reference" } : null);
    const pager =
      `<nav class="doc-pager" aria-label="Previous and next guides">` +
      (prev ? `<a class="pager-link prev" href="${prev.slug}.html"><span>← Previous</span><strong>${esc(prev.title)}</strong></a>` : "") +
      (next ? `<a class="pager-link next" href="${next.slug}.html"><span>Next →</span><strong>${esc(next.title)}</strong></a>` : "") +
      `</nav>`;
    writeFileSync(
      join(outDir, "docs", `${d.slug}.html`),
      pageShell({
        title: d.title,
        description: d.summary || `Baseless guide: ${d.title}.`,
        canonical: `${SITE_URL}docs/${d.slug}.html`,
        base: "../",
        nav: mainNav("../", "Guides"),
        footer: siteFooter("../"),
        body: {
          sidebar: sidebarNav(all, d.slug),
          h1: d.title,
          summary: d.summary,
          image: d.image,
          imageAlt: `Baseless app screenshot: ${d.title}`,
          toc: tocNav(d.toc),
          content: d.html,
          pager,
        },
      }),
    );
  });

  // Reference page: longer, has a TOC too.
  const refToc = [...extractToc(referenceHtml), { id: "command-reference", text: "Command reference" }];
  // Guard: every heading id on a page must be unique (duplicate ids break the
  // TOC scroll spy, since getElementById returns the first match).
  const ids = [...`${referenceHtml}<h2 id="command-reference">x</h2>`.matchAll(/<h[1-4][^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  const dupes = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dupes.length) throw new Error(`duplicate heading ids on reference page: ${dupes.join(", ")}`);
  writeFileSync(
    join(outDir, "docs", "reference.html"),
    pageShell({
      title: "Advanced reference",
      description: refDesc,
      canonical: `${SITE_URL}docs/reference.html`,
      base: "../",
      nav: mainNav("../", "Guides"),
      footer: siteFooter("../"),
      body: {
        sidebar: sidebarNav(all, "reference"),
        h1: "Advanced reference",
        summary: "You do not need any of this to use Baseless — everything can be done with the mouse and keyboard. For the curious: where your data lives, and the commands automation can call.",
        toc: tocNav(refToc),
        content: referenceBody,
        pager: `<nav class="doc-pager" aria-label="Previous and next guides"><a class="pager-link prev" href="${items[items.length - 1].slug}.html"><span>← Previous</span><strong>${esc(items[items.length - 1].title)}</strong></a></nav>`,
      },
    }),
  );

  // ---- One-pager, assets, sitemap ----
  const indexSrc = readFileSync(join(SITE_SRC, "index.html"), "utf8");
  writeFileSync(join(outDir, "index.html"), indexSrc.replace("<!-- DOCS_SECTION -->", docsHtml));
  writeFileSync(join(outDir, "styles.css"), readFileSync(join(SITE_SRC, "styles.css"), "utf8"));
  writeFileSync(join(outDir, "web.js"), readFileSync(join(SITE_SRC, "web.js"), "utf8"));
  copyFileSync(join(root, "electron/assets/icon.svg"), join(outDir, "icon.svg"));
  if (existsSync(join(SITE_SRC, "img"))) cpSync(join(SITE_SRC, "img"), join(outDir, "img"), { recursive: true });
  if (process.env.BASELESS_SITE_CNAME) writeFileSync(join(outDir, "CNAME"), process.env.BASELESS_SITE_CNAME + "\n");
  writeFileSync(join(outDir, ".nojekyll"), "");
  writeFileSync(join(outDir, "404.html"), readFileSync(join(outDir, "index.html"), "utf8"));

  // Sitemap: landing page + every guide + reference.
  const urls = [SITE_URL, ...all.map((d) => `${SITE_URL}docs/${d.slug}.html`)];
  writeFileSync(
    join(outDir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${esc(u)}</loc></url>`)
      .join("\n")}\n</urlset>\n`,
  );
  writeFileSync(join(outDir, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);

  // ---- Release snapshot ----
  const release = fetchRelease ? await fetchLatestRelease(fetchFn) : null;
  const snapshot = {
    generatedAt: new Date().toISOString(),
    version: release?.version || JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
    ...(release || {}),
    assets: release?.assets || [],
  };
  writeFileSync(join(outDir, "downloads.json"), JSON.stringify(snapshot, null, 2) + "\n");
  return outDir;
}

function readCommandsFromGuide() {
  const md = readFileSync(GUIDE_COMMANDS, "utf8");
  return renderCommandsSection(md);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  // Never let a stalled network hang the build; the snapshot is optional.
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(0));
  const outArg = process.argv.indexOf("--out");
  const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : SITE_OUT;
  const noFetch = process.argv.includes("--no-fetch");
  const dir = await buildSite(out, { fetchRelease: !noFetch });
  console.log(`Built site → ${dir}`);
}
