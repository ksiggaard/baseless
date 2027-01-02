import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("quiz page type is wired into new page, page type switching, editor and presentation", () => {
  const newPage = read("electron/renderer/features/new-page-commands.ts");
  assert.match(newPage, /QUIZ_PAGE_TYPE/);
  assert.match(newPage, /label:\s*"Quiz"/);
  assert.match(newPage, /defaultQuizBlocks/);
  assert.match(newPage, /users-question/);
  const pageMenu = read("electron/renderer/features/page-menu.ts");
  assert.match(pageMenu, /QUIZ_PAGE_TYPE/);
  assert.match(pageMenu, /item\("Quiz"/);
  const editor = read("electron/renderer/features/page-editor-view.ts");
  assert.match(editor, /isQuizPageData/);
  assert.match(editor, /renderQuizPreviewPanel/);
  assert.doesNotMatch(editor, /renderQuizMarkdownEditor/);
  assert.match(editor, /\?\?\?/);
  assert.match(editor, /renderQuizLockedView/);
  assert.match(editor, /quizEditPageId/);
  const accordion = read("electron/renderer/features/slides-accordion.ts");
  assert.match(accordion, /renderQuizAccordion/);
  assert.match(accordion, /missing delimiter/i);
  assert.match(accordion, /Add answer/);
  const quizPages = read("electron/renderer/features/quiz-pages.ts");
  assert.match(quizPages, /renderQuizPreviewPanel/);
  assert.match(quizPages, /openQuizPlayer/);
  assert.match(quizPages, /quiz-player-overlay/);
  assert.match(quizPages, /resolveSlideshowTheme/);
  assert.match(quizPages, /quiz_theme/);
  assert.match(quizPages, /prefers-reduced-motion/);
  assert.match(quizPages, /sounds/);
  assert.match(quizPages, /webAddShare/);
  assert.match(quizPages, /webStart/);
  assert.match(quizPages, /qrSvg/);
  assert.match(quizPages, /joinPasscode/);
  assert.match(quizPages, /quiz-media/);
  assert.match(quizPages, /embedOrigin/);
  assert.match(quizPages, /youtubeEmbedSrc/);
  assert.match(quizPages, /quiz-video-autoplay/);
  assert.match(quizPages, /quiz-video-hidden/);
  assert.match(quizPages, /data-role": "quiz-video"/);
  assert.match(quizPages, /videoStart/);
  assert.match(quizPages, /video-done/);
  assert.match(quizPages, /waitingForVideo/);
  assert.match(quizPages, /baseless-youtube/);
  const mainJs = read("electron/main.js");
  assert.match(mainJs, /searchParams\.set\("autoplay", "1"\)/);
  assert.match(mainJs, /searchParams\.set\("modestbranding", "1"\)/);
  assert.match(mainJs, /searchParams\.set\("controls", "0"\)/);
  assert.match(mainJs, /searchParams\.set\("iv_load_policy", "3"\)/);
  assert.match(mainJs, /searchParams\.set\("rel", "0"\)/);
  assert.match(mainJs, /http:\/\/localhost:\$\{port\}/, "YouTube wrapper uses localhost origin (127.0.0.1 is rejected by YouTube)");
  const linkView = read("electron/renderer/features/link-block-view.ts");
  assert.match(linkView, /link-clip-btn/);
  assert.match(linkView, /openYouTubeClipPopover/);
  assert.match(linkView, /youtubeEmbedSrc/);
  const slidesPages = read("electron/renderer/features/slides-pages.ts");
  assert.match(slidesPages, /youtubeEmbedSrc/);
  assert.match(slidesPages, /slide-video-embed/);
  assert.match(quizPages, /quiz-allow-firewall-btn/);
  assert.match(quizPages, /webAllowFirewall/);
  assert.match(quizPages, /Pattern check|Pattern OK/);
  assert.match(quizPages, /next\.revision === stateSnapshot\.revision/);
  assert.match(quizPages, /skip unchanged polls|only re-render on revision changes/i);
  assert.match(quizPages, /activeQuizIndexForPage/);
  assert.match(quizPages, /renderQuizLockedView/);
  assert.match(quizPages, /quiz-locked-view/);
  assert.match(quizPages, /Done editing/);
  assert.match(quizPages, /quiz-preview-delete/);
  assert.match(quizPages, /shuffleQuestionAnswers/);
  assert.match(quizPages, /quiz-shuffle-answers-btn/);
  assert.match(quizPages, /Shuffle answers/);
  assert.match(accordion, /removeQuestion/);
  assert.match(accordion, /quiz-delete-question/);
  assert.match(quizPages, /quiz_default_delay|Default options delay/);
  assert.match(quizPages, /Options delay/);
  assert.match(quizPages, /data-role": "lobby-roster"/);
  assert.match(quizPages, /data-role": "answer-roster"/);
  assert.match(quizPages, /quiz-player-scoreboard/);
  assert.match(quizPages, /quiz-player-gain/);
  assert.match(quizPages, /quiz-player-warmup/);
  assert.match(quizPages, /optionsReady/);
  assert.match(quizPages, /renderQuizPromptHtml/);
  assert.match(quizPages, /quizAnswerExpectation/);
  assert.match(quizPages, /quiz-player-expectation/);
  assert.match(quizPages, /quiz-confetti/);
  assert.match(quizPages, /quiz-crown/);
  assert.match(quizPages, /Congratulations/);
  assert.match(quizPages, /quiz_background/);
  assert.match(quizPages, /quiz-pick-background/);
  assert.match(quizPages, /openMediaLibraryPicker/);
  assert.match(quizPages, /quiz-player-auto-progress/);
  assert.match(quizPages, /quiz-has-background/);
  assert.match(quizPages, /quiz-question-background/);
  assert.match(quizPages, /backgroundImageOverride/);
  assert.match(quizPages, /quiz-local-btn/);
  assert.match(quizPages, /quiz-local-preview-btn/);
  assert.match(quizPages, /localOnly: true/);
  assert.match(quizPages, /quiz-local-option/);
  assert.match(quizPages, /quiz-local-submit/);
  assert.match(quizPages, /addPlayer\("local"/);
  assert.match(quizPages, /OPTION_COLORS/);
  assert.match(quizPages, /quiz-option-color-/);
  assert.match(quizPages, /quiz-player-question-prompt/);
  assert.match(quizPages, /style\.setProperty\("--option-color"/);
  assert.match(quizPages, /\^\[a-h\]\$/);
  assert.match(quizPages, /aria-keyshortcuts/);
  assert.match(quizPages, /quiz-player-local-keys/);
  assert.doesNotMatch(quizPages, /Question \$\{s\.questionIndex \+ 1\} results[\s\S]{0,400}renderMediaList\(q\.media\)/, "host results screen shows only the scoreboard");
  assert.match(quizPages, /quiz-question-type/);
  assert.match(quizPages, /Closest number/);
  assert.match(quizPages, /quiz-preview-number/);
  assert.match(quizPages, /quiz-player-number-value/);
  assert.match(quizPages, /renderNumberResultsHost/);
  assert.match(quizPages, /quiz-player-number-meter/);
  assert.match(quizPages, /Lock in my guess/);
  assert.match(quizPages, /setLocalNumber/);
  const hostCss = read("electron/renderer/styles/quiz.css");
  assert.match(hostCss, /quiz-player-number-value/);
  assert.match(hostCss, /quiz-player-number-step/);
  assert.match(hostCss, /@keyframes quiz-number-bounce/);
  assert.match(accordion, /Closest guess/);
  assert.match(accordion, /quiz-number-edit-note/);
  const fuzzy = read("electron/renderer/features/fuzzy-view.ts");
  assert.match(fuzzy, /Closest number/);
  assert.match(fuzzy, /Target \$\{q\.answer/);
  const guide = read("docs/guide/docs/11-quiz.md");
  assert.match(guide, /Closest-number questions/);
  assert.match(guide, /Round separators/);
  assert.match(quizPages, /quiz-round-card/);
  assert.match(quizPages, /quiz-round-start-btn/);
  assert.match(quizPages, /quiz-preview-round/);
  assert.match(quizPages, /quiz-round-time-input/);
  assert.match(quizPages, /openBulkIconPicker/);
  assert.match(quizPages, /quiz-round-icon-btn/);
  assert.match(quizPages, /quiz-preview-settings-bar/);
  assert.match(quizPages, /openQuizSettingsDialog/);
  assert.match(quizPages, /openQuestionSettingsDialog/);
  assert.match(quizPages, /quiz-test-from-btn/);
  assert.match(quizPages, /startIndex/);
  assert.match(quizPages, /roundPreview/);
  assert.match(quizPages, /updateQuestionSettingsByQuestion/);
  assert.match(quizPages, /function patchQuestionSettings\(questionIndex/);
  assert.match(quizPages, /quizItems/);
  assert.match(quizPages, /quiz-pick-round-background/);
  assert.match(quizPages, /quiz-clear-round-background/);
  assert.match(quizPages, /quiz-round-bg-dim/);
  assert.match(quizPages, /renderRoundIcon/);
  assert.match(quizPages, /quiz-bg-dim/);
  assert.match(quizPages, /patchRoundSettings/);
  assert.match(quizPages, /s\.phase === "round"/);
  assert.match(hostCss, /quiz-round-title/);
  assert.match(hostCss, /quiz-round-icon-field/);
  assert.match(hostCss, /quiz-bg-dim/);
  assert.match(hostCss, /quiz-round-edit-note/);
  assert.match(read("electron/renderer/features/page-editor-view.ts"), /block-add-round/);
  assert.match(read("electron/renderer/features/page-editor-view.ts"), /\+ Round separator/);
  assert.match(read("electron/renderer/features/page-editor-view.ts"), /insertRoundSeparator/);
  assert.match(accordion, /isRoundSettings/);
  assert.match(accordion, /quiz-round-badge/);
  assert.match(accordion, /quiz-round-section/);
  assert.match(fuzzy, /fuzzy-pv-round/);
});

test("quiz markdown editor, phone client and sounds are present", () => {
  const sounds = ["correct", "wrong", "start", "submit", "timeup", "results"];
  for (const s of sounds) {
    assert.equal(existsSync(new URL(`../electron/assets/sounds/${s}.wav`, import.meta.url)), true, `sound ${s}.wav`);
  }
  const client = read("electron/web-client/quiz.js");
  assert.match(client, /api\/quiz\/answer/);
  assert.match(client, /EventSource\(/);
  assert.match(client, /quiz-option/);
  assert.match(client, /quiz-submit/);
  assert.match(client, /passcode/);
  assert.match(client, /color/);
  assert.match(client, /emoji/);
  assert.match(client, /media/);
  assert.match(client, /EMOJIS = \[/);
  assert.match(client, /join-info/);
  assert.match(client, /quiz-delay-text/);
  assert.match(client, /renderRichText/);
  assert.match(client, /quiz-confetti/);
  assert.match(client, /quiz-crown/);
  assert.match(client, /Congratulations/);
  assert.match(client, /quiz-join-title/);
  assert.match(client, /quiz-auto-progress/);
  assert.match(client, /quiz-has-background/);
  assert.match(client, /renderNumberQuestion/);
  assert.match(client, /quiz-number-step/);
  assert.match(client, /Lock in my guess/);
  assert.match(client, /renderNumberResultsPhone/);
  assert.match(client, /quiz-number-target/);
  assert.match(client, /quiz-number-pop/);
  assert.match(client, /quiz-round-card/);
  assert.match(client, /quiz-round-timer-text/);
  assert.match(client, /Round break/);
  assert.match(client, /quiz-round-icon-material/);
  assert.match(client, /quiz-bg-dim/);
  const emojiArray = /const EMOJIS = \[([\s\S]*?)\];/.exec(client);
  assert.ok(emojiArray, "phone emoji list found");
  assert.doesNotMatch(emojiArray![1]!, /👑/, "crown is not a selectable player emoji");
  const questionPart = client.slice(client.indexOf('} else if (phase === "question" && state.question) {'), client.indexOf('} else if (phase === "results") {'));
  assert.match(questionPart, /q\.promptText/, "phone question screen shows the question prompt");
  assert.match(questionPart, /setRichText\(prompt/, "phone question prompt renders inline Markdown");
  assert.doesNotMatch(questionPart, /renderMedia\(/, "phone question screen does not render question media");
  assert.match(client, /OPTION_COLORS/);
  assert.match(client, /option-color-\$\{colorIdx\}/);
  assert.match(questionPart, /style\.setProperty\("--option-color"/);
  const html = read("electron/web-client/quiz.html");
  assert.match(html, /viewport-fit=cover|viewport/);
  assert.match(html, /id="quiz-join"/);
  assert.match(html, /quiz-passcode/);
  assert.match(html, /quiz-color/);
  assert.match(html, /quiz-emoji/);
  assert.doesNotMatch(html, /quiz-password-row|id="quiz-password"/, "phone quiz join must not ask for a workspace sharing password");
  assert.doesNotMatch(client, /quiz-password/, "phone quiz client never reads or sends a sharing password");
  assert.doesNotMatch(client, /passwordSet/, "phone quiz client never shows the sharing password field");
  assert.match(html, /id="quiz-join-title"/);
  const hostCss = read("electron/renderer/styles/quiz.css");
  assert.match(hostCss, /--option-color/);
  assert.match(hostCss, /@keyframes quiz-player-option-pop/);
  assert.match(hostCss, /@keyframes quiz-player-option-shake/);
  assert.match(hostCss, /\.quiz-local-option\.selected/);
  const css = read("electron/web-client/quiz.css");
  assert.match(css, /--option-color/);
  assert.match(css, /\.quiz-option\.selected/);
  assert.match(css, /@keyframes quiz-option-pop/);
  assert.match(css, /@keyframes quiz-option-shake/);
  assert.match(css, /\.quiz-option\.correct/);
  assert.match(css, /\.quiz-option\.wrong/);
  assert.match(css, /min-height:\s*(4[8-9]|[5-9][0-9])px/);
  assert.match(css, /quiz-number-value/);
  assert.match(css, /quiz-number-step/);
  assert.match(css, /@keyframes quiz-number-pop/);
  assert.match(css, /quiz-round-card/);
  assert.match(css, /quiz-has-background/);
  assert.match(css, /quiz-auto-progress/);
  assert.match(css, /html\.quiz-has-background/);
  assert.match(css, /background-size:\s*cover/);
  assert.match(css, /position:\s*fixed/);
  assert.match(css, /safe-area-inset/);
  assert.match(css, /prefers-reduced-motion/);
  const credits = read("CREDITS.md");
  assert.match(credits, /sound effects/i);
  const creditsData = read("electron/renderer/credits-data.js");
  assert.match(creditsData, /sound effects/i);
  const guide = read("docs/guide/docs/11-quiz.md");
  assert.match(guide, /page_type: quiz/i);
  assert.match(guide, /Join|phone/i);
});

test("closest-number editor exposes number format, input style and proximity scoring; host/phone render them", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/renderer/styles/quiz.css");
  const phoneCss = read("electron/web-client/quiz.css");
  for (const token of ["quiz-number-input-style", "quiz-number-thousands", "quiz-number-decimals", "quiz-number-scoring", "numberSliderRange", "formatGuessNumber", "quiz-player-number-slider", "quiz-player-number-proximity"]) {
    assert.match(pages, new RegExp(token));
  }
  assert.match(phone, /formatGuessNumber/);
  assert.match(phone, /quiz-number-slider/);
  assert.match(phone, /quiz-number-proximity/);
  assert.match(phone, /nr\.thousands !== false/);
  assert.match(css, /\.quiz-number-slider/);
  assert.match(phoneCss, /\.quiz-number-slider/);
});

test("closest-number slider updates the visible value and hides redundant stepper buttons", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/renderer/styles/quiz.css");
  // The host gallery treats `value`/`checked`/`disabled` as DOM properties, so inputs are actually initialized.
  assert.match(read("electron/renderer/features/app-runtime.ts"), /\["checked", "disabled", "selected"\].*k === "value"/, "host el() helper sets input value/checked/disabled as properties");
  // The number display is a real input field that follows the slider while dragging.
  assert.match(pages, /class: "quiz-player-number-value quiz-number-value quiz-number-input"/);
  assert.match(pages, /oninput: \(e: any\) => setLocalNumber\(e\.target\.value\)/);
  assert.match(pages, /const hostControls = localOnly \|\| !!hostLocalPlayer/);
  assert.match(pages, /hostControls && isSlider/);
  assert.match(pages, /hostControls && !isSlider[\s\S]{0,60}quiz-player-number-controls/);
  // Phone: the slider has its own value field, no ± buttons next to it.
  const phoneNumber = phone.slice(phone.indexOf("function renderNumberQuestion("), phone.indexOf("function popNumber("));
  assert.match(phoneNumber, /if \(document.activeElement !== display\) display.value = String\(numberValue\)/, "slider input updates its value field");
  assert.match(phoneNumber, /isSlider \? \[\] : \[minus, plus\]/, "slider mode hides the ± buttons");
  assert.match(css, /max-height:\s*100%/, "host card bounds its content to the screen");
});

test("host presentation scales content to the available size via container query units instead of scrolling", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const css = read("electron/renderer/styles/quiz.css");
  // Question and lobby cards wrap their content in a size container that fills the card.
  assert.match(pages, /class: "quiz-player-card quiz-pop quiz-question-card" \}\);\s+const cardBody = el\("div", \{ class: "quiz-player-fit" \}\);/);
  assert.match(pages, /const card = el\("div", \{ class: "quiz-player-card quiz-pop" \}\);\s+const cardBody = el\("div", \{ class: "quiz-player-fit" \}\);/);
  assert.match(css, /\.quiz-player-fit \{ container:\s*quizcard \/ size;/);
  // Content inside the card sizes itself from the card's own width/height (cqi/cqh), not the viewport.
  for (const sel of ["quiz-player-question-prompt", "quiz-player-prompt-paragraph", "quiz-player-option", "quiz-player-media"]) {
    assert.match(css, new RegExp(`\\.quiz-player-fit \\.${sel}[^{}]*\\{[^}]*(cqi|cqh|cqb)`), `${sel} scales with the container`);
  }
  // Media takes the leftover height instead of a fixed viewport cap.
  assert.match(css, /\.quiz-player-fit > \.quiz-player-media \{ flex: 1 1 0;/);
  // No scroll boxes inside the question card: text, media and options shrink to fit.
  assert.doesNotMatch(css, /quiz-player-(question-prompt|prompt-paragraph|options|media)[^{]*\{[^}]*(overflow:\s*(auto|scroll)|max-height:\s*\d+vh)/, "no inner scroll boxes / viewport caps on host question content");
  assert.match(css, /@container quizcard \(max-width:/, "container query picks the options grid columns from the card width");
  assert.match(css, /@container quizcard \(max-height:/, "container query tightens short cards");
});

test("round icon uses the shared page icon picker (all emoji, search) and host number screen stays uncluttered", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const picker = read("electron/renderer/features/icon-picker.ts");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/renderer/styles/quiz.css");
  // Round icon button opens the bulk page-icon picker (same ALL_EMOJIS grid with search).
  assert.match(pages, /quiz-round-icon-btn/);
  assert.match(pages, /openBulkIconPicker\(/);
  assert.match(picker, /ALL_EMOJIS/);
  assert.match(picker, /icon-search/);
  // Host number screen: no detailed hint line and no "type on your phone" wall of text.
  assert.doesNotMatch(pages, /Increments of \$\{step\}/);
  assert.doesNotMatch(pages, /Type your guess on your phone/);
  assert.match(pages, /class: "quiz-player-number-value quiz-number-value" \}, fmtN\(current\)\)/);
  // Phone: short hint text and the join emoji picker offers all emoji with search.
  assert.doesNotMatch(phone, /Increments of \$\{fmt\(step\)\}/);
  assert.match(phone, /numberGuessHint|Guess the number/);
  assert.match(phone, /quiz-emoji-search/);
  assert.match(phone, /\/quiz-emojis\.json/);
  assert.match(read("electron/web-client/quiz.html"), /id="quiz-emoji-search"/);
  assert.match(read("electron/web-server/server.js"), /p === "\/quiz-emojis\.json"/);
  // Hint lines are not duplicated CSS clutter.
  assert.match(css, /\.quiz-player-number-hint/);
});

test("host quiz presentation has a 'Join as a player' button that opens the shared page icon picker for name and emoji", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const picker = read("electron/renderer/features/icon-picker.ts");
  const room = read("electron/web-server/quiz-room.js");
  const css = read("electron/renderer/styles/quiz.css");
  // The page-icon picker can run as a standalone emoji picker (no element/icon write).
  assert.match(picker, /function openEmojiPicker/);
  assert.match(picker, /const emojiOnly = iconPicker\.mode === "emoji"/);
  assert.match(picker, /ALL_EMOJIS/);
  assert.match(picker, /EMOJI_KEYWORDS\[e\]/);
  // Host lobby offers joining as a player from the presenting screen.
  assert.match(pages, /quiz-player-join-player-btn/);
  assert.match(pages, /openEmojiPicker\?\.\(/);
  assert.match(pages, /addPlayer\("host-local", clean, "#4f8cff", emoji\)/);
  assert.match(pages, /submitAnswer\(playerId, stateSnapshot\.question\.id/);
  // The host-local player goes through the same room model as LAN players
  // (addPlayer normalises the emoji; submitAnswer takes the player id).
  assert.match(room, /function addPlayer\(id, name, color, emoji\)/);
  assert.match(room, /function submitAnswer\(playerId/);
  // Styling for the button lives with the other host controls.
  assert.match(css, /\.quiz-player-join-player-btn/);
});

test("questions open with a question-type transition overlay on the host and phones", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const phoneHtml = read("electron/web-client/quiz.html");
  const hostCss = read("electron/renderer/styles/quiz.css");
  const phoneCss = read("electron/web-client/quiz.css");

  // Host: an intro card naming the question type, animated in and out, shown
  // while state.introUntil is in the future and removed when it passes.
  assert.match(pages, /quiz-intro-overlay/);
  assert.match(pages, /quiz-intro-card/);
  assert.match(pages, /quiz-intro-leaving/);
  assert.match(pages, /introUntil/);
  assert.match(pages, /Single answer/);
  assert.match(pages, /Multiple answers/);
  assert.match(pages, /Closest number/);
  assert.match(hostCss, /\.quiz-intro-overlay/);
  assert.match(hostCss, /\.quiz-intro-card/);
  assert.match(hostCss, /@keyframes quiz-intro-in/);
  assert.match(hostCss, /@keyframes quiz-intro-out/);
  assert.match(hostCss, /@keyframes quiz-intro-badge-pop/);
  // reduced motion turns the animations off.
  assert.match(hostCss, /reduced-motion[^\n]*animation:\s*none\s*!important/);

  // Phones: the same transition, anchored to a dedicated overlay element.
  assert.match(phoneHtml, /id="quiz-intro"/);
  assert.match(phone, /quiz-intro/);
  assert.match(phone, /introUntil/);
  assert.match(phoneCss, /\.quiz-intro/);
  assert.match(phoneCss, /@keyframes quiz-intro-in/);
  assert.match(phoneCss, /@keyframes quiz-intro-out/);
});

test("quiz settings expose a Question intro animation toggle (quiz_intro_animate)", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  assert.match(pages, /Question intro animation/);
  assert.match(pages, /quiz_intro_animate/);
});

test("number question answer experience: phone stepper shows the number text, host slider has no stray stepper input, slider view class resets", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");

  // Phone stepper: the value display is a div (or text) that is actually
  // written by sync() — not display.value on a div.
  const numFn = phone.slice(phone.indexOf("function renderNumberQuestion("), phone.indexOf("function popNumber("));
  assert.match(numFn, /display\.textContent\s*=/, "stepper display updates textContent");
  assert.doesNotMatch(numFn, /if \(document\.activeElement !== display\) display\.value = String\(numberValue\);\s*\n\s*if \(slider\)/, "sync() must not assign .value to the stepper display div");
  assert.match(numFn, /setValueText|renderValue|updateDisplay/);

  // Host slider: the numeric input under the slider is the single big value
  // field; the extra stepper input is only rendered in stepper mode.
  assert.match(pages, /hostControls && !isSlider\s*\n?\s*\? \(\(\) => \{\s*\n\s*const input = el\("input", \{\s*\n\s*class: "quiz-player-number-input quiz-number-input"/);

  // Phone slider-only compact layout must not stick around on later screens.
  assert.match(phone, /quiz-slider-view",\s*(?:false|phase|(?:q\.type|ask) === "number" && q\.input === "slider")/);
  assert.match(phone, /function clearNumberView|body\.classList\.remove\("quiz-slider-view"\)/);

  // Host that is not playing a local player does not show a bogus "0" guess
  // panel: it hints to guess on phones instead and lists who answered.
  assert.match(pages, /quiz-player-number-waiting/);
  assert.match(pages, /!hostControls\s*\n?\s*\? el\("div", \{ class: "quiz-player-number quiz-player-number-waiting quiz-pop"/);
  assert.match(pages, /: el\("div", \{ class: `quiz-player-number quiz-pop\$\{isSlider/);
});

test("phone join picks the player emoji with a single button that opens the emoji picker sheet", () => {
  const html = read("electron/web-client/quiz.html");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/web-client/quiz.css");
  // One button on the join form replaces the always-visible search + grid.
  assert.match(html, /id="quiz-emoji-btn"/);
  assert.match(html, /id="quiz-emoji-picker"/);
  assert.match(html, /id="quiz-emoji-search"/);
  assert.match(html, /id="quiz-emoji"/);
  // The picker sheet is hidden until the button is pressed.
  assert.match(html, /id="quiz-emoji-picker"[^>]*hidden/);
  assert.match(html, /id="quiz-emoji-btn"[^>]*aria-haspopup="dialog"/);
  // The button shows the chosen emoji and opens/closes the picker.
  assert.match(phone, /quiz-emoji-btn/);
  assert.match(phone, /quiz-emoji-picker/);
  assert.match(phone, /function openEmojiPicker|function toggleEmojiPicker|openEmojiPicker\(\)/);
  // Choosing an emoji closes the picker.
  assert.match(phone, /closeEmojiPicker\(\)/);
  // Styling for the button and the sheet overlay.
  assert.match(css, /\.quiz-emoji-btn/);
  assert.match(css, /\.quiz-emoji-picker/);
});

test("host present lobby is a two-column layout: quiz name + join info + joined players left, QR right", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const css = read("electron/renderer/styles/quiz.css");
  const lobby = pages.slice(pages.indexOf('} else if (s.phase === "lobby") {'), pages.indexOf('} else if (s.phase === "question" && q) {'));
  // Two columns: left column (title, join details, roster) and right column (QR).
  assert.match(lobby, /quiz-lobby-grid/);
  assert.match(lobby, /quiz-lobby-left/);
  assert.match(lobby, /quiz-lobby-right/);
  assert.match(lobby, /quiz-lobby-title/);
  assert.match(lobby, /pageData\.title/);
  // The big quiz name replaces the generic "Get ready!" heading.
  assert.doesNotMatch(lobby, /"Get ready!"/);
  // QR sits in the right column; URL + passcode + roster stay left.
  assert.match(lobby, /right\.append\(qrBox[^)]*\)/);
  assert.match(lobby, /qrBox\.innerHTML = s\.qrSvg/);
  assert.match(lobby, /left\.append\(el\("div", \{ class: "quiz-player-join-url" \}/);
  assert.match(lobby, /el\("div", \{ class: "quiz-player-passcode" \}/);
  assert.match(lobby, /left\.append\(roster\)/);
  assert.match(lobby, /cardBody\.append\(el\("div", \{ class: "quiz-lobby-grid" \}, left, right\)\)/);
  // Less clutter: the "N questions · sound on/off" line and the long
  // scan/enter hints are gone from the lobby.
  assert.doesNotMatch(lobby, /sound \$\{soundsOn/);
  assert.doesNotMatch(lobby, /Scan the QR code to include the passcode automatically/);
  // CSS: grid with QR right column, big title.
  assert.match(css, /\.quiz-lobby-grid[^{]*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
  assert.match(css, /\.quiz-lobby-right\s*\{/);
  assert.match(css, /\.quiz-lobby-title\s*\{[^}]*font-size:\s*clamp\(/);
});

test("question results show a summary: the correct answer, the answer distribution and who picked each option", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/renderer/styles/quiz.css");
  const phoneCss = read("electron/web-client/quiz.css");

  assert.match(pages, /questionSummary/);
  assert.match(pages, /renderQuestionSummaryHost/);
  assert.match(pages, /quiz-question-summary/);
  assert.match(pages, /quiz-summary-option/);
  assert.match(pages, /quiz-summary-bar/);
  assert.match(pages, /quiz-summary-picker/);
  assert.match(pages, /data-correct/);
  // The scoreboard is still rendered alongside the summary.
  assert.match(pages, /renderQuestionSummaryHost\(s, q\)/);

  // Phone: compact distribution as well.
  assert.match(phone, /questionSummary/);
  assert.match(phone, /renderQuestionSummaryPhone/);
  assert.match(phone, /quiz-summary-option/);
  assert.match(phoneCss, /\.quiz-summary-option/);

  // CSS: bars + correct highlight + player chips.
  assert.match(css, /\.quiz-summary-option/);
  assert.match(css, /\.quiz-summary-option\.correct/);
  assert.match(css, /\.quiz-summary-bar/);
  assert.match(css, /\.quiz-summary-picker/);
});

test("finished screen celebrates the top 3 one by one (3rd, 2nd, winner) then reveals the rest with points", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const css = read("electron/renderer/styles/quiz.css");
  const phoneCss = read("electron/web-client/quiz.css");

  assert.match(pages, /quiz-podium/);
  assert.match(pages, /quiz-podium-step/);
  assert.match(pages, /quiz-podium-place/);
  assert.match(pages, /quiz-podium-place-\$\{i \+ 1\}/);
  assert.match(pages, /quiz-podium-winner/);
  assert.match(pages, /podiumParts/);
  // Introduced in reverse order: 3rd, 2nd, then the winner.
  assert.match(pages, /place\(2, "🥉", "3rd place"\), place\(1, "🥈", "2nd place"\), place\(0, "🏆", "Winner"\)/);
  assert.match(pages, /quiz-podium-rest/);
  assert.match(pages, /renderPodiumHost|buildPodium|podiumSteps/);
  assert.match(css, /\.quiz-podium-step/);
  assert.match(css, /\.quiz-podium-place/);
  assert.match(css, /@keyframes quiz-podium-in/);

  // Phones also celebrate the podium then show the rest.
  assert.match(phone, /quiz-podium/);
  assert.match(phoneCss, /\.quiz-podium-step/);
});

test("quiz side panel is a preview: settings live in dialogs and the panel keeps Test quiz / Test from here", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const css = read("electron/renderer/styles/quiz.css");
  // The side panel no longer embeds the quiz-wide settings form.
  assert.match(pages, /quiz-preview-settings-bar/);
  assert.match(pages, /quiz-open-settings/);
  assert.match(pages, /openQuizSettingsDialog/);
  assert.match(pages, /quiz-settings-dialog-backdrop/);
  assert.match(pages, /quiz-settings-dialog/);
  // Quiz-wide settings dialog keeps sound/intro/speed/auto-advance/defaults/background.
  for (const token of ["quiz_sounds", "quiz_intro_animate", "quiz_speed_bonus", "quiz_auto_advance", "quiz_default_time", "quiz_default_delay", "quiz_auto_advance_seconds", "quiz_scoring", "quiz_shuffle_questions", "quiz_shuffle_answers", "quiz_background"]) {
    assert.match(pages, new RegExp(token), token);
  }
  assert.match(pages, /quiz_shuffle_questions/);
  // Per-question settings live in the question settings dialog.
  assert.match(pages, /openQuestionSettingsDialog/);
  assert.match(pages, /quiz-open-question-settings/);
  assert.match(pages, /Question settings/);
  assert.match(pages, /quiz-preview-rendered|quiz-preview-round-preview/);
  // Round settings live in their own dialog.
  assert.match(pages, /openRoundSettingsDialog/);
  assert.match(pages, /quiz-open-round-settings/);
  assert.match(css, /\.quiz-preview-settings-bar/);
  assert.match(css, /\.quiz-settings-dialog/);
  // Test a question without starting the quiz: Test from here opens test mode at that question.
  assert.match(pages, /testMode: true, startIndex: testStartQuestion/);
  assert.match(pages, /quiz-test-quiz-btn/);
  assert.match(pages, /testMode: true/);
  // Test mode panel: simulated players.
  assert.match(pages, /quiz-test-panel/);
  assert.match(pages, /quiz-test-add-player/);
  assert.match(pages, /quiz-test-all-answer/);
  assert.match(pages, /quiz-test-restart/);
  assert.match(pages, /sim-answer/);
  assert.match(pages, /sim-add/);
  assert.match(css, /\.quiz-test-panel/);
});

test("ordering and date question types are wired into the editor, host, phone and guide", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const phoneCss = read("electron/web-client/quiz.css");
  const accordion = read("electron/renderer/features/slides-accordion.ts");
  const fuzzy = read("electron/renderer/features/fuzzy-view.ts");
  const hostCss = read("electron/renderer/styles/quiz.css");
  const guide = read("docs/guide/docs/11-quiz.md");
  // Question type select offers both new types.
  assert.match(pages, /value: "ordering"[\s\S]{0,80}Put in order/);
  assert.match(pages, /value: "date"[\s\S]{0,80}Pick a date/);
  assert.match(pages, /quiz-ordering-items/);
  assert.match(pages, /quiz-ordering-scoring/);
  assert.match(pages, /quiz-date-precision/);
  assert.match(pages, /quiz-date-answer/);
  assert.match(pages, /quiz-date-scoring/);
  // Host renders ordering list (drag handles + drag-and-drop, no ↑/↓ buttons) and the date wheel picker.
  assert.match(pages, /renderOrderingResultsHost/);
  assert.match(pages, /renderDateResultsHost/);
  assert.match(pages, /quiz-local-ordering-item/);
  assert.match(pages, /quiz-player-ordering-handle/);
  assert.match(pages, /quiz-player-date-wheel/);
  assert.match(pages, /formatDateAnswer/);
  assert.doesNotMatch(pages, /quiz-player-ordering-move/);
  // Phone client renders ordering list (drag handles + drag-and-drop, no ↑/↓ buttons) + date wheels and results.
  assert.match(phone, /renderOrderingQuestion/);
  assert.match(phone, /renderDateQuestion/);
  assert.match(phone, /renderOrderingResultsPhone/);
  assert.match(phone, /renderDateResultsPhone/);
  assert.match(phone, /quiz-ordering-handle/);
  assert.match(phone, /quiz-date-wheel/);
  assert.doesNotMatch(phone, /quiz-ordering-move/);
  assert.match(phoneCss, /\.quiz-ordering-row/);
  assert.match(phoneCss, /\.quiz-ordering-handle/);
  assert.match(phoneCss, /\.quiz-date-wheel/);
  // The date picker shows exactly one column per part of the question's precision.
  assert.match(phone, /pickerColumns/);
  assert.doesNotMatch(phone, /const fieldOrder = \["century", "decade", "year", "month", "day"\]/);
  assert.match(pages, /datePickerState\(pickerQ, localDateDraft\)/);
  // Accordion + fuzzy preview know the new types.
  assert.match(accordion, /q\.type === "ordering"/);
  assert.match(accordion, /q\.type === "date"/);
  assert.match(accordion, /quiz-ordering-edit-note/);
  assert.match(accordion, /quiz-date-edit-note/);
  assert.match(fuzzy, /Put in order/);
  assert.match(fuzzy, /Pick a date/);
  assert.match(hostCss, /\.quiz-player-ordering-item/);
  assert.match(hostCss, /\.quiz-player-date-wheel/);
  // Guide documents both types, scoring and the settings dialog.
  assert.match(guide, /Put these in the right order|Put in order/i);
  assert.match(guide, /Only correct order gets points/i);
  assert.match(guide, /Points by correct order items/);
  assert.match(guide, /Pick a date/);
  assert.match(guide, /century`, `decade`, `year`, `month`/);
  assert.match(guide, /Test mode|Test from here/i);
});

test("round continue vote: quiz setting, host vote progress and phone Ready button are wired", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const phoneCss = read("electron/web-client/quiz.css");
  const hostCss = read("electron/renderer/styles/quiz.css");
  const server = read("electron/web-server/server.js");
  const guide = read("docs/guide/docs/11-quiz.md");
  assert.match(pages, /quiz_round_vote/);
  assert.match(pages, /Players can vote to continue rounds/);
  assert.match(pages, /quiz-round-votes/);
  assert.match(pages, /quiz-round-voters/);
  assert.match(pages, /votedRound/);
  assert.match(phone, /api\/quiz\/vote-round/);
  assert.match(phone, /quiz-vote-continue/);
  assert.match(phone, /Ready to continue/);
  assert.match(phone, /votedRound/);
  assert.match(phoneCss, /\.quiz-vote-continue/);
  assert.match(hostCss, /\.quiz-round-voters/);
  assert.match(server, /\/api\/quiz\/vote-round/);
  assert.match(guide, /vote to continue/i);
  assert.match(guide, /quiz_round_vote/);
});

test("memory question type: show content first, then ask — wired into editor, host, phone, guide and AI skill", () => {
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const phone = read("electron/web-client/quiz.js");
  const phoneCss = read("electron/web-client/quiz.css");
  const hostCss = read("electron/renderer/styles/quiz.css");
  const accordion = read("electron/renderer/features/slides-accordion.ts");
  const fuzzy = read("electron/renderer/features/fuzzy-view.ts");
  const guide = read("docs/guide/docs/11-quiz.md");
  const aiGuide = read("electron/ai-feature-guide.js");
  // Editor: question type option, show time + ask type controls, memory settings section, preview.
  assert.match(pages, /value: "memory"[\s\S]{0,60}Memory/);
  assert.match(pages, /quiz-memory-show-time/);
  assert.match(pages, /quiz-memory-ask-type/);
  assert.match(pages, /quiz-memory-settings/);
  assert.match(pages, /quiz-preview-memory/);
  // Host: memory show screen with countdown + reveal button, then the ask type.
  assert.match(pages, /quiz-memory-card/);
  assert.match(pages, /quiz-memory-timer-fill/);
  assert.match(pages, /memory-show-countdown/);
  assert.match(pages, /skip-show/);
  assert.match(pages, /quiz-memory-reveal-btn/);
  assert.match(pages, /quizAskType/);
  // Phone: memory show screen (text + media + countdown), ask type rendering.
  assert.match(phone, /memoryShowActive/);
  assert.match(phone, /quiz-memory-card/);
  assert.match(phone, /quiz-memory-media-item/);
  assert.match(phone, /questionAskType/);
  assert.match(phoneCss, /\.quiz-memory-image/);
  assert.match(hostCss, /\.quiz-memory-card/);
  // Accordion + fuzzy preview know memory.
  assert.match(accordion, /quizAskType/);
  assert.match(accordion, /Memory/);
  assert.match(fuzzy, /quizAskType/);
  assert.match(fuzzy, /Memory/);
  // Guide documents the memory type.
  assert.match(guide, /Memory \(👀\)|memory question/i);
  assert.match(guide, /"type": "memory"/);
  assert.match(guide, /showTime/);
  assert.match(guide, /askType/);
  // AI skill documents it.
  assert.match(aiGuide, /"type": \\"memory\\"|type: \\"memory\\"/);
  assert.match(aiGuide, /askType/);
  assert.match(aiGuide, /showTime/);
});
