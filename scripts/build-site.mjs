#!/usr/bin/env node
// Build the static marketing site in `web/` into `web/dist/` for GitHub Pages.
//
// - The one-pager (`web/index.html`) is copied as-is.
// - `web/guides/*.md` are small end-user guides rendered to HTML pages under
//   `docs/` and embedded into the one-pager's documentation section.
// - The protocol command reference table is generated from the bundled guide
//   (`docs/guide/docs/07-commands.md`) so it never drifts from the app.
// - `downloads.json` is a build-time snapshot of the latest GitHub Release
//   (fetched in CI; empty when offline) used as the first paint before the
//   browser refreshes it live from the GitHub Releases API.
//
// Usage: node scripts/build-site.mjs [--out web/dist] [--no-fetch]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
export const SITE_SRC = join(root, "web");
export const SITE_OUT = join(SITE_SRC, "dist");
export const REPO = "ksiggaard/baseless";
const GUIDE_COMMANDS = join(root, "docs/guide/docs/07-commands.md");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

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
  return `<table class="commands"><thead><tr><th>Command</th><th>What it does</th></tr></thead><tbody>\n${rows}\n</tbody></table>`;
}

/** Minimal Markdown → HTML for the site guides (headings, lists, code, tables, links). */
export function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const inline = (s) =>
    esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => `<a href="${href.startsWith("docs/") ? href : esc(href)}">${t}</a>`);

  const isTableRow = (l) => /^\s*\|/.test(l) && l.includes("|");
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
      const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i++;
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") +
          `</tbody></table></div>`,
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const re = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*]\s+(.*)$/;
      const items = [];
      while (i < lines.length && re.test(lines[i])) items.push(inline(re.exec(lines[i++])[1]));
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((t) => `<li>${t}</li>`).join("")}</${tag}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${inline(quote.join(" "))}</blockquote>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*[-*]\s|\s*\d+\.\s|\s*\|)/.test(lines[i])) para.push(lines[i++]);
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    if (!para.length) out.push(`<p>${inline(lines[i++])}</p>`); // never stall on an unrecognised line
  }
  return out.join("\n");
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

function pageShell(title, body, active) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Baseless</title>
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../styles.css">
</head>
<body class="doc-page">
<header class="doc-top"><a href="../index.html#docs" class="brand small"><img src="../icon.svg" alt="" width="28" height="28"> Baseless</a><nav>${active}</nav></header>
<main class="doc-body">
${body}
</main>
<footer class="doc-foot"><a href="../index.html#docs">← All guides</a> · <a href="../index.html#downloads">Download Baseless</a> · <a href="https://github.com/ksiggaard/baseless">Source on GitHub</a></footer>
</body>
</html>
`;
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
      const slug = file.replace(/\.md$/, "");
      return { file, slug, title: meta.title || slug, order: Number(meta.order ?? 99), summary: meta.summary || "", body, html: renderMarkdown(body) };
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

async function fetchLatestRelease() {
  if (process.env.BASELESS_SITE_OFFLINE === "1") return null;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "baseless-site-builder" },
      signal: AbortSignal.timeout(5000),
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

/** Build the site into `outDir`. */
export async function buildSite(outDir = SITE_OUT, { fetchRelease = true } = {}) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "docs"), { recursive: true });

  const docs = readDocs();
  const guideCommands = existsSync(GUIDE_COMMANDS) ? readCommandsFromGuide() : "";

  // Documentation section embedded in the one-pager.
  const nav = docs
    .map((d, idx) => `<a href="#doc-${d.slug}" data-doc="${d.slug}"${idx === 0 ? ' class="active"' : ""}>${esc(d.title)}</a>`)
    .join("\n");
  const panels = docs
    .map(
      (d, idx) =>
        `<article class="doc-panel${idx === 0 ? " active" : ""}" id="doc-${d.slug}" data-doc="${d.slug}">\n<h3>${esc(d.title)}</h3>\n${d.html}\n${d.slug === "reference" ? guideCommands : ""}\n<p class="doc-more"><a href="docs/${d.slug}.html">Open ${esc(d.title)} as its own page →</a></p>\n</article>`,
    )
    .join("\n");
  const referenceSource = existsSync(GUIDE_COMMANDS) ? readFileSync(GUIDE_COMMANDS, "utf8") : "";
  const refBody =
    `<p class="lede">You do not need any of this to use Baseless — everything can be done with the mouse and keyboard. For the curious: where your data lives and the commands automation can call.</p>\n` +
    renderMarkdown(referenceSource.replace(/^---\n[\s\S]*?\n---\n?/, "")) +
    `<h2 id="commands">Commands</h2>\n<p>Every command the app can run through its local automation interface, generated from the built-in guide.</p>\n${guideCommands}`;
  const refPanel =
    `\n<article class="doc-panel" id="doc-reference" data-doc="reference">\n<h3>Advanced reference</h3>\n${refBody}\n<p class="doc-more"><a href="docs/reference.html">Open Advanced reference as its own page →</a></p>\n</article>`;
  const docsHtml = `<nav class="doc-nav" aria-label="Guides">${nav}<a class="doc-ref-link" href="docs/reference.html">Advanced reference (automation) →</a></nav>\n<div class="doc-panels">${panels}${refPanel}</div>`;

  for (const d of docs) {
    const others = docs.map((o) => `<a href="${o.slug}.html"${o.slug === d.slug ? ' aria-current="page"' : ""}>${esc(o.title)}</a>`).join("");
    writeFileSync(join(outDir, "docs", `${d.slug}.html`), pageShell(d.title, `<h1>${esc(d.title)}</h1>\n${d.summary ? `<p class="lede">${esc(d.summary)}</p>\n` : ""}${d.html}${d.slug === "reference" ? guideCommands : ""}`, others));
  }

  writeFileSync(
    join(outDir, "docs", "reference.html"),
    pageShell("Advanced reference", `<h1>Advanced reference</h1>\n${refBody}`, `<a href="getting-started.html">Guides</a>`),
  );

  const indexSrc = readFileSync(join(SITE_SRC, "index.html"), "utf8");
  const indexHtml = indexSrc.replace("<!-- DOCS_SECTION -->", docsHtml);
  writeFileSync(join(outDir, "index.html"), indexHtml);
  writeFileSync(join(outDir, "styles.css"), readFileSync(join(SITE_SRC, "styles.css"), "utf8"));
  writeFileSync(join(outDir, "web.js"), readFileSync(join(SITE_SRC, "web.js"), "utf8"));
  copyFileSync(join(root, "electron/assets/icon.svg"), join(outDir, "icon.svg"));
  if (process.env.BASELESS_SITE_CNAME) writeFileSync(join(outDir, "CNAME"), process.env.BASELESS_SITE_CNAME + "\n");
  writeFileSync(join(outDir, ".nojekyll"), "");
  writeFileSync(join(outDir, "404.html"), readFileSync(join(outDir, "index.html"), "utf8"));

  const release = fetchRelease ? await fetchLatestRelease() : null;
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
