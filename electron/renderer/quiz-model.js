// Pure model for Quiz pages: markdown questions split on `---`, todo-list
// answers (`[x]` = correct), hidden ```quiz settings blocks and scoring.
import { parseImageLine } from "./image-block.js";
import { parseVideoLine } from "./video-block.js";
import { parseAudioLine } from "./audio-block.js";
import { parseLinkLine, isSingleUrl, youtubeId, youtubeRangeFromUrl, parseYouTubeTime } from "./link-block.js";
import { parseChartConfig, buildChartData } from "./chart-model.js";
import { renderChartSvg } from "./chart-svg.js";
import { parseMarkdownBlocks } from "./md-blocks.js";

export const QUIZ_PAGE_TYPE = "quiz";
export const QUIZ_SETTINGS_LANG = "quiz";
/** Standalone line separating a question prompt/media from its answer list. */
export const QUIZ_ANSWER_DELIMITER = "???";
/** Default seconds the show content of a memory question stays on screen. */
export const DEFAULT_MEMORY_SHOW_TIME = 10;

export const DEFAULT_QUIZ_PAGE_SETTINGS = Object.freeze({
  defaultTimeLimit: 20,
  answerDelay: 0,
  speedBonus: true,
  autoAdvance: true,
  autoAdvanceSeconds: 5,
  scoring: "partial",
  sounds: true,
  intro: true,
  roundVote: true,
  shuffleQuestions: false,
  shuffleAnswers: false,
  theme: "",
  backgroundImage: "",
});

function toBool(v, fallback) {
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return fallback;
}

function toInt(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  const i = Math.round(n);
  if (i < min || i > max) return fallback;
  return i;
}

/**
 * Reading-time default for the answer-options delay when a question sets no
 * explicit `answerDelay` and does not use video. A short text prompt waits a
 * base few seconds, then adds time per word so slower readers can finish the
 * question before the choices (and timer) appear.
 */
export function defaultTextAnswerDelay(promptText) {
  const text = String(promptText || "").replace(/\s+/g, " ").trim();
  if (!text) return 4;
  const chars = text.length;
  const words = text.split(" ").length;
  // Base 4s covers very short prompts; longer prompts add roughly 200 wpm
  // (250ms/word) plus a quarter second per 20 characters for slower readers.
  const seconds = 4 + Math.ceil(Math.max(0, words - 5) * 0.25) + Math.ceil(Math.max(0, chars - 40) / 20 * 0.25);
  return Math.max(4, Math.min(40, seconds));
}

export function isQuizPageData(data) {
  return !!(data && data.properties && data.properties.page_type === QUIZ_PAGE_TYPE);
}

export function isQuizSettingsBlock(block) {
  return !!(block && block.type === "code" && String(block.lang || "").trim() === QUIZ_SETTINGS_LANG);
}

export function normalizeQuizPageSettings(properties = {}) {
  const p = properties && typeof properties === "object" ? properties : {};
  const d = DEFAULT_QUIZ_PAGE_SETTINGS;
  const rawDelay = p.quiz_default_delay;
  const hasDelay = rawDelay !== undefined && rawDelay !== null && rawDelay !== "" && Number.isFinite(Number(rawDelay));
  return {
    defaultTimeLimit: toInt(p.quiz_default_time, d.defaultTimeLimit, 0, 3600),
    answerDelay: toInt(rawDelay, d.answerDelay, 0, 120),
    ...(hasDelay ? { answerDelayExplicit: true } : {}),
    speedBonus: toBool(p.quiz_speed_bonus, d.speedBonus),
    autoAdvance: toBool(p.quiz_auto_advance, d.autoAdvance),
    autoAdvanceSeconds: Math.max(1, Math.min(120, toInt(p.quiz_auto_advance_seconds, d.autoAdvanceSeconds, -99999, 99999))),
    scoring: p.quiz_scoring === "all_or_nothing" ? "all_or_nothing" : d.scoring,
    sounds: toBool(p.quiz_sounds, d.sounds),
    intro: toBool(p.quiz_intro_animate, d.intro),
    roundVote: toBool(p.quiz_round_vote, d.roundVote),
    shuffleQuestions: toBool(p.quiz_shuffle_questions, d.shuffleQuestions),
    shuffleAnswers: toBool(p.quiz_shuffle_answers, d.shuffleAnswers),
    theme: typeof p.quiz_theme === "string" ? p.quiz_theme.trim() : d.theme,
    backgroundImage: typeof p.quiz_background === "string" ? p.quiz_background.trim() : d.backgroundImage,
  };
}

export function normalizeQuizQuestionSettings(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  if (typeof raw.round === "string" && raw.round.trim()) out.round = raw.round.trim().slice(0, 80);
  if (raw.roundTime !== undefined && raw.roundTime !== null && raw.roundTime !== "") {
    const rt = toInt(raw.roundTime, NaN, 0, 3600);
    if (Number.isFinite(rt)) out.roundTime = rt;
  }
  if (typeof raw.icon === "string" && raw.icon.trim()) out.icon = raw.icon.trim().slice(0, 40);
  if (raw.backgroundDim !== undefined && raw.backgroundDim !== null && raw.backgroundDim !== "") {
    const dim = Number(raw.backgroundDim);
    if (Number.isFinite(dim) && dim >= 0 && dim <= 100) out.backgroundDim = Math.round(dim);
  }
  if (raw.type === "single" || raw.type === "multiple" || raw.type === "number" || raw.type === "ordering" || raw.type === "date" || raw.type === "memory") out.type = raw.type;
  if (raw.askType === "single" || raw.askType === "multiple" || raw.askType === "number" || raw.askType === "ordering" || raw.askType === "date") out.askType = raw.askType;
  if (raw.showTime !== undefined && raw.showTime !== null && raw.showTime !== "") {
    const st = toInt(raw.showTime, NaN, 0, 3600);
    if (Number.isFinite(st)) out.showTime = st;
  }
  if (raw.type === "ordering" || raw.items !== undefined) {
    if (Array.isArray(raw.items) && raw.items.length) {
      const items = raw.items.map((t) => (typeof t === "string" ? t.trim() : String(t?.text ?? "").trim())).filter(Boolean);
      if (items.length) out.items = items;
    }
  }
  if (raw.type === "date" || raw.precision !== undefined || raw.answer !== undefined) {
    if (DATE_PRECISIONS.includes(raw.precision)) out.precision = raw.precision;
  }
  if (raw.type === "number" || raw.type === "date" || raw.answer !== undefined) {
    if (raw.type === "date") {
      if (typeof raw.answer === "string" && raw.answer.trim()) out.answer = raw.answer.trim();
      else if (typeof raw.answer === "number" && Number.isFinite(raw.answer)) out.answer = raw.answer;
    } else if (raw.answer !== undefined && raw.answer !== null && raw.answer !== "") {
      const n = Number(raw.answer);
      if (Number.isFinite(n)) out.answer = n;
    }
    if (typeof raw.unit === "string" && raw.unit.trim()) out.unit = raw.unit.trim().slice(0, 16);
    if (raw.step !== undefined && raw.step !== null && raw.step !== "") {
      const st = Number(raw.step);
      if (Number.isFinite(st) && st > 0) out.step = st;
    }
    if (raw.min !== undefined && raw.min !== null && raw.min !== "") {
      const mn = Number(raw.min);
      if (Number.isFinite(mn)) out.min = mn;
    }
    if (raw.max !== undefined && raw.max !== null && raw.max !== "") {
      const mx = Number(raw.max);
      if (Number.isFinite(mx)) out.max = mx;
    }
    if (raw.thousands === false) out.thousands = false;
    if (raw.decimals !== undefined && raw.decimals !== null && raw.decimals !== "") {
      const d = toInt(raw.decimals, NaN, 0, 6);
      if (Number.isFinite(d)) out.decimals = d;
    }
    if (raw.input === "slider" || raw.input === "stepper") out.input = raw.input;
  }
  if (raw.timeLimit !== undefined && raw.timeLimit !== null && raw.timeLimit !== "") {
    const t = toInt(raw.timeLimit, NaN, 0, 3600);
    if (Number.isFinite(t)) out.timeLimit = t;
  }
  if (raw.answerDelay !== undefined && raw.answerDelay !== null && raw.answerDelay !== "") {
    const d = toInt(raw.answerDelay, NaN, 0, 120);
    if (Number.isFinite(d)) out.answerDelay = d;
  }
  if (raw.scoring === "partial" || raw.scoring === "all_or_nothing" || raw.scoring === "proximity" || raw.scoring === "closest" || raw.scoring === "exact") out.scoring = raw.scoring;
  if (raw.points !== undefined && raw.points !== null && raw.points !== "") {
    const pts = Number(raw.points);
    if (Number.isFinite(pts) && pts >= 0 && pts <= 1000000) out.points = Math.round(pts);
  }
  if (typeof raw.id === "string" && raw.id.trim()) out.id = raw.id.trim().slice(0, 64);
  if (typeof raw.explanation === "string" && raw.explanation.trim()) out.explanation = raw.explanation.trim().slice(0, 1000);
  if (typeof raw.backgroundImage === "string" && raw.backgroundImage.trim()) out.backgroundImage = raw.backgroundImage.trim().slice(0, 500);
  if (raw.videoStart !== undefined && raw.videoStart !== null && raw.videoStart !== "") {
    const v = toInt(raw.videoStart, NaN, 0, 86400);
    if (Number.isFinite(v)) out.videoStart = v;
  }
  if (raw.videoEnd !== undefined && raw.videoEnd !== null && raw.videoEnd !== "") {
    const v = toInt(raw.videoEnd, NaN, 0, 86400);
    if (Number.isFinite(v)) out.videoEnd = v;
  }
  return out;
}

export function parseQuizSettingsBlock(block) {
  if (!isQuizSettingsBlock(block)) return null;
  try {
    return normalizeQuizQuestionSettings(JSON.parse(block.text || ""));
  } catch {
    return null;
  }
}

export function serializeQuizQuestionSettings(settings) {
  const normalized = normalizeQuizQuestionSettings(settings || {});
  if (!Object.keys(normalized).length) return "";
  return JSON.stringify(normalized, null, 2);
}

/** True when the fenced ```quiz block marks a round separator. */
export function isRoundSettings(block) {
  if (!isQuizSettingsBlock(block)) return false;
  try {
    const raw = JSON.parse(block.text || "");
    return !!(raw && typeof raw === "object" && typeof raw.round === "string" && raw.round.trim());
  } catch { return false; }
}

function isMeaningfulBlock(block) {
  if (!block || typeof block !== "object") return false;
  if (block.type === "divider" || block.type === "step") return false;
  if (isQuizSettingsBlock(block)) return false;
  if (typeof block.text === "string") return block.text.trim() !== "";
  return true;
}

function splitQuestionRanges(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const ranges = [];
  let start = 0;
  let has = false;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b && b.type === "divider") {
      if (has) ranges.push({ start, end: i });
      start = i + 1;
      has = false;
    } else if (isMeaningfulBlock(b)) {
      has = true;
    }
  }
  if (has) ranges.push({ start, end: list.length });
  return ranges;
}

export function splitQuestions(blocks) {
  return splitQuestionRanges(blocks).map((r) => blocks.slice(r.start, r.end));
}

const REMOTE_VIDEO_RE = /\.(mp4|webm|mov|m4v|ogv|ogg)(\?|#|$)/i;
const REMOTE_IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)(\?|#|$)/i;

function mediaFromBlock(block) {
  if (!block || typeof block !== "object") return null;
  if (block.type === "image") {
    const info = parseImageLine(block.text || "");
    return info ? { type: "image", path: info.path, alt: info.alt || "" } : null;
  }
  if (block.type === "video") {
    const info = parseVideoLine(block.text || "");
    return info ? { type: "video", path: info.path } : null;
  }
  if (block.type === "audio") {
    const info = parseAudioLine(block.text || "");
    return info ? { type: "audio", path: info.path } : null;
  }
  if (block.type === "code" && String(block.lang || "").trim().toLowerCase() === "chart") {
    const parsed = parseChartConfig(block.text || "");
    return parsed.ok ? { type: "chart", config: parsed.config } : { type: "chart", error: parsed.error };
  }
  if (block.type === "link") {
    const info = parseLinkLine(block.text || "");
    if (!info) return null;
    const yt = youtubeId(info.url);
    if (yt) {
      const range = youtubeRangeFromUrl(info.url);
      const start = parseYouTubeTime(info.meta?.start) ?? range.start;
      const end = parseYouTubeTime(info.meta?.end) ?? range.end;
      return {
        type: "video", url: info.url, youtubeId: yt,
        ...(start != null ? { start } : {}),
        ...(end != null && (start == null || end > start) ? { end } : {}),
      };
    }
    if (REMOTE_VIDEO_RE.test(info.url)) return { type: "video", url: info.url };
    if (REMOTE_IMAGE_RE.test(info.url)) return { type: "image", url: info.url, alt: info.meta?.title || "" };
    return null;
  }
  if (block.type === "paragraph" && typeof block.text === "string") {
    const url = isSingleUrl(block.text);
    if (!url) return null;
    const yt = youtubeId(url);
    if (yt) {
      const range = youtubeRangeFromUrl(url);
      return {
        type: "video", url, youtubeId: yt,
        ...(range.start != null ? { start: range.start } : {}),
        ...(range.end != null && (range.start == null || range.end > range.start) ? { end: range.end } : {}),
      };
    }
    if (REMOTE_VIDEO_RE.test(url)) return { type: "video", url };
    if (REMOTE_IMAGE_RE.test(url)) return { type: "image", url, alt: "" };
  }
  return null;
}

export function questionMediaFromBlocks(blocks) {
  const out = [];
  for (const b of Array.isArray(blocks) ? blocks : []) {
    const item = mediaFromBlock(b);
    if (item) out.push(item);
  }
  return out;
}

export function isQuizAnswerDelimiter(block) {
  return !!(block && (block.type === "paragraph" || block.type === "raw") && String(block.text || "").trim() === QUIZ_ANSWER_DELIMITER);
}

/** Collect a plain-text prompt for phone/web rendering and host overlays. */
export function promptTextFromBlocks(blocks) {
  const lines = [];
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || isQuizSettingsBlock(b) || isQuizAnswerDelimiter(b) || b.type === "divider" || b.type === "step" || b.type === "todo") continue;
    if (b.type === "image" || b.type === "video" || b.type === "audio" || b.type === "link") continue;
    if (b.type === "code" && String(b.lang || "").trim().toLowerCase() === "chart") continue;
    if (b.type === "paragraph" && isSingleUrl(b.text)) continue;
    if (typeof b.text === "string" && b.text.trim()) lines.push(b.text.trim());
    else if (b.type === "drawing") lines.push("[Drawing]");
    else if (b.type === "inlinedb") lines.push("[Database]");
  }
  return lines.join("\n");
}

/** Split a question prompt into the headline part (first text block) and the
 *  remaining paragraph blocks, so a paragraph below the question is not
 *  styled as another headline. */
export function splitPromptBlocks(blocks) {
  const lines = [];
  for (const b of Array.isArray(blocks) ? blocks : []) {
    if (!b || isQuizSettingsBlock(b) || isQuizAnswerDelimiter(b) || b.type === "divider" || b.type === "step" || b.type === "todo") continue;
    if (b.type === "image" || b.type === "video" || b.type === "audio" || b.type === "link") continue;
    if (b.type === "code" && String(b.lang || "").trim().toLowerCase() === "chart") continue;
    if (b.type === "paragraph" && isSingleUrl(b.text)) continue;
    if (typeof b.text === "string" && b.text.trim()) lines.push(b.text.trim());
    else if (b.type === "drawing") lines.push("[Drawing]");
    else if (b.type === "inlinedb") lines.push("[Database]");
  }
  if (!lines.length) return { lead: [], rest: [], text: "" };
  // A single block that itself has soft line breaks stays one headline part.
  return { lead: [lines[0]], rest: lines.slice(1), text: lines.join("\n") };
}

/** Resolve chart media into inline SVGs using a caller-provided table loader. */
export async function enrichQuizMedia(quiz, loadTable) {
  if (!quiz || !Array.isArray(quiz.questions)) return quiz;
  for (const q of quiz.questions) {
    for (const media of q.media || []) {
      if (media.type !== "chart" || media.svg || media.error) continue;
      const tableId = media.config && media.config.tableId;
      if (!tableId) { media.error = "Choose a database in Chart settings."; continue; }
      try {
        const table = await loadTable(tableId);
        const model = buildChartData(media.config, table);
        media.svg = renderChartSvg(model, media.config, { muted: "#8b90a0" });
      } catch (e) {
        media.error = String((e && e.message) || e);
      }
    }
  }
  return quiz;
}

function rebuildQuestionBlocks(groups) {
  const out = [];
  groups.forEach((group, i) => {
    if (!group || !group.length) return;
    if (out.length) out.push({ type: "divider" });
    out.push(...group);
  });
  return out;
}

/** Update a question's hidden ```quiz settings block in place. */
export function updateQuestionSettings(blocks, index, patch = {}) {
  const groups = splitQuestions(blocks).map((g) => [...g]);
  if (index < 0 || index >= groups.length) return blocks;
  const group = groups[index];
  const settingsIdx = group.findIndex((b) => isQuizSettingsBlock(b));
  const current = settingsIdx >= 0 ? parseQuizSettingsBlock(group[settingsIdx]) || {} : {};
  const merged = { ...current };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === null || v === undefined || v === "") delete merged[k];
    else merged[k] = v;
  }
  const normalized = normalizeQuizQuestionSettings(merged);
  const text = serializeQuizQuestionSettings(normalized);
  if (text) {
    const block = { type: "code", lang: QUIZ_SETTINGS_LANG, text };
    if (settingsIdx >= 0) group[settingsIdx] = block;
    else group.unshift(block);
  } else if (settingsIdx >= 0) {
    group.splice(settingsIdx, 1);
  }
  groups[index] = group;
  return rebuildQuestionBlocks(groups);
}

/** Split-group index for `questionIndex` (questions only; round separators are
 *  not counted as questions). Returns -1 when out of range. */
export function questionGroupIndex(blocks, questionIndex) {
  const groups = splitQuestions(blocks);
  const want = Math.trunc(Number(questionIndex));
  if (!Number.isFinite(want) || want < 0) return -1;
  let q = -1;
  for (let gi = 0; gi < groups.length; gi++) {
    if (groups[gi].some((b) => isRoundSettings(b))) continue;
    q++;
    if (q === want) return gi;
  }
  return -1;
}

/** Patch a question's hidden ```quiz settings block by question index (not
 *  split-group index), so callers working with parseQuizPage().questions stay
 *  correct when round separators are present. */
export function updateQuestionSettingsByQuestion(blocks, questionIndex, patch = {}) {
  const gi = questionGroupIndex(blocks, questionIndex);
  if (gi < 0) return blocks;
  return updateQuestionSettings(blocks, gi, patch);
}

/** Move a question up/down by delta (returns the original array for no-op). */
/**
 * Update the round settings block that immediately precedes question
 * `questionIndex` (the round title card for that question). Patches merge into
 * the existing round settings block; null/"" deletes a key (use round: null to
 * remove the round). Returns the original array for no-op.
 */
export function updateRoundSettings(blocks, questionIndex, patch = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  const groups = splitQuestions(list);
  let qIndex = -1;
  let roundGroupIndex = -1;
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    if (g.some((b) => isRoundSettings(b))) { roundGroupIndex = gi; continue; }
    qIndex++;
    if (qIndex === questionIndex) break;
  }
  if (qIndex !== questionIndex || roundGroupIndex < 0) return list;
  const group = [...groups[roundGroupIndex]];
  const sbIdx = group.findIndex((b) => isRoundSettings(b));
  if (sbIdx < 0) return list;
  const current = parseQuizSettingsBlock(group[sbIdx]) || {};
  const merged = { ...current };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === null || v === undefined || v === "") delete merged[k];
    else merged[k] = v;
  }
  if (typeof merged.round !== "string" || !merged.round.trim()) {
    // Removing the round title entirely turns the separator into an empty
    // group; remove the round settings block and its heading wrapper instead.
    return removeQuestion(list, roundGroupIndex);
  }
  const normalized = normalizeQuizQuestionSettings(merged);
  group[sbIdx] = { type: "code", lang: QUIZ_SETTINGS_LANG, text: JSON.stringify(normalized, null, 2) };
  groups[roundGroupIndex] = group;
  return rebuildQuestionBlocks(groups);
}

/**
 * Update the round settings block at splitQuestions group `groupIndex`.
 * Patches merge into the existing round settings block; null/"" deletes a key
 * (clearing `round` removes the whole separator). Returns the original array
 * for no-op.
 */
export function updateRoundSettingsAt(blocks, groupIndex, patch = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  const groups = splitQuestions(list);
  const gi = Math.trunc(Number(groupIndex));
  if (!Number.isFinite(gi) || gi < 0 || gi >= groups.length) return list;
  const group = [...groups[gi]];
  const sbIdx = group.findIndex((b) => isRoundSettings(b));
  if (sbIdx < 0) return list;
  const current = parseQuizSettingsBlock(group[sbIdx]) || {};
  const merged = { ...current };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === null || v === undefined || v === "") delete merged[k];
    else merged[k] = v;
  }
  if (typeof merged.round !== "string" || !merged.round.trim()) return removeQuestion(list, gi);
  group[sbIdx] = { type: "code", lang: QUIZ_SETTINGS_LANG, text: JSON.stringify(normalizeQuizQuestionSettings(merged), null, 2) };
  groups[gi] = group;
  return rebuildQuestionBlocks(groups);
}

export function moveQuestion(blocks, index, delta) {
  const groups = splitQuestions(blocks).map((g) => [...g]);
  const target = index + delta;
  if (index < 0 || index >= groups.length || target < 0 || target >= groups.length) return blocks;
  [groups[index], groups[target]] = [groups[target], groups[index]];
  return rebuildQuestionBlocks(groups);
}

function fisherYates(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Randomize the answer order of every question in a quiz page's blocks.
 * Answer blocks stay in their original positions around the `???` delimiter;
 * only their order (and therefore the displayed order) changes, so correct
 * answers remain correct (`[x]` stays `[x]`). Questions keep their order.
 */
export function shuffleQuestionAnswers(blocks, random = Math.random) {
  if (!Array.isArray(blocks) || !blocks.length) return blocks;
  const groups = splitQuestions(blocks).map((group) => {
    // Without an explicit ??? delimiter the parser falls back to all to-dos.
    const delimiterIdx = group.findIndex((b) => isQuizAnswerDelimiter(b));
    const fallback = delimiterIdx < 0;
    const answerRanges = [];
    const answerBlocks = [];
    for (let i = fallback ? 0 : delimiterIdx + 1; i < group.length; i++) {
      const b = group[i];
      if (b && b.type === "todo") {
        answerRanges.push(i);
        answerBlocks.push(group[i]);
      }
    }
    if (answerBlocks.length < 2) return [...group];
    const original = answerBlocks.map((b, i) => i);
    let mixed;
    let order;
    for (let attempt = 0; attempt < 8; attempt++) {
      order = fisherYates(original, random);
      mixed = order.map((i) => answerBlocks[i]);
      if (order.some((v, i) => v !== i) && !order.every((v, i) => v === original[original.length - 1 - i])) break;
    }
    const next = [...group];
    answerRanges.forEach((pos, i) => { next[pos] = mixed[i]; });
    return next;
  });
  return rebuildQuestionBlocks(groups);
}

/**
 * Insert a round separator before the question at `opts.beforeIndex` (default
 * 0, or after `opts.afterIndex`). Returns a new blocks array containing a
 * heading, the hidden round settings block and a `---` separator. The
 * separator pauses play on a round title card; `roundTime` (seconds) makes it
 * auto-resume, otherwise the host resumes manually.
 */
export function insertRoundSeparator(blocks, title = "Round", opts = {}) {
  const list = Array.isArray(blocks) ? blocks.slice() : [];
  const groups = splitQuestions(list);
  let at = opts.appendAtEnd ? list.length : 0;
  if (Number.isInteger(opts.beforeIndex) && opts.beforeIndex >= 0 && opts.beforeIndex < groups.length) {
    const g = groups[opts.beforeIndex];
    const first = g && g[0];
    const idx = first ? list.indexOf(first) : -1;
    at = idx >= 0 ? idx : list.length;
  } else if (Number.isInteger(opts.afterIndex) && opts.afterIndex >= 0 && opts.afterIndex < groups.length) {
    const g = groups[opts.afterIndex];
    const last = g && g[g.length - 1];
    const idx = last ? list.indexOf(last) : -1;
    at = idx >= 0 ? idx + 1 : list.length;
  }
  const sep = [];
  const settings = { round: String(title || "Round").trim() || "Round" };
  const rt = Number(opts.roundTime);
  if (Number.isFinite(rt)) settings.roundTime = Math.max(0, Math.min(3600, Math.round(rt)));
  if (typeof opts.backgroundImage === "string" && opts.backgroundImage.trim()) settings.backgroundImage = opts.backgroundImage.trim();
  if (typeof opts.icon === "string" && opts.icon.trim()) settings.icon = opts.icon.trim().slice(0, 40);
  const dim = Number(opts.backgroundDim);
  if (Number.isFinite(dim) && dim >= 0 && dim <= 100) settings.backgroundDim = Math.round(dim);
  sep.push({ type: "h2", text: settings.round });
  sep.push({ type: "code", lang: QUIZ_SETTINGS_LANG, text: JSON.stringify(settings, null, 2) });
  if (at < list.length) sep.push({ type: "divider" });
  // If inserting before a group that already has a divider before it, the new
  // separator's trailing divider splits the previous group correctly; avoid
  // double dividers by dropping one if the block just before `at` is a divider
  // and the separator will be placed right after it.
  const before = at > 0 ? list[at - 1] : null;
  if (before && before.type === "divider" && sep.length && sep[sep.length - 1].type === "divider" && at >= list.length) sep.pop();
  if (at >= list.length && list.length && list[list.length - 1] && list[list.length - 1].type !== "divider") sep.unshift({ type: "divider" });
  const out = [...list.slice(0, at), ...sep, ...list.slice(at)];
  return out;
}

/** Delete a whole question and its separators (returns original for no-op). */
export function removeQuestion(blocks, index) {
  const groups = splitQuestions(blocks).map((g) => [...g]);
  if (index < 0 || index >= groups.length) return blocks;
  groups.splice(index, 1);
  return rebuildQuestionBlocks(groups);
}

function parseQuestion(blocks, index, pageSettings) {
  const settingsBlock = blocks.find((b) => isQuizSettingsBlock(b));
  let rawSettings = {};
  let settings = {};
  let settingsError = "";
  if (settingsBlock) {
    const parsed = parseQuizSettingsBlock(settingsBlock);
    if (parsed) {
      settings = parsed;
      try { rawSettings = JSON.parse(settingsBlock.text || ""); } catch { rawSettings = {}; }
    } else settingsError = "invalid quiz settings block";
  }
  // Delimiters split the group. Normal questions have one `???` (prompt |
  // answers); memory questions have two (show content | question | answers).
  const delimiterIdxs = [];
  blocks.forEach((b, i) => { if (isQuizAnswerDelimiter(b)) delimiterIdxs.push(i); });
  const delimiterIdx = delimiterIdxs.length ? delimiterIdxs[0] : -1;
  const isMemory = settings.type === "memory";
  const secondDelimiterIdx = isMemory && delimiterIdxs.length > 1 ? delimiterIdxs[1] : -1;
  const afterBlocks = (from) => (from >= 0 ? blocks.slice(from + 1) : blocks);
  const contentBlocksBefore = (upTo) => blocks.filter((b, i) => !isQuizSettingsBlock(b) && b && b.type !== "divider" && b.type !== "todo"
    && (upTo < 0 || i < upTo));
  // Show blocks: before the first `???` for memory (the rest of the question
  // is between the two `???`). For normal questions prompt blocks are before
  // the single delimiter.
  const showBlocks = isMemory ? contentBlocksBefore(delimiterIdx) : [];
  // Choice answers follow the last delimiter; non-choice asks (number /
  // ordering / date) need no answers, so a single `???` separates show from
  // the question.
  const answerStartIdx = isMemory ? (secondDelimiterIdx >= 0 ? secondDelimiterIdx : delimiterIdx) : delimiterIdx;
  const answerBlocks = afterBlocks(answerStartIdx).filter((b) => b && b.type === "todo");
  const options = answerBlocks
    .filter((b) => String(b.text || "").trim())
    .map((b, i) => ({ id: `o${i + 1}`, text: String(b.text).trim(), correct: b.checked === true }));
  const correctCount = options.filter((o) => o.correct).length;
  const backgroundImageOverride = settings.backgroundImage || "";
  const errors = [];
  if (settingsError) errors.push(settingsError);
  // The ask type: memory questions wrap another question type (settings
  // `askType`, else inferred from the answer options).
  const askType = isMemory
    ? (["single", "multiple", "number", "ordering", "date"].includes(settings.askType) ? settings.askType : (correctCount > 1 ? "multiple" : "single"))
    : (settings.type || (correctCount > 1 ? "multiple" : "single"));
  const isChoiceAsk = askType === "single" || askType === "multiple";
  const promptBlocks = isMemory
    ? (secondDelimiterIdx >= 0
        ? blocks.filter((b, i) => !isQuizSettingsBlock(b) && b && b.type !== "divider" && b.type !== "todo" && i > delimiterIdx && i < secondDelimiterIdx)
        : (isChoiceAsk ? [] : blocks.filter((b, i) => !isQuizSettingsBlock(b) && b && b.type !== "divider" && b.type !== "todo" && i > delimiterIdx)))
    : contentBlocksBefore(delimiterIdx);
  let type = isMemory ? "memory" : askType;
  const isNumber = askType === "number";
  const isOrdering = askType === "ordering";
  const isDate = askType === "date";
  let orderingItems = [];
  if (isOrdering) {
    // Ordering items come from the settings `items` array; when absent, fall
    // back to the prompt list blocks (bullets/numbered/headings) so items can
    // also be edited as normal blocks.
    let texts = Array.isArray(settings.items) ? settings.items.map((t) => String(t || "").trim()).filter(Boolean) : [];
    if (!texts.length) {
      texts = promptBlocks
        .filter((b) => b && (b.type === "bullet" || b.type === "numbered" || b.type === "h3" || b.type === "h4") && String(b.text || "").trim())
        .map((b) => String(b.text).trim());
    }
    orderingItems = texts.map((text, i) => ({ id: `i${i + 1}`, text, index: i }));
    if (orderingItems.length < 3) errors.push("ordering question needs at least three items");
  }
  if (isDate) {
    const prec = DATE_PRECISIONS.includes(settings.precision) ? settings.precision : null;
    if (!prec) errors.push("date question needs a precision (century, decade, year, month or day)");
    const answer = parseDateAnswer(settings.answer);
    if (!answer) {
      const rawYear = typeof settings.answer === "number" ? settings.answer : Number(String(settings.answer ?? "").split("-").slice(0, 2).join("-").replace(/^-(\d)/, "-$1"));
      if (Number.isFinite(rawYear) && (rawYear < DATE_MIN_YEAR || rawYear > DATE_MAX_YEAR)) errors.push("date question answer is out of range");
      else errors.push("date question needs a valid answer date");
    }
    if (settings.min !== undefined && settings.max !== undefined && settings.min > settings.max) errors.push("date question min is greater than max");
  }
  if (isMemory) {
    const showText = promptTextFromBlocks(showBlocks);
    const showMedia = questionMediaFromBlocks(showBlocks);
    if (!String(showText || "").trim() && !showMedia.length) errors.push("memory question needs show content before the first ???");
    const askText = promptTextFromBlocks(promptBlocks);
    const askMedia = questionMediaFromBlocks(promptBlocks);
    if (!String(askText || "").trim() && !askMedia.length) {
      errors.push(isChoiceAsk ? "memory question needs a question between the first and second ???" : "memory question needs a question after the first ???");
    }
    if (isChoiceAsk && secondDelimiterIdx < 0) errors.push("memory question needs a second ??? before its answer options");
  }
  if (isNumber) {
    if (typeof settings.answer !== "number" || !Number.isFinite(settings.answer)) errors.push("number question needs a numeric answer");
    if (settings.min !== undefined && settings.max !== undefined && settings.min > settings.max) errors.push("number question min is greater than max");
    let step = settings.step !== undefined ? settings.step : 1;
    if (!Number.isFinite(step) || step <= 0) step = 1;
    // Number questions ignore leftover answer to-do blocks (so switching a
    // question to number and back to single/multiple keeps the options).
  } else if (!isOrdering && !isDate) {
    if (isMemory && !promptTextFromBlocks(promptBlocks).trim() && !questionMediaFromBlocks(promptBlocks).length) {
      // missing ask prompt already reported above
    } else {
      if (options.length < 2) errors.push("needs at least two answer options");
      if (correctCount < 1) errors.push("needs at least one correct answer");
      if (askType === "single" && correctCount !== 1) errors.push("single-answer question needs exactly one correct answer");
      if (askType === "multiple" && correctCount < 2) errors.push("multiple-answer question needs at least two correct answers");
    }
  }
  const qid = settings.id || `q${index + 1}`;
  const videoStartOverride = settings.videoStart !== undefined ? settings.videoStart : null;
  const videoEndOverride = settings.videoEnd !== undefined ? settings.videoEnd : null;
  let appliedVideoOverride = false;
  const media = questionMediaFromBlocks(promptBlocks).map((m) => {
    if (appliedVideoOverride || m.type !== "video" || !m.youtubeId) return m;
    appliedVideoOverride = true;
    const next = { ...m };
    if (videoStartOverride !== null) next.start = videoStartOverride;
    if (videoEndOverride !== null && (next.start == null || videoEndOverride > next.start)) next.end = videoEndOverride;
    return next;
  });
  const firstYouTube = media.find((m) => m.type === "video" && m.youtubeId);
  const promptText = promptTextFromBlocks(promptBlocks);
  const mediaVideo = media.some((m) => m.type === "video");
  let answerDelay;
  if (settings.answerDelay !== undefined) answerDelay = settings.answerDelay;
  else if (pageSettings.answerDelayExplicit) answerDelay = pageSettings.answerDelay ?? 0;
  else if (!mediaVideo) answerDelay = defaultTextAnswerDelay(promptText);
  else answerDelay = pageSettings.answerDelay ?? 0;
  return {
    id: qid,
    index,
    type,
    ...(isMemory ? {
      askType,
      showTime: settings.showTime !== undefined ? settings.showTime : DEFAULT_MEMORY_SHOW_TIME,
      showBlocks,
      showText: promptTextFromBlocks(showBlocks),
      showMedia: questionMediaFromBlocks(showBlocks),
    } : {}),
    promptBlocks,
    promptText,
    media,
    videoStart: firstYouTube && firstYouTube.start != null ? firstYouTube.start : null,
    videoEnd: firstYouTube && firstYouTube.end != null ? firstYouTube.end : null,
    videoStartOverride,
    videoEndOverride,
    hasDelimiter: isMemory ? delimiterIdxs.length >= (askType === "single" || askType === "multiple" ? 2 : 1) : delimiterIdx >= 0,
    options: isNumber || isOrdering || isDate ? [] : options,
    correctCount: isNumber || isOrdering || isDate ? 0 : correctCount,
    ...(isOrdering ? {
      items: orderingItems,
    } : {}),
    ...(isDate ? {
      precision: DATE_PRECISIONS.includes(settings.precision) ? settings.precision : "year",
      // The answer is kept as the raw date string ("1969-07-20", "1969-07",
      // 1969, "1960s") plus its parsed date at this precision; the room snaps
      // a richer date down to the question's precision.
      answer: typeof rawSettings.answer === "string" ? rawSettings.answer.trim()
        : typeof rawSettings.answer === "number" && Number.isFinite(rawSettings.answer) ? rawSettings.answer
        : settings.answer ?? null,
      parsedDate: settings.precision === "century"
        ? parseDateAnswer(centuryMidpoint(parseDateAnswer(settings.answer)?.year))
        : parseDateAnswer(settings.answer),
      min: typeof settings.min === "number" && Number.isFinite(settings.min) ? settings.min : null,
      max: typeof settings.max === "number" && Number.isFinite(settings.max) ? settings.max : null,
    } : {}),
    ...(isNumber ? {
      answer: typeof settings.answer === "number" && Number.isFinite(settings.answer) ? settings.answer : null,
      unit: settings.unit || "",
      step: Number.isFinite(Number(settings.step)) && Number(settings.step) > 0 ? Number(settings.step) : 1,
      min: typeof settings.min === "number" && Number.isFinite(settings.min) ? settings.min : null,
      max: typeof settings.max === "number" && Number.isFinite(settings.max) ? settings.max : null,
      thousands: settings.thousands !== false,
      decimals: settings.decimals !== undefined ? settings.decimals : null,
      input: settings.input === "slider" ? "slider" : "stepper",
    } : {}),
    timeLimit: settings.timeLimit !== undefined ? settings.timeLimit : pageSettings.defaultTimeLimit,
    answerDelay,
    scoring: isNumber
      ? (settings.scoring === "proximity" || settings.scoring === "closest" || settings.scoring === "all_or_nothing" || settings.scoring === "partial" ? settings.scoring : "closest")
      : isOrdering
        ? (settings.scoring === "partial" ? "partial" : "exact")
        : isDate
          ? (settings.scoring === "closest" ? "closest" : "proximity")
          : (settings.scoring || pageSettings.scoring),
    scoringOverride: settings.scoring || "",
    points: settings.points !== undefined ? settings.points : 1000,
    explanation: settings.explanation || "",
    backgroundImage: backgroundImageOverride || pageSettings.backgroundImage || "",
    backgroundImageOverride,
    valid: errors.length === 0,
    error: errors.join("; "),
  };
}

export function parseQuizPage(pageData = {}) {
  const blocks = Array.isArray(pageData.blocks) ? pageData.blocks : [];
  const settings = normalizeQuizPageSettings(pageData.properties || {});
  const groups = splitQuestions(blocks);
  const questions = [];
  const rounds = [];
  const errors = [];
  const warnings = [];
  let pendingRound = null;
  let currentRound = "";
  const flushRound = (questionIndex) => {
    if (!pendingRound) return;
    pendingRound.questionIndex = questionIndex;
    rounds.push(pendingRound);
    pendingRound = null;
  };
  for (const qblocks of groups) {
    if (qblocks.some((b) => isRoundSettings(b))) {
      const sb = qblocks.find((b) => isRoundSettings(b));
      const raw = parseQuizSettingsBlock(sb) || {};
      const promptBlocks = qblocks.filter((b) => !isQuizSettingsBlock(b) && b && b.type !== "divider" && b.type !== "todo");
      const subtitle = promptTextFromBlocks(promptBlocks);
      const title = raw.round || subtitle || "Round";
      const media = questionMediaFromBlocks(promptBlocks);
      const timeLimit = Number.isFinite(Number(raw.roundTime)) ? Math.max(0, Math.round(Number(raw.roundTime))) : 0;
      if (pendingRound) pendingRound.questionIndex = null; // consecutive separators: earlier has no question
      pendingRound = {
        id: raw.id || `round${rounds.length + 1}`,
        title,
        subtitle,
        timeLimit,
        manual: timeLimit <= 0,
        backgroundImage: raw.backgroundImage || "",
        backgroundDim: typeof raw.backgroundDim === "number" && Number.isFinite(raw.backgroundDim) ? Math.max(0, Math.min(100, Math.round(raw.backgroundDim))) : null,
        icon: raw.icon || "",
        promptBlocks,
        media,
        questionIndex: null,
      };
      currentRound = title;
      continue;
    }
    const q = parseQuestion(qblocks, questions.length, settings);
    if (pendingRound) {
      q.roundStart = {
        title: pendingRound.title,
        subtitle: pendingRound.subtitle,
        timeLimit: pendingRound.timeLimit,
        backgroundImage: pendingRound.backgroundImage,
        backgroundDim: pendingRound.backgroundDim,
        icon: pendingRound.icon,
        media: pendingRound.media,
      };
      q.round = pendingRound.title;
      flushRound(q.index);
    } else {
      q.round = currentRound;
    }
    questions.push(q);
  }
  if (pendingRound) flushRound(null);
  const seen = new Set();
  for (const q of questions) {
    if (seen.has(q.id)) errors.push(`duplicate question id: ${q.id}`);
    seen.add(q.id);
    if (!q.valid) errors.push(`question ${q.index + 1}: ${q.error}`);
    if (!q.hasDelimiter && q.type !== "number" && q.type !== "ordering" && q.type !== "date" && q.type !== "memory") warnings.push(`question ${q.index + 1}: add ??? before the answers`);
  }
  if (!questions.length) errors.push("quiz has no questions");
  return { settings, questions, rounds, errors, warnings };
}

/** Describe how many answers a question expects (single, multiple or none marked). */
/** Copy shown on the question-type intro transition before a question starts.
 *  `kind` names the question type; `icon` is the display emoji, `title` the big
 *  headline, `hint` one line of guidance. Host and phone share this. */
export function quizIntroMeta(question) {
  const kind = quizAnswerExpectation(question).kind;
  if (kind === "number") {
    return { kind: "number", icon: "🎯", title: "Closest number", hint: "How close can you get? The closest guess wins!" };
  }
  if (kind === "ordering") {
    return { kind: "ordering", icon: "🔢", title: "Put in order", hint: "Arrange the items in the right order." };
  }
  if (kind === "date") {
    return { kind: "date", icon: "📅", title: "Pick a date", hint: "Drag the timeline — how close can you get?" };
  }
  if (kind === "multiple") {
    return { kind: "multiple", icon: "✅", title: "Multiple answers", hint: "Select every correct answer — more than one may apply." };
  }
  return { kind: "single", icon: "☝️", title: "Single answer", hint: "Choose exactly one answer." };
}

export function quizAnswerExpectation(question) {
  const q = question && typeof question === "object" ? question : {};
  const ask = quizAskType(q);
  if (ask === "number") {
    return {
      kind: "number",
      badge: "Closest guess",
      instruction: "Guess the number.",
    };
  }
  if (ask === "ordering") {
    return {
      kind: "ordering",
      badge: "Put in order",
      instruction: q.scoring === "partial" ? "Put the items in the right order — each item in the right place earns points." : "Put the items in the right order — only the exact order gets points.",
    };
  }
  if (ask === "date") {
    return {
      kind: "date",
      badge: "Pick a date",
      instruction: q.scoring === "closest" ? "Pick a date on the timeline — the closest date wins." : "Pick a date on the timeline — closer earns more points.",
    };
  }
  const hasCount = q.correctCount !== undefined && q.correctCount !== null;
  if (hasCount && Number(q.correctCount) <= 0) {
    return {
      kind: "none",
      badge: "No correct answer",
      instruction: "No correct answer marked — tick one for single-answer or two or more for multiple-answer.",
    };
  }
  if (ask === "multiple") {
    return {
      kind: "multiple",
      badge: "Multiple answers",
      instruction: "Select all correct answers — more than one may apply.",
    };
  }
  return {
    kind: "single",
    badge: "Single answer",
    instruction: "Choose exactly one answer.",
  };
}

/** The question type to ask: a memory question asks its wrapped `askType`. */
export function quizAskType(question) {
  const q = question && typeof question === "object" ? question : {};
  if (q.type === "memory") return ["single", "multiple", "number", "ordering", "date"].includes(q.askType) ? q.askType : "single";
  return q.type;
}

/** Short instruction shown under a closest-number question. */
export function numberGuessHint(question) {
  const q = question && typeof question === "object" ? question : {};
  return q.scoring === "proximity" ? "Guess the number — closer earns more points!" : "Guess the number!";
}

/** Safe inline markdown (bold, italic, code, strikethrough, links) for quiz prompts. */
export function renderQuizPromptHtml(text) {
  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
  const safeUrl = (raw) => {
    const s = String(raw ?? "").trim();
    return /^(https?:|mailto:)/i.test(s) ? s : null;
  };
  const placeholders = [];
  const put = (html) => {
    const token = `\u0000${placeholders.length}\u0000`;
    placeholders.push(html);
    return token;
  };
  let s = String(text ?? "");
  s = s.replace(/(`+)([\s\S]*?)\1/g, (_, _ticks, code) => put(`<code>${escapeHtml(String(code).trim())}</code>`));
  s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)]*\))+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
    const href = safeUrl(url);
    if (!href) return put(escapeHtml(label));
    return put(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
  });
  s = escapeHtml(s);
  s = s.replace(/~~([\s\S]+?)~~/g, (_m, inner) => put(`<del>${inner}</del>`));
  s = s.replace(/\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__/g, (_m, a, b, c) => (
    put(a != null ? `<strong><em>${a}</em></strong>` : b != null ? `<strong>${b}</strong>` : `<strong>${c}</strong>`)
  ));
  s = s.replace(/(^|[^*])\*(?!\s)([\s\S]+?)(?<!\s)\*(?!\*)/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
  s = s.replace(/(^|[^_\w])_(?!\s)([\s\S]+?)(?<!\s)_(?![\w])/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)] ?? "");
  return s;
}

/** Validate a quiz page with the same parser used by the editor and host
 *  presentation. Returns a compact structured report for the AI check tool. */
export function checkQuizPage(pageData = {}) {
  const page = pageData && typeof pageData === "object" ? pageData : {};
  const properties = page.properties && typeof page.properties === "object" ? page.properties : {};
  const isQuiz = properties.page_type === QUIZ_PAGE_TYPE;
  const blocks = Array.isArray(page.blocks) ? page.blocks : quizMarkdownToBlocks(String(page.body || ""));
  const parsed = parseQuizPage({ ...page, properties, blocks });
  const errors = [...parsed.errors];
  const warnings = [...parsed.warnings];
  if (!isQuiz) errors.unshift("page is not a quiz page (set properties.page_type to \"quiz\")");
  const rounds = (parsed.rounds || []).map((r) => ({
    id: r.id, title: r.title, subtitle: r.subtitle, timeLimit: r.timeLimit, manual: r.manual, questionIndex: r.questionIndex,
  }));
  const questions = parsed.questions.map((q) => {
    const ask = quizAskType(q);
    return {
    number: q.index + 1,
    ...(q.round ? { round: q.round } : {}),
    index: q.index,
    id: q.id,
    type: q.type,
    ...(q.type === "memory" ? {
      askType: ask,
      showTime: q.showTime,
      show: q.showText,
      showMediaTypes: (q.showMedia || []).map((m) => m.type).filter(Boolean),
      ...(q.hasDelimiter === false ? { hasShowQuestion: false } : {}),
    } : {}),
    prompt: q.promptText,
    mediaTypes: (q.media || []).map((m) => m.type).filter(Boolean),
    options: q.options.map((o) => ({ text: o.text, correct: o.correct })),
    correctCount: q.correctCount,
    ...(ask === "number" ? { answer: q.answer, unit: q.unit, step: q.step, min: q.min, max: q.max, thousands: q.thousands, decimals: q.decimals, input: q.input } : {}),
    ...(ask === "ordering" ? { items: q.items.map((it) => it.text), scoring: q.scoring } : {}),
    ...(ask === "date" ? {
      precision: q.precision,
      // The raw answer (e.g. "1989", "1960s", "1969-07-20") plus the parsed
      // target date formatted at the question's precision. Never format the
      // raw string as if it were a parsed date object — String("1989").year
      // is undefined, which used to print "NaN".
      answer: q.answer == null ? "" : q.answer,
      target: q.parsedDate ? formatDateAnswer(q.parsedDate.year, q.parsedDate.month, q.parsedDate.day, q.precision) : "",
      min: q.min, max: q.max,
    } : {}),
    hasDelimiter: q.hasDelimiter,
    timeLimit: q.timeLimit,
    answerDelay: q.answerDelay,
    scoring: q.scoring,
    points: q.points,
    valid: q.valid,
    error: q.error || "",
    };
  });
  for (const q of parsed.questions) {
    if (!String(q.promptText || "").trim() && !(Array.isArray(q.media) && q.media.length)) {
      warnings.push(`question ${q.index + 1}: prompt or media is empty`);
    }
  }
  const valid = isQuiz && errors.length === 0;
  return {
    isQuiz,
    valid,
    ready: valid && warnings.length === 0,
    questionCount: questions.length,
    errors,
    warnings,
    questions,
    rounds,
    settings: parsed.settings,
  };
}

/** Starter question blocks for a new Quiz page. */
export function defaultQuizBlocks() {
  return [
    { type: "h2", text: "Question 1" },
    { type: "paragraph", text: QUIZ_ANSWER_DELIMITER },
    { type: "todo", text: "Correct answer", checked: true },
    { type: "todo", text: "Wrong answer", checked: false },
    { type: "todo", text: "Wrong answer", checked: false },
  ];
}

function blockToQuizMarkdown(block) {
  const b = block || {};
  const t = String(b.text ?? "");
  const indent = "  ".repeat(Math.max(0, Number(b.depth) || 0));
  switch (b.type) {
    case "h1": return `# ${t}`;
    case "h2": return `## ${t}`;
    case "h3": return `### ${t}`;
    case "h4": return `#### ${t}`;
    case "bullet": return `${indent}- ${t}`;
    case "numbered": return `${indent}1. ${t}`;
    case "todo": return `${indent}[${b.checked ? "x" : " "}] ${t}`;
    case "quote": return `> ${t}`;
    case "spoiler": return "```spoiler\n" + t + "\n```";
    case "code": return "```" + (b.lang || "") + "\n" + t + "\n```";
    case "table": return "```table\n" + t + "\n```";
    case "divider": return "---";
    case "step": return "+++";
    case "paragraph": return isQuizAnswerDelimiter(b) ? QUIZ_ANSWER_DELIMITER : (t || "<!-- Space -->");
    case "raw": return isQuizAnswerDelimiter(b) ? QUIZ_ANSWER_DELIMITER : t;
    default: return t;
  }
}

/** Serialize quiz page blocks to compact, editable markdown. */
export function blocksToQuizMarkdown(blocks) {
  const groups = splitQuestions(blocks || []);
  const groupTexts = groups.map((group) => {
    let text = "";
    let lastType = "";
    for (const b of group) {
      if (!b) continue;
      const md = blockToQuizMarkdown(b);
      if (!md) continue;
      const isTodo = b.type === "todo";
      const mayAttach = (isTodo || isQuizAnswerDelimiter(b)) && ["todo", "delimiter"].includes(lastType);
      text += text ? (mayAttach ? "\n" : "\n\n") + md : md;
      lastType = isTodo ? "todo" : isQuizAnswerDelimiter(b) ? "delimiter" : b.type;
    }
    return text;
  });
  return groupTexts.filter(Boolean).join("\n\n---\n\n");
}

/** Parse the quiz markdown editor back into page blocks. */
export function quizMarkdownToBlocks(markdown) {
  return parseMarkdownBlocks(markdown || "");
}

function clamp01(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 1;
  return Math.max(0, Math.min(1, v));
}

/**
 * Score one answer. Partial credit earns an equal share per selected correct
 * answer; all-or-nothing requires the exact correct set. Speed bonus is a
 * linear 0.5–1.0 multiplier over the remaining question time.
 */
export function scoreQuizAnswer(question, selectedIds, remainingRatio = 1, pageSettings = {}) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const validIds = new Set(options.map((o) => String(o.id)));
  const selected = new Set((Array.isArray(selectedIds) ? selectedIds : []).map(String).filter((id) => validIds.has(id)));
  const correctIds = new Set(options.filter((o) => o.correct).map((o) => String(o.id)));
  const matched = [...selected].filter((id) => correctIds.has(id)).length;
  const wrong = [...selected].filter((id) => !correctIds.has(id)).length;
  const allCorrect = matched === correctIds.size && wrong === 0 && correctIds.size > 0;
  const points = Number.isFinite(Number(question?.points)) ? Math.max(0, Number(question.points)) : 1000;
  const scoring = question?.scoring || pageSettings?.scoring || "partial";
  let base = 0;
  if (quizAskType(question) === "single" || scoring === "all_or_nothing") {
    base = allCorrect ? points : 0;
  } else if (correctIds.size > 0) {
    base = (matched / correctIds.size) * points;
  }
  const useSpeed = pageSettings?.speedBonus !== false;
  const ratio = clamp01(remainingRatio);
  const factor = useSpeed ? 0.5 + 0.5 * ratio : 1;
  const earned = Math.round(base * factor);
  return {
    points: earned,
    basePoints: Math.round(base),
    correct: allCorrect,
    matched,
    totalCorrect: correctIds.size,
    selected: selected.size,
    wrong,
  };
}


function numberAnswerOf(question) {
  const n = Number(question && question.answer);
  return Number.isFinite(n) ? n : null;
}

/**
 * Format a numeric guess (or target) for display. `thousands` (default true)
 * adds locale grouping separators; `decimals` (0–6, optional) fixes the number
 * of decimal places; `unit` is appended after a space when present.
 */
export function formatGuessNumber(value, opts = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const thousands = opts.thousands !== false;
  const decimals = opts.decimals !== undefined && opts.decimals !== null && Number.isFinite(Number(opts.decimals)) ? Math.max(0, Math.min(6, Math.round(Number(opts.decimals)))) : null;
  let text;
  if (decimals !== null) {
    text = n.toFixed(decimals);
    if (thousands) {
      const [whole, frac] = text.split(".");
      text = groupThousands(whole) + (frac !== undefined ? "." + frac : "");
    }
  } else {
    const rounded = Math.round(n * 1000) / 1000;
    text = thousands ? rounded.toLocaleString("en-US") : String(rounded);
  }
  const unit = String(opts.unit || "").trim();
  return unit ? `${text} ${unit}` : text;
}

function groupThousands(text) {
  const neg = text.startsWith("-");
  const body = neg ? text.slice(1) : text;
  return (neg ? "-" : "") + body.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Slider bounds for a number question: uses min/max when set; otherwise
 *  derives a friendly range around the answer. */
export function numberSliderRange(question = {}) {
  const answer = numberAnswerOf(question);
  const step = Number.isFinite(Number(question.step)) && Number(question.step) > 0 ? Number(question.step) : 1;
  let min = typeof question.min === "number" && Number.isFinite(question.min) ? question.min : null;
  let max = typeof question.max === "number" && Number.isFinite(question.max) ? question.max : null;
  if (answer != null) {
    if (min == null && max == null) {
      const span = Math.max(step * 20, Math.abs(answer) * 0.5 || step * 20);
      min = Math.floor((answer - span) / step) * step;
      max = Math.ceil((answer + span) / step) * step;
      if (min > answer) min = answer;
      if (max < answer) max = answer;
    } else if (min == null) {
      min = Math.min(answer, max - step * 20);
    } else if (max == null) {
      max = Math.max(answer, min + step * 20);
      if (max <= answer) max = answer + step * 20;
    }
  }
  if (min == null && max == null) { min = 0; max = step * 100; }
  if (max <= min) max = min + step;
  return { min, max, step };
}

/**
 * Rank numeric "closest guess" answers against the question's target. The
 * closest guess(es) receive the full points; everyone else gets 0 (the prize
 * goes to the closest, as the question promises). Ties share the win. Speed
 * bonus scales the winner's points by remaining time like normal questions.
 */
export function scoreNumberGuesses(question, guesses, pageSettings = {}, remainingRatio = 1, perGuess = null) {
  const target = numberAnswerOf(question);
  const list = (Array.isArray(guesses) ? guesses : [])
    .map((g) => ({ ...g, value: Number(g && g.value), distance: Number.isFinite(Number(g && g.value)) && target != null ? Math.abs(Number(g.value) - target) : Infinity }))
    .filter((g) => g.id != null);
  if (target == null || !list.length) return { target, winnerIds: [], results: [] };
  const finite = list.filter((g) => Number.isFinite(g.distance));
  const minDist = finite.length ? Math.min(...finite.map((g) => g.distance)) : Infinity;
  const winnerIds = finite.filter((g) => g.distance === minDist).map((g) => g.id);
  const points = Number.isFinite(Number(question && question.points)) ? Math.max(0, Number(question.points)) : 1000;
  const useSpeed = pageSettings && pageSettings.speedBonus !== false;
  const ratio = Math.max(0, Math.min(1, Number.isFinite(Number(remainingRatio)) ? Number(remainingRatio) : 1));
  const factor = useSpeed ? 0.5 + 0.5 * ratio : 1;
  const results = list.map((g) => {
    const winner = winnerIds.includes(g.id);
    const at = typeof perGuess === "function" ? perGuess(g.id) : null;
    const guessRatio = useSpeed && at != null && question && question.timeLimit > 0 && typeof at.startedAt === "number" && typeof at.deadlineAt === "number"
      ? Math.max(0, Math.min(1, (at.deadlineAt - Number(at.at || at.startedAt)) / (question.timeLimit * 1000)))
      : ratio;
    const f = useSpeed ? 0.5 + 0.5 * guessRatio : 1;
    const proximity = question && question.scoring === "proximity";
    let base = winner ? points : 0;
    if (!winner && proximity && Number.isFinite(g.distance) && Number.isFinite(minDist)) {
      base = minDist > 0 ? (points * minDist) / g.distance : 0;
    }
    const earned = Math.round(base * f);
    return { id: g.id, name: g.name || "", value: g.value, distance: Number.isFinite(g.distance) ? g.distance : null, winner, points: earned, correct: winner, matched: winner ? 1 : 0 };
  });
  return { target, winnerIds, results };
}

// ---------------------------------------------------------------------------
// Ordering questions ("Put these in the right order")
// ---------------------------------------------------------------------------

/** Item ids in the correct order for an ordering question. */
export function orderingItemIds(question) {
  const items = Array.isArray(question && question.items) ? question.items : [];
  return items
    .slice()
    .sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0))
    .map((it) => String(it.id));
}

/**
 * Score an ordering answer (`order` is the player's list of item ids).
 * `exact` awards full points only when the order matches; `partial`
 * awards points × (items in the correct position / total items).
 */
export function scoreOrderingAnswer(question, order, remainingRatio = 1, pageSettings = {}) {
  const correct = orderingItemIds(question);
  const given = (Array.isArray(order) ? order : []).map(String);
  const total = correct.length;
  const placed = given.length > 0 && given.length <= total && new Set(given).size === given.length && given.every((id) => correct.includes(id));
  let matched = 0;
  const hits = new Array(total).fill(false);
  if (placed) {
    for (let i = 0; i < given.length; i++) if (given[i] === correct[i]) { matched++; hits[i] = true; }
  }
  const allCorrect = total > 0 && matched === total;
  const points = Number.isFinite(Number(question && question.points)) ? Math.max(0, Number(question.points)) : 1000;
  const scoring = question && question.scoring === "partial" ? "partial" : "exact";
  let base = 0;
  if (allCorrect) base = points;
  else if (scoring === "partial" && placed && total > 0) base = (matched / total) * points;
  const useSpeed = pageSettings && pageSettings.speedBonus !== false;
  const ratio = Math.max(0, Math.min(1, Number.isFinite(Number(remainingRatio)) ? Number(remainingRatio) : 1));
  const factor = useSpeed ? 0.5 + 0.5 * ratio : 1;
  return {
    points: Math.round(base * factor),
    basePoints: Math.round(base),
    correct: allCorrect,
    matched,
    hits,
    placed,
    totalCorrect: total,
    scoring,
  };
}

// ---------------------------------------------------------------------------
// Date questions ("Pick a date" on a timeline)
// ---------------------------------------------------------------------------

export const DATE_PRECISIONS = ["century", "decade", "year", "month", "day"];
export const DATE_MIN_YEAR = 1;
export const DATE_MAX_YEAR = 2100;

const DAY_MS = 24 * 60 * 60 * 1000;
const PRECISION_UNIT_MS = Object.freeze({
  century: 365.25 * DAY_MS * 100,
  decade: 365.25 * DAY_MS * 10,
  year: 365.25 * DAY_MS,
  month: 30.4375 * DAY_MS,
  day: DAY_MS,
});

/** Approximate length of one step of `precision` in milliseconds. */
export function datePrecisionUnitMs(precision) {
  return PRECISION_UNIT_MS[precision] || PRECISION_UNIT_MS.year;
}

/** Proximity tolerance for a date question: half a unit of its precision. */
export function dateToleranceMs(precision) {
  return datePrecisionUnitMs(precision) * 0.5;
}

function utcMs(year, month = 1, day = 1) {
  const y = Math.max(DATE_MIN_YEAR, Math.min(DATE_MAX_YEAR + 1, Math.trunc(Number(year))));
  const d = new Date(0);
  d.setUTCFullYear(y, Math.max(0, Math.min(11, Math.trunc(Number(month) || 1) - 1)), Math.max(1, Math.min(31, Math.trunc(Number(day) || 1))));
  d.setUTCHours(12, 0, 0, 0); // noon UTC so local time zones do not shift the day
  return { ms: d.getTime(), date: d };
}

/**
 * Parse a date answer or guess ("-500", "440", "1969-07-20", "1969-07",
 * "1960s", "1900s", a number or a Date) into `{ year, month, day, ms }`.
 */
export function parseDateAnswer(value) {
  let year = null, month = 1, day = 1;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const d = new Date(value.getTime());
    d.setUTCHours(12, 0, 0, 0);
    year = d.getUTCFullYear(); month = d.getUTCMonth() + 1; day = d.getUTCDate();
  } else if (typeof value === "number" && Number.isFinite(value)) {
    year = Math.trunc(value);
  } else if (typeof value === "string") {
    const s = value.trim();
    let m = /^(-?\d{1,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(s);
    if (m) {
      year = Number(m[1]); month = m[2] ? Number(m[2]) : 1; day = m[3] ? Number(m[3]) : 1;
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    } else {
      m = /^(\d{3,4})s$/i.exec(s);
      if (!m) return null;
      const decade = Number(m[1]) - (Number(m[1]) % 10);
      year = decade; // the instant at the start of the decade (also the decade's midpoint convention for centuries)
    }
  }
  if (year == null || !Number.isFinite(year)) return null;
  if (year < DATE_MIN_YEAR || year > DATE_MAX_YEAR) return null;
  const { ms, date } = utcMs(year, month, day);
  return { year, month, day, ms };
}

/** The representative instant of the century containing `year` (1400s → 1450). */
export function centuryMidpoint(year) {
  const y = Math.trunc(Number(year));
  if (!Number.isFinite(y)) return y;
  return Math.floor(y / 100) * 100 + 50;
}

/** Format a date at the question's precision: "1969", "1969-07", "1969-07-20", "1969-07-20", "1960s", "20th c.". */
export function formatDateAnswer(year, month, day, precision = "year") {
  const y = Math.trunc(Number(year));
  const mm = String(Math.max(1, Math.min(12, Math.trunc(Number(month) || 1)))).padStart(2, "0");
  const dd = String(Math.max(1, Math.min(31, Math.trunc(Number(day) || 1)))).padStart(2, "0");
  if (precision === "century") {
    const start = Math.floor(y / 100) * 100;
    return `${start}s`;
  }
  if (precision === "decade") return `${Math.floor(y / 10) * 10}s`;
  if (precision === "month") return `${y}-${mm}`;
  if (precision === "day") return `${y}-${mm}-${dd}`;
  return String(y);
}

/** Timeline bounds for a date question: uses min/max when set; derives a
 *  friendly range around the answer otherwise. */
export function dateTimelineRange(question = {}) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const answer = parseDateAnswer(question.answer);
  let min = typeof question.min === "number" && Number.isFinite(question.min) ? question.min : null;
  let max = typeof question.max === "number" && Number.isFinite(question.max) ? question.max : null;
  const ay = answer ? answer.year : 2000;
  const spanByPrecision = { century: 200, decade: 60, year: 20, month: 10, day: 4 }[precision] || 20;
  if (min == null && max == null) { min = ay - spanByPrecision; max = ay + spanByPrecision; }
  else if (min == null) min = max - spanByPrecision * 2;
  else if (max == null) max = min + spanByPrecision * 2;
  min = Math.max(DATE_MIN_YEAR, Math.round(min));
  max = Math.min(DATE_MAX_YEAR, Math.round(max));
  if (max <= min) max = min + 1;
  return { min, max, precision, step: max - min > 100 ? (max - min) / 100 : 1 };
}

/** Days in a calendar month (Gregorian leap years; handles year 0/1). */
export function daysInDateMonth(year, month) {
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month) || 1)));
  const y = Math.trunc(Number(year) || 0);
  if (m === 2) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return leap ? 29 : 28;
  }
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Snap a year to the start of the unit of `precision`. */
export function snapDateYear(year, precision) {
  const y = Math.trunc(Number(year) || 0);
  if (precision === "century") return Math.floor(y / 100) * 100;
  if (precision === "decade") return Math.floor(y / 10) * 10;
  return y;
}

/** Coerce any input (picked value, raw text, number) into the canonical
 *  answer string at `precision`, clamped to the question's timeline range. */
export function normalizePickedDate(question = {}, value, fallbackYear = null) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const tl = dateTimelineRange(question);
  let parsed = parseDateAnswer(value);
  if (!parsed && fallbackYear != null && Number.isFinite(Number(fallbackYear))) {
    parsed = parseDateAnswer(`${snapDateYear(Number(fallbackYear), precision)}-01-01`);
  }
  const base = parsed || { year: Math.round((tl.min + tl.max) / 2), month: 1, day: 1 };
  let year = snapDateYear(Math.max(tl.min, Math.min(tl.max, base.year)), precision);
  if (year > tl.max) year = snapDateYear(tl.max, precision);
  year = Math.max(tl.min, Math.min(tl.max, year));
  if (precision === "century" || precision === "decade" || precision === "year") {
    return formatDateAnswer(year, 1, 1, precision);
  }
  const month = Math.max(1, Math.min(12, Math.trunc(Number(base.month) || 1)));
  const day = Math.max(1, Math.min(daysInDateMonth(year, month), Math.trunc(Number(base.day) || 1)));
  return formatDateAnswer(year, month, day, precision);
}

/** Step a picked date by one unit of the question's precision (calendar
 *  aware for months and days), keeping it inside the timeline range. */
export function datePickerStep(question = {}, value, direction = 1) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const tl = dateTimelineRange(question);
  const cur = parseDateAnswer(value) || { year: Math.round((tl.min + tl.max) / 2), month: 1, day: 1 };
  const dir = Math.sign(Number(direction)) || 1;
  if (precision === "day") {
    const d = new Date(0);
    d.setUTCFullYear(cur.year, cur.month - 1, cur.day);
    d.setUTCHours(12, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + dir);
    const next = parseDateAnswer(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`);
    // Year bounds come from the year-level timeline; clamp explicitly on day
    // stepping so a day near the edge of the range does not snap back.
    const lo = parseDateAnswer(`${tl.min}-01-01`), hi = parseDateAnswer(`${tl.max}-12-31`);
    if (!next) return normalizePickedDate(question, { year: cur.year, month: cur.month, day: cur.day });
    if (lo && next.ms < lo.ms) return formatDateAnswer(lo.year, lo.month, lo.day, "day");
    if (hi && next.ms > hi.ms) return formatDateAnswer(hi.year, hi.month, hi.day, "day");
    return formatDateAnswer(next.year, next.month, next.day, "day");
  }
  if (precision === "month") {
    let y = cur.year, m = cur.month + dir;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    return normalizePickedDate(question, `${y}-${String(m).padStart(2, "0")}-01`);
  }
  const step = precision === "century" ? 100 : precision === "decade" ? 10 : 1;
  const start = snapDateYear(cur.year, precision);
  return normalizePickedDate(question, snapDateYear(start + dir * step, precision));
}

/**
 * Pick `value` in one picker column, keeping all the other parts of the
 * current pick: changing the year keeps month/day, changing the month keeps
 * the year and clamps the day to the month length, etc. The result is
 * normalized to the question's precision/range; an invalid pick returns the
 * current value unchanged.
 */
export function datePickerPick(question = {}, value, field = "year", nextValue) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const cur = datePickerState(question, value).parsed;
  const n = Math.trunc(Number(nextValue));
  if (!Number.isFinite(n)) return datePickerState(question, value).value;
  const y = field === "century" ? Math.floor(n / 100) * 100
    : field === "decade" ? Math.floor(n / 10) * 10
      : field === "year" ? n : cur.year;
  const m = field === "month" ? Math.max(1, Math.min(12, n)) : cur.month;
  const rawDay = field === "day" ? Math.max(1, n) : cur.day;
  const d = Math.min(rawDay, daysInDateMonth(y, m));
  const str = precision === "day" ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    : precision === "month" ? `${y}-${String(m).padStart(2, "0")}`
      : String(y);
  const parsed = parseDateAnswer(str);
  if (!parsed) return datePickerState(question, value).value;
  return normalizePickedDate(question, str);
}

/** Inclusive year bounds of the picker's year column: the timeline range,
 *  with derived bounds aligned down/up to the precision grid. */
export function datePickerYearRange(question = {}) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const tl = dateTimelineRange(question);
  let min = tl.min, max = tl.max;
  // Align the bounds to the precision grid: the first selectable unit is the
  // one containing min and the last is the one containing max (a "1910–1969"
  // range offers 1910s … 1960s, not one decade past the end).
  if (precision === "century") { min = Math.floor(min / 100) * 100; max = Math.floor(max / 100) * 100; }
  else if (precision === "decade") { min = Math.floor(min / 10) * 10; max = Math.floor(max / 10) * 10; }
  if (max < min) max = min;
  return { min, max };
}

/** Human summary of the picked date for the picker readout. */
export function formatDatePickerValue(parsed, precision = "year") {
  if (!parsed) return "";
  const p = DATE_PRECISIONS.includes(precision) ? precision : "year";
  const y = Math.trunc(Number(parsed.year));
  if (p === "century") return `${Math.floor(y / 100) * 100}s`;
  if (p === "decade") return `${Math.floor(y / 10) * 10}s`;
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const m = Math.max(1, Math.min(12, Math.trunc(Number(parsed.month) || 1)));
  if (p === "month") return `${monthNames[m - 1]} ${y}`;
  if (p === "day") return `${monthNames[m - 1]} ${Math.max(1, Math.min(31, Math.trunc(Number(parsed.day) || 1)))}, ${y}`;
  return String(y);
}

/**
 * Describe the animated date picker for a question at a picked value.
 * Columns run coarse → fine (century, decade, year, month, day) for the
 * question's precision. Each column lists its selectable items (value, label,
 * selected, distance from the selected item) in display order (ascending,
 * centred on the pick) plus the indices to centre when scrolling.
 */
export function datePickerState(question = {}, value = null) {
  const precision = DATE_PRECISIONS.includes(question.precision) ? question.precision : "year";
  const tl = dateTimelineRange(question);
  const canonical = normalizePickedDate(question, value);
  // For month/day questions the timeline is stored to whole years; the picked
  // value itself carries the month/day, so read those from `value` directly.
  const rawParsed = parseDateAnswer(value);
  const parsed = rawParsed && rawParsed.year >= tl.min && rawParsed.year <= tl.max ? rawParsed : parseDateAnswer(canonical);
  const y = parsed.year, month = parsed.month, day = parsed.day;
  // One wheel per calendar part the question asks for: century/decade questions
  // pick just that unit (century → one wheel, decade → one wheel); year, month
  // and day questions get year (+ month) (+ day).
  const wanted = precision === "century" || precision === "decade"
    ? [precision]
    : ["year", "month", "day"].slice(0, ["year", "month", "day"].indexOf(precision) + 1);
  const years = datePickerYearRange(question);
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dayCount = daysInDateMonth(y, month);
  const columns = wanted.map((field) => {
    let items = [];
    if (field === "century") {
      const start = Math.floor(years.min / 100) * 100;
      const end = Math.floor(years.max / 100) * 100;
      for (let v = start; v <= end; v += 100) items.push({ value: v, label: `${v}s`, selected: v === Math.floor(y / 100) * 100 });
    } else if (field === "decade") {
      const start = Math.floor(years.min / 10) * 10;
      const end = Math.floor(years.max / 10) * 10;
      for (let v = start; v <= end; v += 10) items.push({ value: v, label: `${v}s`, selected: v === Math.floor(y / 10) * 10 });
    } else if (field === "year") {
      for (let v = years.min; v <= years.max; v++) items.push({ value: v, label: String(v), selected: v === y });
    } else if (field === "month") {
      items = monthNames.map((label, i) => ({ value: i + 1, label, selected: i + 1 === month }));
    } else {
      for (let v = 1; v <= dayCount; v++) items.push({ value: v, label: String(v), selected: v === day });
    }
    const selIdx = Math.max(0, items.findIndex((it) => it.selected));
    return {
      field,
      value: field === "century" ? Math.floor(y / 100) * 100 : field === "decade" ? Math.floor(y / 10) * 10 : field === "year" ? y : field === "month" ? month : day,
      items: items.map((it, i) => ({ ...it, index: i, offset: i - selIdx })),
      selectedIndex: selIdx,
      limit: field === "year" ? years : null,
    };
  });
  return {
    precision,
    timeline: tl,
    value: canonical,
    parsed,
    summary: formatDatePickerValue(parsed, precision),
    columns,
  };
}

/**
 * Rank date guesses against the question's target date. Proximity (default):
 * the closest guess gets full points and others earn
 * `points × ½ / (1 + distance / tolerance)` where tolerance is half a unit of
 * the question's precision (farther guesses fade toward 0 but always earn
 * something). Closest: the closest guess(es) win all points; ties share.
 * Speed bonus scales earned points like the other question types.
 */
export function scoreDateGuesses(question, guesses, pageSettings = {}, remainingRatio = 1, perGuess = null) {
  const q = question || {};
  const precision = DATE_PRECISIONS.includes(q.precision) ? q.precision : "year";
  // `q.answer` may be a parsed date, a raw date string or a number.
  const rawTarget = q.answer && typeof q.answer === "object" && q.answer.year != null
    ? parseDateAnswer(`${Math.trunc(Number(q.answer.year))}${q.answer.month != null ? `-${String(Math.max(1, Math.min(12, Math.trunc(Number(q.answer.month))))).padStart(2, "0")}` : ""}${q.answer.month != null && q.answer.day != null ? `-${String(Math.max(1, Math.min(31, Math.trunc(Number(q.answer.day))))).padStart(2, "0")}` : ""}`)
    : parseDateAnswer(q.answer);
  const target = rawTarget ? snapDateToPrecision(rawTarget, precision) : null;
  const tolerance = dateToleranceMs(precision);
  const points = Number.isFinite(Number(q.points)) ? Math.max(0, Number(q.points)) : 1000;
  const list = (Array.isArray(guesses) ? guesses : [])
    .map((g) => {
      const parsed = snapDateToPrecision(parseDateAnswer(g && g.value), precision);
      return { ...g, value: parsed ? g && g.value : null, parsed, distance: parsed && target ? dateDistanceMs(parsed, target) : null };
    })
    .filter((g) => g.id != null);
  if (!target) return { target: null, precision, tolerance, winnerIds: [], results: [], maxDistance: 0 };
  const finite = list.filter((g) => g.distance != null);
  if (!finite.length) {
    return { target: formatDateAnswer(target.year, target.month, target.day, precision), precision, tolerance, winnerIds: [], results: list.map((g) => ({ id: g.id, name: g.name || "", value: null, distance: null, winner: false, points: 0, correct: false })), maxDistance: 0 };
  }
  const minDist = Math.min(...finite.map((g) => g.distance));
  const maxDist = Math.max(...finite.map((g) => g.distance));
  const winnerIds = finite.filter((g) => g.distance === minDist).map((g) => g.id);
  const useSpeed = pageSettings && pageSettings.speedBonus !== false;
  const scoring = q.scoring === "closest" ? "closest" : "proximity";
  // Proximity: the closest gets full points; every other guess earns
  // `points × ½ / (1 + distance / tolerance)` — half points right next to the
  // answer (within the precision tolerance), fading smoothly with distance.
  const results = list.map((g) => {
    const winner = winnerIds.includes(g.id);
    const at = typeof perGuess === "function" ? perGuess(g.id) : null;
    const fallback = Number.isFinite(Number(remainingRatio)) ? Number(remainingRatio) : 1;
    const guessRatio = useSpeed && at != null && q.timeLimit > 0 && typeof at.startedAt === "number" && typeof at.deadlineAt === "number"
      ? Math.max(0, Math.min(1, (at.deadlineAt - Number(at.at || at.startedAt)) / (q.timeLimit * 1000)))
      : fallback;
    const f = useSpeed ? 0.5 + 0.5 * Math.max(0, Math.min(1, guessRatio)) : 1;
    let base = 0;
    if (g.distance != null) {
      if (scoring === "closest") base = winner ? points : 0;
      else if (g.distance === 0) base = points;
      else base = points * 0.5 / (1 + g.distance / tolerance);
    }
    const earned = Math.round(base * f);
    return {
      id: g.id,
      name: g.name || "",
      value: g.parsed ? formatDateAnswer(g.parsed.year, g.parsed.month, g.parsed.day, precision) : null,
      distance: g.distance,
      distanceLabel: g.distance == null ? null : formatDateDistance(g.distance),
      winner: scoring === "closest" ? winner : g.distance === minDist,
      points: earned,
      correct: winner || (scoring === "proximity" && g.distance === minDist),
      matched: winner ? 1 : 0,
    };
  });
  return {
    target: formatDateAnswer(target.year, target.month, target.day, precision),
    precision,
    tolerance,
    scoring,
    winnerIds,
    maxDistance: maxDist,
    results,
  };
}

/** Re-parse a question's raw `answer` into candidate date instants (day, then
 *  month, then year) so a target stored in a richer precision (before the
 *  question's precision was changed) still resolves at the question precision. */
function parsedDateInstants(q) {
  const out = [];
  const raw = q.rawAnswer !== undefined ? q.rawAnswer : q.answer;
  const s = typeof raw === "string" ? raw.trim() : typeof raw === "number" && Number.isFinite(raw) ? String(Math.trunc(raw)) : "";
  if (!s) return out;
  const m = /^(-?\d{1,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    if (m[3]) { const p = parseDateAnswer(`${m[1]}-${m[2]}-${m[3]}`); if (p) out.push(p); }
    if (m[2]) { const p = parseDateAnswer(`${m[1]}-${m[2]}`); if (p) out.push(p); }
    const p = parseDateAnswer(y); if (p) out.push(p);
  } else {
    const p = parseDateAnswer(s); if (p) out.push(p);
  }
  return out;
}

/** Snap a parsed date to the coarse grid of `precision` so a month guess is
 *  compared on the same footing as a month-precision answer. */
function snapDateToPrecision(date, precision) {
  if (!date) return date;
  if (precision === "month") return parseDateAnswer(`${date.year}-${String(date.month).padStart(2, "0")}`) || date;
  if (precision === "year" || precision === "decade" || precision === "century") return parseDateAnswer(date.year) || date;
  return parseDateAnswer(`${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`) || date;
}

/** Distance in ms between two parsed dates. */
export function dateDistanceMs(guess, target) {
  if (!guess || !target || !Number.isFinite(Number(guess.ms)) || !Number.isFinite(Number(target.ms))) return null;
  return Math.abs(Number(guess.ms) - Number(target.ms));
}

/** Human-readable distance between a guess and the target date. */
export function formatDateDistance(ms) {
  const n = Math.abs(Number(ms));
  if (!Number.isFinite(n)) return "—";
  if (n < DAY_MS * 0.5) return "exact date";
  const days = Math.round(n / DAY_MS);
  if (days < 60) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.4375);
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  const years = Math.round(n / PRECISION_UNIT_MS.year);
  if (years < 100) return `${years} year${years === 1 ? "" : "s"}`;
  if (years < 1000) return `${(years / 10).toFixed(1).replace(/\.0$/, "")} decades`;
  return `${Math.round(years / 100)} centuries`;
}
