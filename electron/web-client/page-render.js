// Rich page rendering for the LAN web client and workspace share sidebar.
// Pure DOM-building helpers that reuse the renderer's shared block models so
// shared pages render the same content (headings, lists, todos, quotes, code,
// tables, images, audio, video, links/YouTube embeds, page links, inline
// databases, drawings, spoilers, columns, buttons, math text).

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const IMAGE_RE = /^!\[([^\]]*)\]\((assets\/[^)\s]+)\)(?:\{([^}]*)\})?$/;
const VIDEO_RE = /^\[video\]\((assets\/[^)\s]+)\)$/;
const AUDIO_RE = /^\[audio\]\((assets\/[^)\s]+)\)$/;
const LINK_RE = /^\[link:(card|url|title|embed)\]\s+(\S+)\s+(\{[\s\S]*\})$/;
const PAGE_REF_RE = /^\[\[([A-Za-z0-9_-]+)\]\]$/;

function mediaUrl(path) { return `/api/media?path=${encodeURIComponent(path)}`; }

/** Inline Markdown → safe HTML. Supports code, links, bold/italic/strike/highlight. */
export function renderInlineHtml(text) {
  const placeholders = [];
  const put = (html) => { const t = `\u0000${placeholders.length}\u0000`; placeholders.push(html); return t; };
  let s = String(text ?? "");
  s = s.replace(/(`+)([\s\S]*?)\1/g, (_, _t, code) => put(`<code>${escapeHtml(String(code).trim())}</code>`));
  s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)]*\))+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
    const raw = String(url || "").trim();
    if (!/^(https?:|mailto:)/i.test(raw)) return put(escapeHtml(label));
    return put(`<a href="${escapeHtml(raw)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
  });
  s = escapeHtml(s);
  s = s.replace(/~~([\s\S]+?)~~/g, (_m, inner) => put(`<del>${inner}</del>`));
  s = s.replace(/\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__/g, (_m, a, b, c) => put(a != null ? `<strong><em>${a}</em></strong>` : b != null ? `<strong>${b}</strong>` : `<strong>${c}</strong>`));
  s = s.replace(/(^|[^*])\*(?!\s)([\s\S]+?)(?<!\s)\*(?!\*)/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
  s = s.replace(/(^|[^_\w])_(?!\s)([\s\S]+?)(?<!\s)_(?![\w])/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)] ?? "");
  return s;
}

function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function rich(tag, cls, text) {
  const node = el(tag, cls);
  node.innerHTML = renderInlineHtml(text || "");
  return node;
}

function clickablePageRef(node, id, ctx) {
  if (!ctx || !ctx.onOpenPage) return node;
  node.classList.add("page-ref-link");
  node.setAttribute("role", "link");
  node.tabIndex = 0;
  const go = (e) => { e.preventDefault(); ctx.onOpenPage(id); };
  node.addEventListener("click", go);
  node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
  return node;
}

function renderImageBlock(b, ctx) {
  const m = IMAGE_RE.exec(String(b.text || "").trim());
  if (!m) return null;
  const [, alt, path, attrs] = m;
  let width = null;
  if (attrs) { const w = /width=(\d+)/.exec(attrs); if (w) width = Number(w[1]); }
  const img = el("img", "bd-img");
  img.src = mediaUrl(path);
  img.alt = alt || "";
  img.loading = "lazy";
  if (width) img.style.maxWidth = `${Math.min(width, 900)}px`;
  const fig = el("figure", "bd-image", img);
  if (b.caption) fig.append(el("figcaption", null, b.caption));
  return fig;
}

function parseLinkBlock(text) {
  const m = LINK_RE.exec(String(text ?? "").trim());
  if (!m) return null;
  let meta = {};
  try { meta = JSON.parse(m[3]) || {}; } catch { return null; }
  return { style: m[1], url: m[2], meta };
}

function youtubeId(url) {
  const m = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/.exec(url || "");
  return m ? m[1] : "";
}

function renderLinkBlock(b) {
  const info = parseLinkBlock(b.text || "");
  if (!info) return null;
  const meta = info.meta || {};
  const yt = meta.videoId || youtubeId(info.url);
  if (yt && (info.style === "embed" || /youtu/.test(info.url))) {
    const params = new URLSearchParams({ rel: "0" });
    const range = youtubeRange(info.url);
    if (meta.start) params.set("start", String(meta.start));
    if (meta.end) params.set("end", String(meta.end));
    if (!meta.start && range.start != null) params.set("start", String(range.start));
    if (!meta.end && range.end != null) params.set("end", String(range.end));
    const frame = el("iframe", "bd-embed-frame");
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}?${params.toString()}`;
    frame.title = meta.title || "YouTube video";
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
    frame.allowFullscreen = true;
    frame.loading = "lazy";
    return el("div", "bd-embed", frame);
  }
  const card = el("a", "bd-link-card", meta.title || info.url, el("div", "bd-link-url", info.url));
  card.href = info.url;
  card.target = "_blank";
  card.rel = "noopener noreferrer";
  if (meta.description) card.append(el("div", "bd-link-desc", meta.description));
  return card;
}

function youtubeRange(url) {
  const out = { start: null, end: null };
  try {
    const u = new URL(url);
    const t = u.searchParams.get("t") || u.searchParams.get("start");
    const end = u.searchParams.get("end");
    if (t != null && /^\d+$/.test(t)) out.start = Number(t);
    if (end != null && /^\d+$/.test(end)) out.end = Number(end);
  } catch { /* ignore */ }
  return out;
}

function renderPagelinkBlock(b, ctx) {
  const m = PAGE_REF_RE.exec(String(b.text || "").trim());
  if (!m) return null;
  const id = m[1];
  const target = ctx && ctx.findElement ? ctx.findElement(id) : null;
  const title = target?.title || id;
  if (!ctx || !ctx.onOpenPage) return el("span", "bd-pagelink", title);
  const card = el("button", "bd-pagelink", title, el("span", "bd-pagelink-kind", target?.kind === "database" ? "Database" : "Page"));
  card.type = "button";
  card.addEventListener("click", () => ctx.onOpenPage(id, target?.kind));
  return card;
}

function renderButtonBlock(b) {
  let cfg = null;
  try { cfg = JSON.parse(String(b.text || "")); } catch { cfg = null; }
  const label = cfg && typeof cfg.label === "string" ? cfg.label : "Button";
  const btn = el("button", "bd-button", label);
  btn.type = "button";
  btn.disabled = true;
  btn.title = "Buttons are not interactive in shared views";
  return btn;
}

function renderDrawingBlock(b) {
  const parsed = parseDrawing(b.text || "");
  if (!parsed) return el("div", "bd-drawing bd-missing", "Drawing");
  const svg = drawingSvg(parsed);
  const wrap = el("div", "bd-drawing");
  wrap.innerHTML = svg || "";
  if (!wrap.firstChild) wrap.textContent = "Drawing";
  return wrap;
}

// Minimal drawing renderer: draws rects/ellipses/text/arrows/lines from the
// compact scene JSON so drawings look like the app without pulling in the
// editor bundle.
function parseDrawing(text) {
  const src = String(text || "").trim();
  if (!src) return null;
  try { return JSON.parse(src); } catch { return null; }
}

function drawingSvg(scene) {
  const els = Array.isArray(scene?.elements) ? scene.elements : [];
  const view = scene?.crop || { x: 0, y: 0, w: 400, h: 240 };
  const parts = [];
  const esc = escapeHtml;
  for (const e of els) {
    const o = Math.round((Number(e.opacity ?? 1) || 1) * 100) / 100;
    const stroke = e.stroke || "currentColor";
    const fill = e.fill && e.fill !== "transparent" ? e.fill : "none";
    const sw = Number(e.width ?? e.strokeWidth ?? 2) || 2;
    const tf = `translate(${Number(e.x) || 0} ${Number(e.y) || 0}) rotate(${Number(e.rotation) || 0})`;
    if (e.type === "rect") {
      const w = Number(e.width ?? e.w) || 0;
      const h = Number(e.height ?? e.h) || 0;
      const rx = e.rounded ? Math.min(8, w / 4, h / 4) : 0;
      parts.push(`<g opacity="${o}" transform="${tf}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${rx}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}"/>`);
      if (e.text) parts.push(`<text x="0" y="0" text-anchor="middle" dominant-baseline="middle" fill="${esc(e.textColor || stroke)}" font-size="${Number(e.fontSize) || 16}">${esc(e.text)}</text>`);
      parts.push("</g>");
    } else if (e.type === "ellipse") {
      const rx = Number(e.rx ?? e.width / 2) || 0; const ry = Number(e.ry ?? e.height / 2) || 0;
      parts.push(`<g opacity="${o}" transform="${tf}"><ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${sw}"/>`);
      if (e.text) parts.push(`<text x="0" y="0" text-anchor="middle" dominant-baseline="middle" fill="${esc(e.textColor || stroke)}" font-size="${Number(e.fontSize) || 16}">${esc(e.text)}</text>`);
      parts.push("</g>");
    } else if (e.type === "text") {
      parts.push(`<text opacity="${o}" transform="${tf}" x="0" y="0" fill="${esc(stroke)}" font-size="${Number(e.fontSize) || 18}">${esc(e.text || "")}</text>`);
    } else if (e.type === "line" || e.type === "arrow") {
      const pts = Array.isArray(e.points) ? e.points : (e.x1 != null ? [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }] : []);
      if (pts.length >= 2) {
        const d = pts.map((p) => `${Number(p.x) || 0},${Number(p.y) || 0}`).join(" ");
        parts.push(`<polyline points="${d}" fill="none" stroke="${esc(stroke)}" stroke-width="${sw}" opacity="${o}"/>`);
      }
    }
  }
  return `<svg viewBox="${Number(view.x) || 0} ${Number(view.y) || 0} ${Number(view.w) || 400} ${Number(view.h) || 240}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drawing">${parts.join("")}</svg>`;
}

function renderTableBlock(b) {
  let raw = null;
  try { raw = JSON.parse(String(b.text || "")); } catch { raw = null; }
  if (!raw || !Array.isArray(raw.columns) || !Array.isArray(raw.rows)) return el("div", "bd-missing", "Table");
  const cells = raw.cells || {};
  const table = el("table", "bd-table");
  const thead = el("thead");
  const hr = el("tr");
  for (const c of raw.columns) hr.append(el("th", null, c.label || c.key || c.key));
  thead.append(hr);
  table.append(thead);
  const tbody = el("tbody");
  for (const r of raw.rows) {
    const tr = el("tr");
    for (const c of raw.columns) {
      const v = cells[`${r.id}|${c.key}`] ?? "";
      const td = el("td");
      td.innerHTML = renderInlineHtml(v);
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  return table;
}

function renderInlineDbBlock(b, ctx) {
  const wrap = el("div", "bd-inlinedb");
  const key = `inline:${ctx.pageId}:${(String(b.text || "").match(/"(?:id|table_id)"\s*:\s*"([^"]+)"/) || [])[1] || ""}`;
  const data = ctx.inlineTables && ctx.inlineTables.get(key);
  if (!data) {
    const cfg = parseInline(b.text || "");
    const tableId = cfg?.table_id || "";
    if (ctx.loadInlineTable && tableId) ctx.loadInlineTable(key, cfg);
    wrap.append(el("div", "bd-missing", "Loading database…"));
    return wrap;
  }
  const cols = (data.column_defs || []).slice(0, 8);
  const table = el("table", "bd-table");
  const head = el("tr");
  for (const c of cols) head.append(el("th", null, c.label || c.key));
  table.append(el("thead", null, head));
  const tbody = el("tbody");
  for (const row of (data.rows || []).slice(0, 200)) {
    const tr = el("tr");
    for (const c of cols) {
      const label = c.label || c.key;
      const v = row[label];
      tr.append(el("td", null, Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v)));
    }
    tbody.append(tr);
  }
  table.append(tbody);
  wrap.append(table);
  return wrap;
}

function parseInline(text) {
  try { return JSON.parse(String(text || "")); } catch { return null; }
}

function renderToolbar(ctx) {
  const bar = el("div", "bd-toolbar");
  if (ctx.canEdit) {
    const save = el("button", "bd-save", "Save");
    save.type = "button";
    save.addEventListener("click", () => ctx.onSave && ctx.onSave());
    bar.append(save);
    bar.append(el("span", "bd-toolbar-hint", "Editing is enabled"));
  }
  return bar;
}

/** Render the blocks of a page into `host`, read-only rich view. */
export function renderPageContent(host, page, ctx = {}) {
  host.replaceChildren();
  const title = el("h2", "page-title", page.title || "Untitled");
  host.append(title);
  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  if (!blocks.length) {
    host.append(el("div", "page-body", page.body || ""));
    return;
  }
  renderBlocks(host, blocks, ctx, page);
  wirePageRefs(host, ctx);
}

/** Render a block list into `host` (recursive columns reuse this). */
function renderBlocks(host, blocks, ctx, page) {
  // Leading <h1> in page body already shown as title in app; skip duplicate
  // heading if it equals the title.
  let start = 0;
  if (blocks[0] && /^h[1-4]$/.test(blocks[0].type) && blocks[0].text && blocks[0].text.trim() === String(page.title || "").trim()) start = 1;
  const body = el("div", "page-blocks");
  let i = start;
  const listStack = [];

  const flushLists = () => { while (listStack.length) listStack.pop(); };

  const ensureList = (type, depth = 0) => {
    const tag = type === "numbered" ? "ol" : "ul";
    const cls = type === "todo" ? "bd-list bd-todos" : "bd-list";
    while (listStack.length && listStack[listStack.length - 1].depth > depth) listStack.pop();
    let top = listStack[listStack.length - 1];
    if (!top || top.depth < depth || top.tag !== tag) {
      const list = el(tag, cls);
      if (top) top.list.append(el("li", null, list));
      else body.append(list);
      top = { tag, depth, list };
      listStack.push(top);
    }
    return top;
  };

  while (i < blocks.length) {
    const b = blocks[i];
    if (!b || !b.type) { i++; continue; }
    if (b.columns >= 2 && b.column_group) {
      // column group
      flushLists();
      const group = [];
      let j = i;
      while (j < blocks.length && blocks[j].columns >= 2 && blocks[j].column_group === b.column_group) { group.push(blocks[j]); j++; }
      const n = Math.max(2, b.columns);
      const grid = el("div", "bd-columns");
      grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
      for (let c = 0; c < n; c++) {
        const cell = el("div", "bd-column");
        const colBlocks = group.filter((g) => (g.column || 0) === c);
        const sub = el("div", "page-blocks");
        cell.append(sub);
        renderBlocksInto(sub, colBlocks, ctx, page);
        grid.append(cell);
      }
      body.append(grid);
      i = j;
      continue;
    }
    if (b.type === "divider") { flushLists(); body.append(el("hr", "bd-hr")); i++; continue; }
    if (b.type === "step") { i++; continue; }
    if (/^h[1-4]$/.test(b.type)) { flushLists(); body.append(rich(b.type, `bd-h${b.type.slice(1)}`, b.text || "")); i++; continue; }
    if (b.type === "paragraph") {
      flushLists();
      const p = el("p", "bd-p");
      const text = String(b.text || "");
      // inline [[id]] page refs inside paragraphs
      p.innerHTML = renderPageRefsInline(text, ctx);
      body.append(p); i++; continue;
    }
    if (b.type === "quote") { flushLists(); body.append(rich("blockquote", "bd-quote", b.text || "")); i++; continue; }
    if (b.type === "spoiler") { flushLists(); const sp = el("details", "bd-spoiler", el("summary", null, "Spoiler"), el("div", "bd-spoiler-body")); sp.querySelector(".bd-spoiler-body").innerHTML = renderInlineHtml(b.text || ""); body.append(sp); i++; continue; }
    if (b.type === "bullet" || b.type === "numbered" || b.type === "todo") {
      const list = ensureList(b.type, Number(b.depth) || 0);
      const li = el("li", b.type === "todo" ? "bd-todo" : null);
      if (b.type === "todo") li.append(el("span", "bd-check", b.checked ? "☑" : "☐"));
      li.append(rich("span", null, b.text || ""));
      list.list.append(li); i++; continue;
    }
    flushLists();
    if (b.type === "code") {
      const lang = String(b.lang || "").trim().toLowerCase();
      if (lang === "quiz" || lang === "slide" || lang === "inline-database") { i++; continue; }
      if (lang === "table") { body.append(renderTableBlock(b)); i++; continue; }
      if (lang === "button") { body.append(renderButtonBlock(b)); i++; continue; }
      const pre = el("pre", "bd-code");
      const code = el("code");
      code.textContent = b.text || "";
      pre.append(code);
      if (b.lang) pre.dataset.lang = b.lang;
      body.append(pre); i++; continue;
    }
    if (b.type === "table") { body.append(renderTableBlock(b)); i++; continue; }
    if (b.type === "image") {
      const img = renderImageBlock(b, ctx);
      if (img) body.append(img);
      i++; continue;
    }
    if (b.type === "video") {
      const m = VIDEO_RE.exec(String(b.text || "").trim());
      if (m) { const v = el("video", "bd-video"); v.src = mediaUrl(m[1]); v.controls = true; v.preload = "metadata"; body.append(v); }
      i++; continue;
    }
    if (b.type === "audio") {
      const m = AUDIO_RE.exec(String(b.text || "").trim());
      if (m) { const a = el("audio", "bd-audio"); a.src = mediaUrl(m[1]); a.controls = true; a.preload = "metadata"; body.append(a); }
      i++; continue;
    }
    if (b.type === "link") { const l = renderLinkBlock(b); if (l) body.append(l); i++; continue; }
    if (b.type === "pagelink") { const l = renderPagelinkBlock(b, ctx); if (l) body.append(el("div", "bd-pagelink-row", l)); i++; continue; }
    if (b.type === "drawing") { body.append(renderDrawingBlock(b)); i++; continue; }
    if (b.type === "inlinedb") { body.append(renderInlineDbBlock(b, ctx)); i++; continue; }
    if (b.type === "math" || b.type === "graph") { body.append(el("pre", "bd-code bd-math", b.text || "")); i++; continue; }
    // Fallback: paragraph
    body.append(el("p", "bd-p", b.text || ""));
    i++;
  }
  host.append(body);
}

function renderBlocksInto(host, blocks, ctx, page) {
  renderBlocks(host, blocks, ctx, page);
}

function renderPageRefsInline(text, ctx) {
  // Markdown links, then [[id]] references.
  let html = renderInlineHtml(text);
  html = html.replace(/\[\[([A-Za-z0-9_-]+)\]\]/g, (_m, id) => {
    const target = ctx && ctx.findElement ? ctx.findElement(id) : null;
    const title = escapeHtml(target?.title || id);
    return ctx && ctx.onOpenPage
      ? `<a href="#" class="page-ref-inline" data-page-id="${escapeHtml(id)}">${title}</a>`
      : `<span class="page-ref-inline">${title}</span>`;
  });
  return html;
}

/** Wire inline page-ref anchors inside `host` to ctx.onOpenPage. */
export function wirePageRefs(host, ctx) {
  if (!ctx || !ctx.onOpenPage) return;
  for (const a of host.querySelectorAll(".page-ref-inline[data-page-id]")) {
    a.addEventListener("click", (e) => { e.preventDefault(); ctx.onOpenPage(a.getAttribute("data-page-id")); });
  }
}
