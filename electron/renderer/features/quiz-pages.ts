// Quiz pages: live preview/settings panel and animated desktop host player.
import { isQuizPageData, splitQuestions, isRoundSettings, parseQuizPage, enrichQuizMedia, updateQuestionSettings, updateQuestionSettingsByQuestion, updateRoundSettings, updateRoundSettingsAt, removeQuestion, shuffleQuestionAnswers, renderQuizPromptHtml, splitPromptBlocks, quizAnswerExpectation, quizAskType, quizIntroMeta, formatGuessNumber, numberSliderRange, dateTimelineRange, datePickerState, datePickerStep, formatDateAnswer, dateDistanceMs, formatDateDistance, DATE_PRECISIONS, parseDateAnswer, scoreOrderingAnswer, orderingItemIds } from "../quiz-model.js";
import { resolveSlideshowTheme } from "../themes.js";
import { youtubeEmbedSrc } from "../link-block.js";
import { createQuizRoom, INTRO_DEFAULT_MS } from "../../web-server/quiz-room.js";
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
  openEmojiPicker?: (anchor: any, onPick: (emoji: string) => void, opts?: any) => void;
}

type SoundName = "start" | "submit" | "correct" | "wrong" | "timeup" | "results";

export function createQuizPagesFeature(ctx: QuizPagesContext) {
  const { el, state, api, currentReadonly, attachmentUrl, editorBlocks, blockEditorData, blocksCommit, rerenderMain, showToast, savePageProperties, openMediaLibraryPicker, openBulkIconPicker, openEmojiPicker } = ctx;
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
    return el("div", { class: `quiz-preview-question quiz-preview-round-item${roundInfo.error ? " invalid" : ""}` },
      el("div", { class: "quiz-preview-qhead" },
        el("strong", {}, "Round separator"),
        el("span", { class: "quiz-badge quiz-round-badge" }, roundInfo.timeLimit > 0 ? `⏱ ${roundInfo.timeLimit}s auto` : "Manual resume"),
      ),
      // Preview of what players see on the round title card.
      el("div", { class: "quiz-preview-round-preview" },
        renderRoundIcon(icon || "🎬"),
        setRichText(el("div", { class: "quiz-preview-round-title" }), roundInfo.title || "Round"),
        roundInfo.subtitle ? setRichText(el("div", { class: "quiz-preview-round-subtitle" }), roundInfo.subtitle) : null,
      ),
      el("div", { class: "form-hint quiz-preview-round-summary" },
        bg ? `Background: ${bg.split("/").pop()} · ` : "",
        roundInfo.timeLimit > 0 ? `Resumes automatically after ${roundInfo.timeLimit}s (host can start early).` : "Pauses until the host starts the round (players can also vote to continue when Round continue vote is on).",
      ),
      ro ? null : el("div", { class: "quiz-preview-round-actions" },
        el("button", {
          class: "small-btn quiz-open-round-settings", type: "button",
          title: "Open the full settings for this round title card",
          onclick: () => openRoundSettingsDialog(roundInfo, groupIndex),
        }, "⚙ Round settings…"),
      ),
    );
  }

  /** Full round separator settings dialog: title, auto-resume time, icon and
   *  background image (set once, then left alone while editing questions). */
  function openRoundSettingsDialog(roundInfo: any, groupIndex: number) {
    if (currentReadonly()) return;
    const existing = document.querySelector(".quiz-settings-dialog-backdrop");
    if (existing) existing.remove();
    const liveGroupIndex = () => groupIndex;
    const refresh = () => {
      const sel = state.selection;
      if (!sel || sel.kind !== "page" || !sel.data || !isQuizPageData(sel.data)) return;
      const quiz = parseQuizPage({ properties: sel.data.properties || {}, blocks: editorBlocks() });
      const items = quizItems(editorBlocks());
      const item = items[liveGroupIndex()];
      if (!item || item.kind !== "round") { close(); return; }
      const roundsItemIdx = items.filter((it: any) => it.kind === "round").findIndex((it: any) => it.groupIndex === item.groupIndex);
      const fresh = quiz.rounds[roundsItemIdx] || roundInfo;
      const dialog = backdrop.querySelector(".quiz-settings-dialog");
      if (dialog) dialog.replaceChildren(dialogContent(fresh));
    };
    const close = () => {
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
    };
    const onKey = (ev: any) => { if (ev.key === "Escape") { ev.stopPropagation(); close(); } };
    const backdrop = el("div", { class: "quiz-settings-dialog-backdrop", onclick: (ev: any) => { if (ev.target === backdrop) close(); } });
    const dialogContent = (info: any) => {
      const ro = currentReadonly();
      const icon = String(info.icon || "");
      const bg = String(info.backgroundImage || "");
      const dim = info.backgroundDim == null ? 35 : info.backgroundDim;
      const dimInput = el("input", {
        class: "quiz-setting-range", type: "range", min: "0", max: "100", step: "1", disabled: ro ? "disabled" : null,
        onchange: (e: any) => { patchRoundSettingsByGroup(groupIndex, { backgroundDim: Number(e.target.value) }); refresh(); },
      });
      dimInput.value = String(dim);
      const iconBtn = el("button", {
        class: "small-btn quiz-round-icon-btn", type: "button", disabled: ro ? "disabled" : null,
        title: "Choose the round icon (same picker as page icons)",
        onclick: (e: any) => {
          if (ro) return;
          if (typeof openBulkIconPicker === "function") {
            openBulkIconPicker({ getBoundingClientRect: () => e.currentTarget.getBoundingClientRect() }, (payload: any) => {
              const picked = payload && payload.icon ? String(payload.icon) : null;
              patchRoundSettingsByGroup(groupIndex, { icon: picked });
              refresh();
            });
          } else {
            showToast("Icon picker is unavailable");
          }
        },
      }, renderRoundIcon(icon || "🎬", "quiz-round-icon-btn-icon"), el("span", {}, icon ? "Change icon" : "Choose icon"));
      return el("div", { class: "quiz-settings-dialog-body" },
        el("div", { class: "quiz-settings-dialog-head" },
          el("div", {},
            el("div", { class: "quiz-preview-title" }, "Round settings"),
            el("div", { class: "quiz-preview-sub" }, "Round title card shown before the first question of a round"),
          ),
          el("button", { class: "small-btn quiz-settings-dialog-close", type: "button", onclick: close }, "Done"),
        ),
        el("div", { class: "quiz-settings-grid" },
          el("label", { class: "quiz-setting-field" }, "Round title",
            el("input", {
              class: "form-input quiz-setting-input quiz-round-title-input", type: "text", maxlength: "80",
              value: info.title || "", disabled: ro ? "disabled" : null,
              onchange: (e: any) => { patchRoundSettingsByGroup(groupIndex, { round: e.target.value.trim() || null }); refresh(); },
            }),
          ),
          el("label", { class: "quiz-setting-field" }, "Resume after (0 = manual)",
            el("input", {
              class: "form-input quiz-setting-input quiz-round-time-input", type: "number", min: "0", max: "3600",
              value: String(info.timeLimit || 0), disabled: ro ? "disabled" : null,
              onchange: (e: any) => {
                const n = Math.max(0, Math.min(3600, Math.round(Number(e.target.value) || 0)));
                patchRoundSettingsByGroup(groupIndex, { roundTime: n });
                refresh();
              },
            }),
          ),
          el("div", { class: "quiz-setting-field" }, "Round icon",
            el("div", { class: "quiz-round-icon-field" }, iconBtn),
          ),
        ),
        el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Background image"),
          el("div", { class: "quiz-background-field quiz-round-bg-field" },
            el("span", { class: "quiz-background-name", title: bg }, bg || "None — uses the quiz background"),
            el("button", {
              class: "small-btn quiz-pick-round-background", type: "button", disabled: ro ? "disabled" : null,
              title: "Choose a background image for this round title card",
              onclick: () => {
                if (ro) return;
                if (typeof openMediaLibraryPicker !== "function") { showToast("Media picker is unavailable"); return; }
                openMediaLibraryPicker({ kind: "image", title: "Choose round background image", onPick: (path: string) => { patchRoundSettingsByGroup(groupIndex, { backgroundImage: path }); refresh(); } });
              },
            }, bg ? "Change image" : "Choose image"),
            bg ? el("button", {
              class: "small-btn quiz-clear-round-background", type: "button", disabled: ro ? "disabled" : null,
              onclick: () => { if (!ro) { patchRoundSettingsByGroup(groupIndex, { backgroundImage: null }); refresh(); } },
            }, "Remove") : null,
          ),
          bg ? el("label", { class: "quiz-setting-field quiz-round-bg-dim" }, `Darken background (${dim}%)`, dimInput) : null,
        ),
        el("div", { class: "form-hint" }, info.timeLimit > 0
          ? `The round title card shows for ${info.timeLimit}s, then the first question starts automatically (host can start early).`
          : "The round title card pauses until the host presses Start — perfect for a break between rounds. Players can vote to continue (turn off Round continue vote in Quiz settings to disable)."),
      );
    };
    backdrop.append(el("div", { class: "quiz-settings-dialog", role: "dialog", "aria-label": "Round settings" }, dialogContent(roundInfo)));
    document.body.append(backdrop);
    document.addEventListener("keydown", onKey, true);
    backdrop.querySelector(".quiz-settings-dialog-close")?.focus();
  }

  function questionPreview(question: any, ro: boolean) {
    const expectation = quizAnswerExpectation(question);
    const isMemory = question.type === "memory";
    const askType = quizAskType(question);
    const isNumber = askType === "number";
    const isOrdering = askType === "ordering";
    const isDate = askType === "date";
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
    const body = el("div", { class: `quiz-preview-question${question.valid ? "" : " invalid"}` },
      el("div", { class: "quiz-preview-qhead" },
        el("strong", {}, `Q${question.index + 1}`),
        el("span", { class: `quiz-badge quiz-expectation-badge ${expectation.kind}` }, expectation.badge),
        isMemory
          ? el("span", { class: "quiz-preview-check ok" }, `👀 ${question.showTime}s · then ${askType === "number" ? "closest guess" : askType === "ordering" ? "put in order" : askType === "date" ? "pick a date" : askType === "multiple" ? "multiple" : "single"}`)
          : isNumber || isOrdering || isDate ? null : (question.hasDelimiter ? el("span", { class: "quiz-preview-check ok" }, "??? ✓") : el("span", { class: "quiz-preview-check warn" }, "??? missing")),
      ),
      isMemory ? el("div", { class: "quiz-preview-memory" },
        el("div", { class: "quiz-preview-memory-label" }, `Show content (${question.showTime}s)`),
        question.showText ? setRichText(el("div", { class: "quiz-preview-memory-text" }), question.showText) : null,
        (question.showMedia || []).length
          ? el("div", { class: "quiz-preview-media" }, ...question.showMedia.map((m: any) => el("span", { class: "quiz-preview-media-chip" },
              m.type === "video" ? (m.youtubeId ? "▶ YouTube video" : "▶ Video") : m.type === "audio" ? "♪ Audio" : m.type === "chart" ? "▥ Chart" : "▣ Image",
            )))
          : null,
        el("div", { class: "quiz-preview-memory-label" }, "Then the question"),
      ) : null,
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
        : isOrdering
          ? el("div", { class: "quiz-preview-ordering" },
              el("ol", { class: "quiz-preview-ordering-list" },
                ...(question.items || []).map((it: any, i: number) => el("li", { class: "quiz-preview-answer correct" },
                  el("span", { class: "quiz-preview-mark" }, `${i + 1}`),
                  richSpan("", it.text),
                )),
              ),
              el("div", { class: "form-hint" }, question.scoring === "partial"
                ? "Points by correct order items: each item in the right position earns an equal share of the points."
                : "Only the exact order gets points."),
            )
          : isDate
            ? el("div", { class: "quiz-preview-date" },
                el("div", { class: "quiz-preview-answer correct" },
                  el("span", { class: "quiz-preview-mark" }, "📅"),
                  el("span", {}, `Correct date (${question.precision}): ${question.parsedDate ? formatDateAnswer(question.parsedDate.year, question.parsedDate.month, question.parsedDate.day, question.precision) : "not set"}`),
                ),
                el("div", { class: "quiz-preview-date-timeline" },
                  (() => {
                    const r = dateTimelineRange(question);
                    const lo = formatDateAnswer(r.min, 1, 1, r.precision === "month" ? "month" : r.precision === "day" ? "day" : "year");
                    const hi = formatDateAnswer(r.max, 1, 1, r.precision === "month" ? "month" : r.precision === "day" ? "day" : "year");
                    const pct = question.parsedDate && r.max > r.min ? Math.max(0, Math.min(100, ((question.parsedDate.year - r.min) / (r.max - r.min)) * 100)) : 50;
                    return el("div", { class: "quiz-preview-date-track" },
                      el("span", { class: "quiz-preview-date-end" }, lo),
                      el("span", { class: "quiz-preview-date-marker", style: `left:${pct}%`, title: "Correct date" }, "📍"),
                      el("span", { class: "quiz-preview-date-end" }, hi),
                    );
                  })(),
                ),
                el("div", { class: "form-hint" }, question.scoring === "closest"
                  ? "Closest date wins all points (ties share)."
                  : "Proximity points: the closest date gets full points; others earn less the farther they are."),
              )
            : el("div", { class: "quiz-preview-answers" },
                ...question.options.map((o: any) => el("div", { class: `quiz-preview-answer${o.correct ? " correct" : ""}` },
                  el("span", { class: "quiz-preview-mark" }, o.correct ? "✓" : "•"),
                  richSpan("", o.text),
                )),
              ),
      isOrdering
        ? el("div", { class: "quiz-preview-question-settings quiz-ordering-settings" },
            el("label", { class: "quiz-setting-field" }, "Items (one per line, correct order)",
              el("textarea", {
                class: "form-input quiz-setting-input quiz-ordering-items", rows: String(Math.max(3, (question.items || []).length)), disabled: ro ? "disabled" : null,
                onchange: (e: any) => {
                  const items = String(e.target.value || "").split("\n").map((t: string) => t.trim()).filter(Boolean);
                  patchQuestionSettings(question.index, { items });
                },
              }, ...(question.items || []).map((it: any) => it.text).join("\n")),
            ),
            el("label", { class: "quiz-setting-field" }, "Scoring",
              el("select", {
                class: "form-input quiz-setting-input quiz-ordering-scoring", disabled: ro ? "disabled" : null,
                onchange: (e: any) => patchQuestionSettings(question.index, { scoring: e.target.value === "partial" ? "partial" : "exact" }),
              },
                el("option", { value: "exact", selected: question.scoring !== "partial" ? "selected" : null }, "Only correct order gets points"),
                el("option", { value: "partial", selected: question.scoring === "partial" ? "selected" : null }, "Points by correct order items"),
              ),
            ),
          )
        : isDate
          ? el("div", { class: "quiz-preview-question-settings quiz-date-settings" },
              el("label", { class: "quiz-setting-field" }, "Precision",
                el("select", {
                  class: "form-input quiz-setting-input quiz-date-precision", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { precision: e.target.value }),
                },
                  ...DATE_PRECISIONS.map((p: string) => el("option", { value: p, selected: question.precision === p ? "selected" : null }, (p[0] || "").toUpperCase() + p.slice(1))),
                ),
              ),
              el("label", { class: "quiz-setting-field" }, "Correct date",
                el("input", {
                  class: "form-input quiz-setting-input quiz-date-answer", type: question.precision === "day" ? "date" : question.precision === "month" ? "month" : "number",
                  min: question.precision === "month" ? "0001-01" : "1", max: question.precision === "month" ? "2100-12" : "2100", step: "1",
                  value: question.parsedDate ? formatDateAnswer(question.parsedDate.year, question.parsedDate.month, question.parsedDate.day, question.precision) : "",
                  disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { answer: e.target.value === "" ? null : e.target.value }),
                }),
              ),
              numField("Range from (optional)", "min", question.min, { step: "1" }),
              numField("Range to (optional)", "max", question.max, { step: "1" }),
              el("label", { class: "quiz-setting-field" }, "Scoring",
                el("select", {
                  class: "form-input quiz-setting-input quiz-date-scoring", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { scoring: e.target.value === "closest" ? "closest" : "proximity" }),
                },
                  el("option", { value: "proximity", selected: question.scoring !== "closest" ? "selected" : null }, "Proximity points (closer = more)"),
                  el("option", { value: "closest", selected: question.scoring === "closest" ? "selected" : null }, "Closest date wins all points"),
                ),
              ),
            )
          : el("div", { class: "quiz-preview-question-settings quiz-choice-settings" },
              el("label", { class: "quiz-setting-field" }, "Scoring",
                el("select", {
                  class: "form-input quiz-setting-input", disabled: ro ? "disabled" : null,
                  onchange: (e: any) => patchQuestionSettings(question.index, { scoring: e.target.value || null }),
                },
                  el("option", { value: "", selected: !question.scoringOverride ? "selected" : null }, "Default"),
                  el("option", { value: "partial", selected: question.scoringOverride === "partial" ? "selected" : null }, "Partial credit"),
                  el("option", { value: "all_or_nothing", selected: question.scoringOverride === "all_or_nothing" ? "selected" : null }, "All or nothing"),
                ),
              ),
            ),
      question.valid ? null : el("div", { class: "quiz-preview-error", role: "alert" }, question.error),
    );
    // (a) Question type stays on the preview card (it is a per-question
    // choice); (b) everything else lives in the question settings dialog.
    const typeSel = el("select", {
      class: "form-input quiz-setting-input quiz-question-type", disabled: ro ? "disabled" : null,
      onchange: (e: any) => {
        const v = e.target.value;
        if (v === "memory") {
          patchQuestionSettings(question.index, { type: "memory", askType: askType === "single" ? null : askType, showTime: question.showTime || 10 });
        } else if (isMemory) {
          // Leaving memory: keep the ask type as the new question type and its fields.
          patchQuestionSettings(question.index, { type: v, askType: null, showTime: null });
        } else if (v === "number") patchQuestionSettings(question.index, { type: "number", answer: question.answer ?? null });
        else if (v === "ordering") patchQuestionSettings(question.index, { type: "ordering", scoring: null });
        else if (v === "date") patchQuestionSettings(question.index, { type: "date", precision: question.precision || "year", scoring: null, min: null, max: null, ...(typeof question.answer !== "string" ? { answer: null } : {}) });
        else if (v === "multiple") patchQuestionSettings(question.index, { type: "multiple", scoring: null });
        else patchQuestionSettings(question.index, { type: "single", scoring: null });
      },
    },
      el("option", { value: "single", selected: !isMemory && question.type === "single" ? "selected" : null }, "Single answer"),
      el("option", { value: "multiple", selected: !isMemory && question.type === "multiple" ? "selected" : null }, "Multiple answers"),
      el("option", { value: "number", selected: question.type === "number" ? "selected" : null }, "🎯 Closest number"),
      el("option", { value: "ordering", selected: question.type === "ordering" ? "selected" : null }, "🔢 Put in order"),
      el("option", { value: "date", selected: question.type === "date" ? "selected" : null }, "📅 Pick a date"),
      el("option", { value: "memory", selected: isMemory ? "selected" : null }, "👀 Memory (show, then ask)"),
    );
    const askSel = el("select", {
      class: "form-input quiz-setting-input quiz-memory-ask-type", disabled: ro ? "disabled" : null,
      onchange: (e: any) => {
        const v = e.target.value;
        const patch: any = { askType: v === "single" ? null : v };
        if (v === "number") patch.answer = question.answer ?? null;
        if (v === "date") patch.precision = question.precision || "year";
        patchQuestionSettings(question.index, patch);
      },
    },
      el("option", { value: "single", selected: askType === "single" ? "selected" : null }, "Single answer"),
      el("option", { value: "multiple", selected: askType === "multiple" ? "selected" : null }, "Multiple answers"),
      el("option", { value: "number", selected: askType === "number" ? "selected" : null }, "🎯 Closest number"),
      el("option", { value: "ordering", selected: askType === "ordering" ? "selected" : null }, "🔢 Put in order"),
      el("option", { value: "date", selected: askType === "date" ? "selected" : null }, "📅 Pick a date"),
    );
    const memoryControls = isMemory ? el("div", { class: "quiz-preview-memory-controls" },
      el("label", { class: "quiz-setting-field" }, "Show time (s)",
        el("input", {
          class: "form-input quiz-setting-input quiz-memory-show-time", type: "number", min: "1", max: "600",
          value: String(question.showTime ?? 10), disabled: ro ? "disabled" : null,
          onchange: (e: any) => { const n = Math.round(Number(e.target.value) || 10); patchQuestionSettings(question.index, { showTime: Math.max(1, Math.min(600, n)) }); },
        }),
      ),
      el("label", { class: "quiz-setting-field" }, "Then ask", askSel),
    ) : null;
    const typeRow = el("div", { class: "quiz-preview-types" },
      el("label", { class: "quiz-setting-field" }, "Question type", typeSel),
      ro ? null : el("button", {
        class: "small-btn quiz-open-question-settings", type: "button",
        title: "Open the full settings for this question",
        onclick: () => openQuestionSettingsDialog(question, blockIndexForQuestion(question.index)),
      }, "⚙ Question settings…"),
    );
    body.prepend(typeRow);
    if (memoryControls) typeRow.after(memoryControls);
    return body;
  }

  /** Block index (in the editor's blocks array) of the question's settings
   *  group, for focusing the editor on the question. */
  function blockIndexForQuestion(questionIndex: number) {
    const blocks = editorBlocks();
    const groups = splitQuestions(blocks);
    let q = -1;
    for (const g of groups) {
      if (g.some((b: any) => isRoundSettings(b))) continue;
      q++;
      if (q === questionIndex) {
        const first = g[0];
        const idx = first ? blocks.indexOf(first) : -1;
        return idx >= 0 ? idx : 0;
      }
    }
    return 0;
  }

  /** Full question settings dialog: all per-question options that are set
   *  once and left alone (timer, delay, points, scoring, media range,
   *  background, ordering items, date precision/answer) in one spacious panel
   *  instead of a scrolling side panel. */
  function openQuestionSettingsDialog(question: any, blockIndex: number) {
    if (currentReadonly()) return;
    const existing = document.querySelector(".quiz-settings-dialog-backdrop");
    if (existing) existing.remove();
    const refresh = () => {
      const sel = state.selection;
      if (!sel || sel.kind !== "page" || !sel.data || !isQuizPageData(sel.data)) return;
      const quiz = parseQuizPage({ properties: sel.data.properties || {}, blocks: editorBlocks() });
      const fresh = quiz.questions[question.index];
      if (!fresh) return;
      const freshNode = dialogContent(fresh);
      const dialog = backdrop.querySelector(".quiz-settings-dialog");
      if (dialog) dialog.replaceChildren(freshNode);
    };
    const close = () => {
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
    };
    const onKey = (ev: any) => { if (ev.key === "Escape") { ev.stopPropagation(); close(); } };
    const backdrop = el("div", {
      class: "quiz-settings-dialog-backdrop",
      onclick: (ev: any) => { if (ev.target === backdrop) close(); },
    });
    const dialogContent = (q: any) => {
      const ro = currentReadonly();
      const numField = (label: string, key: string, value: any, attrs: any = {}) => el("label", { class: "quiz-setting-field" }, label,
        el("input", {
          class: "form-input quiz-setting-input quiz-question-setting", type: "number", ...attrs,
          value: value === null || value === undefined ? "" : String(value), disabled: ro ? "disabled" : null,
          onchange: (e: any) => {
            const raw = e.target.value;
            if (raw === "") { patchQuestionSettings(q.index, { [key]: null }); refresh(); return; }
            const n = Number(raw);
            if (!Number.isFinite(n)) return;
            patchQuestionSettings(q.index, { [key]: n });
            refresh();
          },
        }),
      );
      const isMemoryQ = q.type === "memory";
      const askQ = quizAskType(q);
      const isNumber = askQ === "number";
      const isOrdering = askQ === "ordering";
      const isDate = askQ === "date";
      const hasYoutube = (q.media || []).some((m: any) => m.type === "video" && m.youtubeId);
      const scoringSelect = askQ === "single" || askQ === "multiple"
        ? el("label", { class: "quiz-setting-field" }, "Scoring",
            el("select", {
              class: "form-input quiz-setting-input quiz-question-setting quiz-setting-scoring", disabled: ro ? "disabled" : null,
              onchange: (e: any) => { patchQuestionSettings(q.index, { scoring: e.target.value || null }); refresh(); },
            },
              el("option", { value: "", selected: !q.scoringOverride ? "selected" : null }, "Default"),
              el("option", { value: "partial", selected: q.scoringOverride === "partial" ? "selected" : null }, "Partial credit"),
              el("option", { value: "all_or_nothing", selected: q.scoringOverride === "all_or_nothing" ? "selected" : null }, "All or nothing"),
            ),
          )
        : null;
      const rows = [
        el("div", { class: "quiz-settings-grid" },
          numField("Timer (0 = off)", "timeLimit", q.timeLimit, { min: "0", max: "3600" }),
          numField("Options delay (s)", "answerDelay", q.answerDelay, { min: "0", max: "120" }),
          numField("Points", "points", q.points, { min: "0", max: "1000000", step: "50" }),
          scoringSelect,
          ...(hasYoutube ? [
            numField("Video starts (s)", "videoStart", q.videoStartOverride, { min: "0", max: "86400", placeholder: q.videoStart != null ? String(q.videoStart) : "0" }),
            numField("Video ends (s)", "videoEnd", q.videoEndOverride, { min: "0", max: "86400", placeholder: q.videoEnd != null ? String(q.videoEnd) : "end" }),
          ] : []),
        ),
      ];
      if (isMemoryQ) {
        rows.push(el("div", { class: "quiz-settings-section quiz-memory-settings" },
          el("strong", {}, "Memory"),
          el("div", { class: "quiz-settings-grid" },
            numField("Show time (s)", "showTime", q.showTime, { min: "1", max: "600" }),
          ),
          el("div", { class: "form-hint" }, "Players see the content before the first ??? for this many seconds (host can reveal the question early). The question between the two ??? blocks follows, with the answer options below the second ???."),
        ));
      }
      if (isOrdering) {
        rows.push(el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Ordering"),
          el("label", { class: "quiz-setting-field" }, "Items (one per line, correct order)",
            el("textarea", {
              class: "form-input quiz-setting-input quiz-ordering-items quiz-question-setting", rows: "6", disabled: ro ? "disabled" : null,
              onchange: (e: any) => {
                const items = String(e.target.value || "").split("\n").map((t: string) => t.trim()).filter(Boolean);
                patchQuestionSettings(q.index, { items });
                refresh();
              },
            }, (q.items || []).map((it: any) => it.text).join("\n")),
          ),
          el("label", { class: "quiz-setting-field" }, "Scoring",
            el("select", {
              class: "form-input quiz-setting-input quiz-ordering-scoring quiz-question-setting", disabled: ro ? "disabled" : null,
              onchange: (e: any) => { patchQuestionSettings(q.index, { scoring: e.target.value === "partial" ? "partial" : "exact" }); refresh(); },
            },
              el("option", { value: "exact", selected: q.scoring !== "partial" ? "selected" : null }, "Only correct order gets points (default)"),
              el("option", { value: "partial", selected: q.scoring === "partial" ? "selected" : null }, "Points by correct order items"),
            ),
          ),
        ));
      }
      if (isDate) {
        rows.push(el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Date"),
          el("div", { class: "quiz-settings-grid" },
            el("label", { class: "quiz-setting-field" }, "Precision",
              el("select", {
                class: "form-input quiz-setting-input quiz-date-precision quiz-question-setting", disabled: ro ? "disabled" : null,
                onchange: (e: any) => { patchQuestionSettings(q.index, { precision: e.target.value }); refresh(); },
              },
                ...DATE_PRECISIONS.map((p: string) => el("option", { value: p, selected: q.precision === p ? "selected" : null }, (p[0] || "").toUpperCase() + p.slice(1))),
              ),
            ),
            el("label", { class: "quiz-setting-field" }, "Correct date",
              el("input", {
                class: "form-input quiz-setting-input quiz-date-answer quiz-question-setting", type: "text", disabled: ro ? "disabled" : null,
                placeholder: q.precision === "century" ? "e.g. 1440 (1400s)" : q.precision === "decade" ? "e.g. 1967 (1960s)" : q.precision === "month" ? "e.g. 1969-07" : q.precision === "day" ? "e.g. 1969-07-20" : "e.g. 1989",
                // Raw answer text when available (a day stored before the
                // precision was changed stays editable); formatted otherwise.
                value: q.answer != null && q.answer !== "" ? String(q.answer) : (q.parsedDate ? formatDateAnswer(q.parsedDate.year, q.parsedDate.month, q.parsedDate.day, q.precision) : ""),
                onchange: (e: any) => { patchQuestionSettings(q.index, { answer: e.target.value.trim() || null }); refresh(); },
              }),
            ),
            numField("Range from (optional)", "min", q.min, { step: "1" }),
            numField("Range to (optional)", "max", q.max, { step: "1" }),
            el("label", { class: "quiz-setting-field" }, "Scoring",
              el("select", {
                class: "form-input quiz-setting-input quiz-date-scoring quiz-question-setting", disabled: ro ? "disabled" : null,
                onchange: (e: any) => { patchQuestionSettings(q.index, { scoring: e.target.value === "closest" ? "closest" : "proximity" }); refresh(); },
              },
                el("option", { value: "proximity", selected: q.scoring !== "closest" ? "selected" : null }, "Proximity points (closer = more)"),
                el("option", { value: "closest", selected: q.scoring === "closest" ? "selected" : null }, "Closest date wins all points"),
              ),
            ),
          ),
        ));
      }
      rows.push(el("div", { class: "quiz-question-background quiz-settings-section" },
        el("strong", {}, "Background image"),
        el("div", { class: "quiz-background-field" },
          el("span", { class: "quiz-background-name", title: q.backgroundImageOverride || q.backgroundImage || "" },
            q.backgroundImageOverride || (q.backgroundImage ? "Using quiz background" : "Using theme background"),
          ),
          el("button", {
            class: "small-btn quiz-pick-question-background", type: "button", disabled: ro ? "disabled" : null,
            title: "Choose a background image just for this question",
            onclick: () => {
              if (ro) return;
              if (typeof openMediaLibraryPicker !== "function") { showToast("Media picker is unavailable"); return; }
              openMediaLibraryPicker({ kind: "image", title: "Choose question background image", onPick: (path: string) => { patchQuestionSettings(q.index, { backgroundImage: path }); refresh(); } });
            },
          }, q.backgroundImageOverride ? "Change" : "Choose"),
          q.backgroundImageOverride ? el("button", {
            class: "small-btn quiz-clear-question-background", type: "button", disabled: ro ? "disabled" : null,
            onclick: () => { if (!ro) { patchQuestionSettings(q.index, { backgroundImage: null }); refresh(); } },
          }, "Clear") : null,
        ),
      ));
      return el("div", { class: "quiz-settings-dialog-body" },
        el("div", { class: "quiz-settings-dialog-head" },
          el("div", {},
            el("div", { class: "quiz-preview-title" }, `Question ${q.index + 1} settings`),
            el("div", { class: "quiz-preview-sub" }, "Timer, delay, points, scoring, media and background for this question"),
          ),
          el("button", { class: "small-btn quiz-settings-dialog-close", type: "button", onclick: close }, "Done"),
        ),
        ...rows,
      );
    };
    backdrop.append(el("div", { class: "quiz-settings-dialog", role: "dialog", "aria-label": "Question settings" }, dialogContent(question)));
    document.body.append(backdrop);
    document.addEventListener("keydown", onKey, true);
    backdrop.querySelector(".quiz-settings-dialog-close")?.focus();
  }

  /** Quiz-wide settings dialog (sound, intro animation, speed bonus,
   *  auto-advance, default timer/delay/scoring, background, shuffle). */
  function openQuizSettingsDialog(pageData: any) {
    if (currentReadonly()) return;
    const existing = document.querySelector(".quiz-settings-dialog-backdrop");
    if (existing) existing.remove();
    const pageId = pageData?.id || state.selection?.id || "";
    const ro = currentReadonly() || !!pageData?.locked;
    const readSettings = () => {
      const sel = state.selection;
      const props = sel && sel.kind === "page" && sel.data ? sel.data.properties || {} : pageData?.properties || {};
      return parseQuizPage({ properties: props, blocks: [] }).settings;
    };
    const close = () => {
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
    };
    const onKey = (ev: any) => { if (ev.key === "Escape") { ev.stopPropagation(); close(); } };
    const backdrop = el("div", { class: "quiz-settings-dialog-backdrop", onclick: (ev: any) => { if (ev.target === backdrop) close(); } });
    const setProp = async (patch: Record<string, any>) => {
      if (ro) return;
      const ok = await savePageProperties(pageId, patch);
      if (ok) { rerenderMain(); refresh(); }
    };
    const refresh = () => {
      const settings = readSettings();
      const dialog = backdrop.querySelector(".quiz-settings-dialog");
      if (dialog) dialog.replaceChildren(body(settings));
    };
    const body = (settings: any) => {
      const toggle = (label: string, key: string, value: boolean) => el("label", { class: "settings-check quiz-setting-check" },
        el("input", { type: "checkbox", class: `quiz-page-setting quiz-setting-${key}`, checked: value ? "checked" : null, disabled: ro ? "disabled" : null, onchange: (e: any) => void setProp({ [key]: !!e.target.checked }) }),
        el("span", {}, label),
      );
      return el("div", { class: "quiz-settings-dialog-body" },
        el("div", { class: "quiz-settings-dialog-head" },
          el("div", {},
            el("div", { class: "quiz-preview-title" }, "Quiz settings"),
            el("div", { class: "quiz-preview-sub" }, "Applies to every question in this quiz"),
          ),
          el("button", { class: "small-btn quiz-settings-dialog-close", type: "button", onclick: close }, "Done"),
        ),
        el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Experience"),
          el("div", { class: "quiz-settings-toggles" },
            toggle("Sound effects", "quiz_sounds", settings.sounds),
            toggle("Question intro animation", "quiz_intro_animate", settings.intro),
            toggle("Speed bonus", "quiz_speed_bonus", settings.speedBonus),
            toggle("Auto-advance", "quiz_auto_advance", settings.autoAdvance),
            toggle("Players can vote to continue rounds", "quiz_round_vote", settings.roundVote !== false),
            toggle("Shuffle questions", "quiz_shuffle_questions", settings.shuffleQuestions),
            toggle("Shuffle answers", "quiz_shuffle_answers", settings.shuffleAnswers),
          ),
        ),
        el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Defaults"),
          el("div", { class: "quiz-settings-grid" },
            el("label", { class: "quiz-setting-field" }, "Default timer (0 = off)",
              el("input", {
                class: "form-input quiz-setting-input quiz-setting-quiz_default_time", type: "number", min: "0", max: "3600",
                value: String(settings.defaultTimeLimit), disabled: ro ? "disabled" : null,
                onchange: (e: any) => { const n = Math.max(0, Math.min(3600, Math.round(Number(e.target.value) || 0))); void setProp({ quiz_default_time: n }); },
              }),
            ),
            el("label", { class: "quiz-setting-field" }, "Default options delay (s)",
              el("input", {
                class: "form-input quiz-setting-input quiz-setting-quiz_default_delay", type: "number", min: "0", max: "120",
                value: String(settings.answerDelay ?? 0), disabled: ro ? "disabled" : null,
                onchange: (e: any) => { const n = Math.max(0, Math.min(120, Math.round(Number(e.target.value) || 0))); void setProp({ quiz_default_delay: n }); },
              }),
            ),
            el("label", { class: "quiz-setting-field" }, "Auto-advance after results (s)",
              el("input", {
                class: "form-input quiz-setting-input quiz-setting-quiz_auto_advance_seconds", type: "number", min: "1", max: "120",
                value: String(settings.autoAdvanceSeconds ?? 5), disabled: ro ? "disabled" : null,
                onchange: (e: any) => { const n = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 5))); void setProp({ quiz_auto_advance_seconds: n }); },
              }),
            ),
            el("label", { class: "quiz-setting-field" }, "Default scoring",
              el("select", {
                class: "form-input quiz-setting-input quiz-setting-quiz_scoring", disabled: ro ? "disabled" : null,
                onchange: (e: any) => void setProp({ quiz_scoring: e.target.value }),
              },
                el("option", { value: "partial", selected: settings.scoring === "partial" ? "selected" : null }, "Partial credit"),
                el("option", { value: "all_or_nothing", selected: settings.scoring === "all_or_nothing" ? "selected" : null }, "All or nothing"),
              ),
            ),
          ),
        ),
        el("div", { class: "quiz-settings-section" },
          el("strong", {}, "Background image"),
          el("div", { class: "quiz-background-field" },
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
    };
    backdrop.append(el("div", { class: "quiz-settings-dialog", role: "dialog", "aria-label": "Quiz settings" }, body(readSettings())));
    document.body.append(backdrop);
    document.addEventListener("keydown", onKey, true);
    backdrop.querySelector(".quiz-settings-dialog-close")?.focus();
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
    const pageRef = () => pageData || { id: pageId, properties: {}, title: "" };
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
          onclick: () => void openQuizPlayer(pageRef(), blocks || [], { testMode: true, startIndex: testStartQuestion }),
        }, "Test from here"),
        el("button", {
          class: "small-btn quiz-test-quiz-btn", type: "button",
          title: "Test the whole quiz with simulated players (no phones needed)",
          disabled: quiz.questions.some((q: any) => q.valid) ? null : "disabled",
          onclick: () => void openQuizPlayer(pageRef(), blocks || [], { testMode: true }),
        }, "Test quiz"),
        el("button", {
          class: "small-btn quiz-local-preview-btn", type: "button", title: "Play this quiz locally: click answers and see your score",
          onclick: () => void openQuizPlayer(pageRef(), blocks || [], { localOnly: true }),
        }, "Single player"),
        el("button", {
          class: "small-btn primary quiz-present-btn", type: "button",
          onclick: () => void openQuizPlayer(pageRef(), blocks || []),
        }, "Present"),
      ),
    );

    // The side panel is a preview, not a settings form: quiz-wide and
    // per-question settings are set once and edited in spacious dialogs.
    const summaryText = `${settings.sounds ? "🔊" : "🔇"} · ${settings.defaultTimeLimit > 0 ? `${settings.defaultTimeLimit}s` : "no timer"} · ${settings.scoring === "all_or_nothing" ? "all or nothing" : "partial"} · ${settings.autoAdvance ? "auto-advance" : "manual advance"}`;
    const settingsBar = el("div", { class: "quiz-preview-settings-bar" },
      el("span", { class: "quiz-preview-options-summary-text", title: "Current quiz settings" }, summaryText),
      el("button", {
        class: "small-btn quiz-open-settings", type: "button", disabled: ro ? "disabled" : null,
        title: "Sound, intro animation, speed bonus, auto-advance, default timer/delay/scoring, shuffling and background",
        onclick: () => openQuizSettingsDialog(pageRef()),
      }, "⚙ Quiz settings"),
    );

    const errors = quiz.errors.length
      ? el("div", { class: "quiz-preview-errors", role: "alert" }, ...quiz.errors.map((msg: string) => el("div", {}, msg)))
      : null;
    const warnings = quiz.warnings?.length
      ? el("div", { class: "quiz-preview-warnings", role: "status" },
          el("strong", {}, "Pattern check: "), ...quiz.warnings.map((msg: string) => el("div", {}, msg)))
      : el("div", { class: "quiz-preview-pattern-ok" }, "Pattern OK — answers and correct answers present.");
    const previewNode = activeItem && activeItem.kind === "round"
      ? roundPreview(currentRound, active, ro)
      : (currentQuestion ? questionPreview(currentQuestion, ro) : el("div", { class: "slide-section-empty" }, "No question in focus"));
    const list = el("div", { class: "quiz-preview-list" }, previewNode);
    host.append(header, ...(errors ? [errors] : []), settingsBar, warnings, list);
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

  /** Correct answer payload for a simulated player (by question type). For
   *  matching (single/multiple) questions each player gets their own variant
   *  so the results summary shows a spread of picks. */
  function simulatedRightAnswer(q: any) {
    const ask = quizAskType(q);
    if (ask === "number") return undefined;
    if (ask === "ordering") return orderingItemIds(q);
    if (ask === "date") return undefined;
    const options = q.options || [];
    const correct = options.filter((o: any) => o.correct).map((o: any) => String(o.id));
    return quizAskType(q) === "multiple" ? correct : (correct.length ? [correct[0]] : []);
  }

  function simulatedWrongAnswer(q: any) {
    if (["number", "date", "ordering"].includes(quizAskType(q))) return undefined;
    const options = q.options || [];
    const wrong = options.filter((o: any) => !o.correct).map((o: any) => String(o.id));
    if (quizAskType(q) === "multiple") return wrong.length ? [wrong[0]] : (options[0] ? [options[0].id] : []);
    return wrong.length ? [wrong[0]] : (options[0] ? [options[0].id] : []);
  }

  function simulatedAnswerMap(q: any, players: any[]) {
    const options = q.options || [];
    const correct = options.filter((o: any) => o.correct).map((o: any) => String(o.id));
    const wrong = options.filter((o: any) => !o.correct).map((o: any) => String(o.id));
    const pool = quizAskType(q) === "multiple" ? [correct, wrong.length ? [wrong[0]] : correct] : [...correct, ...wrong];
    const map = new Map<string, any>();
    const sims = (Array.isArray(players) ? players : []).filter((p: any) => p.simulated);
    sims.forEach((p: any, i: number) => {
      if (quizAskType(q) === "multiple") { map.set(String(p.id), pool[i % pool.length] || []); return; }
      const pick = pool.length ? pool[i % pool.length] : [];
      map.set(String(p.id), pick);
    });
    return map;
  }

  async function openQuizPlayer(pageData: any, blocks: any[], opts: any = {}) {
    activeHostCleanup?.();
    const quiz = parseQuizPage({ properties: pageData?.properties || {}, blocks: blocks || [] });
    if (!quiz.questions.some((q: any) => q.valid)) {
      showToast("Add at least one valid quiz question first");
      return;
    }
    const localOnly = !!opts.localOnly;
    const testMode = !!opts.testMode;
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
    // Host-presenter local player ("Join as a player" from the presenting
    // screen): a player in the same room/session as LAN players who answers
    // on the presenter's screen. Local presenter mode only; null until joined.
    let hostLocalPlayer: any = null;
    const addHostLocalPlayer = (name: string, emoji: string) => {
      if (!localRoom || localOnly) return null;
      const clean = String(name || "").trim().slice(0, 64) || "Host";
      hostLocalPlayer = localRoom.addPlayer("host-local", clean, "#4f8cff", emoji);
      if (!hostLocalPlayer) return null;
      applyState(localRoom.hostState());
      return hostLocalPlayer;
    };
    let stateSnapshot: any = null;
    let hostRenderKey = "";
    let lastLeaderboardOrder: string[] = [];
    let previousOrder: string[] = [];
    let localSelected = new Set<string>();
    let localNumberValue: number | null = null;
    let localOrder: string[] | null = null;
    let draggingOrderId = "";
    let localDateValue: number | null = null;
    let localDateDraft: string | null = null;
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
    // Question-type intro transition layer: sits above the stage while the
    // room's intro cue (introUntil) runs, then animates out.
    const introLayer = el("div", { class: "quiz-intro-overlay", "aria-live": "polite" });
    introLayer.hidden = true;

    // Question-type intro transition (host): state.introUntil from the room
    // tells host and phones how long the "Single answer / Multiple answers /
    // Closest number" card stays up when a question opens.
    let introShownKey = "";
    let introTimers: any[] = [];
    function introActive(s: any) {
      return !!(s && s.phase === "question" && s.question && Number.isFinite(Number(s.introUntil)) && Number(s.introUntil) > Date.now());
    }
    function introRemaining(s: any) {
      return s && Number.isFinite(Number(s.introUntil)) ? Math.max(0, Number(s.introUntil) - Date.now()) : 0;
    }
    function hideQuestionIntro() {
      for (const t of introTimers) { clearTimeout(t); clearInterval(t); }
      introTimers = [];
      introLayer.hidden = true;
      introLayer.replaceChildren();
      introLayer.classList.remove("quiz-intro-visible", "quiz-intro-leaving");
    }
    function showQuestionIntro(s: any) {
      const q = s && s.phase === "question" ? s.question : null;
      const key = q ? `${s.questionIndex}:${q.id}` : "";
      if (!q || !introActive(s)) { hideQuestionIntro(); introShownKey = ""; return; }
      if (introShownKey === key) return;
      hideQuestionIntro();
      introShownKey = key;
      const meta = quizIntroMeta(q);
      const remain = introRemaining(s);
      const leaveMs = Math.min(420, Math.max(120, Math.round(remain * 0.35)));
      const outAt = Math.max(0, remain - leaveMs);
      introLayer.replaceChildren(el("div", { class: `quiz-intro-card quiz-intro-${meta.kind}`, role: "status" },
        el("div", { class: "quiz-intro-kicker" }, `Question ${s.questionIndex + 1} of ${s.totalQuestions}`),
        el("div", { class: "quiz-intro-icon", "aria-hidden": "true" }, meta.icon),
        el("div", { class: "quiz-intro-title" }, meta.title),
        el("div", { class: "quiz-intro-hint" }, meta.hint),
      ));
      introLayer.hidden = false;
      // Restart the entry animation (and set the animation duration via a CSS var
      // so short intro cues don't overstay).
      introLayer.classList.remove("quiz-intro-visible", "quiz-intro-leaving");
      introLayer.style.setProperty("--quiz-intro-leave-ms", `${leaveMs}ms`);
      void introLayer.offsetWidth;
      introLayer.classList.add("quiz-intro-visible");
      introTimers.push(setTimeout(() => {
        introLayer.classList.add("quiz-intro-leaving");
        // When the exit animation finishes the controls unlock; re-render the host
        // so the reveal/submit buttons appear.
        introTimers.push(setTimeout(() => {
          hideQuestionIntro();
          introShownKey = "";
          if (!closed) { hostRenderKey = ""; renderHost(); }
        }, leaveMs));
      }, outAt));
    }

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
    // Test-mode panel: simulated players and per-question testing helpers.
    const testPanel = testMode && !remote && !localOnly
      ? el("div", { class: "quiz-test-panel", role: "region", "aria-label": "Quiz test mode" })
      : null;
    if (testPanel) {
      const quickButtons: any[] = [
        el("button", { class: "quiz-player-btn quiz-test-all-answer", type: "button", title: "Let every simulated player answer the open question", onclick: () => { const playerIds = (stateSnapshot?.players || []).filter((p: any) => p.simulated && !p.answered).map((p: any) => p.id); if (playerIds.length) void command("sim-answer", { playerIds, hint: "right" }); } }, "Simulate all answers"),
        el("button", { class: "quiz-player-btn quiz-test-answer-wrong", type: "button", title: "Let every simulated player answer wrongly", onclick: () => { const playerIds = (stateSnapshot?.players || []).filter((p: any) => p.simulated && !p.answered).map((p: any) => p.id); if (playerIds.length) void command("sim-answer", { playerIds, hint: "wrong" }); } }, "Wrong answers"),
        el("button", { class: "quiz-player-btn quiz-test-add-player", type: "button", title: "Add another simulated player", onclick: () => void command("sim-add") }, "+ Simulated player"),
        el("button", { class: "quiz-player-btn quiz-test-restart", type: "button", title: "Restart the test from the focused question", onclick: () => void command("start", { startIndex: startIndex ?? 0 }) }, "Test this question again"),
      ];
      testPanel.append(
        el("div", { class: "quiz-test-title" }, "🧪 Test mode — simulated players, no phones"),
        ...quickButtons,
      );
      overlay.classList.add("quiz-test-mode");
    }
    overlay.append(topbar, stage, autoProgress, introLayer, controls, ...(testPanel ? [testPanel] : []));

    function cleanup() {
      if (closed) return;
      closed = true;
      for (const t of timers) { clearInterval(t); clearTimeout(t); }
      hideQuestionIntro();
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
        if (cmd === "sim-add") {
          const np = localRoom.addSimulatedPlayer?.();
          if (np) applyState(localRoom.hostState());
          return;
        }
        if (cmd === "sim-answer") {
          const hint = extra && extra.hint;
          const q = stateSnapshot && stateSnapshot.question;
          let all: any = null;
          if ((hint === "right" || hint === "wrong") && q) {
            if (quizAskType(q) === "single" || quizAskType(q) === "multiple") all = simulatedAnswerMap(q, stateSnapshot?.players || []);
            else all = hint === "right" ? simulatedRightAnswer(q) : simulatedWrongAnswer(q);
          }
          const targets = Array.isArray(extra?.playerIds) && extra.playerIds.length
            ? extra.playerIds.map(String)
            : [String(extra?.playerId || "")];
          for (const pid of targets) {
            const explicit = all ? (all instanceof Map ? all.get(pid) : all) : undefined;
            const res = localRoom.simulatedAnswer(pid, Date.now(), explicit);
            if (!res?.ok) { showToast(res?.error || "Simulated answer failed"); break; }
          }
          applyState(localRoom.hostState());
          return;
        }
        if (cmd === "start") {
          // Test mode restarts from a question even after the test began/finished.
          const si = Number.isInteger(extra && extra.startIndex) ? Math.max(0, Number(extra.startIndex)) : 0;
          if (stateSnapshot && stateSnapshot.phase !== "lobby") { cleanup(); void openQuizPlayer(pageData, blocks, { ...opts, startIndex: si, testMode: true }); return; }
        }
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
      const qSnap = stateSnapshot && stateSnapshot.question;
      const isNumber = qSnap && quizAskType(qSnap) === "number";
      const isOrdering = qSnap && quizAskType(qSnap) === "ordering";
      const isDate = qSnap && quizAskType(qSnap) === "date";
      if (submit) submit.disabled = isNumber ? !Number.isFinite(Number(localNumberValue))
        : isOrdering ? !(Array.isArray(localOrder) && qSnap.items && localOrder.length === qSnap.items.length)
        : isDate ? !(localDateDraft != null && localDateDraft.trim() !== "")
        : localSelected.size === 0;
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
      if (!stateSnapshot || !stateSnapshot.question || quizAskType(stateSnapshot.question) !== "number") return;
      const q = stateSnapshot.question;
      let v = Number(next);
      if (!Number.isFinite(v)) v = Number(localNumberValue) || 0;
      if (q.min != null) v = Math.max(Number(q.min), v);
      if (q.max != null) v = Math.min(Number(q.max), v);
      localNumberValue = Math.round(v * 1000) / 1000;
      syncLocalSelectionUi();
    }

    function setLocalDate(raw: any) {
      localDateDraft = raw == null ? null : String(raw);
      const q = stateSnapshot && stateSnapshot.question;
      const tl = q && q.timeline;
      const parsed = parseDateAnswer(localDateDraft);
      if (parsed && tl) {
        localDateValue = Math.max(tl.min, Math.min(tl.max, parsed.year));
      }
      syncLocalSelectionUi();
    }

    function toggleLocalOption(optionId: string, type: string) {
      if (!stateSnapshot || stateSnapshot.phase !== "question" || stateSnapshot.optionsReady === false) return;
      if (type === "single") {
        localSelected = new Set([optionId]);
        syncLocalSelectionUi();
        // Single-answer questions auto-submit: picking an answer submits it.
        // The host without a local player only previews the pick; a host
        // reveal (lock) still closes the question for phones.
        if (localOnly || hostLocalPlayer) void submitLocalAnswer();
        return;
      }
      if (localSelected.has(optionId)) localSelected.delete(optionId);
      else localSelected.add(optionId);
      syncLocalSelectionUi();
    }

    async function submitLocalAnswer() {
      const playerId = localOnly ? "local" : hostLocalPlayer ? "host-local" : "";
      if (!playerId || !localRoom || !stateSnapshot || stateSnapshot.phase !== "question" || !stateSnapshot.question) return;
      const q = stateSnapshot.question;
      const ask = quizAskType(q);
      const isNumber = ask === "number";
      const isOrdering = ask === "ordering";
      const isDate = ask === "date";
      if (isOrdering) {
        if (!Array.isArray(localOrder) || !q.items || localOrder.length !== q.items.length) return;
      } else if (isDate) {
        if (localDateDraft == null || localDateDraft.trim() === "") return;
      } else if (isNumber ? !Number.isFinite(Number(localNumberValue)) : !localSelected.size) return;
      const payload = isOrdering ? [...(localOrder as string[])]
        : isDate ? [String(localDateDraft).trim()]
        : isNumber ? [localNumberValue]
        : [...localSelected];
      const res = localRoom.submitAnswer(playerId, stateSnapshot.question.id, payload, Date.now());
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
      const showText = root.querySelector?.('[data-role="memory-show-countdown"]');
      if (showText && stateSnapshot.showUntil) {
        const leftMs = Math.max(0, Number(stateSnapshot.showUntil) - Date.now());
        showText.textContent = `${Math.ceil(leftMs / 1000)}s`;
        const showFill = root.querySelector?.(".quiz-memory-timer-fill");
        if (showFill) {
          const total = Math.max(1, Number(stateSnapshot.question && stateSnapshot.question.showTime) || 1) * 1000;
          showFill.style.width = `${Math.max(0, Math.min(100, (leftMs / total) * 100))}%`;
        }
        return;
      }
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

    // Question summary on the results screen: what the right answer was, how
    // the answers were distributed, and which players (colour + emoji) picked
    // each option.
    function renderQuestionSummaryHost(s: any, q: any) {
      const sum = s.questionSummary;
      if (!sum) return null;
      if (sum.kind !== "options") return null;
      const maxCount = Math.max(1, ...sum.options.map((o: any) => Number(o.count) || 0));
      const total = Number(sum.totalAnswered) || 0;
      const totalPlayers = Number(sum.playerCount) || 0;
      const card = el("div", { class: "quiz-player-card quiz-pop quiz-question-summary" },
        el("div", { class: "quiz-summary-head" },
          el("div", { class: "quiz-player-kicker" }, `Question ${s.questionIndex + 1} · Answer summary`),
          el("div", { class: "quiz-summary-counts" }, `${total} of ${totalPlayers} answered`),
        ),
        el("div", { class: "quiz-summary-correct" },
          el("span", { class: "quiz-summary-correct-label" }, "Correct answer"),
          el("span", { class: "quiz-summary-correct-text" }, (sum.options || []).filter((o: any) => o.correct).map((o: any) => o.text).join(" · ") || "—"),
        ),
        el("div", { class: "quiz-summary-options" },
          ...(sum.options || []).map((o: any) => {
            const pct = Math.round(((Number(o.count) || 0) / maxCount) * 100);
            return el("div", { class: `quiz-summary-option${o.correct ? " correct" : ""}`, "data-correct": o.correct ? "true" : "false" },
              el("div", { class: "quiz-summary-row" },
                el("span", { class: "quiz-summary-mark" }, o.correct ? "✓" : "•"),
                el("span", { class: "quiz-summary-text" }, o.text),
                el("span", { class: "quiz-summary-n" }, `${o.count || 0}`),
              ),
              el("div", { class: "quiz-summary-bar" }, el("div", { class: "quiz-summary-bar-fill", style: `width:${pct}%` })),
              (o.players || []).length
                ? el("div", { class: "quiz-summary-pickers" },
                    ...o.players.map((p: any) => el("span", { class: "quiz-summary-picker", title: p.name },
                      el("span", { class: "quiz-player-dot", style: `background:${p.color || "#4f8cff"}` }),
                      el("span", { class: "quiz-summary-picker-emoji" }, p.emoji || "🙂"),
                      el("span", { class: "quiz-summary-picker-name" }, p.name),
                    )),
                  )
                : null,
            );
          }),
        ),
      );
      return card;
    }

    function renderOrderingResultsHost(s: any, q: any) {
      const orr = s.orderingResults || {};
      const correctTexts = Array.isArray(orr.correctTexts) ? orr.correctTexts : [];
      const rows = Array.isArray(orr.results) ? orr.results.slice() : [];
      const byId = new Map<string, any>((s.players || []).map((p: any) => [String(p.id), p]));
      const scoring = orr.scoring === "partial" ? "partial" : "exact";
      const card = el("div", { class: "quiz-player-card quiz-pop quiz-player-ordering-results" },
        el("div", { class: "quiz-player-kicker" }, "🔢 Put in the right order"),
        el("div", { class: "quiz-player-ordering-correct" },
          el("span", { class: "quiz-player-number-target-label" }, "Correct order"),
          el("ol", { class: "quiz-player-ordering-correct-list" }, ...correctTexts.map((t: string) => el("li", {}, t))),
        ),
        el("div", { class: "quiz-player-ordering-guesses" },
          ...rows.map((r: any) => {
            const p = byId.get(String(r.id)) || { id: r.id, name: r.name, color: "#4f8cff", emoji: "🙂" };
            const hits = Array.isArray(r.hits) ? r.hits : [];
            const texts = Array.isArray(r.texts) ? r.texts : [];
            return el("div", { class: `quiz-player-ordering-guess${r.correct ? " winner" : ""}` },
              el("div", { class: "quiz-player-ordering-guess-head" }, playerIdentity(p, { leader: !!r.correct }),
                el("span", { class: "quiz-player-ordering-guess-score" }, r.correct ? "✓ Perfect order" : `${r.matched || 0} of ${correctTexts.length} in place`),
                el("strong", { class: "quiz-player-ordering-guess-points" }, `+${Number(r.points) || 0}`),
              ),
              el("ol", { class: "quiz-player-ordering-guess-list" },
                ...texts.map((t: string, i: number) => el("li", { class: hits[i] ? "right" : "wrong" }, t)),
              ),
            );
          }),
        ),
        el("div", { class: "quiz-player-muted" }, scoring === "partial" ? "Each item in the right position earned an equal share of the points." : "Only the exact order earned points."),
      );
      return card;
    }

    function renderDateResultsHost(s: any, q: any) {
      const dr = s.dateResults || {};
      const precision = dr.precision || q.precision || "year";
      const rows = Array.isArray(dr.results) ? dr.results.slice().sort((a: any, b: any) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : [];
      const byId = new Map<string, any>((s.players || []).map((p: any) => [String(p.id), p]));
      const maxDist = rows.reduce((m: number, r: any) => Math.max(m, Number(r.distance) || 0), 0) || 1;
      const winnerNames = (dr.winnerIds || []).map((id: string) => byId.get(String(id))?.name || "Player");
      const card = el("div", { class: "quiz-player-card quiz-pop quiz-player-date-results" },
        el("div", { class: "quiz-player-kicker" }, `📅 Pick a date · ${precision}`),
        el("div", { class: "quiz-player-number-target" },
          el("span", { class: "quiz-player-number-target-label" }, "The date was"),
          el("strong", { class: "quiz-player-number-target-value" }, dr.target || "—"),
          el("span", { class: "quiz-player-date-target-summary" }, datePickerState({ precision, answer: dr.target }).summary),
        ),
        el("div", { class: "quiz-player-number-winner-line" }, winnerNames.length
          ? `🏆 ${winnerNames.length > 1 ? `${formatNames(winnerNames)} tied — closest to the date!` : `${formatNames(winnerNames)} nailed it — closest date!`}`
          : "Nobody guessed — no prize this round."),
        el("div", { class: "quiz-player-number-guesses" },
          ...rows.map((r: any) => {
            const p = byId.get(String(r.id)) || { id: r.id, name: r.name, color: "#4f8cff", emoji: "🙂" };
            const pct = Math.max(0, Math.min(100, 100 - (Number(r.distance) / maxDist) * 100));
            const isWinner = (dr.winnerIds || []).includes(r.id) || (dr.scoring !== "closest" && r.winner);
            return el("div", { class: `quiz-player-number-guess${isWinner ? " winner" : ""}` },
              playerIdentity(p, { leader: isWinner }),
              el("span", { class: "quiz-player-number-guess-val" }, r.value || "—"),
              el("span", { class: "quiz-player-number-guess-dist" }, r.distance === 0 ? "🎯 Exact!" : r.distanceLabel ? `${r.distanceLabel} off` : "—"),
              el("div", { class: "quiz-player-number-meter" }, el("div", { class: "quiz-player-number-meter-fill", style: `width:${isWinner ? 100 : Math.round(pct)}%` })),
              el("span", { class: "quiz-player-ordering-guess-points" }, `+${Number(r.points) || 0}`),
            );
          }),
        ),
      );
      return card;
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

    // Finished screen: celebrate the top 3 like a sports podium — 3rd place
    // first, then 2nd, then the winner with confetti — then show the rest of
    // the players with their points. `podiumParts(standings)` splits the
    // leaderboard into the three introduction steps and the remaining players.
    function podiumParts(standings: any[]) {
      const list = Array.isArray(standings) ? standings : [];
      const place = (idx: number, medal: string, label: string) => {
        const row = list[idx];
        return row ? { row, medal, label } : null;
      };
      const steps = [place(2, "🥉", "3rd place"), place(1, "🥈", "2nd place"), place(0, "🏆", "Winner")].filter(Boolean) as any[];
      return { steps, rest: list.slice(3) };
    }
    function renderPodiumHost(s: any, standings: any[]) {
      const card = el("div", { class: "quiz-player-card quiz-pop quiz-player-finished quiz-podium" });
      if (!standings.length) {
        card.append(
          el("div", { class: "quiz-player-kicker" }, "Finished"),
          el("h1", { class: "quiz-player-heading" }, "Final standings"),
          el("p", { class: "quiz-player-muted" }, "No players joined this room."),
        );
        return card;
      }
      const { steps, rest } = podiumParts(standings);
      const intro = el("div", { class: "quiz-podium-intro" });
      const stepEls = steps.map((step: any, i: number) => {
        const row = step.row;
        const leader = isLeaderRow(row, standings) && i === steps.length - 1;
        const elStep = el("div", { class: `quiz-podium-step quiz-podium-place-${i + 1}${i === steps.length - 1 ? " quiz-podium-winner" : ""}`, "data-player-id": row.id },
          el("div", { class: "quiz-podium-medal", "aria-hidden": "true" }, i === steps.length - 1 && row.emoji ? row.emoji : step.medal),
          el("div", { class: "quiz-podium-place" }, step.label),
          el("div", { class: "quiz-podium-name" }, row.name || "Player"),
          el("div", { class: "quiz-podium-points" }, `${row.score} pt${row.score === 1 ? "" : "s"}`),
          leader ? el("div", { class: "quiz-podium-crown", "aria-hidden": "true" }, "👑") : null,
        );
        return elStep;
      });
      const restList = el("div", { class: "quiz-podium-rest" },
        el("div", { class: "quiz-podium-rest-title" }, rest.length ? "Everyone else" : "Final standings"),
        ...(rest.length ? rest : standings).map((row: any) => el("div", { class: `quiz-player-rank-row quiz-podium-rest-row${isLeaderRow(row, standings) ? " winner" : ""}`, "data-player-id": row.id },
          playerIdentity(row, { rank: row.rank, leader: isLeaderRow(row, standings) }),
          el("strong", {}, `${row.score} pts`),
        )),
      );
      // Rest players start hidden; the reveal shows each step in order.
      restList.classList.add("quiz-podium-hidden");
      const showStep = (i: number) => {
        const node = stepEls[i];
        if (!node) return;
        node.classList.add("quiz-podium-shown");
      };
      if (reducedMotion) {
        for (let i = 0; i < stepEls.length; i++) showStep(i);
        restList.classList.remove("quiz-podium-hidden");
        restList.classList.add("quiz-podium-shown");
      } else {
        const stepMs = 1600;
        steps.forEach((_: any, i: number) => {
          timers.push(setTimeout(() => showStep(i), i * stepMs + 250));
        });
        timers.push(setTimeout(() => {
          restList.classList.remove("quiz-podium-hidden");
          restList.classList.add("quiz-podium-shown");
        }, steps.length * stepMs + 350));
      }
      intro.append(...stepEls);
      card.append(
        el("div", { class: "quiz-player-kicker" }, "Finished"),
        el("h1", { class: "quiz-player-heading quiz-player-congrats" }, localOnly ? "🎉 Congratulations!" : "🎉 That's a wrap!"),
        intro,
        restList,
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
        intro: s.phase === "question" ? (introActive(s) ? 1 : 0) : 0,
        show: s.phase === "question" ? (s.showUntil ? "show" : "") : "",
        waiting: s.phase === "question" ? !!s.waitingForVideo : false,
        leaderboard: revealed ? s.leaderboard || [] : null,
        results: s.phase === "results" ? s.results || null : null,
        numberResults: s.phase === "results" ? s.numberResults || null : null,
        qtype: q ? q.type : "",
        askType: q ? quizAskType(q) : "",
        round: s.phase === "round" ? s.round || null : null,
        roundAuto: s.phase === "round" ? s.roundAutoResumeAt || null : null,
        // Lobby re-renders when the local host player joins/changes so the
        // roster and the join button label update.
        hostPlayer: s.phase === "lobby" && hostLocalPlayer ? `${hostLocalPlayer.name}|${hostLocalPlayer.emoji}` : "",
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
        const lobbyCount = overlay.querySelector(".quiz-lobby-players-count");
        if (lobbyCount) lobbyCount.textContent = `${(s.players || []).length} joined`;
        syncRoster(overlay.querySelector('[data-role="lobby-roster"]'), s.players || [], false);
        syncRoster(overlay.querySelector('[data-role="answer-roster"]'), s.players || [], true);
        renderTimerFields(overlay);
        return;
      }
      hostRenderKey = phaseKey;
      (overlay as any).__quizPaintDateWheel = null;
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
          card.append(el("div", { class: "quiz-player-muted" }, r.voteEnabled ? "The round resumes automatically — or start it right away (everyone can also vote to continue)." : "The round resumes automatically — or start it right away."));
        } else {
          card.append(el("div", { class: "quiz-player-muted" }, r.voteEnabled ? "Take a breather. Players can vote to continue; the next question starts when everyone is ready or the host presses Start." : "Take a breather. The next question starts when the host presses Start."));
        }
        if (r.voteEnabled) {
          const votes = Number(r.votes) || 0;
          const total = Number(r.playerCount) || 0;
          const voteLine = el("div", { class: "quiz-player-muted quiz-round-votes", "data-role": "round-votes" },
            total > 0 ? `${votes} of ${total} player${total === 1 ? "" : "s"} ready to continue` : "No players yet — press Start to continue");
          card.append(voteLine);
          const roster = el("div", { class: "quiz-round-voters", "data-role": "round-voters" });
          for (const pl of (s.players || [])) {
            roster.append(el("span", { class: `quiz-player-chip${pl.votedRound ? " answered" : " waiting"}`, "data-player-id": pl.id, title: pl.votedRound ? "Ready to continue" : "Not ready yet" },
              el("span", { class: "quiz-dot", style: `background:${pl.color || "#4f8cff"}` }),
              `${pl.emoji || "🙂"} ${pl.name}${pl.votedRound ? " ✓" : ""}`,
            ));
          }
          if ((s.players || []).length) card.append(roster);
        }
        stage.append(card);
        controls.append(el("button", { class: "quiz-player-btn primary quiz-round-start-btn", type: "button", onclick: () => void command("next") }, `Start ${r.title || "round"}`));
      } else if (s.phase === "lobby") {
        const card = el("div", { class: "quiz-player-card quiz-pop" });
        const cardBody = el("div", { class: "quiz-player-fit" });
        card.append(cardBody);
        const modeKicker = localOnly ? "Single-player mode" : remote ? "LAN quiz room" : "Local presenter mode";
        const left = el("div", { class: "quiz-lobby-left" });
        const right = el("div", { class: "quiz-lobby-right" });
        left.append(
          el("div", { class: "quiz-player-kicker" }, modeKicker),
          el("h1", { class: "quiz-lobby-title" }, pageData.title || "Quiz"),
        );
        if (localOnly) {
          left.append(el("p", { class: "quiz-player-muted", "data-role": "lobby-players" }, "Play at your own pace — start the quiz, click an answer and see your score."));
        } else if (remote) {
          left.append(el("div", { class: "quiz-lobby-join-label" }, "Join on your phone"));
          left.append(el("div", { class: "quiz-player-join-url" }, s.joinUrl || shareUrl || `URL for room ${roomToken}`));
          left.append(
            el("div", { class: "quiz-player-passcode" }, "Passcode: ", el("strong", {}, s.joinPasscode || "")),
          );
          const hasQr = !!(s.qrSvg);
          const networkLabel = s.networkName && s.networkName !== s.interfaceName
            ? `Wi‑Fi “${s.networkName}”`
            : s.interfaceName ? `network interface ${s.interfaceName}` : "LAN";
          const quietMeta = hasQr
            ? el("div", { class: "quiz-lobby-network" }, el("span", { class: "quiz-player-network-label" }, "Same network:"), el("strong", {}, networkLabel))
            : el("div", { class: "quiz-player-network" },
                el("span", { class: "quiz-player-network-label" }, "Phone and host must be on the same network:"),
                el("strong", {}, networkLabel),
                s.bindAddress ? el("span", { class: "quiz-player-network-meta" }, s.interfaceName && s.networkName !== s.interfaceName ? ` (${s.interfaceName} · ${s.bindAddress})` : ` (${s.bindAddress})`) : null,
              );
          left.append(quietMeta);
          const joinPort = (() => { try { return new URL(s.joinUrl || shareUrl).port || "47860"; } catch { return "47860"; } })();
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
            left.append(el("div", { class: "quiz-player-firewall-blocked" },
              el("strong", {}, "Phone connections are blocked by the host firewall"),
              el("div", { class: "quiz-player-muted" }, `Allow TCP port ${s.firewall.port} on ${s.firewall.interfaceName || "this network"} so phones can load the quiz. Your system will ask for permission.`),
              allowBtn,
            ));
          } else if (hasQr) {
            const fw = s.firewall?.enabled
              ? `Firewall allows TCP port ${joinPort}.`
              : `If phones cannot connect, allow TCP port ${joinPort} in the host firewall.`;
            left.append(el("div", { class: "quiz-player-muted quiz-player-firewall-hint" }, fw));
          }
          if (hasQr) {
            const qrBox = el("div", { class: "quiz-player-qr" });
            qrBox.innerHTML = s.qrSvg;
            right.append(qrBox, el("div", { class: "quiz-lobby-qr-caption" }, "Scan to join"));
          }
        } else {
          left.append(el("p", { class: "quiz-player-muted", "data-role": "lobby-players" }, "Start the quiz to present the first question."));
        }
        // Who is already in: heading + roster chips (always visible so the
        // host can see the room fill up).
        const joinedCount = (s.players || []).length;
        left.append(el("div", { class: "quiz-lobby-players-head" },
          el("span", { class: "quiz-lobby-players-label" }, "Players in"),
          el("span", { class: "quiz-lobby-players-count" }, `${joinedCount} joined`),
        ));
        const roster = el("div", { class: "quiz-player-roster quiz-lobby-roster", "data-role": "lobby-roster" });
        syncRoster(roster, s.players || [], false);
        left.append(roster);
        cardBody.append(el("div", { class: "quiz-lobby-grid" }, left, right));
        stage.append(card);
        if (!localOnly) {
          controls.append(el("button", {
            class: "quiz-player-btn quiz-player-join-player-btn",
            type: "button",
            title: "Join this quiz as a player on this screen — pick a name and emoji, then start",
            onclick: (e: any) => {
              const anchor = e.currentTarget;
              const showJoinForm = (emoji: string) => {
                const nameInput = el("input", {
                  class: "quiz-player-join-name-input", type: "text", maxlength: "64",
                  placeholder: "Your name", "aria-label": "Your name",
                  value: hostLocalPlayer?.name || "Host",
                });
                const joinPop = el("div", { class: "quiz-player-join-pop", role: "dialog", "aria-label": "Join as a player" },
                  el("div", { class: "quiz-player-join-pop-title" }, "Join as a player"),
                  el("button", {
                    class: "quiz-player-join-pop-preview", type: "button",
                    title: "Choose your emoji with the page icon picker",
                    onclick: () => {
                      const reopen = () => openEmojiPicker?.(anchor, (picked) => { joinPop.remove(); showJoinForm(picked); }, { placement: "auto", title: "Choose your emoji" });
                      reopen();
                    },
                  }, el("span", { class: "quiz-player-join-pop-emoji" }, emoji || "🙂"), el("span", { class: "quiz-player-join-pop-change" }, "Change emoji")),
                  nameInput,
                  el("div", { class: "quiz-player-join-pop-actions" },
                    el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => { addHostLocalPlayer(nameInput.value.trim() || "Host", emoji || "🙂"); joinPop.remove(); } }, "Join"),
                    el("button", { class: "quiz-player-btn", type: "button", onclick: () => joinPop.remove() }, "Cancel"),
                  ),
                );
                nameInput.addEventListener("keydown", (ev: any) => {
                  if (ev.key === "Enter") { ev.preventDefault(); addHostLocalPlayer(nameInput.value.trim() || "Host", emoji || "🙂"); joinPop.remove(); }
                  if (ev.key === "Escape") { ev.stopPropagation(); joinPop.remove(); }
                });
                overlay.append(joinPop);
                nameInput.focus();
              };
              openEmojiPicker?.(anchor, (picked) => showJoinForm(picked), { placement: "auto", title: "Choose your emoji" });
            },
          }, hostLocalPlayer ? `Change player (${hostLocalPlayer.emoji} ${hostLocalPlayer.name})` : "Join as a player"));
        }
        controls.append(
          el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => void command("start") }, "Start quiz"),
        );
      } else if (s.phase === "question" && q && s.showUntil && Number(s.showUntil) > Date.now()) {
        // Memory question: the show content is on screen; the question and
        // answers are withheld until the countdown ends.
        const totalMs = Math.max(1, (Number(q.showTime) || 0) * 1000 || 1);
        const leftMs = Math.max(0, Number(s.showUntil) - Date.now());
        const showCard = el("div", { class: "quiz-player-card quiz-pop quiz-memory-card" },
          el("div", { class: "quiz-player-kicker" }, `Remember this · ${Math.ceil(leftMs / 1000)}s`),
          q.showText ? setRichText(el("h1", { class: "quiz-player-heading quiz-memory-text" }), q.showText) : null,
        );
        const showMedia = renderMediaList(q.showMedia || []);
        if (showMedia) {
          showMedia.classList.add("quiz-memory-media");
          showCard.append(showMedia);
        }
        showCard.append(el("div", { class: "quiz-player-round-timer quiz-memory-timer" },
          el("div", { class: "quiz-player-timer-track" }, el("div", { class: "quiz-player-timer-fill quiz-memory-timer-fill" })),
          el("span", { class: "quiz-player-round-timer-text quiz-memory-timer-text", "data-role": "memory-show-countdown" }, `${Math.ceil(leftMs / 1000)}s`),
        ));
        stage.append(showCard);
        controls.append(el("button", { class: "quiz-player-btn primary quiz-memory-reveal-btn", type: "button", onclick: () => void command("skip-show") }, "Show the question"));
      } else if (s.phase === "question" && q) {
        const expectation = quizAnswerExpectation(q);
        const ask = quizAskType(q);
        const isNumberQ = ask === "number";
        const intro = introActive(s);
        const card = el("div", { class: "quiz-player-card quiz-pop quiz-question-card" });
        const cardBody = el("div", { class: "quiz-player-fit" });
        card.append(cardBody);
        const promptParsed = splitPromptBlocks(q.promptBlocks);
        // The room sends promptParts (lead + rest); fall back to the joined
        // promptText for callers that only have text.
        const promptParts = promptParsed.lead.length ? promptParsed : (q.promptParts || { lead: [], rest: [] });
        const promptLead = promptParts.lead.length ? promptParts.lead.join("\n") : (q.promptText || "Question");
        cardBody.append(
          el("div", { class: "quiz-player-kicker" }, `Question ${s.questionIndex + 1} / ${s.totalQuestions} · ${isNumberQ ? "Guess the number 🎯" : ask === "ordering" ? "Put in the right order 🔢" : ask === "date" ? "Pick a date 📅" : expectation.kind === "multiple" ? "Multiple answers expected" : "One answer expected"}`),
          setRichText(el("h1", { class: "quiz-player-heading quiz-player-question-prompt" }), promptLead),
          ...promptParts.rest.map((p: string) => setRichText(el("p", { class: "quiz-player-prompt-paragraph" }), p)),
        );
        const hasVideo = !!(Array.isArray(q.media) && q.media.some((m: any) => m && m.type === "video" && m.youtubeId));
        const media = renderMediaList(q.media);
        if (media) {
          if (hasVideo) media.classList.add("quiz-player-media-video");
          cardBody.append(media);
        }
        if (!intro) cardBody.append(el("div", { class: `quiz-player-expectation ${expectation.kind}` }, expectation.instruction));
        if (intro) {
          // The intro overlay covers the transition; just show the prompt under it.
        } else if (!s.optionsReady) {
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
          if (ask === "ordering") {
            const items = Array.isArray(q.items) ? q.items : [];
            const hostControls = localOnly || !!hostLocalPlayer;
            if (!hostControls) {
              cardBody.append(el("div", { class: "quiz-player-ordering quiz-player-ordering-waiting quiz-pop" },
                el("div", { class: "quiz-player-ordering-hint" }, "Put the items in order on your phone 🤳"),
                ...items.map((it: any, i: number) => el("div", { class: "quiz-player-ordering-item quiz-player-ordering-static" },
                  el("span", { class: "quiz-player-ordering-handle", "aria-hidden": "true" }, "☰"),
                  el("span", { class: "quiz-player-ordering-text" }, it.text),
                )),
              ));
            } else {
              // Reorderable list: drag (or use ↑/↓) to place items in order.
              let order: string[] = Array.isArray(localOrder) && localOrder.length === items.length && localOrder.every((id: string) => items.some((it: any) => it.id === id))
                ? [...localOrder]
                : items.map((it: any) => String(it.id));
              localOrder = order;
              const listWrap = el("div", { class: "quiz-player-ordering quiz-pop", "data-role": "ordering-list" });
              const setOrder = (next: string[]) => { order = next; localOrder = order; paintOrdering(); };
              const paintOrdering = () => {
                listWrap.replaceChildren(...order.map((id: string, pos: number) => {
                  const it = items.find((x: any) => x.id === id) || { text: "" };
                  const btn = el("button", {
                    class: "quiz-player-ordering-item quiz-local-ordering-item", type: "button", "data-item-id": id, draggable: "true",
                    onclick: () => { setOrder([...order.filter((x: string) => x !== id), id]); },
                    ondragstart: (ev: any) => { ev.dataTransfer?.setData("text/plain", id); draggingOrderId = id; },
                    ondragover: (ev: any) => { ev.preventDefault(); },
                    ondrop: (ev: any) => {
                      ev.preventDefault();
                      const from = draggingOrderId || ev.dataTransfer?.getData("text/plain");
                      draggingOrderId = "";
                      if (!from || from === id) return;
                      const rest = order.filter((x: string) => x !== from);
                      rest.splice(rest.indexOf(id), 0, from);
                      setOrder(rest);
                    },
                  },
                    el("span", { class: "quiz-player-ordering-pos" }, `${pos + 1}`),
                    el("span", { class: "quiz-player-ordering-text" }, it.text),
                  );
                  const up = el("button", { class: "quiz-player-ordering-move quiz-ordering-up", type: "button", title: "Move up", "aria-label": `Move ${it.text} up`, disabled: pos === 0 ? "disabled" : null,
                    onclick: (ev: any) => { ev.stopPropagation(); if (pos > 0) { const next = [...order]; [next[pos - 1], next[pos]] = [next[pos] as string, next[pos - 1] as string]; setOrder(next); } } }, "↑");
                  const down = el("button", { class: "quiz-player-ordering-move quiz-ordering-down", type: "button", title: "Move down", "aria-label": `Move ${it.text} down`, disabled: pos === order.length - 1 ? "disabled" : null,
                    onclick: (ev: any) => { ev.stopPropagation(); if (pos < order.length - 1) { const next = [...order]; [next[pos], next[pos + 1]] = [next[pos + 1] as string, next[pos] as string]; setOrder(next); } } }, "↓");
                  const row = el("div", { class: "quiz-player-ordering-row", draggable: "true" }, btn, up, down);
                  return row;
                }));
                syncLocalSelectionUi();
              };
              paintOrdering();
              cardBody.append(el("div", { class: "quiz-player-ordering-hint" }, "Put these in the right order — drag or use ↑/↓, then press Enter to submit"), listWrap);
            }
          } else if (ask === "date") {
            const hostControls = localOnly || !!hostLocalPlayer;
            const precision = q.precision || (q.timeline && q.timeline.precision) || "year";
            if (!hostControls) {
              cardBody.append(el("div", { class: "quiz-player-date quiz-player-date-wheel-wrap quiz-player-date-waiting quiz-pop" },
                el("div", { class: "quiz-player-date-hint" }, "Pick a date in the calendar wheels on your phone 🤳"),
              ));
            } else {
              // Animated calendar-style picker: scrolling columns per precision
              // unit with a big live readout (so the picker always shows the
              // exact date/number being chosen), matching the phone picker.
              const pickerQ = { precision, answer: q.answer ?? null, min: q.min, max: q.max, timeline: q.timeline };
              if (localDateDraft == null || localDateDraft.trim() === "") {
                const st0 = datePickerState(pickerQ, null);
                localDateDraft = st0.value;
                localDateValue = st0.parsed ? st0.parsed.year : null;
              }
              const wrap = el("div", { class: `quiz-player-date quiz-player-date-wheel quiz-pop quiz-player-date-precision-${precision}` });
              const paintDateWheel = () => {
                const st = datePickerState(pickerQ, localDateDraft);
                const p = st.parsed;
                const t = st.timeline;
                const weekday = (() => {
                  if (!p || precision !== "day") return "";
                  try {
                    const d = new Date(0);
                    d.setUTCFullYear(p.year, p.month - 1, p.day);
                    d.setUTCHours(12, 0, 0, 0);
                    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()];
                  } catch { return ""; }
                })();
                const readout = el("div", { class: "quiz-player-date-wheel-readout", "aria-live": "polite" },
                  el("strong", { class: "quiz-player-date-wheel-summary" }, st.summary),
                  el("span", { class: "quiz-player-date-wheel-meta" }, weekday ? `${weekday} · placed in range ${formatDateAnswer(t.min, 1, 1, precision)} – ${formatDateAnswer(t.max, 1, 1, precision)}` : `Range ${formatDateAnswer(t.min, 1, 1, precision)} – ${formatDateAnswer(t.max, 1, 1, precision)}`),
                );
                const columns = el("div", { class: `quiz-player-date-wheel-columns quiz-player-date-wheel-columns-${precision}` },
                  ...st.columns.map((col: any) =>
                    el("div", { class: `quiz-player-date-wheel-column quiz-player-date-wheel-column-${col.field}` },
                      el("div", { class: "quiz-player-date-wheel-column-label" }, col.field === "year" ? "Year" : col.field[0].toUpperCase() + col.field.slice(1)),
                      // A short window of values around the pick, with the
                      // centre row highlighted: scroll-wheel look without
                      // rendering the whole timeline.
                      el("div", { class: "quiz-player-date-wheel-strip" },
                        ...col.items.filter((it: any) => Math.abs(it.offset) <= 2).map((it: any) =>
                          el("button", {
                            type: "button",
                            class: `quiz-player-date-wheel-item${it.selected ? " selected" : ""}`,
                            "data-offset": String(it.offset),
                            "aria-label": `${col.field} ${it.label}`,
                            onclick: () => {
                              if (localOnly) {
                                const next = datePickerStep(pickerQ, localDateDraft, it.offset);
                                if (next !== localDateDraft) { dateValueChanged(next); paintDateWheel(); }
                              } else {
                                // Presenter offline control: prev/next steps on that column.
                                const next = stepColumn(col.field, it.value);
                                dateValueChanged(next);
                                paintDateWheel();
                              }
                            },
                          }, it.label),
                        ),
                      ),
                    ),
                  ),
                );
                const minus = el("button", { type: "button", class: "quiz-player-date-wheel-step quiz-player-date-wheel-prev", title: "Previous", onclick: () => { dateValueChanged(datePickerStep(pickerQ, localDateDraft, -1)); paintDateWheel(); } }, "◀");
                const plus = el("button", { type: "button", class: "quiz-player-date-wheel-step quiz-player-date-wheel-next", title: "Next", onclick: () => { dateValueChanged(datePickerStep(pickerQ, localDateDraft, 1)); paintDateWheel(); } }, "▶");
                wrap.replaceChildren(
                  el("div", { class: "quiz-player-date-hint" }, "Scroll the wheels to pick"),
                  readout,
                  el("div", { class: "quiz-player-date-wheel-stage" }, minus, columns, plus),
                );
              };
              const stepColumn = (field: string, value: number) => {
                // Presenter offline: jump straight to a value in one column.
                const cur = parseDateAnswer(localDateDraft) || { year: Math.round((datePickerState(pickerQ, null).timeline.min + datePickerState(pickerQ, null).timeline.max) / 2), month: 1, day: 1 };
                if (field === "century") return datePickerState(pickerQ, `${value}-01-01`).value;
                if (field === "decade") return datePickerState(pickerQ, `${value}-01-01`).value;
                if (field === "year") return datePickerState(pickerQ, `${value}-01-01`).value;
                if (field === "month") return datePickerState(pickerQ, `${cur.year}-${String(value).padStart(2, "0")}-01`).value;
                return datePickerState(pickerQ, `${cur.year}-${String(cur.month).padStart(2, "0")}-${String(value).padStart(2, "0")}`).value;
              };
              function dateValueChanged(next: string) {
                setLocalDate(next);
              }
              (overlay as any).__quizPaintDateWheel = paintDateWheel;
              paintDateWheel();
              cardBody.append(wrap);
            }
          } else if (isNumberQ) {
            const unit = String(q.unit || "");
            const step = Number(q.step) > 0 ? Number(q.step) : 1;
            const fmtOpts = { thousands: q.thousands !== false, decimals: q.decimals ?? null, unit };
            const fmtN = (v: any) => formatGuessNumber(v, fmtOpts);
            const isSlider = q.input === "slider";
            const range = numberSliderRange(q);
            const hostControls = localOnly || !!hostLocalPlayer;
            const current = localNumberValue ?? range.min;
            const sliderInput = isSlider && hostControls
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
            const numWrap = !hostControls
              ? el("div", { class: "quiz-player-number quiz-player-number-waiting quiz-pop" },
                  el("div", { class: "quiz-player-number-hint" }, "Guess the number on your phone 🤳"),
                  el("div", { class: "quiz-player-muted" }, range.min != null || range.max != null
                    ? `Range: ${fmtN(range.min)} to ${fmtN(range.max)}`
                    : "Closest guess wins!"))
              : el("div", { class: `quiz-player-number quiz-pop${isSlider ? " quiz-player-number-slider-mode" : ""}${q.scoring === "proximity" ? " quiz-player-number-proximity" : ""}` },
              sliderInput,
              hostControls && isSlider
                ? el("input", {
                    class: "quiz-player-number-value quiz-number-value quiz-number-input", type: "number", inputmode: "decimal",
                    step: String(step), min: q.min != null ? String(q.min) : null, max: q.max != null ? String(q.max) : null,
                    value: String(localNumberValue ?? current), "aria-label": `Your guess${unit ? " in " + unit : ""}`,
                    oninput: (e: any) => { if (e.target.value !== "" && Number.isFinite(Number(e.target.value))) setLocalNumber(e.target.value, { fromField: true }); },
                    onchange: (e: any) => setLocalNumber(e.target.value),
                  })
                : el("div", { class: "quiz-player-number-value quiz-number-value" }, fmtN(current)),
              hostControls && !isSlider
                ? el("div", { class: "quiz-player-number-controls" },
                    el("button", { class: "quiz-player-number-step quiz-number-minus", type: "button", onclick: () => setLocalNumber((localNumberValue ?? 0) - step) }, `− ${step}${unit ? " " + unit : ""}`),
                    el("button", { class: "quiz-player-number-step quiz-number-plus", type: "button", onclick: () => setLocalNumber((localNumberValue ?? 0) + step) }, `+ ${step}${unit ? " " + unit : ""}`),
                  )
                : null,
              hostControls && !isSlider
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
          if (localOnly || hostLocalPlayer) {
            const lastKey = "ABCDEFGH"[Math.max(0, Math.min(7, q.options.length - 1))] || "H";
            const who = localOnly ? "" : `${hostLocalPlayer?.emoji || "🙂"} ${hostLocalPlayer?.name || "Host"} · `;
            cardBody.append(el("div", { class: "quiz-player-local-keys" }, ask === "single" ? `${who}Keys: A–${lastKey} pick · submits right away` : `${who}Keys: A–${lastKey} choose · Enter submits`));
          }
          cardBody.append(el("div", { class: "quiz-player-options" },
            ...q.options.map((o: any, i: number) => {
              const key = "ABCDEFGH"[i] || String(i + 1);
              const color = optionColor(i);
              const mark = el("span", { class: "quiz-player-mark" }, key);
              const text = richSpan("quiz-player-option-text", o.text);
              if (!localOnly && !hostLocalPlayer) {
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
                onclick: () => toggleLocalOption(o.id, ask),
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
        if (intro) {
          // Controls unlock when the intro transition ends (showQuestionIntro
          // re-renders the host at that point).
        } else if (s.optionsReady) {
          const submitLabel = ask === "number" ? "Lock in my guess" : ask === "ordering" ? "Submit order" : ask === "date" ? "Lock in my date" : "Submit answer";
          const submitDisabled = ask === "number" ? !Number.isFinite(Number(localNumberValue))
            : ask === "ordering" ? !(Array.isArray(localOrder) && localOrder.length === (q.items || []).length)
            : ask === "date" ? !(localDateDraft != null && localDateDraft.trim() !== "")
            : !localSelected.size;
          // Single-answer picks auto-submit; no separate submit button.
          if (localOnly) {
            if (ask !== "single") controls.append(el("button", {
              class: "quiz-player-btn primary quiz-local-submit", type: "button",
              disabled: submitDisabled ? "disabled" : null,
              onclick: () => void submitLocalAnswer(),
            }, submitLabel));
          } else {
            if (hostLocalPlayer && ask !== "single") {
              controls.append(el("button", {
                class: "quiz-player-btn primary quiz-local-submit", type: "button",
                disabled: submitDisabled ? "disabled" : null,
                onclick: () => void submitLocalAnswer(),
              }, submitLabel));
            }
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
        if (!localOnly && !intro) controls.append(el("button", { class: "quiz-player-btn", type: "button", onclick: () => void command("finish") }, "Finish quiz"));
      } else if (s.phase === "results" && q) {
        const summaryCard = quizAskType(q) === "number" && s.numberResults ? renderNumberResultsHost(s, q)
          : quizAskType(q) === "ordering" && s.orderingResults ? renderOrderingResultsHost(s, q)
          : quizAskType(q) === "date" && s.dateResults ? renderDateResultsHost(s, q)
          : renderQuestionSummaryHost(s, q);
        const scoreboard = makeScoreboard(s);
        const columns = [summaryCard, scoreboard].filter(Boolean);
        if (columns.length > 1) {
          stage.append(el("div", { class: `quiz-results-grid${columns.length > 2 ? " quiz-results-grid-wide" : ""}` }, ...columns));
        } else if (columns.length === 1) {
          stage.append(columns[0]);
        }
        const last = s.questionIndex + 1 >= s.totalQuestions;
        controls.append(
          el("button", { class: "quiz-player-btn primary", type: "button", onclick: () => void command("next") }, last ? "Show final results" : "Next question"),
          el("button", { class: "quiz-player-btn", type: "button", onclick: () => void command("finish") }, "Finish quiz"),
        );
      } else if (s.phase === "finished") {
        const standings = Array.isArray(s.leaderboard) ? s.leaderboard : [];
        const card = renderPodiumHost(s, standings);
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
        localOrder = null;
        localDateValue = null;
        localDateDraft = null;
        if (next.phase === "question" && next.question && quizAskType(next.question) === "number") {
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
      showQuestionIntro(next);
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
      if (localOnly && stateSnapshot && stateSnapshot.phase === "question" && stateSnapshot.optionsReady !== false && stateSnapshot.question && quizAskType(stateSnapshot.question) === "date" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const target = ev.target as any;
        if (ev.key === "Enter") { ev.preventDefault(); if (localDateDraft != null && localDateDraft.trim() !== "") void submitLocalAnswer(); return; }
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
        const next = ev.key === "ArrowUp" || ev.key === "ArrowRight" || ev.key === "+" ? 1
          : ev.key === "ArrowDown" || ev.key === "ArrowLeft" || ev.key === "-" ? -1 : 0;
        if (next) {
          ev.preventDefault();
          setLocalDate(datePickerStep(stateSnapshot.question, localDateDraft, next));
          // Repaint the picker wheels for the stepped date.
          const paint = (overlay as any).__quizPaintDateWheel;
          if (typeof paint === "function") paint();
          else { hostRenderKey = ""; renderHost(); }
          return;
        }
      }
      if (localOnly && stateSnapshot && stateSnapshot.phase === "question" && stateSnapshot.optionsReady !== false && stateSnapshot.question && quizAskType(stateSnapshot.question) === "ordering" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        if (ev.key === "Enter") { ev.preventDefault(); if (Array.isArray(localOrder) && localOrder.length === (stateSnapshot.question.items || []).length) void submitLocalAnswer(); return; }
      }
      if (localOnly && stateSnapshot && stateSnapshot.phase === "question" && stateSnapshot.optionsReady !== false && stateSnapshot.question && quizAskType(stateSnapshot.question) === "number" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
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
          toggleLocalOption(options[idx].id, quizAskType(stateSnapshot.question));
          return;
        }
        // Single-answer questions auto-submit on pick (Enter is not needed);
        // multiple-answer needs Enter to submit the selection.
        if (ev.key === "Enter" && quizAskType(stateSnapshot.question) !== "single") {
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
          if (hostLocalPlayer && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
            if (stateSnapshot.optionsReady !== false) {
              const askKey = quizAskType(stateSnapshot.question);
              if (askKey === "single") return; // auto-submitted on pick
              ev.preventDefault();
              if (askKey === "number" ? Number.isFinite(Number(localNumberValue)) : localSelected.size) void submitLocalAnswer();
              return;
            }
          }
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
      // Question-type intro cue: on unless the page sets quiz_intro_animate: false.
      localRoom = createQuizRoom({ quiz, code: "local", hostToken: "local", introMs: quiz.settings.intro === false ? 0 : INTRO_DEFAULT_MS, testMode });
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
    return { cleanup, close: cleanup, addHostLocalPlayer };
  }

  function closeQuizPlayer() {
    activeHostCleanup?.();
  }

  return { activeQuizIndexForPage, scheduleQuizPreviewUpdate, updateQuizPreview, renderQuizPreviewPanel, renderQuizLockedView, openQuizPlayer, closeQuizPlayer };
}
