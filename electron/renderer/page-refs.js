// Page-reference text helpers: a page link is a standalone `[[id]]` block line.
export function pageRefLine(pageId) {
  return `[[${pageId}]]`;
}

/** Append a page-reference block at the end of a markdown body. */
export function appendPageRef(body, pageId) {
  const ref = pageRefLine(pageId);
  const b = String(body ?? "");
  if (b.trim() === "") return `${ref}\n`;
  const trimmed = b.replace(/\n+$/, "");
  return `${trimmed}\n\n${ref}\n`;
}

// ---- baseless:// links -> page references --------------------------------
// A copied page/database link (`baseless://page/DOC-id`, `baseless://database/TBL-id`,
// produced by the sidebar "Copy link" action) converts into a `[[id]]` page
// reference when pasted/typed into a page. Markdown-link form
// `[label](baseless://page/DOC-id)` converts too.

const BASELESS_LINK_RE = /baseless:\/\/(?:page|database)\/([A-Za-z0-9_-]+)/g;
const BASELESS_MD_LINK_RE = /\[([^\]]*)\]\(baseless:\/\/(?:page|database)\/([A-Za-z0-9_-]+)\)/g;

/** True when the text is exactly one baseless page/database link. */
export function isSingleBaselessLink(text) {
  const t = String(text ?? "").trim();
  const m = /^baseless:\/\/(?:page|database)\/([A-Za-z0-9_-]+)$/.exec(t);
  return m ? m[1] : null;
}

/** Convert `baseless://page|database/<id>` links into `[[id]]` page refs. */
export function convertBaselessLinks(text) {
  let s = String(text ?? "");
  if (!s.includes("baseless://")) return s;
  // Markdown link first: `[label](baseless://page/ID)` -> `[[ID]]`.
  s = s.replace(BASELESS_MD_LINK_RE, (_m, _label, id) => `[[${id}]]`);
  s = s.replace(BASELESS_LINK_RE, (_m, id) => `[[${id}]]`);
  return s;
}
