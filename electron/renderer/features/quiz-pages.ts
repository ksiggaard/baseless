// Quiz pages: live preview/settings panel and animated desktop host player.
import { isQuizPageData, splitQuestions, isRoundSettings, parseQuizPage, enrichQuizMedia, updateQuestionSettings, updateQuestionSettingsByQuestion, updateRoundSettings, updateRoundSettingsAt, removeQuestion, shuffleQuestionAnswers, renderQuizPromptHtml, splitPromptBlocks, quizAnswerExpectation, formatGuessNumber, numberSliderRange } from "../quiz-model.js";
import { resolveSlideshowTheme } from "../themes.js";
import { youtubeEmbedSrc } from "../link-block.js";
import { createQuizRoom } from "../../web-server/quiz-room.js";
import type { ElBuilder } from "./types.js";

export interface QuizPagesContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  currentReadonly: () => boolean;
  attachmentUrl: (rel: string) => string;
  editorBlocks: () => any[];
  blockEditorData: () => any;
  blocksCommit: () => void;
  rerenderMain: () => void;
  showToast: (message: string) => void;
  savePageProperties: (pageId: string, overrides: any) => Promise<any>;
  openMediaLibraryPicker?: (opts: any) => void;
  openBulkIconPicker?: (anchor: any, onPick: (payload: any) => void) => void;
}

type SoundName = "start" | "submit" | "correct" | "wrong" | "timeup" | "results";

export function createQuizPagesFeature(ctx: QuizPagesContext) {
  const { el, state, api, currentReadonly, attachmentUrl, editorBlocks, blockEditorData, blocksCommit, rerenderMain, showToast, savePageProperties, openMediaLibraryPicker, openBulkIconPicker } = ctx;
  let activeHostCleanup: (() => void) | null = null;
  let quizPreviewTimer: any = 0;

  /** Ordered quiz editor items: questions and round separators, each with its
   * splitQuestions group index (`groupIndex`) and, for questions, its
   * question index within `parseQuizPage().questions`. */
  function quizItems(blocks: any[]) {
    const groups = splitQuestions(Array.isArray(blocks) ? blocks : []);
    const items: any[] = [];
    let q = 0;
    groups.forEach((group: any, gi: number) => {
      const roundBlock = group.find((b: any) => isRoundSettings(b));
      if (roundBlock) {
        items.push({ kind: "round", groupIndex: gi, questionIndex: null, roundBlock });
      } else {
        items.push({ kind: "question", groupIndex: gi, questionIndex: q, roundBlock: null });
        q++;
      }
    });
    return items;
  }

  /** Active editor item group index (clamped to quiz items). */
  function activeQuizIndexForPage(blocksInput?: any[]) {
    const blocks = Array.isArray(blocksInput) ? blocksInput : editorBlocks();
    const items = quizItems(blocks);
    if (!items.length) return 0;
    if (Number.isInteger(state.quizHeaderIndex) && state.quizHeaderIndex >= 0 && state.quizHeaderIndex < items.length) {
      return state.quizHeaderIndex;
    }
    let idx = -1;
    if (state.activeBlockUid != null) idx = blocks.findIndex((b: any) => String(b && b.__uid) === String(state.activeBlockUid));
    if (idx < 0 && typeof window !== "undefined") {
      const sel = window.getSelection?.();
      const n: any = sel && sel.anchorNode ? sel.anchorNode : null;
      const elNode: any = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
      const row = elNode?.closest?.(".block-row");
      if (row) idx = blocks.findIndex((b: any) => String(b && b.__uid) === String(row.dataset.blockUid));
    }
    if (idx < 0) return 0;
    const block = blocks[idx];
    for (const it of items) {
      const range = it.groupIndex;
      const groups = splitQuestions(blocks);
      if (groups[range]?.includes(block)) return range;
    }
    return 0;
  }

  function scheduleQuizPreviewUpdate() {
    if (quizPreviewTimer) clearTimeout(quizPreviewTimer);
    quizPreviewTimer = setTimeout(() => {
      quizPreviewTimer = 0;
      updateQuizPreview();
    }, 60);
  }

  function updateQuizPreview() {
    if (quizPreviewTimer) { clearTimeout(quizPreviewTimer); quizPreviewTimer = 0; }
    const sel = state.selection;
    if (!sel || sel.kind !== "page" || !sel.data || state.revision || !isQuizPageData(sel.data)) return;
    const host = document.querySelector("[data-quiz-preview]");
    if (!host || !host.isConnected) return;
    renderQuizPreviewPanel(host, editorBlocks(), sel.data);
  }

  function soundUrl(name: SoundName) {
    return new URL(`../../assets/sounds/${name}.wav`, import.meta.url).href;
  }

  function playSound(name: SoundName, enabled = true) {
    if (!enabled) return;
    try {
      const audio = new Audio(soundUrl(name));
      audio.volume = 0.7;
      audio.play().catch(() => {});
    } catch { /* ignore */ }
  }

  const OPTION_COLORS = ["#4f8cff", "#f08b45", "#a66bff", "#2fbf9a"];
  const optionColor = (i: number) => OPTION_COLORS[((i % OPTION_COLORS.length) + OPTION_COLORS.length) % OPTION_COLORS.length];

  function applyQuizTheme(overlay: any, pageData: any) {
    const resolved = resolveSlideshowTheme(pageData?.properties?.quiz_theme, state.theme, state.fontOptions);
    for (const [key, value] of Object.entries(resolved.vars || {})) {
      try { overlay.style.setProperty(key, String(value)); } catch { /* ignore */ }
    }
    overlay.classList.toggle("quiz-theme-light", !resolved.scheme?.dark);
    return resolved;
  }

  function patchQuestionSettings(questionIndex: number, patch: Record<string, any>) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const next = updateQuestionSettingsByQuestion(blocks, questionIndex, patch);
    const data = blockEditorData();
    if (data) for (const b of next) if (b && b.__uid == null) b.__uid = data.__uid.next++;
    blocks.splice(0, blocks.length, ...next);
    blocksCommit();
    rerenderMain();
  }

  function patchRoundSettings(questionIndex: number, patch: Record<string, any>) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const next = updateRoundSettings(blocks, questionIndex, patch);
    if (next === blocks) return;
    const data = blockEditorData();
    if (data) for (const b of next) if (b && b.__uid == null) b.__uid = data.__uid.next++;
    blocks.splice(0, blocks.length, ...next);
    blocksCommit();
    rerenderMain();
  }

  function setRichText(node: any, text: any) {
    node.innerHTML = renderQuizPromptHtml(String(text ?? ""));
    return node;
  }

  function richSpan(cls: string, text: any) {
    return setRichText(el("span", { class: cls }), text);
  }

  function shuffleQuizAnswers() {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const next = shuffleQuestionAnswers(blocks);
    if (next === blocks) return;
    const data = blockEditorData();
    if (data) for (const b of next) if (b && b.__uid == null) b.__uid = data.__uid.next++;
    blocks.splice(0, blocks.length, ...next);
    blocksCommit();
    rerenderMain();
  }

  /** Delete the quiz item (question or round separator) at group `index`. */
  function deleteQuizQuestionAt(index: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    if (index < 0 || index >= splitQuestions(blocks).length) return;
    const next = removeQuestion(blocks, index);
    if (next === blocks) return;
    blocks.splice(0, blocks.length, ...next);
    const remaining = splitQuestions(next).length;
    state.quizHeaderIndex = remaining === 0 ? null : Math.min(index, remaining - 1);
    blocksCommit();
    rerenderMain();
  }

  function renderMediaList(mediaList: any[]) {
    const items = Array.isArray(mediaList) ? mediaList : [];
    if (!items.length) return null;
    const wrap = el("div", { class: "quiz-media quiz-player-media" });
    for (const m of items) {
      if (!m || !m.type) continue;
      if (m.type === "image") {
        const src = m.path ? attachmentUrl(m.path) : m.url;
        if (src) wrap.append(el("img", { src, alt: m.alt || "Question image", loading: "lazy" }));
      } else if (m.type === "video") {
        if (m.youtubeId) {
          const baseSrc = youtubeEmbedSrc(state.embedOrigin || "", m.youtubeId, { start: m.start, end: m.end });
          const src = `${baseSrc}&autoplay=1`;
          wrap.append(el("iframe", {
            class: "quiz-video-autoplay",
            "data-role": "quiz-video",
            "data-video-id": m.youtubeId,
            src,
            allow: "autoplay; accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
            allowfullscreen: "true", title: "Question video",
          }));
        } else {
          const src = m.path ? attachmentUrl(m.path) : m.url;
          if (src) wrap.append(el("video", { src, controls: "controls", playsinline: "true", preload: "metadata" }));
        }
      } else if (m.type === "audio") {
        const src = m.path ? attachmentUrl(m.path) : m.url;
        if (src) wrap.append(el("audio", { src, controls: "controls", preload: "metadata" }));
      } else if (m.type === "chart") {
        const box = el("div", { class: "quiz-player-media-chart" });
        if (m.svg) box.innerHTML = m.svg;
        else box.textContent = m.error || "Chart unavailable";
        wrap.append(box);
      }
    }
    return wrap.childElementCount ? wrap : null;
  }

  function patchRoundSettingsByGroup(groupIndex: number, patch: Record<string, any>) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const next = updateRoundSettingsAt(blocks, groupIndex, patch);
    if (next === blocks) return;
    const data = blockEditorData();
    if (data) for (const b of next) if (b && b.__uid == null) b.__uid = data.__uid.next++;
    blocks.splice(0, blocks.length, ...next);
    blocksCommit();
    rerenderMain();
  }

  /** Preview + settings for a round separator item (its own editor item, not
   *  attached to the next question's configuration). */
  function roundPreview(roundInfo: any, groupIndex: number, ro: boolean) {
    const icon = String(roundInfo.icon || "");
    const bg = String(roundInfo.backgroundImage || "");
    const dim = roundInfo.backgroundDim == null ? 35 : roundInfo.backgroundDim;
    const iconBtn = el("button", {
      class: "small-btn quiz-round-icon-btn", type: "button", disabled: ro ? "disabled" : null,
      title: "Choose the round icon (same picker as page icons)",
      onclick: (e: any) => {
        if (ro) return;
        if (typeof openBulkIconPicker === "function") {
          openBulkIconPicker({ getBoundingClientRect: () => e.currentTarget.getBoundingClientRect() }, (payload: any) => {
            const picked = payload && payload.icon ? String(payload.icon) : null;
            patchRoundSettingsByGroup(groupIndex, { icon: picked });
          });
        } else {
          showToast("Icon picker is unavailable");
        }
      },
    }, renderRoundIcon(icon || "🎬", "quiz-round-icon-btn-icon"), el("span", {}, icon ? "Change icon" : "Choose icon"));
    const dimInput = el("input", {
      class: "quiz-setting-range", type: "range", min: "0", max: "100", step: "1",
      onchange: (e: any) => patchRoundSettingsByGroup(groupIndex, { backgroundDim: Number(e.target.value) }),
    });
    dimInput.value = String(dim);
    return el("div", { class: `quiz-preview-question quiz-preview-round-item${roundInfo.error ? " invalid" : ""}` },
      el("div", { class: "quiz-preview-qhead" },
        el("strong", {}, "Round separator"),
        el("span", { class: "quiz-badge quiz-round-badge" }, roundInfo.timeLimit > 0 ? `⏱ ${roundInfo.timeLimit}s auto` : "Manual resume"),
      ),
      el("div", { class: "quiz-preview-round-preview" },
        renderRoundIcon(icon || "🎬"),
        setRichText(el("div", { class: "quiz-preview-round-title" }), roundInfo.title || "Round"),
        roundInfo.subtitle ? setRichText(el("div", { class: "quiz-preview-round-subtitle" }), roundInfo.subtitle) : null,
      ),
      el("div", { class: "quiz-preview-round quiz-preview-question-settings" },
        el("div", { class: "quiz-preview-round-head" },
          el("span", { class: "quiz-round-edit-icon", "aria-hidden": "true" }, "🎬"),
          el("strong", {}, "Round title card"),
          el("span", { class: "quiz-preview-check ok" }, roundInfo.timeLimit > 0 ? `⏱ auto-resumes after ${roundInfo.timeLimit}s` : "Manual resume (host starts the round)"),
        ),
        el("label", { class: "quiz-setting-field" }, "Round title",
          el("input", {
            class: "form-input quiz-setting-input quiz-round-title-input", type: "text", maxlength: "80",
            value: roundInfo.title || "", disabled: ro ? "disabled" : null,
            onchange: (e: any) => patchRoundSettingsByGroup(groupIndex, { round: e.target.value.trim() || null }),
          }),
        ),
        el("label", { class: "quiz-setting-field" }, "Resume after (0 = manual)",
          el("input", {
            class: "form-input quiz-setting-input quiz-round-time-input", type: "number", min: "0", max: "3600",
            value: String(roundInfo.timeLimit || 0), disabled: ro ? "disabled" : null,
            onchange: (e: any) => {
              const n = Math.max(0, Math.min(3600, Math.round(Number(e.target.value) || 0)));
              patchRoundSettingsByGroup(groupIndex, { roundTime: n });
            },
          }),
        ),
        el("div", { class: "quiz-setting-field" }, "Round icon",
          el("div", { class: "quiz-round-icon-field" }, iconBtn),
        ),
        el("div", { class: "quiz-setting-field quiz-question-background" }, "Background image",
          el("div", { class: "quiz-background-field quiz-round-bg-field" },
            el("span", { class: "quiz-background-name", title: bg }, bg || "None — uses the quiz background"),
            el("button", {
              class: "small-btn quiz-pick-round-background", type: "button", disabled: ro ? "disabled" : null,
              title: "Choose a background image for this round title card",
              onclick: () => {
                if (ro) return;
                if (typeof openMediaLibraryPicker !== "function") { showToast("Media picker is unavailable"); return; }
                openMediaLibraryPicker({ kind: "image", title: "Choose round background image", onPick: (path: string) => patchRoundSettingsByGroup(groupIndex, { backgroundImage: path }) });
              },
            }, bg ? "Change image" : "Choose image"),
            bg ? el("button", {
              class: "small-btn quiz-clear-round-background", type: "button", disabled: ro ? "disabled" : null,
              onclick: () => { if (!ro) patchRoundSettingsByGroup(groupIndex, { backgroundImage: null }); },
            }, "Remove") : null,
          ),
        ),
        bg ? el("label", { class: "quiz-setting-field quiz-round-bg-dim" }, `Darken background (${dim}%)`, dimInput) : null,
        el("div", { class: "form-hint" }, roundInfo.timeLimit > 0
          ? `The round title card shows for ${roundInfo.timeLimit}s, then the first question starts automatically (host can start early).`
          : "The round title card pauses until the host presses Start — perfect for a break between rounds."),
      ),
    );
  }

  function questionPreview(question: any, ro: boolean) {
    const expectation = quizAnswerExpectation(question);
    const isNumber = question.type === "number";
    const numField = (label: string, key: string, value: any, attrs: any = {}) => el("label", { class: "quiz-setting-field" }, label,
      el("input", {
        class: "form-input quiz-setting-input", type: "number", ...attrs,
        value: value === null || value === undefined ? "" : String(value), disabled: ro ? "disabled" : null,
        onchange: (e: any) => {
          const raw = e.target.value;
          if (raw === "") { patchQuestionSettings(question.index, { [key]: null }); return; }
          const n = Number(raw);
          if (!Number.isFinite(n)) return;
          patchQuestionSettings(question.index, { [key]: n });
        },
      }),
    );
    return el("div", { class: `quiz-preview-question${question.valid ? "" : " invalid"}` },
      el("div", { class: "quiz-preview-qhead" },
        el("strong", {}, `Q${question.index + 1}`),
        el("span", { class: `quiz-badge quiz-expectation-badge ${expectation.kind}` }, expectation.badge),
        isNumber ? null : (question.hasDelimiter ? el("span", { class: "quiz-preview-check ok" }, "??? ✓") : el("span", { class: "quiz-preview-check warn" }, "??? missing")),
      ),
      setRichText(el("div", { class: "quiz-preview-prompt" }), question.promptText || "Untitled question"),
      el("div", { class: `quiz-preview-expectation ${expectation.kind}` }, expectation.instruction),
      (question.media || []).length
        ? el("div", { class: "quiz-preview-media" }, ...question.media.map((m: any) => el("span", { class: "quiz-preview-media-chip" },
          m.type === "video" ? (m.youtubeId ? "▶ YouTube video" : "▶ Video") : m.type === "audio" ? "♪ Audio" : m.type === "chart" ? "▥ Chart" : "▣ Image",
        )))
        : null,
      isNumber
        ? el("div", { class: "quiz-preview-number" },
            el("div", { class: "quiz-preview-answer correct" },
              el("span", { class: "quiz-preview-mark" }, "🎯"),
              el("span", {}, `Closest guess wins — target: ${formatGuessNumber(question.answer, { thousands: question.thousands, decimals: question.decimals, unit: question.unit })}${question.step && Number(question.step) !== 1 ? `, increments of ${formatGuessNumber(question.step, { thousands: question.thousands, decimals: question.decimals, unit: question.unit })}` : ""}${question.min != null || question.max != null ? ` · range ${question.min != null ? formatGuessNumber(question.min, { thousands: question.thousands, decimals: question.decimals }) : "−∞"} to ${question.max != null ? formatGuessNumber(question.max, { thousands: question.thousands, decimals: question.decimals }) : "∞"}` : ""}${question.input === "slider" ? " · slider" : ""}${question.scoring === "proximity" ? " · proximity points" : ""}`),
            ),
            el("div", { class: "quiz-preview-number-field" },
              numField("Target number", "answer", question.answer, { step: "any" }),
              el("label", { class: "quiz-setting-field" }, "Unit (optional)",
                el("input", {
                  class: "form-input quiz-setting-input", type: "text", maxlength: "16", placeholder: "e.g. %, $, km, year",
                  value: question.unit || "", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { unit: e.target.value.trim() ? e.target.value.trim() : null }),
                }),
              ),
              numField("Increment (step)", "step", question.step, { min: "0.001", step: "any" }),
              numField("Min (optional)", "min", question.min, { step: "any" }),
              numField("Max (optional)", "max", question.max, { step: "any" }),
            ),
            el("div", { class: "quiz-preview-number-field quiz-number-format-fields" },
              el("label", { class: "quiz-setting-field" }, "Input style",
                el("select", {
                  class: "form-input quiz-setting-input quiz-number-input-style", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { input: e.target.value === "slider" ? "slider" : "stepper" }),
                },
                  el("option", { value: "stepper", selected: question.input !== "slider" ? "selected" : null }, "Stepper (how we have it today)"),
                  el("option", { value: "slider", selected: question.input === "slider" ? "selected" : null }, "🎚 Slider"),
                ),
              ),
              el("label", { class: "quiz-setting-field quiz-setting-check" },
                el("input", {
                  type: "checkbox", class: "quiz-number-thousands", checked: question.thousands !== false ? "checked" : null, disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { thousands: !!e.target.checked }),
                }),
                el("span", {}, "Thousand separators (1,234)"),
              ),
              el("label", { class: "quiz-setting-field" }, "Decimals (auto)",
                el("select", {
                  class: "form-input quiz-setting-input quiz-number-decimals", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { decimals: e.target.value === "" ? null : Number(e.target.value) }),
                },
                  el("option", { value: "", selected: question.decimals == null ? "selected" : null }, "Auto"),
                  ...[0, 1, 2, 3].map((d) => el("option", { value: String(d), selected: question.decimals === d ? "selected" : null }, `${d} decimal${d === 1 ? "" : "s"}`)),
                ),
              ),
              el("label", { class: "quiz-setting-field" }, "Scoring",
                el("select", {
                  class: "form-input quiz-setting-input quiz-number-scoring", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { scoring: e.target.value === "proximity" ? "proximity" : e.target.value === "closest" ? null : e.target.value || null }),
                },
                  el("option", { value: "", selected: (question.scoring || "closest") === "closest" ? "selected" : null }, "Closest wins all points"),
                  el("option", { value: "proximity", selected: question.scoring === "proximity" ? "selected" : null }, "Proximity points (closer = more)"),
                ),
              ),
            ),
            question.input === "slider"
              ? (() => {
                  const r = numberSliderRange(question);
                  return el("div", { class: "form-hint quiz-number-slider-hint" }, `Slider range: ${formatGuessNumber(r.min, { thousands: question.thousands, decimals: question.decimals })} to ${formatGuessNumber(r.max, { thousands: question.thousands, decimals: question.decimals })} (step ${formatGuessNumber(r.step, { thousands: question.thousands, decimals: question.decimals })}). Set Min and Max above to control the slider bounds.`);
                })()
              : null,
          )
        : el("div", { class: "quiz-preview-answers" },
            ...question.options.map((o: any) => el("div", { class: `quiz-preview-answer${o.correct ? " correct" : ""}` },
              el("span", { class: "quiz-preview-mark" }, o.correct ? "✓" : "•"),
              richSpan("", o.text),
            )),
          ),
      el("div", { class: "quiz-preview-question-settings" },
        el("label", { class: "quiz-setting-field" }, "Question type",
          el("select", {
            class: "form-input quiz-setting-input quiz-question-type", disabled: ro ? "disabled" : null,
            onchange: (e: any) => {
              const v = e.target.value;
              if (v === "number") patchQuestionSettings(question.index, { type: "number", answer: question.answer ?? null });
              else if (v === "multiple") patchQuestionSettings(question.index, { type: "multiple" });
              else patchQuestionSettings(question.index, { type: "single" });
            },
          },
            el("option", { value: "single", selected: !isNumber && question.type === "single" ? "selected" : null }, "Single answer"),
            el("option", { value: "multiple", selected: !isNumber && question.type === "multiple" ? "selected" : null }, "Multiple answers"),
            el("option", { value: "number", selected: isNumber ? "selected" : null }, "🎯 Closest number"),
          ),
        ),
        el("label", { class: "quiz-setting-field" }, "Timer (0 = off)",
          el("input", {
            class: "form-input quiz-setting-input", type: "number", min: "0", max: "3600",
            value: String(question.timeLimit), disabled: ro ? "disabled" : null,
            onchange: (e: any) => patchQuestionSettings(question.index, { timeLimit: Math.max(0, Math.min(3600, Math.round(Number(e.target.value) || 0))) }),
          }),
        ),
        el("label", { class: "quiz-setting-field" }, "Options delay (s)",
          el("input", {
            class: "form-input quiz-setting-input", type: "number", min: "0", max: "120",
            value: String(question.answerDelay), disabled: ro ? "disabled" : null,
            onchange: (e: any) => patchQuestionSettings(question.index, { answerDelay: Math.max(0, Math.min(120, Math.round(Number(e.target.value) || 0))) }),
          }),
        ),
        isNumber ? null : el("label", { class: "quiz-setting-field" }, "Scoring",
          el("select", {
            class: "form-input quiz-setting-input", disabled: ro ? "disabled" : null,
            onchange: (e: any) => patchQuestionSettings(question.index, { scoring: e.target.value || null }),
          },
            el("option", { value: "", selected: !question.scoringOverride ? "selected" : null }, "Default"),
            el("option", { value: "partial", selected: question.scoringOverride === "partial" ? "selected" : null }, "Partial credit"),
            el("option", { value: "all_or_nothing", selected: question.scoringOverride === "all_or_nothing" ? "selected" : null }, "All or nothing"),
          ),
        ),
        el("label", { class: "quiz-setting-field" }, "Points",
          el("input", {
            class: "form-input quiz-setting-input", type: "number", min: "0", max: "1000000", step: "50",
            value: String(question.points), disabled: ro ? "disabled" : null,
            onchange: (e: any) => patchQuestionSettings(question.index, { points: Math.max(0, Math.min(1000000, Math.round(Number(e.target.value) || 0))) }),
          }),
        ),
        ...((question.media || []).some((m: any) => m.type === "video" && m.youtubeId) ? [
          el("label", { class: "quiz-setting-field" }, "Video starts (s)",
            el("input", {
              class: "form-input quiz-setting-input quiz-video-start", type: "number", min: "0", max: "86400",
              value: question.videoStartOverride != null ? String(question.videoStartOverride) : "",
              placeholder: question.videoStart != null ? String(question.videoStart) : "0",
              disabled: ro ? "disabled" : null,
              onchange: (e: any) => patchQuestionSettings(question.index, { videoStart: e.target.value === "" ? null : Math.max(0, Math.min(86400, Math.round(Number(e.target.value) || 0))) }),
            }),
          ),
          el("label", { class: "quiz-setting-field" }, "Video ends (s)",
            el("input", {
              class: "form-input quiz-setting-input quiz-video-end", type: "number", min: "0", max: "86400",
              value: question.videoEndOverride != null ? String(question.videoEndOverride) : "",
              placeholder: question.videoEnd != null ? String(question.videoEnd) : "end",
              disabled: ro ? "disabled" : null,
              onchange: (e: any) => patchQuestionSettings(question.index, { videoEnd: e.target.value === "" ? null : Math.max(0, Math.min(86400, Math.round(Number(e.target.value) || 0))) }),
            }),
          ),
        ] : []),
        el("label", { class: "quiz-setting-field quiz-question-background" }, "Background image",
          el("div", { class: "quiz-background-field" },
            el("span", { class: "quiz-background-name", title: question.backgroundImageOverride || question.backgroundImage || "" },
              question.backgroundImageOverride || (question.backgroundImage ? "Using quiz background" : "Using theme background"),
            ),
            el("button", {
              class: "small-btn quiz-pick-question-background", type: "button", disabled: ro ? "disabled" : null,
              title: "Choose a background image just for this question",
              onclick: () => {
                if (ro) return;
                if (typeof openMediaLibraryPicker !== "function") { showToast("Media picker is unavailable"); return; }
                openMediaLibraryPicker({ kind: "image", title: "Choose question background image", onPick: (path: string) => patchQuestionSettings(question.index, { backgroundImage: path }) });
              },
            }, question.backgroundImageOverride ? "Change" : "Choose"),
            question.backgroundImageOverride ? el("button", {
              class: "small-btn quiz-clear-question-background", type: "button", disabled: ro ? "disabled" : null,
              onclick: () => { if (!ro) patchQuestionSettings(question.index, { backgroundImage: null }); },
            }, "Clear") : null,
          ),
        ),
      ),
      question.valid ? null : el("div", { class: "quiz-preview-error", role: "alert" }, question.error),
    );
  }

  function renderQuizPreviewPanel(host: any, blocks: any[], pageData: any, activeIndex?: number) {
    host.replaceChildren();
    const quiz = parseQuizPage({ properties: pageData?.properties || {}, blocks: blocks || [] });
    const settings = quiz.settings;
    const ro = currentReadonly() || !!pageData?.locked;
    const pageId = pageData?.id || state.selection?.id || "";
    const items = quizItems(blocks || []);
    const itemCount = items.length;
    const active = Math.max(0, Math.min(Math.max(0, itemCount - 1), Number.isInteger(activeIndex) ? Number(activeIndex) : activeQuizIndexForPage(blocks || [])));
    const activeItem = items[active] || null;
    const currentQuestion = activeItem && activeItem.kind === "question" ? quiz.questions[activeItem.questionIndex] || null : null;
    const currentRound = activeItem && activeItem.kind === "round"
      ? (quiz.rounds.find((r: any, i: number) => {
          // match by group order: nth round separator in the page
          const roundsItemIdx = items.filter((it: any) => it.kind === "round").findIndex((it: any) => it.groupIndex === activeItem.groupIndex);
          return i === roundsItemIdx;
        }) || { title: "Round", subtitle: "", timeLimit: 0, backgroundImage: "", backgroundDim: null, icon: "", error: "" })
      : null;
    const previewItem = (index: number) => {
      const target = Math.max(0, Math.min(itemCount - 1, index));
      state.quizHeaderIndex = target;
      renderQuizPreviewPanel(host, blocks, pageData, target);
      document.querySelector(`.quiz-section[data-question-index="${target}"]`)?.scrollIntoView?.({ block: "nearest" });
    };
    const setProp = async (patch: Record<string, any>) => {
      if (ro) return;
      const ok = await savePageProperties(pageId, patch);
      if (ok) rerenderMain();
    };

    const toggle = (label: string, key: string, value: boolean) => el("label", { class: "settings-check quiz-setting-check" },
      el("input", {
        type: "checkbox", checked: value, disabled: ro ? "disabled" : null,
        onchange: (e: any) => void setProp({ [key]: !!e.target.checked }),
      }),
      el("span", {}, label),
    );

    // Question index to start play from when testing the focused item.
    const testStartQuestion = (() => {
      if (!activeItem) return null;
      if (activeItem.kind === "question") return activeItem.questionIndex;
      const nextQ = items.slice(active + 1).find((it: any) => it.kind === "question");
      return nextQ ? nextQ.questionIndex : null;
    })();

    const itemLabel = activeItem && activeItem.kind === "round"
      ? `Round separator${currentRound && currentRound.title ? `: ${currentRound.title}` : ""}`
      : (quiz.questions.length ? `Question preview ${(activeItem ? activeItem.questionIndex : 0) + 1} / ${quiz.questions.length}` : "Quiz preview");
    const header = el("div", { class: "quiz-preview-head" },
      el("div", {},
        el("div", { class: "quiz-preview-title" }, itemLabel),
        el("div", { class: "quiz-preview-sub" }, "Only the focused item is previewed · ??? separates answers"),
      ),
      el("div", { class: "quiz-preview-actions" },
        el("button", { class: "small-btn quiz-preview-prev", type: "button", title: "Previous item", disabled: active <= 0 ? "disabled" : null, onclick: () => previewItem(active - 1) }, "←"),
        el("button", { class: "small-btn quiz-preview-next", type: "button", title: "Next item", disabled: active >= itemCount - 1 ? "disabled" : null, onclick: () => previewItem(active + 1) }, "→"),
        ro ? null : el("button", {
          class: "small-btn quiz-preview-delete", type: "button", title: activeItem && activeItem.kind === "round" ? "Delete this round separator" : "Delete this question",
          disabled: itemCount ? null : "disabled",
          onclick: () => deleteQuizQuestionAt(active),
        }, "Delete"),
        ro ? null : el("button", {
          class: "small-btn quiz-shuffle-answers-btn", type: "button", title: "Randomize the order of all answer options (correct answers stay correct)",
          disabled: quiz.questions.some((q: any) => q.options.length >= 2) ? null : "disabled",
          onclick: () => shuffleQuizAnswers(),
        }, "Shuffle answers"),
        el("button", {
          class: "small-btn quiz-done-editing", type: "button", title: "Hide the editor and answers",
          onclick: () => { state.quizEditPageId = null; state.quizHeaderIndex = null; rerenderMain(); },
        }, "Done editing"),
        el("button", {
          class: "small-btn quiz-test-from-btn", type: "button",
          title: testStartQuestion != null ? `Test the quiz starting from ${activeItem && activeItem.kind === "round" ? "the first question of this round" : "this question"} (single player)` : "No question after this item to test",
          disabled: testStartQuestion == null ? "disabled" : null,
          onclick: () => void openQuizPlayer(pageData || { id: pageId, properties: {}, title: "" }, blocks || [], { localOnly: true, startIndex: testStartQuestion }),
        }, "Test from here"),
        el("button", {
          class: "small-btn quiz-local-preview-btn", type: "button", title: "Play this quiz locally: click answers and see your score",
          onclick: () => void openQuizPlayer(pageData || { id: pageId, properties: {}, title: "" }, blocks || [], { localOnly: true }),
        }, "Single player"),
        el("button", {
          class: "small-btn primary quiz-present-btn", type: "button",
          onclick: () => void openQuizPlayer(pageData || { id: pageId, properties: {}, title: "" }, blocks || []),
        }, "Present"),
      ),
    );

    const optionsBody = el("div", { class: "quiz-preview-options-body" },
      el("div", { class: "quiz-preview-settings-row" },
        toggle("Sound effects", "quiz_sounds", settings.sounds),
        toggle("Speed bonus", "quiz_speed_bonus", settings.speedBonus),
        toggle("Auto-advance", "quiz_auto_advance", settings.autoAdvance),
      ),
      el("div", { class: "quiz-preview-settings-row" },
        el("label", { class: "quiz-setting-field" }, "Default timer (0 = off)",
          el("input", {
            class: "form-input quiz-setting-input", type: "number", min: "0", max: "3600",
            value: String(settings.defaultTimeLimit), disabled: ro ? "disabled" : null,
            onchange: (e: any) => {
              const n = Math.max(0, Math.min(3600, Math.round(Number(e.target.value) || 0)));
              void setProp({ quiz_default_time: n });
            },
          }),
        ),
        el("label", { class: "quiz-setting-field" }, "Default options delay (s)",
          el("input", {
            class: "form-input quiz-setting-input", type: "number", min: "0", max: "120",
            value: String(settings.answerDelay ?? 0), disabled: ro ? "disabled" : null,
            onchange: (e: any) => {
              const n = Math.max(0, Math.min(120, Math.round(Number(e.target.value) || 0)));
              void setProp({ quiz_default_delay: n });
            },
          }),
        ),
        el("label", { class: "quiz-setting-field" }, "Default scoring",
          el("select", {
            class: "form-input quiz-setting-input", disabled: ro ? "disabled" : null,
            onchange: (e: any) => void setProp({ quiz_scoring: e.target.value }),
          },
            el("option", { value: "partial", selected: settings.scoring === "partial" ? "selected" : null }, "Partial credit"),
            el("option", { value: "all_or_nothing", selected: settings.scoring === "all_or_nothing" ? "selected" : null }, "All or nothing"),
          ),
        ),
      ),
      el("div", { class: "quiz-preview-settings-row quiz-background-row" },
        el("div", { class: "quiz-background-field" },
          el("span", { class: "quiz-background-label" }, "Background image"),
          el("span", { class: "quiz-background-name", title: settings.backgroundImage || "" }, settings.backgroundImage || "None — uses the theme background"),
          el("button", {
            class: "small-btn quiz-pick-background", type: "button", disabled: ro ? "disabled" : null,
            title: "Choose a dimmed background image for the quiz presentation and phones",
            onclick: () => {
              if (ro) return;
              if (typeof openMediaLibraryPicker !== "function") { showToast("Media picker is unavailable"); return; }
              openMediaLibraryPicker({ kind: "image", title: "Choose quiz background image", onPick: (path: string) => { void setProp({ quiz_background: path }); } });
            },
          }, settings.backgroundImage ? "Change image" : "Choose image"),
          settings.backgroundImage ? el("button", {
            class: "small-btn quiz-clear-background", type: "button", disabled: ro ? "disabled" : null,
            onclick: () => { if (!ro) void setProp({ quiz_background: null }); },
          }, "Remove") : null,
        ),
      ),
      el("div", { class: "form-hint" }, "Present starts LAN sharing automatically and shows a QR code, URL and passcode for phones. Question prompts can include images, video, audio and charts."),
    );
    const optionsOpenKey = "baseless.quizOptionsOpen";
    let optionsOpen = false;
    try { optionsOpen = localStorage.getItem(optionsOpenKey) === "1"; } catch { /* ignore */ }
    const summaryText = `${settings.sounds ? "🔊" : "🔇"} · ${settings.defaultTimeLimit > 0 ? `${settings.defaultTimeLimit}s` : "no timer"} · ${settings.scoring === "all_or_nothing" ? "all or nothing" : "partial"} · ${settings.autoAdvance ? "auto-advance" : "manual advance"}`;
    const settingsBox = el("details", { class: "quiz-preview-options", open: optionsOpen ? "open" : null },
      el("summary", {
        class: "quiz-preview-options-summary",
        onclick: () => setTimeout(() => { try { localStorage.setItem(optionsOpenKey, settingsBox.open ? "1" : "0"); } catch { /* ignore */ } }, 0),
      },
        el("span", { class: "quiz-preview-options-title" }, "Quiz options"),
        el("span", { class: "quiz-preview-options-summary-text" }, summaryText),
      ),
      optionsBody,
    );

    const errors = quiz.errors.length
      ? el("div", { class: "quiz-preview-errors", role: "alert" }, ...quiz.errors.map((msg: string) => el("div", {}, msg)))
      : null;
    const warnings = quiz.warnings?.length
      ? el("div", { class: "quiz-preview-warnings", role: "status" },
          el("strong", {}, "Pattern check: "), ...quiz.warnings.map((msg: string) => el("div", {}, msg)))
      : el("div", { class: "quiz-preview-pattern-ok" }, "Pattern OK — ??? delimiter, answers and correct answers present.");
    const previewNode = activeItem && activeItem.kind === "round"
      ? roundPreview(currentRound, active, ro)
      : (currentQuestion ? questionPreview(currentQuestion, ro) : el("div", { class: "slide-section-empty" }, "No question in focus"));
    const list = el("div", { class: "quiz-preview-list" }, previewNode);
    host.append(header, ...(errors ? [errors] : []), warnings, settingsBox, list);
  }

  /** View-mode quiz landing: hides blocks/answers until the user enters edit mode. */
  function renderQuizLockedView(pageData: any, blocks: any[]) {
    const quiz = parseQuizPage({ properties: pageData?.properties || {}, blocks: blocks || [] });
    const ro = currentReadonly() || !!pageData?.locked;
    const canPresent = quiz.questions.some((q: any) => q.valid);
    return el("div", { class: "quiz-locked-view" },
      el("div", { class: "quiz-locked-card" },
        el("div", { class: "quiz-preview-kicker" }, "Quiz"),
        el("h2", { class: "quiz-locked-title" }, pageData?.title || "Untitled quiz"),
        el("p", { class: "quiz-locked-meta" }, `${quiz.questions.length} question${quiz.questions.length === 1 ? "" : "s"} · ${quiz.questions.reduce((n: number, q: any) => n + (q.options?.length || 0), 0)} answer choices`),
        el("p", { class: "form-hint" }, "The editor and answers are hidden while viewing so entering a quiz page does not reveal them. Enter edit mode to edit questions."),
        el("div", { class: "quiz-locked-actions" },
          el("button", {
            class: "small-btn primary quiz-edit-btn", type: "button", disabled: ro ? "disabled" : null,
            title: ro ? "This quiz is read-only" : "Show the quiz editor and preview",
            onclick: () => { state.quizEditPageId = pageData?.id || state.selection?.id; state.quizHeaderIndex = null; rerenderMain(); },
          }, ro ? "Read-only" : "Edit quiz"),
          el("button", {
            class: "small-btn quiz-local-btn", type: "button", disabled: canPresent ? null : "disabled",
            title: "Play this quiz locally: click answers and see your score",
            onclick: () => void openQuizPlayer(pageData, blocks || [], { localOnly: true }),
          }, "Single player"),
          el("button", {
            class: "small-btn primary quiz-locked-present-btn", type: "button", disabled: canPresent ? null : "disabled",
            onclick: () => void openQuizPlayer(pageData, blocks || []),
          }, "Present"),
        ),
      ),
    );
  }

  /** Render a round icon value: emoji/text, `material:<name>` Tabler icon, or empty → 🎬. */
  function renderRoundIcon(icon: any, cls: any = "quiz-round-emoji") {
    const raw = String(icon || "").trim();
    if (raw.startsWith("material:")) {
      return el("div", { class: `${cls} quiz-round-icon-material`, "aria-hidden": "true" },
        el("span", { class: "mi", "aria-hidden": "true" }, raw.slice(9) || "flag"));
    }
    return el("div", { class: cls, "aria-hidden": "true" }, raw || "🎬");
  }

  async function openQuizPlayer(pageData: any, blocks: any[], opts: any = {}) {
    activeHostCleanup?.();
    const quiz = parseQuizPage({ properties: pageData?.properties || {}, blocks: blocks || [] });
    if (!quiz.questions.some((q: any) => q.valid)) {
      showToast("Add at least one valid quiz question first");
      return;
    }
    const localOnly = !!opts.localOnly;
    const startIndex = Number.isInteger(opts.startIndex) && opts.startIndex >= 0 ? opts.startIndex : null;
    let remote = false;
    let roomToken = "";
    let shareUrl = "";
    if (!localOnly) try {
      let info = await api.webInfo?.();
      if (info && !info.enabled) {
        await api.setUiPrefs?.({ webServerEnabled: true });
        info = await api.webInfo?.();
      }
      if (info && !info.allowWeb) {
        await api.request?.("workspace_set_web", { allow_web: true });
        info = await api.webInfo?.();
      }
      if (info && !info.state?.running) {
        const address = (info.addresses || [])[0]?.address;
        if (!address) throw new Error("No LAN interface found for quiz sharing");
        const started = await api.webStart?.({ bindAddress: address, port: info.port || 47860 });
        if (!started?.ok) throw new Error(started?.error || "Could not start LAN sharing");
        info = await api.webInfo?.();
      }
      let share = (info?.state?.shares || []).find((s: any) => s.kind === "quiz" && s.targetId === pageData.id);
      if (share) {
        const current = await api.quizRoomState?.(share.token);
        if (current?.ok && current.state?.phase === "finished") {
          await api.webRemoveShare?.(share.token);
          share = null;
        }
      }
      if (!share && info?.state?.running) {
        const added = await api.webAddShare?.({ kind: "quiz", targetId: pageData.id, permission: "read", title: pageData.title || "Quiz" });
        if (!added?.ok) throw new Error(added?.error || "Could not create quiz room");
        share = added.share;
      }
      if (share) { remote = true; roomToken = share.token; shareUrl = share.url || ""; }
    } catch (e: any) {
      showToast(String((e && e.message) || e || "Could not start quiz sharing"));
    }

    let localRoom: any = null;
    let stateSnapshot: any = null;
    let hostRenderKey = "";
    let lastLeaderboardOrder: string[] = [];
    let previousOrder: string[] = [];
    let localSelected = new Set<string>();
    let localNumberValue: number | null = null;
    let localQuestionId = "";
    let videoQuestionKey = "";
    const completedVideos = new Set<string>();
    const returnToSlide = opts.returnToSlide || null;
    const fromSlide = !!opts.fromSlide || !!returnToSlide;
    const overlay = el("div", {
      class: `quiz-player-overlay${fromSlide ? " quiz-over-slides" : ""}`,
      tabindex: "0",
      role: "dialog",
      "aria-label": `Quiz presentation: ${pageData.title || "Untitled quiz"}`,
    });
    if (fromSlide) overlay.classList.add("quiz-from-slide");
    returnToSlide?.activate?.();
    const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    overlay.classList.toggle("reduced-motion", !!reducedMotion);
    applyQuizTheme(overlay, pageData);
    const pageBackground = String(pageData?.properties?.quiz_background || quiz.settings.backgroundImage || "").trim();
    function applyQuizBackground(s: any) {
      const perQuestion = s && s.phase === "round"
        ? String(s.round?.backgroundImage || "").trim()
        : (s && s.phase !== "lobby" && s.phase !== "finished" && s.question
          ? String(s.question.backgroundImage || "").trim()
          : "");
      const bg = perQuestion || pageBackground;
      const roundDim = s && s.phase === "round" && typeof s.round?.backgroundDim === "number" ? s.round.backgroundDim : null;
      const questionDim = s && s.phase !== "round" && s.question && typeof s.question.backgroundDim === "number" ? s.question.backgroundDim : null;
      const dim = roundDim ?? questionDim;
      if (bg) {
        overlay.classList.add("quiz-has-background");
        overlay.style.setProperty("--quiz-bg-image", `url("${attachmentUrl(bg).replace(/"/g, "%22")}")`);
        if (dim != null) overlay.style.setProperty("--quiz-bg-dim", String(Math.max(0, Math.min(100, dim)) / 100));
        else overlay.style.removeProperty("--quiz-bg-dim");
      } else {
        overlay.classList.remove("quiz-has-background");
        overlay.style.removeProperty("--quiz-bg-image");
        overlay.style.removeProperty("--quiz-bg-dim");
      }
    }
    applyQuizBackground(null);
    let soundsOn = quiz.settings.sounds !== false;
    let lastPhase = "";
    let lastQuestionId = "";
    let closed = false;
    const timers: any[] = [];

    const stage = el("div", { class: "quiz-player-stage" });
    const autoProgress = el("div", { class: "quiz-player-auto-progress" },
      el("div", { class: "quiz-player-auto-progress-fill" }),
    );
    autoProgress.hidden = true;
    const controls = el("div", { class: "quiz-player-controls" });
    const topbar = el("div", { class: "quiz-player-topbar" },
      el("div", { class: "quiz-player-title" }, pageData.title || "Quiz"),
      el("div", { class: "quiz-player-top-actions" },
        el("button", {
          class: "quiz-player-btn", type: "button", title: "Toggle sound",
          onclick: (e: any) => { soundsOn = !soundsOn; e.currentTarget.textContent = soundsOn ? "Sound on" : "Sound off"; },
        }, "Sound on"),
        el("button", { class: "quiz-player-btn", type: "button", onclick: () => cleanup() }, "Close"),
      ),
    );
    overlay.append(topbar, stage, autoProgress, controls);

    function cleanup() {
      if (closed) return;
      closed = true;
      for (const t of timers) { clearInterval(t); clearTimeout(t); }
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("message", onYoutubeMessage);
      try { localRoom?.dispose?.(); } catch { /* ignore */ }
      overlay.remove();
      if (activeHostCleanup === cleanup) activeHostCleanup = null;
      if (returnToSlide && typeof returnToSlide.resume === "function") {
        try { returnToSlide.resume(); } catch { /* ignore */ }
      }
    }
    activeHostCleanup = cleanup;

    async function refreshRemote() {
      if (!remote || closed) return;
      const r = await api.quizRoomState?.(roomToken);
      if (r?.ok && r.state) applyState(r.state);
    }

    async function command(cmd: string, extra: any = {}) {
      if (remote) {
        const r = await api.quizRoomCommand?.(roomToken, cmd, extra);
        if (!r?.ok) { showToast(r?.error || "Quiz command failed"); return; }
        if (r.state) applyState(r.state);
        await refreshRemote();
      } else if (localRoom) {
        const res = localRoom.hostCommand(cmd, Date.now(), extra);
        if (!res?.ok) { showToast(res?.error || "Quiz command failed"); return; }
        applyState(localRoom.hostState());
      }
    }

    function syncLocalSelectionUi() {
      const buttons = overlay.querySelectorAll(".quiz-local-option");
      for (const btn of buttons as any) {
        const selected = localSelected.has(String(btn.dataset.optionId));
        btn.classList.toggle("selected", selected);
        btn.setAttribute("aria-pressed", selected ? "true" : "false");
      }
      const submit = overlay.querySelector(".quiz-local-submit") as any;
      const isNumber = stateSnapshot && stateSnapshot.question && stateSnapshot.question.type === "number";
      if (submit) submit.disabled = isNumber ? !Number.isFinite(Number(localNumberValue)) : localSelected.size === 0;
      if (isNumber) {
        const q = stateSnapshot.question;
        const numValue = overlay.querySelector(".quiz-player-number-value.quiz-number-value") as any;
        const isField = !!(numValue && numValue.tagName === "INPUT");
        if (numValue && !isField) numValue.textContent = formatGuessNumber(localNumberValue, { thousands: q.thousands !== false, decimals: q.decimals ?? null, unit: q.unit || "" });
        else if (isField && numValue && document.activeElement !== numValue) numValue.value = String(localNumberValue ?? 0);
        const slider = overlay.querySelector(".quiz-number-slider") as any;
        if (slider) slider.value = String(clampSlider(localNumberValue ?? 0, slider));
      }
    }

    function clampSlider(value: number, slider: any) {
      const lo = Number(slider.min);
      const hi = Number(slider.max);
      let v = Number(value);
      if (Number.isFinite(lo)) v = Math.max(lo, v);
      if (Number.isFinite(hi)) v = Math.min(hi, v);
      return v;
    }

    function setLocalNumber(next: any, opts: { fromField?: boolean } = {}) {
      if (!stateSnapshot || !stateSnapshot.question || stateSnapshot.question.type !== "number") return;
      const q = stateSnapshot.question;
      let v = Number(next);
      if (!Number.isFinite(v)) v = Number(localNumberValue) || 0;
      if (q.min != null) v = Math.max(Number(q.min), v);
      if (q.max != null) v = Math.min(Number(q.max), v);
      localNumberValue = Math.round(v * 1000) / 1000;
      syncLocalSelectionUi();
    }

    function toggleLocalOption(optionId: string, type: string) {
      if (!localOnly || !stateSnapshot || stateSnapshot.phase !== "question" || stateSnapshot.optionsReady === false) return;
      if (type === "single") localSelected = new Set([optionId]);
      else if (localSelected.has(optionId)) localSelected.delete(optionId);
      else localSelected.add(optionId);
      syncLocalSelectionUi();
    }

    async function submitLocalAnswer() {
      if (!localOnly || !localRoom || !stateSnapshot || stateSnapshot.phase !== "question" || !stateSnapshot.question) return;
      const isNumber = stateSnapshot.question.type === "number";
      if (isNumber ? !Number.isFinite(Number(localNumberValue)) : !localSelected.size) return;
      const res = localRoom.submitAnswer("local", stateSnapshot.question.id, isNumber ? [localNumberValue] : [...localSelected], Date.now());
      if (!res?.ok) { showToast(res?.error || "Could not submit answer"); return; }
      applyState(localRoom.hostState());
    }

    function playForTransition(next: any) {
      if (!soundsOn) return;
      const qid = next?.question ? next.question.id : "";
      if (next.phase === "question" && qid && qid !== lastQuestionId) playSound("start", soundsOn);
      if (next.phase === "results" && lastPhase === "question") {
        const anyCorrect = next.numberResults
          ? (next.numberResults.results || []).some((r: any) => r.winner)
          : (next.correctIds || []).some((id: string) => (next.results?.counts?.[id] || 0) > 0);
        playSound(anyCorrect ? "correct" : "wrong", soundsOn);
      }
      if (next.phase === "finished" && lastPhase !== "finished") playSound("results", soundsOn);
      lastPhase = next.phase;
      lastQuestionId = qid;
    }

    function renderTimerFields(root: any) {
      if (!stateSnapshot) return;
      const remain = stateSnapshot.deadlineAt ? Math.max(0, stateSnapshot.deadlineAt - Date.now()) : null;
      const fill = root.querySelector?.(".quiz-player-timer-fill");
      const text = root.querySelector?.(".quiz-player-timer-text");
      if (fill && stateSnapshot.question) {
        const total = Math.max(1, Number(stateSnapshot.question.timeLimit) || 1) * 1000;
        const pct = remain == null ? 0 : Math.max(0, Math.min(100, (remain / total) * 100));
        fill.style.width = `${pct}%`;
        fill.classList.toggle("urgent", remain != null && remain <= 5000);
      }
      if (text && remain != null) text.textContent = `${Math.ceil(remain / 1000)}s`;
      const auto = root.querySelector?.(".quiz-player-auto-text");
      if (auto && stateSnapshot.autoAdvanceAt) {
        const left = Math.max(0, Math.ceil((stateSnapshot.autoAdvanceAt - Date.now()) / 1000));
        auto.textContent = `Next in ${left}s`;
      }
      const delayText = root.querySelector?.('[data-role="delay-text"]');
      if (delayText && !stateSnapshot.optionsReady) {
        if (stateSnapshot.optionsAvailableAt) {
          const left = Math.max(0, Math.ceil((stateSnapshot.optionsAvailableAt - Date.now()) / 1000));
          delayText.textContent = stateSnapshot.waitingForVideo
            ? (left > 0 ? `Options appear after the video (in ${left}s)…` : "Options appear after the video…")
            : (left > 0 ? `Options appear in ${left}s…` : "Options are opening…");
        } else if (stateSnapshot.waitingForVideo) {
          delayText.textContent = "Answer options unlock when the video ends…";
        }
      }
      const roundCountdown = root.querySelector?.('[data-role="round-countdown"]');
      const roundFill = root.querySelector?.(".quiz-player-round-timer-fill");
      if (stateSnapshot.phase === "round" && stateSnapshot.round && stateSnapshot.round.autoResumeAt) {
        const total = Math.max(1, Number(stateSnapshot.round.timeLimit) || 1) * 1000;
        const leftMs = Math.max(0, stateSnapshot.round.autoResumeAt - Date.now());
        if (roundCountdown) roundCountdown.textContent = `${Math.max(0, Math.ceil(leftMs / 1000))}s`;
        if (roundFill) roundFill.style.width = `${Math.max(0, Math.min(100, (leftMs / total) * 100))}%`;
      }
      const autoBar = root.querySelector?.(".quiz-player-auto-progress");
      const autoFill = root.querySelector?.(".quiz-player-auto-progress-fill");
      const showAuto = stateSnapshot.phase === "results" && !!stateSnapshot.autoAdvanceAt;
      if (autoBar) autoBar.hidden = !showAuto;
      if (autoFill && showAuto) {
        const total = Math.max(1, Number(stateSnapshot.settings?.autoAdvanceSeconds) || 5) * 1000;
        const remainAuto = Math.max(0, stateSnapshot.autoAdvanceAt - Date.now());
        const pct = Math.max(0, Math.min(100, (remainAuto / total) * 100));
        autoFill.style.width = `${pct}%`;
      }
    }

    function chipFor(p: any, showAnswered = false) {
      return el("span", { class: `quiz-player-chip${showAnswered ? (p.answered ? " answered" : " waiting") : ""}`, "data-player-id": p.id },
        el("span", { class: "quiz-player-dot", style: `background:${p.color || "#4f8cff"}` }),
        el("span", { class: "quiz-player-chip-emoji" }, p.emoji || "🙂"),
        el("span", { class: "quiz-player-chip-name" }, p.name),
        showAnswered ? el("span", { class: "quiz-player-chip-mark" }, p.answered ? "✓" : "…") : null,
      );
    }

    function syncRoster(container: any, players: any[], showAnswered = false) {
      if (!container) return;
      const list = Array.isArray(players) ? players : [];
      if (!list.length) {
        if (!container.querySelector(".quiz-player-muted")) {
          container.replaceChildren(el("span", { class: "quiz-player-muted" }, "No players yet — scan the QR code to join."));
        }
        return;
      }
      const existing = new Map<string, any>();
      for (const node of container.querySelectorAll("[data-player-id]")) existing.set(String(node.dataset.playerId), node);
      const nodes: any[] = [];
      for (const p of list) {
        const id = String(p.id);
        let node = existing.get(id);
        if (!node) {
          node = chipFor(p, showAnswered);
        } else {
          node.className = `quiz-player-chip${showAnswered ? (p.answered ? " answered" : " waiting") : ""}`;
          const dot = node.querySelector(".quiz-player-dot");
          if (dot) dot.style.background = p.color || "#4f8cff";
          const emoji = node.querySelector(".quiz-player-chip-emoji");
          if (emoji) emoji.textContent = p.emoji || "🙂";
          const name = node.querySelector(".quiz-player-chip-name");
          if (name) name.textContent = p.name;
          let mark = node.querySelector(".quiz-player-chip-mark");
          if (showAnswered) {
            if (!mark) { mark = el("span", { class: "quiz-player-chip-mark" }); node.append(mark); }
            mark.textContent = p.answered ? "✓" : "…";
          } else if (mark) mark.remove();
        }
        nodes.push(node);
      }
      const current = [...container.children];
      if (current.length === nodes.length && current.every((n: any, i: number) => n === nodes[i])) return;
      const muted = container.querySelector(":scope > .quiz-player-muted");
      if (muted && !muted.matches("[data-player-id]")) muted.remove();
      container.replaceChildren(...nodes);
    }

    function reorderRows(container: any, nodes: any[]) {
      const first = new Map<any, number>(nodes.map((n) => [n, n.getBoundingClientRect().top]));
      for (const n of nodes) container.append(n);
      if (reducedMotion) return;
      for (const n of nodes) {
        const oldTop = first.get(n) ?? n.getBoundingClientRect().top;
        const newTop = n.getBoundingClientRect().top;
        const dy = oldTop - newTop;
        if (Math.abs(dy) < 1) continue;
        n.style.transition = "none";
        n.style.transform = `translateY(${dy}px)`;
        requestAnimationFrame(() => {
          n.style.transition = "transform .55s cubic-bezier(.2,.8,.2,1)";
          n.style.transform = "";
          timers.push(setTimeout(() => { n.style.transition = ""; }, 620));
        });
      }
    }

    function topScoreOf(rows: any[]) {
      return Math.max(0, ...(Array.isArray(rows) ? rows : []).map((r: any) => Number(r.score) || 0));
    }

    function isLeaderRow(row: any, rows: any[]) {
      const top = topScoreOf(rows);
      if (top > 0) return (Number(row?.score) || 0) === top;
      return Number(row?.rank) === 1;
    }

    function formatNames(names: string[]) {
      const list = names.map((n) => String(n || "Player"));
      if (list.length <= 1) return list[0] || "";
      if (list.length === 2) return `${list[0]} and ${list[1]}`;
      return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
    }

    function emojiWithCrown(emoji: any, isLeader: boolean) {
      const wrap = el("span", { class: "quiz-player-emoji-wrap" },
        el("span", { class: "quiz-player-emoji" }, emoji || "🙂"),
      );
      if (isLeader) wrap.append(el("span", { class: "quiz-crown", "aria-hidden": "true" }, "👑"));
      return wrap;
    }

    function playerIdentity(row: any, opts: any = {}) {
      return el("span", { class: "quiz-player-ident" },
        el("span", { class: "quiz-player-dot", style: `background:${row.color || "#4f8cff"}` }),
        emojiWithCrown(row.emoji, !!opts.leader),
        ...(opts.rank != null ? [`${opts.rank}. `] : []),
        String(row.name || "Player"),
      );
    }

    function renderConfetti() {
      if (reducedMotion || overlay.querySelector(".quiz-confetti")) return;
      const colors = ["#4f8cff", "#7ee2a8", "#f0c36d", "#ff8a8a", "#c07be0", "#3fb7c8"];
      const wrap = el("div", { class: "quiz-confetti", "aria-hidden": "true" });
      for (let i = 0; i < 72; i++) {
        const left = (i * 37 + 11) % 100;
        const delay = ((i * 13) % 24) / 10;
        const duration = 2.6 + ((i * 7) % 17) / 10;
        const drift = ((i * 29) % 140) - 70;
        const spin = ((i * 47) % 900) - 450;
        wrap.append(el("span", {
          class: `quiz-confetti-piece${i % 3 === 0 ? " round" : ""}`,
          style: `left:${left}vw;--drift:${drift}px;--spin:${spin}deg;--dur:${duration}s;--delay:${delay}s;background:${colors[i % colors.length]}`,
        }));
      }
      overlay.append(wrap);
      timers.push(setTimeout(() => wrap.remove(), 6500));
    }

    function renderNumberResultsHost(s: any, q: any) {
      const nr = s.numberResults || {};
      const unit = String(nr.unit ?? q.unit ?? "");
      const fmtOpts = { thousands: nr.thousands !== false, decimals: nr.decimals ?? null, unit };
      const fmtN = (v: any) => formatGuessNumber(v, fmtOpts);
      const rows = Array.isArray(nr.results) ? nr.results.slice().sort((a: any, b: any) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : [];
      const byId = new Map<string, any>((s.players || []).map((p: any) => [String(p.id), p]));
      const maxDist = rows.reduce((m: number, r: any) => Math.max(m, Number(r.distance) || 0), 0) || 1;
      const winnerNames = (nr.winnerIds || []).map((id: string) => byId.get(String(id))?.name || "Player");
      const card = el("div", { class: "quiz-player-card quiz-pop quiz-player-number-results" },
        el("div", { class: "quiz-player-kicker" }, "🎯 Closest guess"),
        el("div", { class: "quiz-player-number-target" },
          el("span", { class: "quiz-player-number-target-label" }, "The answer was"),
          el("strong", { class: "quiz-player-number-target-value" }, fmtN(nr.target)),
        ),
        el("div", { class: "quiz-player-number-winner-line" }, winnerNames.length
          ? `🏆 ${winnerNames.length > 1 ? `${formatNames(winnerNames)} tied — closest to the answer!` : `${formatNames(winnerNames)} nailed it — closest guess!`}`
          : "Nobody guessed — no prize this round."),
        el("div", { class: "quiz-player-number-guesses" },
          ...rows.map((r: any) => {
            const p = byId.get(String(r.id)) || { id: r.id, name: r.name, color: "#4f8cff", emoji: "🙂" };
            const pct = Math.max(0, Math.min(100, 100 - (Number(r.distance) / maxDist) * 100));
            const isWinner = (nr.winnerIds || []).includes(r.id);
            return el("div", { class: `quiz-player-number-guess${isWinner ? " winner" : ""}` },
              playerIdentity(p, { leader: isWinner }),
              el("span", { class: "quiz-player-number-guess-val" }, Number.isFinite(Number(r.value)) ? fmtN(r.value) : "—"),
              el("span", { class: "quiz-player-number-guess-dist" }, r.distance === 0 ? "🎯 Bullseye!" : r.distance == null ? "—" : `off by ${formatGuessNumber(r.distance, { thousands: fmtOpts.thousands, decimals: fmtOpts.decimals, unit })}`),
              el("div", { class: "quiz-player-number-meter" }, el("div", { class: "quiz-player-number-meter-fill", style: `width:${isWinner ? 100 : Math.round(pct)}%` })),
            );
          }),
        ),
      );
      return card;
    }

    function makeScoreboard(s: any) {
      const sorted = Array.isArray(s.leaderboard) ? s.leaderboard : [];
      lastLeaderboardOrder = sorted.map((r: any) => r.id);
      const order = previousOrder.length ? previousOrder : sorted.map((r: any) => r.id);
      const byId = new Map<string, any>((s.players || []).map((p: any) => [String(p.id), p]));
      const newById = new Map<string, any>(sorted.map((r: any) => [String(r.id), r]));
      const ordered: any[] = [];
      for (const id of order) if (newById.has(String(id))) ordered.push(newById.get(String(id)));
      for (const row of sorted) if (!order.map(String).includes(String(row.id))) ordered.push(row);
      const rowsWrap = el("div", { class: "quiz-player-scoreboard-rows" });
      const rows = new Map<string, any>();
      for (const row of ordered) {
        const p = byId.get(String(row.id)) || {};
        const gained = Math.max(0, Number(p.pointsGained) || 0);
        const from = Math.max(0, Number(row.score) - gained);
        const scoreEl = el("strong", { class: "quiz-player-score" }, `${from} pts`);
        const gainEl = gained > 0 ? el("span", { class: "quiz-player-gain" }, `+${gained}`) : null;
        const leader = isLeaderRow(row, sorted);
        const rowEl = el("div", { class: `quiz-player-rank-row quiz-player-score-row${leader ? " leader" : ""}`, "data-player-id": row.id },
          playerIdentity(row, { leader }),
          el("span", { class: "quiz-player-score-wrap" }, gainEl, scoreEl),
        );
        rowsWrap.append(rowEl);
        rows.set(String(row.id), { el: rowEl, scoreEl, from, to: Number(row.score), gained });
      }
      const board = el("div", { class: "quiz-player-card quiz-player-leaderboard quiz-player-scoreboard" },
        el("div", { class: "quiz-player-kicker" }, `Question ${s.questionIndex + 1} / ${s.totalQuestions} · Scoreboard`),
        ...(sorted.length ? [] : [el("p", { class: "quiz-player-muted" }, "No players joined this room.")]),
        rowsWrap,
        ...(s.autoAdvanceAt ? [el("div", { class: "quiz-player-muted quiz-player-auto-text" })] : []),
      );
      if (!sorted.length) return board;
      if (reducedMotion) {
        for (const rec of rows.values()) rec.scoreEl.textContent = `${rec.to} pts`;
        reorderRows(rowsWrap, sorted.map((r: any) => rows.get(String(r.id)).el));
        return board;
      }
      timers.push(setTimeout(() => {
        const started = Date.now();
        const duration = 750;
        const iv = setInterval(() => {
          const t = Math.min(1, (Date.now() - started) / duration);
          const ease = 1 - Math.pow(1 - t, 2);
          for (const rec of rows.values()) {
            if (!rec.el.isConnected) continue;
            rec.scoreEl.textContent = `${Math.round(rec.from + (rec.to - rec.from) * ease)} pts`;
          }
          if (t >= 1) {
            clearInterval(iv);
            reorderRows(rowsWrap, sorted.map((r: any) => rows.get(String(r.id)).el));
          }
        }, 30);
        timers.push(iv);
      }, 220));
      return board;
    }

    function hostPhaseKey(s: any) {
      const q = s.question;
      const revealed = s.phase === "results" || s.phase === "finished";
      return JSON.stringify({
        phase: s.phase,
        index: s.questionIndex,
        question: q ? q.id : "",
        ready: s.phase === "question" ? s.optionsReady : true,
        waiting: s.phase === "question" ? !!s.waitingForVideo : false,
        leaderboard: revealed ? s.leaderboard || [] : null,
        results: s.phase === "results" ? s.results || null : null,
        numberResults: s.phase === "results" ? s.numberResults || null : null,
        qtype: q ? q.type : "",
        round: s.phase === "round" ? s.round || null : null,
        roundAuto: s.phase === "round" ? s.roundAutoResumeAt || null : null,
      });
    }

    function renderHost() {
      if (closed || !stateSnapshot) return;
      const s = stateSnapshot;
      const q = s.question;
      const phaseKey = hostPhaseKey(s);
      if (phaseKey === hostRenderKey) {
        const answered = overlay.querySelector(".quiz-player-answered");
        if (answered) answered.textContent = `${s.answeredCount ?? 0} / ${s.playerCount} answered`;
        const lobbyPlayers = overlay.querySelector('[data-role="lobby-players"]');
        if (lobbyPlayers) lobbyPlayers.textContent = localOnly
          ? "Play at your own pace — start the quiz, click an answer and see your score."
          : remote
            ? `${s.playerCount} player${s.playerCount === 1 ? "" : "s"} joined. Scan the QR code or open the URL and enter the passcode.`
            : "Start the quiz to present the first question.";
        syncRoster(overlay.querySelector('[data-role="lobby-roster"]'), s.players || [], false);
        syncRoster(overlay.querySelector('[data-role="answer-roster"]'), s.players || [], true);
        renderTimerFields(overlay);
        return;
      }
      hostRenderKey = phaseKey;
      stage.replaceChildren();
      controls.replaceChildren();
      if (s.phase === "round") {
        const r = s.round || {};
        const card = el("div", { class: "quiz-player-card quiz-pop quiz-round-card" },
          el("div", { class: "quiz-player-kicker" }, r.manual ? "Round break — press Start when ready" : `Round break · starts in ${r.timeLimit}s`),
          renderRoundIcon(r.icon),
          el("h1", { class: "quiz-player-heading quiz-round-title" }, r.title || "Round"),
          r.subtitle ? setRichText(el("p", { class: "quiz-round-subtitle" }), r.subtitle) : null,
        );
        const rMedia = renderMediaList(r.media || []);
        if (rMedia) {
          rMedia.classList.remove("quiz-player-media");
          rMedia.classList.add("quiz-round-media");
          card.append(rMedia);
        }
        if (r.autoResumeAt) {
          card.append(el("div", { class: "quiz-player-round-timer" },
            el("div", { class: "quiz-player-timer-track" }, el("div", { class: "quiz-player-round-timer-fill" })),
            el("span", { class: "quiz-player-round-timer-text", "data-role": "round-countdown" }, `${Math.max(1, Math.ceil((r.autoResumeAt - Date.now()) / 1000))}s`),
          ));
          card.append(el("div", { class: "quiz-player-muted" }, "The round resumes automatically — or start it right away."));
        } else {
          card.append(el("div", { class: "quiz-player-muted" }, "Take a breather. The next question starts when the host presses Start."));
        }
        stage.append(card);
        controls.append(el("button", { class: "quiz-player-btn primary quiz-round-start-btn", type: "button", onclick: () => void command("next") }, `Start ${r.title || "round"}`));
      } else if (s.phase === "lobby") {
        const card = el("div", { class: "quiz-player-card quiz-pop" });
        const cardBody = el("div", { class: "quiz-player-fit" });
        card.append(cardBody);
        cardBody.append(
          el("div", { class: "quiz-player-kicker" }, localOnly ? "Single-player mode" : remote ? "LAN quiz room" : "Local presenter mode"),
          el("h1", { class: "quiz-player-heading" }, "Get ready!"),
          el("p", { class: "quiz-player-muted", "data-role": "lobby-players" }, localOnly
            ? "Play at your own pace — start the quiz, click an answer and see your score."
            : remote
              ? `${s.playerCount} player${s.playerCount === 1 ? "" : "s"} joined. Scan the QR code or open the URL and enter the passcode.`
              : "Start the quiz to present the first question."),
        );
        if (remote && s.qrSvg) {
          const networkLabel = s.networkName && s.networkName !== s.interfaceName
            ? `Wi‑Fi “${s.networkName}”`
            : s.interfaceName ? `network interface ${s.interfaceName}` : "LAN";
          const joinPort = (() => { try { return new URL(s.joinUrl || shareUrl).port || "47860"; } catch { return "47860"; } })();
          cardBody.append(
            el("div", { class: "quiz-player-network" },
              el("span", { class: "quiz-player-network-label" }, "Phone and host must be on the same network:"),
              el("strong", {}, networkLabel),
              s.bindAddress ? el("span", { class: "quiz-player-network-meta" }, s.interfaceName && s.networkName !== s.interfaceName ? ` (${s.interfaceName} · ${s.bindAddress})` : ` (${s.bindAddress})`) : null,
            ),
          );
          if (s.firewall && s.firewall.needsAllow) {
            const allowBtn = el("button", {
              class: "small-btn primary quiz-allow-firewall-btn", type: "button",
              onclick: async (e: any) => {
                const btn: any = e.currentTarget;
                btn.disabled = true;
                btn.textContent = "Waiting for system permission…";
                const res = await api.webAllowFirewall?.();
                if (res?.ok) {
                  showToast("Phone connections allowed through the firewall");
                  await refreshRemote();
                } else {
                  showToast(res?.error || "Firewall permission was not granted");
                  btn.disabled = false;
                  btn.textContent = "Allow phone connections…";
                }
              },
            }, "Allow phone connections…");
            cardBody.append(el("div", { class: "quiz-player-firewall-blocked" },
              el("strong", {}, "Phone connections are blocked by the host firewall"),
              el("div", { class: "quiz-player-muted" }, `Allow TCP port ${s.firewall.port} on ${s.firewall.interfaceName || "this network"} so phones can load the quiz. Your system will ask for permission.`),
              allowBtn,
            ));
          } else if (s.firewall?.enabled) {
            cardBody.append(el("div", { class: "quiz-player-muted quiz-player-firewall-hint" }, `Firewall allows TCP port ${joinPort} on ${s.firewall.interfaceName || "this network"}.`));
          } else {
            cardBody.append(el("div", { class: "quiz-player-muted quiz-player-firewall-hint" }, `If the phone cannot load the URL, check that the host firewall allows TCP port ${joinPort}.`));
          }
          const joinBox = el("div", { class: "quiz-player-join" });
          const qrBox = el("div", { class: "quiz-player-qr" });
          qrBox.innerHTML = s.qrSvg;
          const info = el("div", { class: "quiz-player-join-info" },
            el("div", { class: "quiz-player-kicker" }, "Join on your phone"),
            el("div", { class: "quiz-player-join-url" }, s.joinUrl || shareUrl || `URL for room ${roomToken}`),
            el("div", { class: "quiz-player-passcode" }, "Passcode: ", el("strong", {}, s.joinPasscode || "")),
            el("div", { class: "quiz-player-muted" }, "Scan the QR code to include the passcode automatically, or open the URL and enter it."),
          );
          joinBox.append(qrBox, info);
          cardBody.append(joinBox);
        }
        cardBody.append(el("p", { class: "quiz-player-muted" }, `${s.totalQuestions} question${s.totalQuestions === 1 ? "" : "s"} · sound ${soundsOn ? "on" : "off"}`));
        const roster = el("div", { class: "quiz-player-roster", "data-role": "lobby-roster" });
        syncRoster(roster, s.players || [], false);
        cardBody.append(roster);
        stage.append(card);
        controls.append(
          el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => void command("start") }, "Start quiz"),
        );
      } else if (s.phase === "question" && q) {
        const expectation = quizAnswerExpectation(q);
        const isNumberQ = q.type === "number";
        const card = el("div", { class: "quiz-player-card quiz-pop quiz-question-card" });
        const cardBody = el("div", { class: "quiz-player-fit" });
        card.append(cardBody);
        const promptParsed = splitPromptBlocks(q.promptBlocks);
        // The room sends promptParts (lead + rest); fall back to the joined
        // promptText for callers that only have text.
        const promptParts = promptParsed.lead.length ? promptParsed : (q.promptParts || { lead: [], rest: [] });
        const promptLead = promptParts.lead.length ? promptParts.lead.join("\n") : (q.promptText || "Question");
        cardBody.append(
          el("div", { class: "quiz-player-kicker" }, `Question ${s.questionIndex + 1} / ${s.totalQuestions} · ${isNumberQ ? "Guess the number 🎯" : expectation.kind === "multiple" ? "Multiple answers expected" : "One answer expected"}`),
          setRichText(el("h1", { class: "quiz-player-heading quiz-player-question-prompt" }), promptLead),
          ...promptParts.rest.map((p: string) => setRichText(el("p", { class: "quiz-player-prompt-paragraph" }), p)),
        );
        const hasVideo = !!(Array.isArray(q.media) && q.media.some((m: any) => m && m.type === "video" && m.youtubeId));
        const media = renderMediaList(q.media);
        if (media) {
          if (hasVideo) media.classList.add("quiz-player-media-video");
          cardBody.append(media);
        }
        cardBody.append(el("div", { class: `quiz-player-expectation ${expectation.kind}` }, expectation.instruction));
        if (!s.optionsReady) {
          const waitingVideo = !!s.waitingForVideo;
          cardBody.append(el("div", { class: "quiz-player-warmup" },
            el("div", { class: "quiz-player-kicker" }, waitingVideo ? "Watch the video" : "Get ready"),
            el("div", { class: "quiz-player-warmup-text", "data-role": "delay-text" }, waitingVideo && !s.optionsAvailableAt ? "Answer options unlock when the video ends…" : "Options appear in…"),
            el("div", { class: "quiz-player-muted" }, waitingVideo
              ? "Answer options become available after the video finishes."
              : "The timer starts when the options become available."),
          ));
        } else {
          if (s.deadlineAt) {
            cardBody.append(el("div", { class: "quiz-player-timer" },
              el("div", { class: "quiz-player-timer-track" }, el("div", { class: "quiz-player-timer-fill" })),
              el("span", { class: "quiz-player-timer-text" }),
            ));
          } else {
            cardBody.append(el("div", { class: "quiz-player-muted" }, "No timer — reveal when ready."));
          }
          if (isNumberQ) {
            const unit = String(q.unit || "");
            const step = Number(q.step) > 0 ? Number(q.step) : 1;
            const fmtOpts = { thousands: q.thousands !== false, decimals: q.decimals ?? null, unit };
            const fmtN = (v: any) => formatGuessNumber(v, fmtOpts);
            const isSlider = q.input === "slider";
            const range = numberSliderRange(q);
            const current = localOnly ? (localNumberValue ?? range.min) : 0;
            const sliderInput = isSlider && localOnly
              ? (() => {
                  const input = el("input", {
                    class: "quiz-player-number-slider quiz-number-slider", type: "range",
                    min: String(range.min), max: String(range.max), step: String(Math.max(range.step, (range.max - range.min) / 200)),
                    value: String(Math.max(range.min, Math.min(range.max, Number(current)))),
                    "aria-label": `Your guess${unit ? " in " + unit : ""}`,
                    oninput: (e: any) => setLocalNumber(e.target.value),
                  }) as any;
                  return el("div", { class: "quiz-player-number-slider-wrap" },
                    input,
                    el("div", { class: "quiz-player-number-slider-ends" },
                      el("span", {}, fmtN(range.min)), el("span", {}, fmtN(range.max))),
                  );
                })()
              : null;
            const numWrap = el("div", { class: `quiz-player-number quiz-pop${isSlider ? " quiz-player-number-slider-mode" : ""}${q.scoring === "proximity" ? " quiz-player-number-proximity" : ""}` },
              sliderInput,
              localOnly && isSlider
                ? el("input", {
                    class: "quiz-player-number-value quiz-number-value quiz-number-input", type: "number", inputmode: "decimal",
                    step: String(step), min: q.min != null ? String(q.min) : null, max: q.max != null ? String(q.max) : null,
                    value: String(localNumberValue ?? current), "aria-label": `Your guess${unit ? " in " + unit : ""}`,
                    oninput: (e: any) => { if (e.target.value !== "" && Number.isFinite(Number(e.target.value))) setLocalNumber(e.target.value, { fromField: true }); },
                    onchange: (e: any) => setLocalNumber(e.target.value),
                  })
                : el("div", { class: "quiz-player-number-value quiz-number-value" }, fmtN(current)),
              localOnly && !isSlider
                ? el("div", { class: "quiz-player-number-controls" },
                    el("button", { class: "quiz-player-number-step quiz-number-minus", type: "button", onclick: () => setLocalNumber((localNumberValue ?? 0) - step) }, `− ${step}${unit ? " " + unit : ""}`),
                    el("button", { class: "quiz-player-number-step quiz-number-plus", type: "button", onclick: () => setLocalNumber((localNumberValue ?? 0) + step) }, `+ ${step}${unit ? " " + unit : ""}`),
                  )
                : null,
              localOnly
                ? (() => {
                    const input = el("input", {
                      class: "quiz-player-number-input quiz-number-input", type: "number", inputmode: "decimal",
                      step: String(step), min: q.min != null ? String(q.min) : null, max: q.max != null ? String(q.max) : null,
                      value: String(localNumberValue ?? 0), "aria-label": `Your guess${unit ? " in " + unit : ""}`,
                      oninput: (e: any) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) localNumberValue = v; syncLocalSelectionUi(); },
                      onchange: (e: any) => setLocalNumber(e.target.value),
                    }) as any;
                    return input;
                  })()
                : null,
            );
            cardBody.append(numWrap);
            cardBody.append(el("div", { class: "quiz-player-options quiz-player-number-options" },
              ...((s.players || []).filter((p: any) => p.answered).slice(0, 12).map((p: any) => el("div", { class: "quiz-player-number-chip" }, playerIdentity(p), "✅"))),
            ));
          } else {
          if (localOnly) {
            const lastKey = "ABCDEFGH"[Math.max(0, Math.min(7, q.options.length - 1))] || "H";
            cardBody.append(el("div", { class: "quiz-player-local-keys" }, `Keys: A–${lastKey} choose · Enter submits`));
          }
          cardBody.append(el("div", { class: "quiz-player-options" },
            ...q.options.map((o: any, i: number) => {
              const key = "ABCDEFGH"[i] || String(i + 1);
              const color = optionColor(i);
              const mark = el("span", { class: "quiz-player-mark" }, key);
              const text = richSpan("quiz-player-option-text", o.text);
              if (!localOnly) {
                const optEl = el("div", {
                  class: `quiz-player-option quiz-option-color-${i % OPTION_COLORS.length}`,
                  style: `animation-delay:${Math.min(i * 60, 360)}ms`,
                }, mark, text);
                optEl.style.setProperty("--option-color", color);
                return optEl;
              }
              const selected = localSelected.has(o.id);
              const btn = el("button", {
                class: `quiz-player-option quiz-local-option quiz-option-color-${i % OPTION_COLORS.length}${selected ? " selected" : ""}`,
                type: "button", "data-option-id": o.id, "aria-pressed": selected ? "true" : "false",
                "aria-keyshortcuts": key,
                style: `animation-delay:${Math.min(i * 60, 360)}ms`,
                onclick: () => toggleLocalOption(o.id, q.type),
              }, mark, text);
              btn.style.setProperty("--option-color", color);
              return btn;
            }),
          ));
          if (remote) {
            const answeredWrap = el("div", { class: "quiz-player-answer-status" },
              el("div", { class: "quiz-player-muted quiz-player-answered" }, `${s.answeredCount ?? 0} / ${s.playerCount} answered`),
              el("div", { class: "quiz-player-roster", "data-role": "answer-roster" }),
            );
            syncRoster(answeredWrap.querySelector('[data-role="answer-roster"]'), s.players || [], true);
            cardBody.append(answeredWrap);
          }
          }
        }
        if (hasVideo) {
          const holder = card.querySelector(".quiz-player-media-video");
          if (holder) {
            holder.hidden = !s.waitingForVideo;
            holder.classList.toggle("quiz-video-hidden", !s.waitingForVideo);
          }
        }
        stage.append(card);
        if (s.optionsReady) {
          if (localOnly) {
            controls.append(el("button", {
              class: "quiz-player-btn primary quiz-local-submit", type: "button",
              disabled: (q.type === "number" ? !Number.isFinite(Number(localNumberValue)) : !localSelected.size) ? "disabled" : null,
              onclick: () => void submitLocalAnswer(),
            }, q.type === "number" ? "Lock in my guess" : "Submit answer"));
          } else {
            controls.append(el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => void command("lock") }, "Reveal answers"));
          }
        } else if (s.waitingForVideo) {
          controls.append(el("button", {
            class: "quiz-player-btn primary quiz-video-done-btn", type: "button",
            onclick: () => void command("video-done"),
          }, "Show answer options"));
        } else if (!localOnly) {
          controls.append(el("button", {
            class: "quiz-player-btn quiz-player-skip-btn", type: "button",
            onclick: () => void command("skip-wait"),
          }, "Skip wait"));
        }
        if (!localOnly) controls.append(el("button", { class: "quiz-player-btn", type: "button", onclick: () => void command("finish") }, "Finish quiz"));
      } else if (s.phase === "results" && q) {
        if (q.type === "number" && s.numberResults) stage.append(renderNumberResultsHost(s, q));
        const scoreboard = makeScoreboard(s);
        if (scoreboard) stage.append(scoreboard);
        const last = s.questionIndex + 1 >= s.totalQuestions;
        controls.append(
          el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => void command("next") }, last ? "Show final results" : "Next question"),
          el("button", { class: "quiz-player-btn", type: "button", onclick: () => void command("finish") }, "Finish quiz"),
        );
      } else if (s.phase === "finished") {
        const standings = Array.isArray(s.leaderboard) ? s.leaderboard : [];
        const top = topScoreOf(standings);
        const leaders = standings.filter((row: any) => isLeaderRow(row, standings));
        const names = formatNames(leaders.map((row: any) => row.name));
        const card = el("div", { class: "quiz-player-card quiz-pop quiz-player-finished" });
        if (standings.length) {
          const congrats = localOnly
            ? "🎉 Congratulations!"
            : `🎉 ${leaders.length > 1 ? `It's a tie — congratulations, ${names}!` : `Congratulations, ${names}!`}`;
          const winnerLine = localOnly
            ? (top > 0 ? `You scored ${top} point${top === 1 ? "" : "s"}.` : "No points scored — thanks for playing!")
            : top > 0
              ? (leaders.length > 1 ? `They tied with ${top} point${top === 1 ? "" : "s"}.` : `${names} won with ${top} point${top === 1 ? "" : "s"}.`)
              : "No points scored — thanks for playing!";
          card.append(
            el("div", { class: "quiz-player-kicker" }, "Finished"),
            el("h1", { class: "quiz-player-heading quiz-player-congrats" }, congrats),
            el("p", { class: "quiz-player-muted quiz-player-winner-line" }, winnerLine),
          );
        } else {
          card.append(
            el("div", { class: "quiz-player-kicker" }, "Finished"),
            el("h1", { class: "quiz-player-heading" }, "Final standings"),
          );
        }
        card.append(
          ...standings.map((row: any) => el("div", { class: `quiz-player-rank-row${isLeaderRow(row, standings) ? " winner" : ""}` },
            playerIdentity(row, { rank: row.rank, leader: isLeaderRow(row, standings) }),
            el("strong", {}, `${row.score} pts`),
          )),
        );
        if (!standings.length) card.append(el("p", { class: "quiz-player-muted" }, "No players joined this room."));
        stage.append(card);
        renderConfetti();
        controls.append(el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => cleanup() }, "Close"));
      }
      renderTimerFields(overlay);
      try { overlay.focus({ preventScroll: true }); } catch { /* ignore */ }
    }

    function applyState(next: any) {
      if (!next || closed) return;
      // skip unchanged polls: only re-render on revision changes so the lobby
      // QR/entry animations don't blink every poll interval.
      if (stateSnapshot && next.revision === stateSnapshot.revision) return;
      if (next.phase === "results" && stateSnapshot && stateSnapshot.phase !== "results") {
        previousOrder = lastLeaderboardOrder.length
          ? [...lastLeaderboardOrder]
          : (stateSnapshot.players || []).map((p: any) => String(p.id));
      }
      const nextLocalQid = next.phase === "question" && next.question ? next.question.id : "";
      if (nextLocalQid !== localQuestionId) {
        localQuestionId = nextLocalQid;
        localSelected = new Set<string>();
        localNumberValue = null;
        if (next.phase === "question" && next.question && next.question.type === "number") {
          const min = next.question.min;
          const max = next.question.max;
          const step = Number(next.question.step) > 0 ? Number(next.question.step) : 1;
          const range = numberSliderRange(next.question);
          if (next.question.input === "slider") {
            localNumberValue = min != null && max != null ? Math.round((min + max) / 2 / step) * step : Math.round((range.min + range.max) / 2 / step) * step;
          } else {
            localNumberValue = min != null && max != null ? Math.round((min + max) / 2 / step) * step : (min != null ? min : (max != null ? max : 0));
          }
        }
      }
      const nextVideoKey = next.phase === "question" && next.question ? next.question.id : "";
      if (nextVideoKey !== videoQuestionKey) {
        videoQuestionKey = nextVideoKey;
        completedVideos.clear();
      }
      stateSnapshot = next;
      applyQuizBackground(next);
      playForTransition(next);
      renderHost();
    }

    function onYoutubeMessage(ev: any) {
      let data = ev?.data;
      if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
      if (!data || data.type !== "baseless-youtube" || data.event !== "ended") return;
      if (!stateSnapshot || stateSnapshot.phase !== "question" || !stateSnapshot.waitingForVideo) return;
      const ids: string[] = [...new Set<string>((stateSnapshot.question?.media || [])
        .filter((m: any) => m && m.type === "video" && m.youtubeId)
        .map((m: any) => String(m.youtubeId)))];
      const id = String(data.videoId || "");
      if (!ids.length || !ids.includes(id)) return;
      completedVideos.add(id);
      if (ids.every((vid) => completedVideos.has(vid))) void command("video-done");
    }

    function onKey(ev: any) {
      if (ev.key === "Escape") { ev.preventDefault(); cleanup(); return; }
      if (localOnly && stateSnapshot && stateSnapshot.phase === "question" && stateSnapshot.optionsReady !== false && stateSnapshot.question && stateSnapshot.question.type === "number" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const target = ev.target as any;
        if (ev.key === "Enter") { ev.preventDefault(); if (Number.isFinite(Number(localNumberValue))) void submitLocalAnswer(); return; }
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
        const step = Number(stateSnapshot.question.step) > 0 ? Number(stateSnapshot.question.step) : 1;
        if (ev.key === "ArrowUp" || ev.key === "ArrowRight" || ev.key === "+") { ev.preventDefault(); setLocalNumber((localNumberValue ?? 0) + step); return; }
        if (ev.key === "ArrowDown" || ev.key === "ArrowLeft" || ev.key === "-") { ev.preventDefault(); setLocalNumber((localNumberValue ?? 0) - step); return; }
      }
      if (localOnly && stateSnapshot && stateSnapshot.phase === "question" && stateSnapshot.optionsReady !== false && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const key = String(ev.key || "").toLowerCase();
        const idx = /^[a-h]$/.test(key) ? key.charCodeAt(0) - 97 : -1;
        const options = stateSnapshot.question?.options || [];
        if (idx >= 0 && options[idx]) {
          ev.preventDefault();
          toggleLocalOption(options[idx].id, stateSnapshot.question.type);
          return;
        }
        if (ev.key === "Enter") {
          ev.preventDefault();
          if (localSelected.size) void submitLocalAnswer();
          return;
        }
      }
      if (ev.key === " " || ev.key === "ArrowRight" || ev.key === "Enter") {
        if (!stateSnapshot) return;
        const phase = stateSnapshot.phase;
        if (phase === "lobby") { ev.preventDefault(); void command("start"); }
        else if (phase === "round") { ev.preventDefault(); void command("next"); }
        else if (phase === "question") {
          if (localOnly) return;
          ev.preventDefault(); void command("lock");
        }
        else if (phase === "results") { ev.preventDefault(); void command("next"); }
      }
    }
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("message", onYoutubeMessage);

    document.body.append(overlay);
    timers.push(setInterval(() => renderTimerFields(overlay), 100));

    if (remote) {
      await refreshRemote();
      timers.push(setInterval(() => void refreshRemote(), 400));
    } else {
      try {
        await enrichQuizMedia(quiz, async (tableId: string) => {
          const r = await api.request("table", { tableId, raw: true });
          if (!r?.ok) throw new Error(r?.error || "table not found");
          return r.result;
        });
      } catch { /* chart fallbacks show an inline message */ }
      localRoom = createQuizRoom({ quiz, code: "local", hostToken: "local" });
      if (localOnly) localRoom.addPlayer("local", "You", "#4f8cff", "🙂");
      applyState(localRoom.hostState());
      timers.push(setInterval(() => {
        if (!localRoom || closed) return;
        if (localRoom.tick(Date.now())) applyState(localRoom.hostState());
      }, 150));
    }
    if (startIndex != null && stateSnapshot && stateSnapshot.phase === "lobby") {
      await command("start", { startIndex });
    }
    return { cleanup, close: cleanup };
  }

  function closeQuizPlayer() {
    activeHostCleanup?.();
  }

  return { activeQuizIndexForPage, scheduleQuizPreviewUpdate, updateQuizPreview, renderQuizPreviewPanel, renderQuizLockedView, openQuizPlayer, closeQuizPlayer };
}
