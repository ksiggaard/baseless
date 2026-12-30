import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseAudioLine,
  formatAudioLine,
  formatAudioTime,
  chooseAudioRecordingFormat,
  audioRecordingFilename,
  audioWaveformBars,
  audioSpectrumBars,
  audioSpectrumSmooth,
  AUDIO_RECORDING_BITS_PER_SECOND,
} from "../electron/renderer/audio-block.js";
import { parseMarkdownBlocks, looksLikeMarkdown } from "../electron/renderer/md-blocks.js";
import { navKind } from "../electron/renderer/block-nav.js";
import { fileFormatForName, canStoreFile, normalizeContentSettings } from "../electron/renderer/content-settings.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const mediaBlocks = readFileSync(new URL("../electron/renderer/features/audio-video-blocks.ts", import.meta.url), "utf8");
const renderer = app + mediaBlocks;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0059-audio-blocks.md", import.meta.url), "utf8");

test("audio block markdown line parses/formats and becomes an audio block", () => {
  const path = "assets/ab/abcdef123456.weba";
  assert.deepEqual(parseAudioLine(`[audio](${path})`), { path });
  assert.equal(parseAudioLine(`[audio](https://example.com/a.mp3)`), null);
  assert.equal(parseAudioLine(`[audio](assets/ab/with space.weba)`), null);
  assert.equal(parseAudioLine("just text"), null);
  assert.equal(formatAudioLine(path), `[audio](${path})`);
  assert.throws(() => formatAudioLine("https://example.com/a.mp3"));
  const blocks = parseMarkdownBlocks(`Before\n\n[audio](${path})\n\nAfter`);
  assert.deepEqual(blocks.map((b: any) => b.type), ["paragraph", "audio", "paragraph"]);
  assert.equal(blocks[1]!.text, `[audio](${path})`);
  assert.equal(looksLikeMarkdown(`[audio](${path})`), true);
  assert.equal(navKind("audio"), "select");
});

test("audio time formatting and recording format selection are deterministic", () => {
  assert.equal(formatAudioTime(0), "0:00");
  assert.equal(formatAudioTime(5.9), "0:05");
  assert.equal(formatAudioTime(65), "1:05");
  assert.equal(formatAudioTime(3600), "1:00:00");
  assert.equal(formatAudioTime(3725), "1:02:05");
  assert.equal(formatAudioTime(NaN), "0:00");
  assert.equal(formatAudioTime(-4), "0:00");

  const webm = chooseAudioRecordingFormat((mime: string) => mime.startsWith("audio/webm"));
  assert.deepEqual(webm, { mime: "audio/webm;codecs=opus", extension: "weba" });
  const ogg = chooseAudioRecordingFormat((mime: string) => mime.startsWith("audio/ogg"));
  assert.deepEqual(ogg, { mime: "audio/ogg;codecs=opus", extension: "ogg" });
  const mp4 = chooseAudioRecordingFormat((mime: string) => mime.startsWith("audio/mp4"));
  assert.deepEqual(mp4, { mime: "audio/mp4;codecs=mp4a.40.2", extension: "m4a" });
  const fallback = chooseAudioRecordingFormat(() => false);
  assert.equal(fallback.extension, "weba");
  assert.equal(audioRecordingFilename(webm, 1234), "recording-1234.weba");
  assert.equal(AUDIO_RECORDING_BITS_PER_SECOND, 128000);
});

test("recording waveform sampling produces bounded bars", () => {
  const silence = audioWaveformBars(new Array(64).fill(128), 32);
  assert.equal(silence.length, 32);
  assert.ok(silence.every((v: number) => v === 0));
  const loud = audioWaveformBars(Array.from({ length: 64 }, (_, i) => (i % 2 ? 255 : 0)), 16);
  assert.equal(loud.length, 16);
  assert.ok(loud.every((v: number) => v > 0.5 && v <= 1));
  assert.deepEqual(audioWaveformBars([], 8), new Array(8).fill(0));
});

test("audio spectrum analyser maps frequency bins into bars and smooths falloff", () => {
  const low = new Array(128).fill(0);
  low[0] = 255;
  low[1] = 200;
  const high = new Array(128).fill(0);
  high[120] = 255;
  high[118] = 220;
  const lowBars = audioSpectrumBars(low, 28);
  const highBars = audioSpectrumBars(high, 28);
  assert.equal(lowBars.length, 28);
  assert.equal(highBars.length, 28);
  assert.ok(lowBars[0]! > lowBars[27]!, "low frequencies are on the left");
  assert.ok(highBars[27]! > highBars[0]!, "high frequencies are on the right");
  assert.ok(lowBars.every((v: number) => v >= 0 && v <= 1));
  assert.deepEqual(audioSpectrumBars([], 28), new Array(28).fill(0));
  assert.equal(audioSpectrumBars(new Array(8).fill(255), 28).every((v: number) => v > 0.5), true);
  assert.equal(audioSpectrumSmooth(0.1, 0.8, 0.8), 0.8, "rising bars jump immediately");
  assert.ok(audioSpectrumSmooth(0.8, 0.1, 0.5) > 0.1 && audioSpectrumSmooth(0.8, 0.1, 0.5) < 0.8, "falling bars decay smoothly");
  assert.equal(audioSpectrumSmooth(0.2, 0.5, 0.8), 0.5);
});

test("audio players render a styled spectrum analyser behind the progress bar", () => {
  for (const token of [
    "audio-spectrum", "data-audio-spectrum", "audioSpectrumBars", "audioSpectrumSmooth",
    "ensureAudioAnalyserGraph", "createMediaElementSource", "createAnalyser", "getByteFrequencyData",
    "drawAudioSpectra", "startAudioSpectrum", "stopAudioSpectrum",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.doesNotMatch(renderer, /audio-spectrogram|audioSpectrogram/, "old spectrogram implementation is removed");
  assert.doesNotMatch(css, /audio-spectrogram/);
  const blockFn = mediaBlocks.slice(mediaBlocks.indexOf("function renderAudioBlock("), mediaBlocks.indexOf("\n  function activePageId", mediaBlocks.indexOf("function renderAudioBlock(")));
  assert.match(blockFn, /class: "audio-progress"/, "inline audio block wraps progress bar");
  assert.match(blockFn, /class: "audio-spectrum"/, "inline audio block puts analyser inside progress bar");
  const barFn = mediaBlocks.slice(mediaBlocks.indexOf("function renderAudioBar("), mediaBlocks.indexOf("\n  function syncAudioUi", mediaBlocks.indexOf("function renderAudioBar(")));
  assert.match(barFn, /class: "audio-progress"/, "bottom bar wraps progress bar");
  assert.match(barFn, /class: "audio-spectrum"/, "bottom bar puts analyser inside progress bar");
  assert.match(mediaBlocks, /ensureAudioAnalyserGraph\(\)/, "playback initializes the audio analyser graph");
  assert.match(mediaBlocks, /startAudioSpectrum\(\)/, "playback drives the spectrum animation loop");
  assert.match(css, /\.audio-progress\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.audio-progress\s*\{[^}]*height:/);
  assert.match(css, /\.audio-spectrum\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.audio-spectrum\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.audio-progress\s+\.audio-scrub\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.audio-progress\.playing/);
  assert.match(guide, /spectrum analyser/i);
  assert.match(guide, /behind the progress bar/i);
  assert.match(adr, /spectrum analyser/i);
  assert.match(adr, /behind the progress bar/i);
});

test("audio recordings use the audio file category and 128 kbps WebM Opus compression", () => {
  assert.equal(fileFormatForName("recording.weba"), "audio");
  assert.equal(canStoreFile(normalizeContentSettings({ allowed_file_formats: ["audio"] }), "recording.weba"), true);
  assert.equal(canStoreFile(normalizeContentSettings({ allowed_file_formats: ["images"] }), "recording.weba"), false);
  assert.match(mediaBlocks, /AUDIO_RECORDING_BITS_PER_SECOND/);
  assert.match(mediaBlocks, /audioBitsPerSecond:\s*AUDIO_RECORDING_BITS_PER_SECOND/);
});

test("audio blocks determine recorded WebM duration before playback starts", () => {
  const start = mediaBlocks.indexOf("function ensureAudioDuration(");
  const end = mediaBlocks.indexOf("\n  function audioMetaForCurrentPage", start);
  const probeFn = start >= 0 && end > start ? mediaBlocks.slice(start, end) : "";
  assert.ok(probeFn, "found audio duration probe");
  assert.match(probeFn, /new Audio\(\)/);
  assert.match(probeFn, /preload\s*=\s*"metadata"/);
  assert.match(probeFn, /Number\.isFinite\(d\)/, "probe recognizes finite durations");
  assert.match(probeFn, /!Number\.isFinite\(d\)|probe\.duration === Infinity/, "probe detects unknown/Infinity WebM metadata duration");
  assert.match(probeFn, /currentTime\s*=\s*1e101|currentTime\s*=\s*(?:1e100|Number\.MAX_SAFE_INTEGER)/, "probe seeks past the end to force Chromium to scan WebM duration");
  assert.match(probeFn, /addEventListener\("durationchange"/, "probe listens for the computed duration");
  assert.match(probeFn, /addEventListener\("(?:timeupdate|seeked)"/, "probe finishes when the forced seek resolves");
  assert.match(probeFn, /audioPlayer\.durations\.set\(path/, "resolved duration is cached for all blocks");
  assert.match(mediaBlocks, /ensureAudioDuration\(info\.path\)/, "audio blocks probe duration as they render");
  assert.match(guide, /total\s+(?:length|duration)[\s\S]{0,60}?before/i);
  assert.match(adr, /duration/i);
  assert.match(adr, /Infinity|isFinite|seek/i);
});

test("UI, IPC, guide and ADR wire the audio block, recorder bar and audio picker", () => {
  for (const token of [
    "__audio", "renderAudioBlock", "renderAudioBar", "renderAudioRecordingBlock", "startAudioRecording", "stopAudioRecording",
    "getUserMedia", "MediaRecorder", "parseAudioLine", "formatAudioLine", "formatAudioTime",
    "audio-block", "audio-bar", "data-audio-path", "data-recording-time", "audio-wave",
    '"data-tool": "audio"',
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /class: "audio-bar (playback|recording)"/);
  assert.match(renderer, /audio-recording-card/);
  assert.match(renderer, /function onRecordingPage|onRecordingPage\(/);
  assert.match(renderer, /function activePageId|activePageId\(/);
  assert.match(renderer, /state\.cardModal\.pageId/, "modal/panel pages count as the active page");
  assert.doesNotMatch(renderer, /state\.selection\.data\s*&&\s*!state\.cardModal/, "recording inserts inline in modal pages too");
  assert.match(renderer, /audio\.play\(\)|play\(\)/);
  assert.match(renderer, /setConnectorEndpoint|currentTime/);
  assert.match(renderer, /stopAudioRecording\(true\)|stopAudioRecording\(\)/);
  assert.match(main, /ipcMain\.handle\("assets:pick-audio"/);
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /media/);
  assert.match(preload, /pickAudio:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("assets:pick-audio"\)/);
  for (const sel of [".audio-block", ".audio-bar", ".audio-bar.recording", ".audio-wave", ".audio-scrub", ".audio-recording-card"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.audio-bar\.recording[\s\S]{0,400}(#d32f2f|#c62828|#b91c1c|var\(--danger\))/);
  assert.match(css, /#app\[data-ai-placement="bottom"\][^{]*\.audio-bar[^{]*\{[^}]*(50% - 28px|100% - 88px)/, "bottom audio bar leaves room for the AI assistant button");
  assert.match(guide, /\/audio/);
  assert.match(guide, /microphone/i);
  assert.match(guide, /bottom bar/i);
  assert.match(guide, /waveform|wave graph/i);
  assert.match(guide, /scrub/i);
  assert.match(adr, /audio/i);
  assert.match(adr, /MediaRecorder/);
  assert.match(adr, /weba|webm/i);
});
