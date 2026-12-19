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
