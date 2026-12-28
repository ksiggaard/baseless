// Pure helpers for local video blocks (upload or webcam recording). Shared by
// the renderer and node:test.

export const VIDEO_RECORDING_BITS_PER_SECOND = 2500000;
export const VIDEO_RECORDING_AUDIO_BITS_PER_SECOND = 128000;

const VIDEO_LINE_RE = /^\[video\]\((assets\/[^)\s]+)\)$/;

/** Parse the standalone markdown line stored for a video block. */
export function parseVideoLine(text) {
  const m = VIDEO_LINE_RE.exec(String(text ?? "").trim());
  return m ? { path: m[1] } : null;
}

/** Format a workspace asset path as the video block markdown line. */
export function formatVideoLine(path) {
  const p = String(path ?? "").trim();
  if (!/^assets\/[^)\s]+$/.test(p)) throw new Error("video path must be an assets/... path");
  return `[video](${p})`;
}

const VIDEO_RECORDING_FORMATS = [
  { mime: "video/webm;codecs=vp9,opus", extension: "webm" },
  { mime: "video/webm;codecs=vp8,opus", extension: "webm" },
  { mime: "video/webm", extension: "webm" },
  { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
  { mime: "video/mp4", extension: "mp4" },
];

/** Pick the best supported video recording format (WebM preferred). */
export function chooseVideoRecordingFormat(isSupported = () => false) {
  for (const fmt of VIDEO_RECORDING_FORMATS) {
    try {
      if (isSupported(fmt.mime)) return fmt;
    } catch { /* ignore probe errors */ }
  }
  return { mime: "", extension: "webm" };
}

/** Extract the base64 payload from a data URL. MIME parameters such as
 *  `codecs=vp9,opus` contain commas, so split on the `;base64,` marker rather
 *  than the first comma. Plain base64 strings pass through unchanged. */
export function base64PayloadFromDataUrl(dataUrl) {
  const s = String(dataUrl ?? "");
  const marker = ";base64,";
  const markerAt = s.lastIndexOf(marker);
  if (markerAt >= 0) return s.slice(markerAt + marker.length);
  const commaAt = s.indexOf(",");
  return commaAt >= 0 ? s.slice(commaAt + 1) : s;
}

export function videoRecordingFilename(format, now = Date.now()) {
  const ext = format && format.extension ? format.extension : "webm";
  return `recording-${now}.${ext}`;
}
