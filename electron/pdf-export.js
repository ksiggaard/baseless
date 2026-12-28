// Pure helpers for exporting pages as PDF.
/** Turn a page title into a safe default `.pdf` filename. */
export function pdfFileName(title) {
  let base = String(title == null ? "" : title)
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!base) return "page.pdf";
  base = base.replace(/\.pdf$/i, "").trim();
  base = base.replace(/[. ]+$/g, "");
  if (!base) base = "page";
  if (base.length > 120) base = base.slice(0, 120).trim();
  return `${base || "page"}.pdf`;
}
