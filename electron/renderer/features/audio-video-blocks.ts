// Audio and video blocks: inline playback, persistent audio bar, audio
// spectrum/waveform recording UI, video recording preview/bar, choosers and
// pickers. Shared recorder state prevents simultaneous audio/video recordings.
import {
  parseAudioLine, formatAudioLine, formatAudioTime, chooseAudioRecordingFormat, audioRecordingFilename,
  audioWaveformBars, audioSpectrumBars, audioSpectrumSmooth, AUDIO_RECORDING_BITS_PER_SECOND,
} from "../audio-block.js";
import {
  parseVideoLine, formatVideoLine, chooseVideoRecordingFormat, videoRecordingFilename,
  VIDEO_RECORDING_BITS_PER_SECOND, VIDEO_RECORDING_AUDIO_BITS_PER_SECOND,
} from "../video-block.js";
import type { ElBuilder, IconRenderer } from "./types.js";

interface AudioVideoState {
  selection: any;
  cardModal?: any;
  search?: any;
  [key: string]: any;
}

export interface AudioVideoBlockContext {
  el: ElBuilder;
  state: AudioVideoState;
  api: Record<string, any>;
  attachmentUrl: (rel: string) => string;
  blockEditorData: () => any;
  blocksCommit: () => void;
  canAddAudio: () => boolean;
  canAddVideo: () => boolean;
  editorBlocks: () => any[];
  fileToBase64NoPrefix: (file: Blob) => Promise<string>;
  focusBlock: (uid: any, where?: string) => void;
  newBlock: (type?: string, text?: string, checked?: boolean, depth?: number) => any;
  openElement: (kind: string, id: string) => Promise<any>;
  render: () => void;
  renderIconEl: IconRenderer;
  rerenderMain: () => void;
  savePageRequest: (args: any) => Promise<any>;
  setTablerIcon: (node: any, icon: string) => void;
  showToast: (message: string) => void;
  openMediaLibraryPicker: (opts: any) => void;
}

export function createAudioVideoBlockFeature(ctx: AudioVideoBlockContext) {
  const {
    el, state, api, attachmentUrl, blockEditorData, blocksCommit, canAddAudio, canAddVideo,
    editorBlocks, fileToBase64NoPrefix, focusBlock, newBlock, openElement, render,
    renderIconEl, rerenderMain, savePageRequest, setTablerIcon, showToast, openMediaLibraryPicker,
  } = ctx;
  const audioPlayer: any = {
    el: null,
    track: null, // { path, url, pageId, pageTitle, duration, currentTime, playing, error, pendingRatio }
    durations: new Map(),
    loadingMeta: new Set(),
    audioContext: null,
    mediaSource: null,
    analyser: null,
    freqData: null,
    spectrum: new Array(28).fill(0),
    spectrumPath: "",
    spectrumRaf: 0,
  };
  const AUDIO_SPECTRUM_BARS = 28;
  let audioRecorder: any = null;
  let videoRecorder: any = null;

  function ensureAudioElement() {
    if (audioPlayer.el) return audioPlayer.el;
    const a = new Audio();
    a.preload = "metadata";
    a.addEventListener("play", () => {
      if (audioPlayer.track) {
        audioPlayer.track.playing = true;
        audioPlayer.track.error = "";
        if (audioPlayer.spectrumPath !== audioPlayer.track.path) {
          audioPlayer.spectrumPath = audioPlayer.track.path;
          audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
        }
        ensureAudioAnalyserGraph();
        startAudioSpectrum();
        syncAudioUi();
      }
    });
    a.addEventListener("pause", () => {
      stopAudioSpectrum();
      clearAudioSpectrum();
      if (audioPlayer.track) { audioPlayer.track.playing = false; syncAudioUi(); }
    });
    a.addEventListener("ended", () => {
      stopAudioSpectrum();
      clearAudioSpectrum();
      if (audioPlayer.track) {
        audioPlayer.track.playing = false;
        audioPlayer.track.currentTime = Number.isFinite(a.duration) ? a.duration : audioPlayer.track.currentTime;
        syncAudioUi();
      }
    });
    a.addEventListener("loadedmetadata", () => {
      if (!audioPlayer.track) return;
      const metaDur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
      const dur = metaDur || audioPlayer.durations.get(audioPlayer.track.path) || audioPlayer.track.duration || 0;
      audioPlayer.track.duration = dur;
      if (dur > 0) audioPlayer.durations.set(audioPlayer.track.path, dur);
      if (audioPlayer.track.pendingRatio != null) {
        const r = audioPlayer.track.pendingRatio;
        audioPlayer.track.pendingRatio = null;
        if (metaDur > 0) a.currentTime = Math.max(0, Math.min(metaDur, r * metaDur));
      }
      syncAudioUi();
    });
    a.addEventListener("timeupdate", () => {
      if (!audioPlayer.track) return;
      audioPlayer.track.currentTime = a.currentTime || 0;
      if (Number.isFinite(a.duration) && a.duration > 0) {
        audioPlayer.track.duration = a.duration;
        audioPlayer.durations.set(audioPlayer.track.path, a.duration);
      }
      syncAudioUi();
    });
    a.addEventListener("durationchange", () => {
      if (!audioPlayer.track || !Number.isFinite(a.duration) || a.duration <= 0) return;
      audioPlayer.track.duration = a.duration;
      audioPlayer.durations.set(audioPlayer.track.path, a.duration);
      syncAudioUi();
    });
    a.addEventListener("error", () => {
      stopAudioSpectrum();
      clearAudioSpectrum();
      if (!audioPlayer.track) return;
      audioPlayer.track.playing = false;
      audioPlayer.track.error = "Could not play this audio file";
      syncAudioUi();
    });
    audioPlayer.el = a;
    return a;
  }

  function ensureAudioDuration(path: any) {
    if (!path || audioPlayer.durations.has(path) || audioPlayer.loadingMeta.has(path)) return;
    if (audioPlayer.track && audioPlayer.track.path === path && audioPlayer.track.duration > 0) return;
    audioPlayer.loadingMeta.add(path);
    let probe: any = null;
    let settled = false;
    let forcedSeek = false;
    let timer: any = null;
    function cleanup() {
      if (timer) { clearTimeout(timer); timer = null; }
      audioPlayer.loadingMeta.delete(path);
      if (!probe) return;
      probe.removeEventListener("loadedmetadata", onReady);
      probe.removeEventListener("durationchange", onReady);
      probe.removeEventListener("timeupdate", onReady);
      probe.removeEventListener("seeked", onReady);
      probe.removeEventListener("error", onError);
      try { probe.pause(); } catch { /* ignore */ }
      try { probe.removeAttribute("src"); probe.load(); } catch { /* ignore */ }
      probe = null;
    }
    function finish(dur: any) {
      if (settled) return;
      settled = true;
      const d = Number.isFinite(dur) && dur > 0 ? dur : 0;
      if (d > 0) {
        audioPlayer.durations.set(path, d);
        if (audioPlayer.track && audioPlayer.track.path === path && !(audioPlayer.track.duration > 0)) {
          audioPlayer.track.duration = d;
        }
      }
      cleanup();
      syncAudioUi();
    }
    function onError() { finish(0); }
    function onReady() {
      if (settled || !probe) return;
      const d = Number(probe.duration);
      if (Number.isFinite(d) && d > 0) { finish(d); return; }
      if (!Number.isFinite(d) && !forcedSeek && probe.readyState >= 1) {
        forcedSeek = true;
        // MediaRecorder WebM/Opus files omit duration metadata, so Chromium
        // reports Infinity/NaN until the media is scanned. Seeking far past the
        // end forces the scan so blocks know their length before playback.
        try { probe.currentTime = 1e101; } catch { finish(0); }
      }
    }
    try {
      probe = new Audio();
      probe.preload = "metadata";
      probe.addEventListener("loadedmetadata", onReady);
      probe.addEventListener("durationchange", onReady);
      probe.addEventListener("timeupdate", onReady);
      probe.addEventListener("seeked", onReady);
      probe.addEventListener("error", onError);
      timer = setTimeout(() => finish(0), 12000);
      probe.src = attachmentUrl(path);
      try { probe.load(); } catch { /* src assignment already starts loading */ }
    } catch {
      finish(0);
    }
  }

  function ensureAudioAnalyserGraph() {
    const a = ensureAudioElement();
    if (!audioPlayer.audioContext) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return false;
      let ctx = null;
      let source = null;
      try {
        ctx = new Ctx();
        source = ctx.createMediaElementSource(a);
      } catch {
        try { if (ctx && ctx.state !== "closed") ctx.close?.().catch?.(() => {}); } catch { /* ignore */ }
        return false;
      }
      try {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        analyser.minDecibels = -90;
        analyser.maxDecibels = -25;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        audioPlayer.analyser = analyser;
        audioPlayer.freqData = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        try { source.connect(ctx.destination); } catch { /* ignore */ }
        audioPlayer.analyser = null;
        audioPlayer.freqData = null;
      }
      audioPlayer.audioContext = ctx;
      audioPlayer.mediaSource = source;
    }
    if (audioPlayer.audioContext.state === "suspended") {
      try { audioPlayer.audioContext.resume?.().catch(() => {}); } catch { /* ignore */ }
    }
    return !!audioPlayer.analyser;
  }

  function stopAudioSpectrum() {
    if (audioPlayer.spectrumRaf) {
      cancelAnimationFrame(audioPlayer.spectrumRaf);
      audioPlayer.spectrumRaf = 0;
    }
  }

  function clearAudioSpectrum() {
    audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
    drawAudioSpectra();
  }

  function resetAudioSpectrum(path: any = "") {
    audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
    audioPlayer.spectrumPath = path || "";
    drawAudioSpectra();
  }

  function startAudioSpectrum() {
    if (audioPlayer.spectrumRaf) return;
    const tick = () => {
      audioPlayer.spectrumRaf = 0;
      const a = audioPlayer.el;
      if (!a || a.paused || a.ended) return;
      const analyser = audioPlayer.analyser;
      const data = audioPlayer.freqData;
      const track = audioPlayer.track;
      if (track && analyser && data) {
        try {
          analyser.getByteFrequencyData(data);
          if (audioPlayer.spectrumPath !== track.path) {
            audioPlayer.spectrumPath = track.path;
            audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
          }
          const target = audioSpectrumBars(data, AUDIO_SPECTRUM_BARS);
          if (!Array.isArray(audioPlayer.spectrum) || audioPlayer.spectrum.length !== AUDIO_SPECTRUM_BARS) {
            audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
          }
          for (let i = 0; i < AUDIO_SPECTRUM_BARS; i++) {
            audioPlayer.spectrum[i] = audioSpectrumSmooth(audioPlayer.spectrum[i], target[i], 0.8);
          }
        } catch { /* ignore analyser errors */ }
      }
      drawAudioSpectra();
      audioPlayer.spectrumRaf = requestAnimationFrame(tick);
    };
    audioPlayer.spectrumRaf = requestAnimationFrame(tick);
  }

  function drawAudioSpectrumCanvas(canvas: any, bars: any) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = Math.max(40, canvas.clientWidth || 180);
    const cssH = Math.max(16, canvas.clientHeight || 30);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const style = getComputedStyle(canvas);
    const accent = style.getPropertyValue("--accent").trim() || "#6f8cff";
    const text = style.getPropertyValue("--text").trim() || "#ffffff";
    const count = AUDIO_SPECTRUM_BARS;
    const values = Array.isArray(bars) && bars.length === count ? bars : new Array(count).fill(0);
    const gap = Math.max(1.5, Math.min(4, (cssW / count) * 0.32));
    const barW = Math.max(1, (cssW - gap * (count - 1)) / count);
    const base = cssH - 1;
    for (let i = 0; i < count; i++) {
      const v = Math.max(0, Math.min(1, Number(values[i]) || 0));
      const h = Math.max(1.5, v * (cssH - 4));
      const x = i * (barW + gap);
      const y = base - h;
      ctx.globalAlpha = 0.22 + v * 0.68;
      ctx.fillStyle = accent;
      if (typeof ctx.roundRect === "function") {
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, Math.min(barW / 2, 2));
        ctx.fill();
      } else {
        ctx.fillRect(x, y, barW, h);
      }
      if (v > 0.52) {
        ctx.globalAlpha = 0.55 + (v - 0.52) * 0.45;
        ctx.fillStyle = text;
        ctx.fillRect(x, y, barW, Math.min(2.5, h / 2));
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawAudioSpectra() {
    for (const canvas of document.querySelectorAll("[data-audio-spectrum]")) {
      const path = canvas.getAttribute("data-audio-spectrum-path") || "";
      const active = audioPlayer.track && audioPlayer.track.path === path;
      const bars = active && audioPlayer.spectrumPath === path ? audioPlayer.spectrum : new Array(AUDIO_SPECTRUM_BARS).fill(0);
      drawAudioSpectrumCanvas(canvas, bars);
    }
  }

  function audioMetaForCurrentPage() {
    if (state.selection.kind !== "page") return {};
    const d = state.selection.data || {};
    return { pageId: state.selection.id, pageTitle: d.title || "Untitled" };
  }

  function activateAudioTrack(path: any, meta: any = {}) {
    const a = ensureAudioElement();
    const url = attachmentUrl(path);
    if (!audioPlayer.track || audioPlayer.track.path !== path) {
      try { a.pause(); } catch { /* ignore */ }
      stopAudioSpectrum();
      audioPlayer.track = {
        path,
        url,
        pageId: meta.pageId || null,
        pageTitle: meta.pageTitle || "Audio",
        duration: audioPlayer.durations.get(path) || 0,
        currentTime: 0,
        playing: false,
        error: "",
        pendingRatio: null,
      };
      audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
      audioPlayer.spectrumPath = path;
      a.src = url;
      try { a.load(); } catch { /* ignore */ }
    } else if (meta.pageId && !audioPlayer.track.pageId) {
      audioPlayer.track.pageId = meta.pageId;
      audioPlayer.track.pageTitle = meta.pageTitle || audioPlayer.track.pageTitle;
    }
    return audioPlayer.track;
  }

  function toggleAudioPlayback(path: any, meta: any = {}) {
    if (!path) return;
    const t = activateAudioTrack(path, meta);
    const a = ensureAudioElement();
    if (a.paused) {
      t.error = "";
      ensureAudioAnalyserGraph();
      if (a.ended || (Number(a.currentTime) || 0) < 0.05) {
        audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
        audioPlayer.spectrumPath = t.path;
      }
      let p = null;
      try { p = a.play(); } catch (e: any) { t.error = "Could not play this audio file"; t.playing = false; syncAudioUi(); return; }
      if (p && typeof p.then === "function") {
        p.then(() => { if (audioPlayer.track === t) startAudioSpectrum(); }).catch(() => {
          if (audioPlayer.track === t) { t.playing = false; t.error = "Could not play this audio file"; syncAudioUi(); }
        });
      } else if (p && typeof p.catch === "function") {
        p.catch(() => { if (audioPlayer.track === t) { t.playing = false; t.error = "Could not play this audio file"; syncAudioUi(); } });
      }
      t.playing = true;
    } else {
      a.pause();
      stopAudioSpectrum();
      clearAudioSpectrum();
      t.playing = false;
    }
    syncAudioUi();
  }

  function pauseAudioPlayback() {
    if (audioPlayer.el && !audioPlayer.el.paused) {
      try { audioPlayer.el.pause(); } catch { /* ignore */ }
    }
    stopAudioSpectrum();
    clearAudioSpectrum();
    if (audioPlayer.track) audioPlayer.track.playing = false;
    syncAudioUi();
  }

  function closeAudioPlayer() {
    stopAudioSpectrum();
    if (audioPlayer.el) {
      try { audioPlayer.el.pause(); } catch { /* ignore */ }
      try { audioPlayer.el.removeAttribute("src"); audioPlayer.el.load(); } catch { /* ignore */ }
    }
    audioPlayer.track = null;
    audioPlayer.spectrum = new Array(AUDIO_SPECTRUM_BARS).fill(0);
    audioPlayer.spectrumPath = "";
    render();
  }

  function seekAudioRatio(path: any, ratio: any, meta: any = {}) {
    if (!path) return;
    const r = Math.max(0, Math.min(1, Number(ratio) || 0));
    const t = activateAudioTrack(path, meta);
    const a = ensureAudioElement();
    const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : t.duration;
    if (dur > 0 && a.readyState >= 1) {
      try { a.currentTime = r * dur; } catch { /* ignore */ }
      t.currentTime = r * dur;
      t.pendingRatio = null;
    } else {
      t.pendingRatio = r;
      t.currentTime = r * (dur || 0);
    }
    resetAudioSpectrum(t.path);
    syncAudioUi();
  }

  function renderAudioBlock(block: any, uid: any, blocks: any) {
    const info = parseAudioLine(block.text || "");
    if (!info) return el("div", { class: "audio-block audio-missing" }, el("span", { class: "mi" }, "error"), "Invalid audio");
    const active = audioPlayer.track && audioPlayer.track.path === info.path;
    const duration = active && audioPlayer.track.duration > 0 ? audioPlayer.track.duration : (audioPlayer.durations.get(info.path) || 0);
    const cur = active ? audioPlayer.track.currentTime || 0 : 0;
    const playing = !!(active && audioPlayer.track.playing);
    const pct = duration > 0 ? Math.round(cur / duration * 1000) : 0;
    const meta = () => audioMetaForCurrentPage();
    const playBtn = el("button", {
      class: "audio-play-btn", type: "button", "data-audio-play": "",
      title: playing ? "Pause" : "Play", "aria-label": playing ? "Pause" : "Play",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleAudioPlayback(info.path, meta()); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, playing ? "pause" : "play_arrow"));
    const title = el("div", { class: "audio-meta" },
      el("span", { class: "audio-title" }, "Audio"),
      el("span", { class: "audio-time", "data-audio-time": "" }, `${formatAudioTime(cur)} / ${formatAudioTime(duration)}`),
    );
    const wrap = el("div", { class: "audio-block", "data-audio-path": info.path, "data-audio-uid": uid, "data-tool": "audio" });
    const scrub = el("input", {
      class: "audio-scrub", type: "range", min: "0", max: "1000", step: "1", value: String(pct),
      "data-audio-scrub": "", "aria-label": "Audio progress", title: "Scrub",
    });
    scrub.style.setProperty("--audio-progress", `${pct / 10}%`);
    scrub.addEventListener("pointerdown", (e: any) => { e.stopPropagation(); wrap.dataset.audioScrubbing = "true"; });
    scrub.addEventListener("input", () => {
      const val = Number(scrub.value) || 0;
      scrub.style.setProperty("--audio-progress", `${val / 10}%`);
      seekAudioRatio(info.path, val / 1000, meta());
    });
    const endScrub = () => { delete wrap.dataset.audioScrubbing; syncAudioUi(); };
    scrub.addEventListener("pointerup", endScrub);
    scrub.addEventListener("pointercancel", endScrub);
    scrub.addEventListener("change", endScrub);
    const err = el("span", { class: "audio-error", "data-audio-error": "", hidden: "" }, active && audioPlayer.track?.error ? audioPlayer.track.error : "");
    const spectrum = el("canvas", {
      class: "audio-spectrum", "data-audio-spectrum": "",
      "data-audio-spectrum-path": info.path,
      role: "img", "aria-label": "Audio spectrum analyser", "aria-hidden": "true",
    });
    const progress = el("div", { class: "audio-progress" }, spectrum, scrub);
    wrap.append(playBtn, title, progress, err);
    ensureAudioDuration(info.path);
    drawAudioSpectrumCanvas(spectrum, active && audioPlayer.spectrumPath === info.path ? audioPlayer.spectrum : []);
    return wrap;
  }

  /** The page currently shown in the main view, modal or side panel. */
  function activePageId() {
    if (state.cardModal) return state.cardModal.pageId;
    return state.selection.kind === "page" ? state.selection.id : null;
  }

  function onRecordingPage(rec: any = audioRecorder) {
    if (!rec) return false;
    return activePageId() === rec.pageId && !state.revision;
  }

  function renderAudioRecordingBlock(rec: any = audioRecorder) {
    if (!rec) return null;
    const stopBtn = el("button", {
      class: "audio-bar-btn audio-bar-stop", type: "button", title: "Stop and save recording", "aria-label": "Stop and save recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopAudioRecording(true); },
    }, el("span", { class: "mi" }, "stop"));
    const discardBtn = el("button", {
      class: "audio-bar-btn", type: "button", title: "Discard recording", "aria-label": "Discard recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopAudioRecording(false); },
    }, el("span", { class: "mi" }, "close"));
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    return el("div", { class: "audio-block audio-recording-card", "data-audio-recording": "true", "data-audio-recording-inline": "true" },
      el("span", { class: "audio-rec-label" }, el("span", { class: "audio-rec-dot", "aria-hidden": "true" }), rec.saving ? "Saving…" : "Recording"),
      el("canvas", { class: "audio-wave", "data-audio-wave": "", width: "144", height: "26", "aria-label": "Microphone waveform" }),
      el("span", { class: "audio-bar-time", "data-recording-time": "" }, formatAudioTime(elapsed)),
      el("div", { class: "audio-bar-spacer" }),
      discardBtn,
      stopBtn,
    );
  }

  function renderAudioBar() {
    if (audioRecorder) {
      const rec = audioRecorder;
      // While the recording's page is active the recorder lives inline in the
      // page; the bottom bar only appears after navigating away from that page.
      if (onRecordingPage(rec)) return null;
      const pageEl = state.elements.find((e: any) => e.id === rec.pageId);
      const srcTitle = pageEl?.title || rec.pageTitle || "Page";
      const sourceBtn = el("button", {
        class: "audio-bar-source", type: "button", title: `Open page: ${srcTitle}`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openElement("page", rec.pageId); },
      },
        renderIconEl(pageEl?.icon, pageEl?.icon_image, { className: "audio-bar-page-icon", color: pageEl?.icon_color }) || el("span", { class: "mi" }, "description"),
        el("span", { class: "audio-bar-source-title" }, srcTitle),
      );
      const stopBtn = el("button", {
        class: "audio-bar-btn audio-bar-stop", type: "button", title: "Stop and save recording", "aria-label": "Stop and save recording",
        disabled: rec.saving ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopAudioRecording(true); },
      }, el("span", { class: "mi" }, "stop"));
      const discardBtn = el("button", {
        class: "audio-bar-btn", type: "button", title: "Discard recording", "aria-label": "Discard recording",
        disabled: rec.saving ? "" : null,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopAudioRecording(false); },
      }, el("span", { class: "mi" }, "close"));
      const elapsed = (Date.now() - rec.startedAt) / 1000;
      return el("div", { class: "audio-bar recording", "data-audio-bar": "recording", "data-audio-recording": "true" },
        el("span", { class: "audio-rec-label" }, el("span", { class: "audio-rec-dot", "aria-hidden": "true" }), rec.saving ? "Saving…" : "Recording"),
        el("canvas", { class: "audio-wave", "data-audio-wave": "", width: "144", height: "26", "aria-label": "Microphone waveform" }),
        el("span", { class: "audio-bar-time", "data-recording-time": "" }, formatAudioTime(elapsed)),
        el("div", { class: "audio-bar-spacer" }),
        sourceBtn,
        discardBtn,
        stopBtn,
      );
    }
    const track = audioPlayer.track;
    if (!track) return null;
    const onSource = activePageId() === track.pageId && !state.revision;
    if (onSource) return null;
    const pageEl = state.elements.find((e: any) => e.id === track.pageId);
    const srcTitle = pageEl?.title || track.pageTitle || "Audio";
    const playing = !!(track.playing && audioPlayer.el && !audioPlayer.el.paused);
    const duration = track.duration > 0 ? track.duration : (audioPlayer.durations.get(track.path) || 0);
    const cur = Math.max(0, Math.min(duration || track.currentTime || 0, track.currentTime || 0));
    const pct = duration > 0 ? Math.round(cur / duration * 1000) : 0;
    const playBtn = el("button", {
      class: "audio-bar-btn", type: "button", "data-bar-audio-play": "",
      title: playing ? "Pause" : "Play", "aria-label": playing ? "Pause" : "Play",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleAudioPlayback(track.path, { pageId: track.pageId, pageTitle: track.pageTitle }); },
    }, el("span", { class: "mi" }, playing ? "pause" : "play_arrow"));
    const time = el("span", { class: "audio-bar-time", "data-bar-audio-time": "" }, `${formatAudioTime(cur)} / ${formatAudioTime(duration)}`);
    const spectrum = el("canvas", {
      class: "audio-spectrum", "data-audio-spectrum": "",
      "data-audio-spectrum-path": track.path,
      role: "img", "aria-label": "Audio spectrum analyser", "aria-hidden": "true",
    });
    const bar = el("div", { class: "audio-bar playback", "data-audio-bar": "playback" },
      playBtn,
      time,
      el("div", { class: "audio-progress" },
        spectrum,
        el("input", {
          class: "audio-scrub audio-bar-scrub", type: "range", min: "0", max: "1000", step: "1", value: String(pct),
          "data-bar-audio-scrub": "", "aria-label": "Audio progress", title: "Scrub",
          style: `--audio-progress:${pct / 10}%`,
        }),
      ),
      el("div", { class: "audio-bar-spacer" }),
      el("button", {
        class: "audio-bar-source", type: "button", title: `Open page: ${srcTitle}`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (track.pageId) openElement("page", track.pageId); },
      },
        renderIconEl(pageEl?.icon, pageEl?.icon_image, { className: "audio-bar-page-icon", color: pageEl?.icon_color }) || el("span", { class: "mi" }, "description"),
        el("span", { class: "audio-bar-source-title" }, srcTitle),
      ),
      el("button", {
        class: "audio-bar-btn", type: "button", title: "Close player", "aria-label": "Close player",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeAudioPlayer(); },
      }, el("span", { class: "mi" }, "close")),
    );
    const scrub = bar.querySelector("[data-bar-audio-scrub]");
    if (scrub) {
      scrub.addEventListener("pointerdown", (e: any) => { e.stopPropagation(); bar.dataset.audioScrubbing = "true"; });
      scrub.addEventListener("input", () => {
        const val = Number(scrub.value) || 0;
        scrub.style.setProperty("--audio-progress", `${val / 10}%`);
        seekAudioRatio(track.path, val / 1000, { pageId: track.pageId, pageTitle: track.pageTitle });
      });
      const end = () => { delete bar.dataset.audioScrubbing; syncAudioUi(); };
      scrub.addEventListener("pointerup", end);
      scrub.addEventListener("pointercancel", end);
      scrub.addEventListener("change", end);
    }
    return bar;
  }

  function syncAudioUi() {
    const track = audioPlayer.track;
    const el = audioPlayer.el;
    const rawCurrent = track ? (el && Number.isFinite(el.currentTime) ? el.currentTime : track.currentTime || 0) : 0;
    for (const rawNode of document.querySelectorAll(".audio-block[data-audio-path]")) {
      const node = rawNode as any;
      const path = node.getAttribute("data-audio-path") || "";
      const active = !!track && track.path === path;
      const playing = !!(active && track.playing && el && !el.paused);
      const duration = active && track.duration > 0 ? track.duration : (audioPlayer.durations.get(path) || 0);
      const cur = active ? Math.max(0, Math.min(duration || rawCurrent || 0, rawCurrent || 0)) : 0;
      const playBtn: any = node.querySelector("[data-audio-play]");
      if (playBtn) {
        const icon: any = playBtn.querySelector(".mi");
        if (icon) setTablerIcon(icon, playing ? "pause" : "play_arrow");
        playBtn.title = playing ? "Pause" : "Play";
        playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
      }
      const time: any = node.querySelector("[data-audio-time]");
      if (time) time.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(duration)}`;
      const spectrum: any = node.querySelector("[data-audio-spectrum]");
      if (spectrum) {
        spectrum.classList.toggle("playing", playing);
        spectrum.parentElement?.classList.toggle("playing", playing);
        spectrum.setAttribute("data-playing", playing ? "true" : "false");
      }
      const scrub: any = node.querySelector("[data-audio-scrub]");
      if (scrub && node.dataset.audioScrubbing !== "true") {
        const pct = duration > 0 ? Math.max(0, Math.min(1000, Math.round(cur / duration * 1000))) : 0;
        scrub.value = String(pct);
        scrub.style.setProperty("--audio-progress", `${pct / 10}%`);
      }
      const err: any = node.querySelector("[data-audio-error]");
      if (err) {
        const msg = active && track.error ? track.error : "";
        err.textContent = msg;
        err.hidden = !msg;
      }
    }
    const bar: any = document.querySelector(".audio-bar.playback");
    if (bar && track) {
      const playing = !!(track.playing && el && !el.paused);
      const duration = track.duration > 0 ? track.duration : (audioPlayer.durations.get(track.path) || 0);
      const cur = Math.max(0, Math.min(duration || rawCurrent || 0, rawCurrent || 0));
      const playBtn: any = bar.querySelector("[data-bar-audio-play]");
      if (playBtn) {
        const icon: any = playBtn.querySelector(".mi");
        if (icon) setTablerIcon(icon, playing ? "pause" : "play_arrow");
        playBtn.title = playing ? "Pause" : "Play";
        playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
      }
      const time: any = bar.querySelector("[data-bar-audio-time]");
      if (time) time.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(duration)}`;
      const spectrum: any = bar.querySelector("[data-audio-spectrum]");
      if (spectrum) {
        spectrum.classList.toggle("playing", playing);
        spectrum.parentElement?.classList.toggle("playing", playing);
        spectrum.setAttribute("data-playing", playing ? "true" : "false");
      }
      const scrub: any = bar.querySelector("[data-bar-audio-scrub]");
      if (scrub && bar.dataset.audioScrubbing !== "true") {
        const pct = duration > 0 ? Math.max(0, Math.min(1000, Math.round(cur / duration * 1000))) : 0;
        scrub.value = String(pct);
        scrub.style.setProperty("--audio-progress", `${pct / 10}%`);
      }
      const err: any = bar.querySelector("[data-audio-error]");
      if (err) {
        const msg = track.error || "";
        err.textContent = msg;
        err.hidden = !msg;
      }
    }
    drawAudioSpectra();
  }

  function openAudioChooser(uid: any) {
    const overlay = el("div", { class: "confirm-overlay audio-choose-overlay" });
    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    };
    function close() {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    }
    const choose = el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); pickAudioFileForBlock(uid); } },
      el("span", { class: "mi", "aria-hidden": "true" }, "audio_file"), "Choose audio file");
    const library = el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); openAudioFromLibrary(uid); } },
      el("span", { class: "mi", "aria-hidden": "true" }, "image"), "Media library");
    const record = el("button", { class: "small-btn primary", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); startAudioRecording({ insertUid: uid }); } },
      el("span", { class: "mi", "aria-hidden": "true" }, "mic"), "Record from microphone");
    overlay.append(el("div", { class: "confirm-dialog audio-choose-dialog", role: "dialog" },
      el("div", { class: "confirm-title" }, "Add audio"),
      el("div", { class: "confirm-msg" }, "Choose an audio file from this computer, reuse one from the Media library, or record from the microphone. Recordings are compressed to WebM/Opus (128 kbps)."),
      el("div", { class: "confirm-actions" },
        el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); } }, "Cancel"),
        library,
        choose,
        record,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  }

  function openAudioFromLibrary(uid: any) {
    if (!canAddAudio()) { showToast("Audio files are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    openMediaLibraryPicker({ kind: "audio", title: "Choose audio", onPick: (path: any) => {
      if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
      insertAudioBlockInCurrentPage(uid, path);
      showToast("Audio added");
    } });
  }

  async function pickAudioFileForBlock(uid: any) {
    if (!canAddAudio()) { showToast("Audio files are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    let pick = null;
    try { pick = await api.pickAudio?.(); } catch (e: any) { pick = { error: String((e && e.message) || e) }; }
    if (!pick) return;
    if (pick.error) { showToast(`Couldn't open audio: ${pick.error}`); return; }
    const r = await api.request("store_asset", { filename: pick.name || "audio.webm", data_base64: pick.base64 });
    if (!r || !r.ok) { showToast(`Couldn't store audio: ${(r && r.error) || "unknown error"}`); return; }
    if (state.selection.kind !== "page" || state.selection.id !== pageId) { showToast("Audio added to workspace"); return; }
    insertAudioBlockInCurrentPage(uid, r.result.path);
    showToast("Audio added");
  }

  function ensureParagraphAfter(blocks: any, index: any) {
    let next = blocks[index + 1];
    if (!next || next.type !== "paragraph" || (next.text || "").trim()) {
      next = newBlock("paragraph", "");
      next.__uid = blockEditorData().__uid.next++;
      blocks.splice(index + 1, 0, next);
    }
    return next;
  }

  function insertAudioBlockInCurrentPage(uid: any, path: any) {
    const blocks = editorBlocks();
    if (!blocks) return false;
    const nb = newBlock("audio", formatAudioLine(path));
    nb.__uid = blockEditorData().__uid.next++;
    const idx = blocks.findIndex((x: any) => String(x.__uid) === String(uid));
    let after = null;
    if (idx >= 0) {
      const target = blocks[idx];
      if (target.type === "paragraph" && !(target.text || "").trim()) {
        blocks.splice(idx, 1, nb);
        after = ensureParagraphAfter(blocks, idx);
      } else {
        blocks.splice(idx + 1, 0, nb);
        after = ensureParagraphAfter(blocks, idx + 1);
      }
    } else {
      blocks.push(nb);
      after = ensureParagraphAfter(blocks, blocks.length - 1);
    }
    blocksCommit();
    rerenderMain();
    syncAudioUi();
    if (after) focusBlock(after.__uid, "end");
    return true;
  }

  async function appendAudioBlockToPage(pageId: any, path: any) {
    let r = null;
    try { r = await api.request("page", { id: pageId }); } catch { r = null; }
    if (!r || !r.ok || !r.result) return false;
    const line = formatAudioLine(path);
    const body = String(r.result.body || "").replace(/\s+$/, "");
    const nextBody = body ? `${body}\n\n${line}\n` : `${line}\n`;
    let sp = null;
    try { sp = await savePageRequest( { id: pageId, title: String(r.result.title || ""), body: nextBody }); } catch { sp = null; }
    return !!(sp && sp.ok);
  }

  function cleanupRecordingGraph(rec: any) {
    if (!rec) return;
    if (rec.raf) { cancelAnimationFrame(rec.raf); rec.raf = 0; }
    try { rec.source?.disconnect?.(); } catch { /* ignore */ }
    try { rec.stream?.getTracks?.().forEach((t: any) => t.stop()); } catch { /* ignore */ }
    try { if (rec.audioContext && rec.audioContext.state !== "closed") rec.audioContext.close().catch(() => {}); } catch { /* ignore */ }
  }

  function drawAudioWaveform(rec: any = audioRecorder) {
    const canvas: any = document.querySelector("[data-audio-wave]");
    if (!canvas || !rec) return;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = Math.max(40, canvas.clientWidth || 144);
    const cssH = Math.max(12, canvas.clientHeight || 26);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const samples = Array.isArray(rec.waveSamples) ? rec.waveSamples : [];
    const color = getComputedStyle(canvas).color || "#ffffff";
    ctx.fillStyle = color;
    const count = samples.length || 48;
    const barW = cssW / count;
    for (let i = 0; i < count; i++) {
      const v = Math.max(0, Math.min(1, samples[i] || 0));
      const h = Math.max(1, v * (cssH - 2));
      ctx.globalAlpha = 0.35 + v * 0.65;
      ctx.fillRect(i * barW + 0.5, (cssH - h) / 2, Math.max(1, barW - 1), h);
    }
    ctx.globalAlpha = 1;
  }

  function recordingTick() {
    const rec = audioRecorder;
    if (!rec) return;
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    for (const timer of document.querySelectorAll("[data-recording-time]")) timer.textContent = formatAudioTime(elapsed);
    if (rec.analyser && rec.waveData) {
      try {
        rec.analyser.getByteTimeDomainData(rec.waveData);
        rec.waveSamples = audioWaveformBars(rec.waveData, 64);
      } catch { /* ignore */ }
    }
    drawAudioWaveform(rec);
    rec.raf = requestAnimationFrame(recordingTick);
  }

  async function finishAudioRecording(rec: any) {
    if (!rec || rec.finished) return;
    rec.finished = true;
    cleanupRecordingGraph(rec);
    if (rec.cancelled) {
      if (audioRecorder === rec) audioRecorder = null;
      render();
      return;
    }
    try {
      const blob = new Blob(rec.chunks, { type: rec.mime || rec.format.mime || "audio/webm" });
      if (!blob.size) throw new Error("Recording was empty");
      const base64 = await fileToBase64NoPrefix(blob);
      const filename = audioRecordingFilename({ extension: rec.extension || "weba" }, rec.startedAt);
      const r = await api.request("store_asset", { filename, data_base64: base64 });
      if (!r || !r.ok) throw new Error((r && r.error) || "Could not store recording");
      const path = r.result.path;
      const stillOnPage = state.selection.kind === "page" && state.selection.id === rec.pageId && state.selection.data;
      let inserted = false;
      if (stillOnPage && rec.insertUid != null && editorBlocks().some((b: any) => String(b.__uid) === String(rec.insertUid))) {
        inserted = insertAudioBlockInCurrentPage(rec.insertUid, path);
      } else {
        inserted = await appendAudioBlockToPage(rec.pageId, path);
      }
      if (!inserted) throw new Error("Could not add the recording to the page");
      if (audioRecorder === rec) audioRecorder = null;
      render();
      showToast(`Recording added to “${rec.pageTitle}”`);
    } catch (e: any) {
      if (audioRecorder === rec) audioRecorder = null;
      render();
      showToast(`Recording failed: ${String((e && e.message) || e)}`);
    }
  }

  function stopAudioRecording(save: any = true) {
    const rec = audioRecorder;
    if (!rec || rec.saving || rec.finished) return;
    if (!save) {
      rec.cancelled = true;
      try {
        if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
        else finishAudioRecording(rec);
      } catch { finishAudioRecording(rec); }
      return;
    }
    rec.saving = true;
    render();
    try {
      if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
      else finishAudioRecording(rec);
    } catch { finishAudioRecording(rec); }
  }

  async function startAudioRecording(target: any = {}) {
    if (audioRecorder || videoRecorder) { showToast("A recording is already in progress"); return; }
    if (!canAddAudio()) { showToast("Audio files are disabled in this workspace"); return; }
    const meta = audioMetaForCurrentPage();
    const pageId = target.pageId || meta.pageId || null;
    if (!pageId) { showToast("Open a page to record audio"); return; }
    const pageTitle = target.pageTitle || meta.pageTitle || "Untitled";
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      showToast("Microphone recording is not available");
      return;
    }
    pauseAudioPlayback();
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (e: any) {
      const name = e && e.name ? e.name : "";
      showToast(name === "NotAllowedError" ? "Microphone permission was denied" : "Could not access the microphone");
      return;
    }
    if (audioRecorder) {
      try { stream.getTracks().forEach((t: any) => t.stop()); } catch { /* ignore */ }
      showToast("A recording is already in progress");
      return;
    }
    const format = chooseAudioRecordingFormat((mime: any) => {
      try { return typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(mime); }
      catch { return false; }
    });
    let recorder = null;
    try {
      const opts: any = { audioBitsPerSecond: AUDIO_RECORDING_BITS_PER_SECOND };
      if (format.mime) opts.mimeType = format.mime;
      recorder = new MediaRecorder(stream, opts);
    } catch {
      try { recorder = new MediaRecorder(stream); }
      catch {
        try { stream.getTracks().forEach((t: any) => t.stop()); } catch { /* ignore */ }
        showToast("Could not start recording");
        return;
      }
    }
    let audioContext = null;
    let source = null;
    let analyser = null;
    let waveData = null;
    try {
      const Ctx = window.AudioContext || window.AudioContext;
      if (Ctx) {
        audioContext = new Ctx();
        if (audioContext.state === "suspended") audioContext.resume?.().catch(() => {});
        source = audioContext.createMediaStreamSource(stream);
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);
        waveData = new Uint8Array(analyser.fftSize);
      }
    } catch {
      analyser = null;
      waveData = null;
    }
    const rec: any = {
      recorder, stream, audioContext, source, analyser, waveData,
      waveSamples: new Array(64).fill(0),
      chunks: [],
      mime: recorder.mimeType || format.mime || "",
      extension: format.extension || "weba",
      format,
      startedAt: Date.now(),
      pageId, pageTitle,
      insertUid: target.insertUid != null ? target.insertUid : null,
      cancelled: false, saving: false, finished: false, raf: 0,
    };
    audioRecorder = rec;
    recorder.addEventListener("dataavailable", (e: any) => { if (e.data && e.data.size) rec.chunks.push(e.data); });
    recorder.addEventListener("stop", () => finishAudioRecording(rec));
    try { recorder.start(1000); } catch {
      cleanupRecordingGraph(rec);
      audioRecorder = null;
      showToast("Could not start recording");
      return;
    }
    rec.raf = requestAnimationFrame(recordingTick);
    render();
  }

  /** Render a local video block with native playback controls. */
  function renderVideoBlock(block: any, uid: any, blocks: any) {
    const info = parseVideoLine(block.text || "");
    if (!info) return el("div", { class: "video-block video-missing" }, el("span", { class: "mi" }, "error"), "Invalid video");
    const video = el("video", {
      class: "video-player", controls: true, preload: "metadata", playsinline: true,
      src: attachmentUrl(info.path),
    });
    return el("div", { class: "video-block", "data-video-path": info.path, "data-video-uid": uid, "data-tool": "video" }, video);
  }

  function renderVideoRecordingBlock(rec: any = videoRecorder) {
    if (!rec) return null;
    const preview = el("video", { class: "video-rec-preview", "aria-label": "Webcam preview" });
    preview.muted = true;
    preview.playsInline = true;
    preview.autoplay = true;
    try {
      preview.srcObject = rec.stream;
      preview.play?.().catch(() => {});
    } catch { /* preview is best-effort */ }
    const stopBtn = el("button", {
      class: "video-bar-btn video-bar-stop", type: "button", title: "Stop and save recording", "aria-label": "Stop and save recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopVideoRecording(true); },
    }, el("span", { class: "mi" }, "stop"));
    const discardBtn = el("button", {
      class: "video-bar-btn", type: "button", title: "Discard recording", "aria-label": "Discard recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopVideoRecording(false); },
    }, el("span", { class: "mi" }, "close"));
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    return el("div", { class: "video-block video-recording-card", "data-video-recording": "true", "data-video-recording-inline": "true" },
      preview,
      el("div", { class: "video-rec-controls" },
        el("span", { class: "audio-rec-label" }, el("span", { class: "audio-rec-dot", "aria-hidden": "true" }), rec.saving ? "Saving…" : "Recording video"),
        el("span", { class: "video-bar-time", "data-video-recording-time": "" }, formatAudioTime(elapsed)),
        el("div", { class: "video-bar-spacer" }),
        discardBtn,
        stopBtn,
      ),
    );
  }

  function renderVideoBar() {
    if (!videoRecorder) return null;
    const rec = videoRecorder;
    if (onRecordingPage(rec)) return null;
    const pageEl = state.elements.find((e: any) => e.id === rec.pageId);
    const srcTitle = pageEl?.title || rec.pageTitle || "Page";
    const sourceBtn = el("button", {
      class: "video-bar-source", type: "button", title: `Open page: ${srcTitle}`,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openElement("page", rec.pageId); },
    },
      renderIconEl(pageEl?.icon, pageEl?.icon_image, { className: "video-bar-page-icon", color: pageEl?.icon_color }) || el("span", { class: "mi" }, "description"),
      el("span", { class: "video-bar-source-title" }, srcTitle),
    );
    const stopBtn = el("button", {
      class: "video-bar-btn video-bar-stop", type: "button", title: "Stop and save recording", "aria-label": "Stop and save recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopVideoRecording(true); },
    }, el("span", { class: "mi" }, "stop"));
    const discardBtn = el("button", {
      class: "video-bar-btn", type: "button", title: "Discard recording", "aria-label": "Discard recording",
      disabled: rec.saving ? "" : null,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); if (!rec.saving) stopVideoRecording(false); },
    }, el("span", { class: "mi" }, "close"));
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    return el("div", { class: "video-bar recording", "data-video-bar": "recording", "data-video-recording": "true" },
      el("span", { class: "audio-rec-label" }, el("span", { class: "audio-rec-dot", "aria-hidden": "true" }), rec.saving ? "Saving…" : "Recording video"),
      el("span", { class: "video-bar-time", "data-video-recording-time": "" }, formatAudioTime(elapsed)),
      el("div", { class: "video-bar-spacer" }),
      sourceBtn,
      discardBtn,
      stopBtn,
    );
  }

  function openVideoChooser(uid: any) {
    const overlay = el("div", { class: "confirm-overlay video-choose-overlay" });
    const onKey = (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    };
    function close() {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
    }
    const webcamAvailable = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function" && typeof MediaRecorder !== "undefined");
    const choose = el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); pickVideoFileForBlock(uid); } },
      el("span", { class: "mi", "aria-hidden": "true" }, "video"), "Choose video file");
    const library = el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); openVideoFromLibrary(uid); } },
      el("span", { class: "mi", "aria-hidden": "true" }, "image"), "Media library");
    const record = el("button", {
      class: "small-btn primary", type: "button",
      disabled: webcamAvailable ? null : "",
      title: webcamAvailable ? "Record a video with the webcam" : "Webcam recording is not available on this device",
      onmousedown: (e: any) => { e.preventDefault(); if (!webcamAvailable) return; close(); startVideoRecording({ insertUid: uid }); },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "camera"), "Record with webcam");
    overlay.append(el("div", { class: "confirm-dialog video-choose-dialog", role: "dialog" },
      el("div", { class: "confirm-title" }, "Add video"),
      el("div", { class: "confirm-msg" }, "Choose a video file from this computer, reuse one from the Media library, or record with your webcam. Recordings are saved in the workspace assets folder." + (webcamAvailable ? "" : " Webcam recording is not available on this device.")),
      el("div", { class: "confirm-actions" },
        el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(); } }, "Cancel"),
        library,
        choose,
        record,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  }

  function openVideoFromLibrary(uid: any) {
    if (!canAddVideo()) { showToast("Video files are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    openMediaLibraryPicker({ kind: "video", title: "Choose video", onPick: (path: any) => {
      if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
      insertVideoBlockInCurrentPage(uid, path);
      showToast("Video added");
    } });
  }

  async function pickVideoFileForBlock(uid: any) {
    if (!canAddVideo()) { showToast("Video files are disabled in this workspace"); return; }
    const pageId = state.selection.kind === "page" ? state.selection.id : null;
    if (!pageId) return;
    let pick = null;
    try { pick = await api.pickVideo?.(); } catch (e: any) { pick = { error: String((e && e.message) || e) }; }
    if (!pick) return;
    if (pick.error) { showToast(`Couldn't open video: ${pick.error}`); return; }
    const r = await api.request("store_asset", { filename: pick.name || "video.webm", data_base64: pick.base64 });
    if (!r || !r.ok) { showToast(`Couldn't store video: ${(r && r.error) || "unknown error"}`); return; }
    if (state.selection.kind !== "page" || state.selection.id !== pageId) { showToast("Video added to workspace"); return; }
    insertVideoBlockInCurrentPage(uid, r.result.path);
    showToast("Video added");
  }

  function insertVideoBlockInCurrentPage(uid: any, path: any) {
    const blocks = editorBlocks();
    if (!blocks) return false;
    const nb = newBlock("video", formatVideoLine(path));
    nb.__uid = blockEditorData().__uid.next++;
    const idx = blocks.findIndex((x: any) => String(x.__uid) === String(uid));
    let after = null;
    if (idx >= 0) {
      const target = blocks[idx];
      if (target.type === "paragraph" && !(target.text || "").trim()) {
        blocks.splice(idx, 1, nb);
        after = ensureParagraphAfter(blocks, idx);
      } else {
        blocks.splice(idx + 1, 0, nb);
        after = ensureParagraphAfter(blocks, idx + 1);
      }
    } else {
      blocks.push(nb);
      after = ensureParagraphAfter(blocks, blocks.length - 1);
    }
    blocksCommit();
    rerenderMain();
    if (after) focusBlock(after.__uid, "end");
    return true;
  }

  async function appendVideoBlockToPage(pageId: any, path: any) {
    let r = null;
    try { r = await api.request("page", { id: pageId }); } catch { r = null; }
    if (!r || !r.ok || !r.result) return false;
    const line = formatVideoLine(path);
    const body = String(r.result.body || "").replace(/\s+$/, "");
    const nextBody = body ? `${body}\n\n${line}\n` : `${line}\n`;
    let sp = null;
    try { sp = await savePageRequest( { id: pageId, title: String(r.result.title || ""), body: nextBody }); } catch { sp = null; }
    return !!(sp && sp.ok);
  }

  function updateVideoRecordingTimers(rec: any = videoRecorder) {
    if (!rec) return;
    const elapsed = (Date.now() - rec.startedAt) / 1000;
    for (const node of document.querySelectorAll("[data-video-recording-time]")) node.textContent = formatAudioTime(elapsed);
  }

  function cleanupVideoRecording(rec: any) {
    if (!rec) return;
    if (rec.timer) { clearInterval(rec.timer); rec.timer = 0; }
    try { rec.stream?.getTracks?.().forEach((t: any) => t.stop()); } catch { /* ignore */ }
  }

  async function finishVideoRecording(rec: any) {
    if (!rec || rec.finished) return;
    rec.finished = true;
    cleanupVideoRecording(rec);
    if (rec.cancelled) {
      if (videoRecorder === rec) videoRecorder = null;
      render();
      return;
    }
    try {
      const blob = new Blob(rec.chunks, { type: rec.mime || rec.format.mime || "video/webm" });
      if (!blob.size) throw new Error("Recording was empty");
      const base64 = await fileToBase64NoPrefix(blob);
      const filename = videoRecordingFilename({ extension: rec.extension || "webm" }, rec.startedAt);
      const r = await api.request("store_asset", { filename, data_base64: base64 });
      if (!r || !r.ok) throw new Error((r && r.error) || "Could not store recording");
      const path = r.result.path;
      const stillOnPage = state.selection.kind === "page" && state.selection.id === rec.pageId && state.selection.data;
      let inserted = false;
      if (stillOnPage && rec.insertUid != null && editorBlocks().some((b: any) => String(b.__uid) === String(rec.insertUid))) {
        inserted = insertVideoBlockInCurrentPage(rec.insertUid, path);
      } else {
        inserted = await appendVideoBlockToPage(rec.pageId, path);
      }
      if (!inserted) throw new Error("Could not add the recording to the page");
      if (videoRecorder === rec) videoRecorder = null;
      render();
      showToast(`Video added to “${rec.pageTitle}”`);
    } catch (e: any) {
      if (videoRecorder === rec) videoRecorder = null;
      render();
      showToast(`Recording failed: ${String((e && e.message) || e)}`);
    }
  }

  function stopVideoRecording(save: any = true) {
    const rec = videoRecorder;
    if (!rec || rec.saving || rec.finished) return;
    if (!save) {
      rec.cancelled = true;
      try {
        if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
        else finishVideoRecording(rec);
      } catch { finishVideoRecording(rec); }
      return;
    }
    rec.saving = true;
    render();
    try {
      if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
      else finishVideoRecording(rec);
    } catch { finishVideoRecording(rec); }
  }

  async function startVideoRecording(target: any = {}) {
    if (videoRecorder || audioRecorder) { showToast("A recording is already in progress"); return; }
    if (!canAddVideo()) { showToast("Video files are disabled in this workspace"); return; }
    const meta = audioMetaForCurrentPage();
    const pageId = target.pageId || meta.pageId || null;
    if (!pageId) { showToast("Open a page to record video"); return; }
    const pageTitle = target.pageTitle || meta.pageTitle || "Untitled";
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof MediaRecorder === "undefined") {
      showToast("Webcam recording is not available on this device");
      return;
    }
    pauseAudioPlayback();
    let stream = null;
    const videoConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (e: any) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });
      } catch (e2: any) {
        const name = (e2 && e2.name) || (e && e.name) || "";
        showToast(name === "NotAllowedError" ? "Camera permission was denied" : name === "NotFoundError" ? "No webcam found on this computer" : "Could not access the webcam");
        return;
      }
    }
    if (videoRecorder) {
      try { stream.getTracks().forEach((t: any) => t.stop()); } catch { /* ignore */ }
      showToast("A recording is already in progress");
      return;
    }
    const format = chooseVideoRecordingFormat((mime: any) => {
      try { return typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(mime); }
      catch { return false; }
    });
    let recorder = null;
    try {
      const opts: any = {
        videoBitsPerSecond: VIDEO_RECORDING_BITS_PER_SECOND,
        audioBitsPerSecond: VIDEO_RECORDING_AUDIO_BITS_PER_SECOND,
      };
      if (format.mime) opts.mimeType = format.mime;
      recorder = new MediaRecorder(stream, opts);
    } catch {
      try { recorder = new MediaRecorder(stream); }
      catch {
        try { stream.getTracks().forEach((t: any) => t.stop()); } catch { /* ignore */ }
        showToast("Could not start recording");
        return;
      }
    }
    const rec: any = {
      recorder, stream,
      chunks: [],
      mime: recorder.mimeType || format.mime || "",
      extension: format.extension || "webm",
      format,
      startedAt: Date.now(),
      pageId, pageTitle,
      insertUid: target.insertUid != null ? target.insertUid : null,
      cancelled: false, saving: false, finished: false, timer: 0,
    };
    videoRecorder = rec;
    recorder.addEventListener("dataavailable", (e: any) => { if (e.data && e.data.size) rec.chunks.push(e.data); });
    recorder.addEventListener("stop", () => finishVideoRecording(rec));
    try { recorder.start(1000); } catch {
      cleanupVideoRecording(rec);
      videoRecorder = null;
      showToast("Could not start recording");
      return;
    }
    rec.timer = setInterval(() => updateVideoRecordingTimers(rec), 250);
    render();
  }
  return {
    renderAudioBlock, renderAudioBar, renderAudioRecordingBlock, startAudioRecording, stopAudioRecording,
    renderVideoBlock, renderVideoBar, renderVideoRecordingBlock, openVideoChooser, pickVideoFileForBlock,
    startVideoRecording, stopVideoRecording, audioPlayer, isRecordingPage: onRecordingPage,
    openAudioChooser, syncAudioUi,
    getAudioRecording: () => audioRecorder,
    getVideoRecording: () => videoRecorder,
  };
}
