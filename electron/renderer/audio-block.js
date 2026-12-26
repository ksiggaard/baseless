// Pure helpers for audio blocks, timer formatting, recording format choice and
// waveform sampling. Shared by the renderer and node:test.

export const AUDIO_RECORDING_BITS_PER_SECOND = 128000;

const AUDIO_LINE_RE = /^\[audio\]\((assets\/[^)\s]+)\)$/;

/** Parse the standalone markdown line stored for an audio block. */
export function parseAudioLine(text) {
  const m = AUDIO_LINE_RE.exec(String(text ?? "").trim());
  return m ? { path: m[1] } : null;
}

/** Format a workspace asset path as the audio block markdown line. */
export function formatAudioLine(path) {
  const p = String(path ?? "").trim();
  if (!/^assets\/[^)\s]+$/.test(p)) throw new Error("audio path must be an assets/... path");
  return `[audio](${p})`;
}

/** Timer label: m:ss, or h:mm:ss for recordings over an hour. */
export function formatAudioTime(seconds) {
  let s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) s = 0;
  s = Math.floor(s + 1e-6);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

const RECORDING_FORMATS = [
  { mime: "audio/webm;codecs=opus", extension: "weba" },
  { mime: "audio/ogg;codecs=opus", extension: "ogg" },
  { mime: "audio/webm", extension: "weba" },
  { mime: "audio/mp4;codecs=mp4a.40.2", extension: "m4a" },
  { mime: "audio/mp4", extension: "m4a" },
  { mime: "audio/mpeg", extension: "mp3" },
];

/** Pick the best supported compact recording format (Opus preferred). */
export function chooseAudioRecordingFormat(isSupported = () => false) {
  for (const fmt of RECORDING_FORMATS) {
    try {
      if (isSupported(fmt.mime)) return fmt;
    } catch { /* ignore probe errors */ }
  }
  return { mime: "", extension: "weba" };
}

export function audioRecordingFilename(format, now = Date.now()) {
  const ext = format && format.extension ? format.extension : "weba";
  return `recording-${now}.${ext}`;
}

/** Map analyser frequency bins (0..255) into instantaneous spectrum bar
 *  heights 0..1, low frequencies on the left. Low/mid bins get more bars so
 *  voice and music detail is visible. */
export function audioSpectrumBars(freqData, bars = 28) {
  const count = Math.max(1, Math.trunc(Number(bars) || 28));
  const out = new Array(count).fill(0);
  const arr = freqData && typeof freqData.length === "number" ? freqData : [];
  const n = arr.length;
  if (!n) return out;
  for (let b = 0; b < count; b++) {
    const t0 = b / count;
    const t1 = (b + 1) / count;
    const start = Math.floor(t0 * t0 * (n - 1));
    const end = Math.max(start + 1, Math.ceil(t1 * t1 * (n - 1)));
    let sum = 0, max = 0, samples = 0;
    for (let i = start; i < end && i < n; i++) {
      const v = Math.max(0, Math.min(255, Number(arr[i]) || 0)) / 255;
      sum += v;
      if (v > max) max = v;
      samples++;
    }
    out[b] = samples ? Math.max(0, Math.min(1, (sum / samples) * 0.55 + max * 0.45)) : 0;
  }
  return out;
}

/** Fast attack for rising bars, smooth exponential falloff for falling bars. */
export function audioSpectrumSmooth(previous, target, decay = 0.8) {
  const p = Math.max(0, Math.min(1, Number.isFinite(Number(previous)) ? Number(previous) : 0));
  const t = Math.max(0, Math.min(1, Number.isFinite(Number(target)) ? Number(target) : 0));
  const d = Math.max(0, Math.min(1, Number.isFinite(Number(decay)) ? Number(decay) : 0.8));
  return t >= p ? t : Math.max(t, p * d);
}

/** Downsample centred time-domain bytes (0..255, silence=128) into bar heights 0..1. */
export function audioWaveformBars(values, bars = 48) {
  const count = Math.max(1, Math.trunc(Number(bars) || 48));
  const out = new Array(count).fill(0);
  const arr = values && typeof values.length === "number" ? values : [];
  if (!arr.length) return out;
  const n = arr.length;
  for (let b = 0; b < count; b++) {
    const start = Math.floor((b * n) / count);
    const end = Math.max(start + 1, Math.floor(((b + 1) * n) / count));
    let sum = 0;
    let samples = 0;
    for (let i = start; i < end && i < n; i++) {
      const v = Number(arr[i]);
      const dev = Math.abs((Number.isFinite(v) ? v : 128) - 128) / 128;
      sum += dev;
      samples++;
    }
    out[b] = samples ? Math.max(0, Math.min(1, sum / samples)) : 0;
  }
  return out;
}
