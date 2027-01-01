#!/usr/bin/env node
// Build the static marketing site in `web/` into `web/dist/` for GitHub Pages.
//
// - The one-pager (`web/index.html`) is copied with its scripts/assets; the
//   hero and screenshot strip are static HTML.
// - `web/guides/*.md` are end-user guides rendered to standalone pages under
//   `docs/` with a sidebar navigation, an in-page table of contents (scroll
//   spy lives in `web/web.js`), prev/next pager and SEO metadata.
// - `guides.html` is the guides landing page: a card grid of every guide and
//   the advanced reference (the main menu's "Guides" item points here).
// - `web/guides/reference.md` is the curated, illustrated advanced reference.
//   The full protocol command list stays in the bundled app guide; the site
//   reference links to it instead of dumping hundreds of rows.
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

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Inline Markdown (code, bold, italic, links, images) → HTML. */
function inlineMarkdown(src) {
  return esc(src)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `<img src="${esc(src)}" alt="${alt}" loading="lazy" decoding="async" width="1280" height="800">`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => {
      const safe = /^(https?:|\/|docs\/|#|\.\.?\/)/.test(href) ? href : "#";
      const ext = /^https?:/.test(safe) ? ' rel="noopener"' : "";
      return `<a href="${safe}"${ext}>${t}</a>`;
    });
}

/**
 * Minimal Markdown → HTML for the site guides.
 * Supports headings, paragraphs, wrapped lists, quotes, code fences, tables,
 * images, links, and a `folder-map` fence (```folder-map — one `path : desc`
 * per line) rendered as a definition list (the old wide text block was
 * unreadable and overflowed).
 */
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
      if (lang === "folder-map") {
        const entries = body
          .map((l) => /^\s*(\S+)\s*:\s*(.+)$/.exec(l))
          .filter(Boolean)
          .map((m) => `<dt><code>${esc(m[1])}</code></dt><dd>${inlineMarkdown(m[2])}</dd>`)
          .join("");
        out.push(`<div class="folder-map"><dl>${entries}</dl></div>`);
      } else {
        out.push(`<pre><code${lang ? ` class="language-${esc(lang)}"` : ""}>${esc(body.join("\n"))}</code></pre>`);
      }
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
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) quote.push(lines[i++]);
      const text = quote.join(" ");
      const cls = /^\s*(note|tip|warning|caution)\b/i.test(text) ? ' class="note"' : "";
      out.push(`<blockquote${cls}><p>${inlineMarkdown(text)}</p></blockquote>`);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) para.push(lines[i++]);
    if (para.length) out.push(`<p>${inlineMarkdown(para.join(" "))}</p>`);
    else out.push(`<p>${inlineMarkdown(lines[i++])}</p>`);
  }
  return out.join("\n");
}

/** Pull the `## level-2` headings (with ids) out of rendered HTML for the table of contents. */
export function extractToc(html) {
  const toc = [];
  for (const m of html.matchAll(/<h2[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)) {
    toc.push({ id: m[1], text: m[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&") });
  }
  return toc;
}

/** Parse a site guide's front matter header (`title`, `order`, `summary`, `image`). */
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
      return {
        file, slug: docSlug, title: meta.title || docSlug, order: Number(meta.order ?? 99),
        summary: meta.summary || "", image, body, html, toc: extractToc(html),
      };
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
    ["guides", "Guides"],
  ];
  const links = items
    .map(([id, label]) => {
      const href = id === "guides" ? `${base}guides.html` : `${base}index.html#features`;
      return `<a href="${href}"${label === active ? ' aria-current="page"' : ""}>${label}</a>`;
    })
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
      <a href="${base}guides.html">Guides</a>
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
    .join("\n    ");
  return `<nav class="doc-sidebar" aria-label="Guides">
  <div class="side-group">
    <p class="side-title">Guides</p>
    ${guides}
  </div>
  <div class="side-group">
    <p class="side-title">More</p>
    <a class="side-link" href="../guides.html">All guides</a>
    <a class="side-link" href="../index.html#downloads">Download Baseless</a>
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

function pageShell({ title, description, canonical, base, nav, body, footer, type = "article" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Baseless</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#3b55d9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1017" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${type}">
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
  if (outDir === resolve(SITE_SRC)) throw new Error("refusing to build the site into its own source directory");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "docs"), { recursive: true });

  const docs = readDocs();
  const items = docs.map((d, idx) => ({ ...d, num: d.slug === "reference" ? "" : String(idx + 1).padStart(2, "0") }));

  // ---- Standalone guide pages ----
  const all = items;
  items.forEach((d, idx) => {
    const prev = items[idx - 1];
    const next = items[idx + 1] || (idx === items.length - 1 ? { slug: "reference", title: "Advanced reference" } : null);
    const pager =
      `<nav class="doc-pager" aria-label="Previous and next guides">` +
      (prev ? `<a class="pager-link prev" href="${prev.slug}.html"><span>← Previous</span><strong>${esc(prev.title)}</strong></a>` : "<span></span>") +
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

  // Reference page: curated content; check duplicate heading ids.
  const ref = items.find((d) => d.slug === "reference");
  if (ref) {
    ref.html = ref.html.replace(/src="img\//g, 'src="../img/');
    const ids = [...ref.html.matchAll(/<h[1-4][^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    const dupes = ids.filter((x, i) => ids.indexOf(x) !== i);
    if (dupes.length) throw new Error(`duplicate heading ids on reference page: ${dupes.join(", ")}`);
    writeFileSync(
      join(outDir, "docs", "reference.html"),
      pageShell({
        title: "Advanced reference",
        description: ref.summary,
        canonical: `${SITE_URL}docs/reference.html`,
        base: "../",
        nav: mainNav("../", "Guides"),
        footer: siteFooter("../"),
        body: {
          sidebar: sidebarNav(all, "reference"),
          h1: "Advanced reference",
          summary: ref.summary,
          toc: tocNav(ref.toc),
          content: ref.html,
          pager: `<nav class="doc-pager" aria-label="Previous and next guides"><a class="pager-link prev" href="${items[items.length - 1].slug}.html"><span>← Previous</span><strong>${esc(items[items.length - 1].title)}</strong></a></nav>`,
        },
      }),
    );
  }

  // ---- Guides landing page ----
  const guideCards = items
    .filter((d) => d.slug !== "reference")
    .map((d) => `<a class="guide-card" href="docs/${d.slug}.html"><span class="guide-num">${d.num}</span><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p><span class="guide-more">Read the guide →</span></a>`)
    .join("\n");
  const refCard = ref
    ? `<a class="guide-card" href="docs/reference.html"><span class="guide-num">Reference</span><h3>Advanced reference</h3><p>${esc(ref.summary)}</p><span class="guide-more">Open the reference →</span></a>`
    : "";
  const guidesLanding = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Guides · Baseless</title>
<meta name="description" content="Friendly guides for Baseless: pages, databases, relations, rollups, formulas, Git sync, S3 storage, sharing and the AI assistant.">
<meta name="theme-color" content="#3b55d9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1017" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${SITE_URL}guides.html">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Baseless">
<meta property="og:title" content="Guides · Baseless">
<meta property="og:description" content="Learn Baseless at your own pace — from your first page to Git sync, S3 storage and formulas.">
<meta property="og:url" content="${SITE_URL}guides.html">
<meta name="twitter:card" content="summary">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="styles.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${mainNav("", "Guides")}
<main id="main" tabindex="-1">
  <div class="wrap lib-intro">
    <h1>Guides</h1>
    <p class="lede">Short, friendly guides written for everyday users — start with the basics, then dig into Git, S3 storage, relations, rollups and formulas when you need them.</p>
  </div>
  <div class="wrap lib-grid">
    <div class="guide-grid">
${guideCards}
${refCard}
    </div>
  </div>
</main>
${siteFooter("")}
<script src="web.js" type="module"></script>
</body>
</html>
`;
  writeFileSync(join(outDir, "guides.html"), guidesLanding);

  // ---- One-pager, assets, sitemap ----
  const indexSrc = readFileSync(join(SITE_SRC, "index.html"), "utf8");
  writeFileSync(join(outDir, "index.html"), indexSrc);
  writeFileSync(join(outDir, "styles.css"), readFileSync(join(SITE_SRC, "styles.css"), "utf8"));
  writeFileSync(join(outDir, "web.js"), readFileSync(join(SITE_SRC, "web.js"), "utf8"));
  copyFileSync(join(root, "electron/assets/icon.svg"), join(outDir, "icon.svg"));
  if (existsSync(join(SITE_SRC, "img"))) cpSync(join(SITE_SRC, "img"), join(outDir, "img"), { recursive: true });
  if (process.env.BASELESS_SITE_CNAME) writeFileSync(join(outDir, "CNAME"), process.env.BASELESS_SITE_CNAME + "\n");
  writeFileSync(join(outDir, ".nojekyll"), "");
  writeFileSync(join(outDir, "404.html"), readFileSync(join(outDir, "index.html"), "utf8"));

  // Sitemap: landing page + guides landing + every guide + reference.
  const urls = [SITE_URL, `${SITE_URL}guides.html`, ...all.map((d) => `${SITE_URL}docs/${d.slug}.html`)];
  writeFileSync(
    join(outDir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}\n</urlset>\n`,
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

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(0));
  const outArg = process.argv.indexOf("--out");
  const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : SITE_OUT;
  const noFetch = process.argv.includes("--no-fetch");
  const dir = await buildSite(out, { fetchRelease: !noFetch });
  console.log(`Built site → ${dir}`);
}
