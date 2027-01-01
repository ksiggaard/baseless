// Deterministic synthetic media for the generated dev-workspace. Pure JS (no
// external tools): PNG via zlib, WAV via PCM, and a tiny embedded WebM video.
// Every asset is content-addressed the same way core/src/create/pages.rs
// store_asset does: assets/<sha[0..2]>/<sha>.<ext>.
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

export function assetPath(bytes, ext) {
  const sha = createHash("sha256").update(bytes).digest("hex");
  return { rel: `assets/${sha.slice(0, 2)}/${sha}${ext ? "." + ext : ""}`, sha };
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

let crcTable;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Deterministic RGB PNG: a two-tone gradient with a diagonal accent band. */
export function makePng(width = 320, height = 180, seed = 0, palette = [[59, 90, 140], [240, 180, 90]]) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const tx = x / Math.max(1, width - 1);
      const ty = y / Math.max(1, height - 1);
      const t = Math.max(0, Math.min(1, 0.55 * tx + 0.45 * ty + 0.1 * Math.sin((x + y + seed * 37) / 23)));
      const band = ((x + y + seed * 17) % 64) < 6 ? 28 : 0;
      for (let c = 0; c < 3; c++) {
        raw[row + 1 + x * 3 + c] = Math.max(0, Math.min(255, Math.round(palette[0][c] + (palette[1][c] - palette[0][c]) * t) + band));
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Deterministic mono 16-bit PCM WAV: a short two-note chime. */
export function makeWav(seconds = 1, freq = 440, sampleRate = 8000) {
  const n = Math.round(seconds * sampleRate);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const f = t < seconds / 2 ? freq : freq * 1.5;
    const env = Math.max(0, 1 - Math.abs((t / seconds) * 2 - 1));
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * f * t) * 0.35 * env * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// Tiny 160x90 1s WebM (VP8 + Opus) video, generated once with ffmpeg and
// embedded so the workspace is reproducible without external tools.
export const TINY_WEBM_BASE64 = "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";

export function makeWebm() {
  return Buffer.from(TINY_WEBM_BASE64, "base64");
}
