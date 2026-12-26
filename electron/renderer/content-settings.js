// Workspace-level content settings (`workspace.json` `content`). Pure
// normalisation and file-format classification shared by the renderer; the
// Rust core enforces the same policy for icons, covers and stored assets.

/** Allowed file-format categories, in display order. */
export const FILE_FORMATS = ["images", "audio", "video", "documents", "other"];

/** Human-readable labels for the workspace settings UI. */
export const FILE_FORMAT_LABELS = {
  images: "Images",
  audio: "Audio",
  video: "Video",
  documents: "Documents",
  other: "Other files",
};

/** Defaults: every content option and file format is allowed (local workspaces). */
export const DEFAULT_CONTENT_SETTINGS = Object.freeze({
  allow_emojis: true,
  allow_images: true,
  allow_cover_images: true,
  allow_icon_images: true,
  allow_icon_colors: true,
  allowed_file_formats: Object.freeze([...FILE_FORMATS]),
});

const EXTENSION_FORMATS = {
  images: [
    "png", "jpg", "jpeg", "jfif", "gif", "webp", "bmp", "svg", "avif", "ico",
    "tif", "tiff", "heic", "heif",
  ],
  audio: [
    "mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus", "weba", "wma", "mid",
    "midi", "aiff", "aif",
  ],
  video: [
    "mp4", "m4v", "mov", "webm", "mkv", "avi", "wmv", "flv", "mpeg", "mpg",
    "3gp", "ogv",
  ],
  documents: [
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
    "txt", "md", "markdown", "rtf", "csv", "tsv", "epub", "json", "xml", "yaml",
    "yml", "html", "htm",
  ],
};

const EXT_TO_FORMAT = new Map();
for (const format of ["images", "audio", "video", "documents"]) {
  for (const ext of EXTENSION_FORMATS[format]) EXT_TO_FORMAT.set(ext, format);
}

/** Normalise a raw `workspace.json` `content` object to the canonical shape. */
export function normalizeContentSettings(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const bool = (key) => (typeof src[key] === "boolean" ? src[key] : DEFAULT_CONTENT_SETTINGS[key]);
  let formats;
  if (Array.isArray(src.allowed_file_formats)) {
    const wanted = new Set(src.allowed_file_formats.filter((f) => typeof f === "string"));
    formats = FILE_FORMATS.filter((f) => wanted.has(f));
  } else {
    formats = [...FILE_FORMATS];
  }
  return {
    allow_emojis: bool("allow_emojis"),
    allow_images: bool("allow_images"),
    allow_cover_images: bool("allow_cover_images"),
    allow_icon_images: bool("allow_icon_images"),
    allow_icon_colors: bool("allow_icon_colors"),
    allowed_file_formats: formats,
  };
}

/** Classify a filename (or bare category) into one of FILE_FORMATS. */
export function fileFormatForName(name) {
  const s = String(name ?? "").trim();
  if (FILE_FORMATS.includes(s)) return s;
  const base = s.split(/[\\/]/).pop() || "";
  const m = /\.([A-Za-z0-9]+)$/.exec(base);
  if (!m) return "other";
  return EXT_TO_FORMAT.get(m[1].toLowerCase()) || "other";
}

/** True when the given filename/category may be stored under `settings`. */
export function canStoreFile(settings, nameOrFormat) {
  const normalized = normalizeContentSettings(settings);
  return normalized.allowed_file_formats.includes(fileFormatForName(nameOrFormat));
}
