// Pure helpers for the central Media library and media picker.

export const MEDIA_VIEW_MODES = [
  { id: "cards", label: "Cards" },
  { id: "list", label: "List" },
];

export function normalizeMediaViewMode(value) {
  return value === "list" ? "list" : "cards";
}

export const MEDIA_KIND_FILTERS = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
  { id: "audio", label: "Audio" },
  { id: "file", label: "Files" },
];

const CONTEXT_LABELS = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  content: "Content",
  property: "Property",
  cover: "Cover",
  icon: "Icon",
  database_cover: "Cover",
  database_icon: "Icon",
  workspace_icon: "Icon",
  slide_background: "Slide background",
  link_preview: "Link preview",
};

export function mediaContextLabel(context) {
  return CONTEXT_LABELS[String(context || "")] || "Content";
}

export function mediaKindLabel(kind) {
  return { image: "Image", video: "Video", audio: "Audio", file: "File" }[String(kind || "")] || "File";
}

/** Human display name: the recorded upload name when available, otherwise a
 *  shortened content-addressed filename so multiple files are distinguishable. */
export function mediaDisplayName(item) {
  const raw = String(item && typeof item === "object" ? (item.name || item.path || "") : (item || ""));
  const base = raw.split("/").pop() || raw;
  // Legacy attachments/<sha>_<safe-name> already carry the readable suffix.
  if (/^[0-9a-f]{16,}_/i.test(base)) return base.slice(base.indexOf("_") + 1);
  const m = /^([0-9a-f]{16,})(\.[A-Za-z0-9]+)?$/.exec(base);
  if (m) return `${m[1].slice(0, 8)}…${m[2] || ""}`;
  return base;
}

/** Filter media items by search text (name, path or reference titles), kind
 *  and orphan-only toggle. */
export function filterMediaItems(items, { query = "", kind = "all", filter = "all" } = {}) {
  const list = Array.isArray(items) ? items : [];
  const q = String(query ?? "").trim().toLowerCase();
  return list.filter((item) => {
    if (!item) return false;
    if (kind && kind !== "all" && item.kind !== kind) return false;
    if (filter === "orphans" && !item.orphan) return false;
    if (!q) return true;
    const hay = [
      item.name,
      item.path,
      item.kind,
      item.mime,
      mediaKindLabel(item.kind),
      mediaDisplayName(item),
      ...(Array.isArray(item.references) ? item.references.map((r) => `${r.title || ""} ${r.context || ""}`) : []),
    ].join(" ").toLowerCase();
    return hay.includes(q);
  });
}

export function summarizeMedia(items) {
  const list = Array.isArray(items) ? items : [];
  let totalBytes = 0;
  let orphanCount = 0;
  let orphanBytes = 0;
  let remoteCount = 0;
  for (const item of list) {
    const size = Number(item?.size) || 0;
    totalBytes += size;
    if (item?.orphan) { orphanCount += 1; orphanBytes += size; }
    if (item?.remote) remoteCount += 1;
  }
  return { total_count: list.length, total_bytes: totalBytes, orphan_count: orphanCount, orphan_bytes: orphanBytes, remote_count: remoteCount };
}
