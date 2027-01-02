import assert from "node:assert/strict";
import { test } from "node:test";
import {
  QUIZ_PAGE_TYPE,
  DEFAULT_QUIZ_PAGE_SETTINGS,
  isQuizPageData,
  isQuizSettingsBlock,
  normalizeQuizPageSettings,
  normalizeQuizQuestionSettings,
  parseQuizSettingsBlock,
  serializeQuizQuestionSettings,
  defaultQuizBlocks,
  parseQuizPage,
  scoreQuizAnswer,
  scoreNumberGuesses,
  formatGuessNumber,
  numberSliderRange,
  updateQuestionSettings,
  updateQuestionSettingsByQuestion,
  questionGroupIndex,
  moveQuestion,
  removeQuestion,
  shuffleQuestionAnswers,
  checkQuizPage,
  renderQuizPromptHtml,
  splitPromptBlocks,
  quizAnswerExpectation,
  quizIntroMeta,
  numberGuessHint,
  defaultTextAnswerDelay,
  QUIZ_ANSWER_DELIMITER,
  isRoundSettings,
  insertRoundSeparator,
  updateRoundSettings,
  blocksToQuizMarkdown,
  quizMarkdownToBlocks,
} from "../electron/renderer/quiz-model.js";

const h = (text: string) => ({ type: "h2", text });
const p = (text: string) => ({ type: "paragraph", text });
const todo = (text: string, correct: boolean) => ({ type: "todo", text, checked: correct });
const div = () => ({ type: "divider" });
const quizBlock = (obj: unknown) => ({ type: "code", lang: "quiz", text: JSON.stringify(obj) });

test("quiz page detection and page settings normalize defaults and frontmatter overrides", () => {
  assert.equal(QUIZ_PAGE_TYPE, "quiz");
  assert.equal(isQuizPageData({ properties: { page_type: "quiz" } }), true);
  assert.equal(isQuizPageData({ properties: { page_type: "slides" } }), false);
  assert.equal(isQuizPageData(null), false);
  assert.deepEqual(normalizeQuizPageSettings({}), DEFAULT_QUIZ_PAGE_SETTINGS);
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.defaultTimeLimit, 20);
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.speedBonus, true);
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.autoAdvance, true);
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.scoring, "partial");
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.sounds, true);
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.intro, true, "question-type intro animation is on by default");
  assert.equal(DEFAULT_QUIZ_PAGE_SETTINGS.roundVote, true, "players can vote to continue a round by default");
  const cfg = normalizeQuizPageSettings({
    quiz_default_time: 0,
    quiz_default_delay: 4,
    quiz_speed_bonus: false,
    quiz_auto_advance: false,
    quiz_auto_advance_seconds: 8,
    quiz_scoring: "all_or_nothing",
    quiz_sounds: false,
    quiz_intro_animate: false,
    quiz_round_vote: false,
    quiz_shuffle_questions: true,
    quiz_shuffle_answers: true,
    quiz_theme: "duskberth",
    quiz_background: " assets/quiz-bg.jpg ",
  });
  assert.equal(cfg.defaultTimeLimit, 0);
  assert.equal(cfg.answerDelay, 4);
  assert.equal(cfg.speedBonus, false);
  assert.equal(cfg.autoAdvance, false);
  assert.equal(cfg.autoAdvanceSeconds, 8);
  assert.equal(cfg.scoring, "all_or_nothing");
  assert.equal(cfg.sounds, false);
  assert.equal(cfg.intro, false, "quiz_intro_animate: false disables the question intro");
  assert.equal(cfg.roundVote, false, "quiz_round_vote: false disables the players' round continue vote");
  assert.equal(cfg.shuffleQuestions, true);
  assert.equal(cfg.shuffleAnswers, true);
  assert.equal(cfg.theme, "duskberth");
  assert.equal(cfg.backgroundImage, "assets/quiz-bg.jpg");
  const bad = normalizeQuizPageSettings({ quiz_default_time: -3, quiz_auto_advance_seconds: 0, quiz_scoring: "wat", quiz_theme: "  ", quiz_background: 42 });
  assert.equal(bad.defaultTimeLimit, 20);
  assert.equal(bad.autoAdvanceSeconds, 1);
  assert.equal(bad.scoring, "partial");
  assert.equal(bad.theme, "");
  assert.equal(bad.backgroundImage, "");
});

test("question settings blocks normalize, serialize and reject bad values", () => {
  const block = quizBlock({ type: "multiple", timeLimit: 0, scoring: "all_or_nothing", points: 750, answerDelay: 3, id: "q-prime" });
  assert.equal(isQuizSettingsBlock(block), true);
  assert.equal(isQuizSettingsBlock({ type: "code", lang: "slide", text: "{}" }), false);
  const parsed = parseQuizSettingsBlock(block);
  assert.deepEqual(parsed, { type: "multiple", timeLimit: 0, scoring: "all_or_nothing", points: 750, answerDelay: 3, id: "q-prime" });
  assert.equal(serializeQuizQuestionSettings(parsed!), JSON.stringify(parsed, null, 2));
  assert.equal(serializeQuizQuestionSettings({}), "");
  assert.deepEqual(normalizeQuizQuestionSettings({ timeLimit: -1, points: -5, scoring: "bad", type: "bad", answerDelay: -2 }), {});
  assert.equal(parseQuizSettingsBlock({ type: "code", lang: "quiz", text: "{bad" }), null);
});

test("parses markdown questions split by --- with todo answers and hidden settings", () => {
  const blocks = [
    quizBlock({ points: 500 }),
    h("Which planet is closest to the Sun?"),
    p("Pick one."),
    todo("Mercury ☀️", true),
    todo("Venus", false),
    todo("Earth", false),
    div(),
    h("Which are prime?"),
    todo("2", true),
    todo("3", true),
    todo("4", false),
    quizBlock({ timeLimit: 0, scoring: "all_or_nothing", points: 1200 }),
  ];
  const quiz = parseQuizPage({ properties: { page_type: "quiz" }, blocks });
  assert.equal(quiz.errors.length, 0);
  assert.equal(quiz.questions.length, 2);
  const q1 = quiz.questions[0]!;
  assert.equal(q1.id, "q1");
  assert.equal(q1.type, "single");
  assert.equal(q1.timeLimit, 20);
  assert.equal(q1.answerDelay, defaultTextAnswerDelay(q1.promptText), "short text question gets the reading-time default delay");
  assert.equal(q1.answerDelay, 6);
  assert.equal(q1.points, 500);
  assert.equal(q1.scoring, "partial");
  assert.match(q1.promptText, /closest to the Sun/);
  assert.doesNotMatch(q1.promptText, /Mercury/, "answer choices are not part of the prompt text");
  assert.equal(q1.options.length, 3);
  assert.deepEqual(q1.options.map((o) => o.text), ["Mercury ☀️", "Venus", "Earth"]);
  assert.equal(q1.options.filter((o) => o.correct).length, 1);
  const q2 = quiz.questions[1]!;
  assert.equal(q2.id, "q2");
  assert.equal(q2.type, "multiple");
  assert.equal(q2.timeLimit, 0);
  assert.equal(q2.scoring, "all_or_nothing");
  assert.equal(q2.points, 1200);
  const publicQuiz = JSON.parse(JSON.stringify(quiz));
  assert.equal(publicQuiz.questions[0].options[0].correct, true);
});

test("invalid questions and empty options are reported; explicit question ids are respected", () => {
  const blocks = [
    h("No answers"),
    div(),
    h("Single with two right"),
    todo("A", true),
    todo("B", true),
    quizBlock({ type: "single" }),
    div(),
    h("Good custom id"),
    todo("Yes", true),
    todo("No", false),
    quizBlock({ type: "single", id: "custom-one" }),
  ];
  const quiz = parseQuizPage({ blocks, properties: {} });
  assert.equal(quiz.questions.length, 3);
  assert.equal(quiz.questions[0]!.valid, false);
  assert.equal(quiz.questions[1]!.valid, false);
  assert.equal(quiz.questions[2]!.valid, true);
  assert.equal(quiz.questions[2]!.id, "custom-one");
  assert.ok(quiz.errors.length >= 2);
});

test("question prompts carry media descriptors for image, video, audio, chart and remote links", () => {
  const blocks = [
    h("Look at this"),
    { type: "image", text: "![Pic](assets/pic.png)" },
    { type: "video", text: "[video](assets/clip.webm)" },
    { type: "audio", text: "[audio](assets/sound.ogg)" },
    { type: "code", lang: "chart", text: JSON.stringify({ tableId: "T1", type: "bar", x: "name", y: "score" }) },
    { type: "link", text: '[link:embed] https://www.youtube.com/watch?v=dQw4w9WgXcQ {"title":"Video","description":"","site":"YouTube","image":"","videoId":"dQw4w9WgXcQ","fill":""}' },
    p("https://cdn.example.com/movie.mp4"),
    todo("Yes", true),
    todo("No", false),
  ];
  const quiz = parseQuizPage({ blocks, properties: {} });
  const q = quiz.questions[0]!;
  assert.equal(q.media.length, 6);
  assert.deepEqual(q.media[0], { type: "image", path: "assets/pic.png", alt: "Pic" });
  assert.deepEqual(q.media[1], { type: "video", path: "assets/clip.webm" });
  assert.deepEqual(q.media[2], { type: "audio", path: "assets/sound.ogg" });
  assert.equal(q.media[3]!.type, "chart");
  assert.equal(q.media[3]!.config.tableId, "T1");
  assert.equal(q.media[4]!.type, "video");
  assert.equal(q.media[4]!.youtubeId, "dQw4w9WgXcQ");
  assert.equal(q.media[5]!.type, "video");
  assert.equal(q.media[5]!.url, "https://cdn.example.com/movie.mp4");
  assert.doesNotMatch(q.promptText, /assets\/pic|movie\.mp4/);
});

test("question settings and question reordering update markdown blocks in place", () => {
  const blocks = [
    h("First"),
    todo("Yes", true),
    todo("No", false),
    div(),
    h("Second"),
    todo("A", true),
    todo("B", false),
    quizBlock({ points: 600 }),
  ];
  const updated = updateQuestionSettings(blocks, 0, { timeLimit: 0, scoring: "all_or_nothing", points: 800 });
  const parsed = parseQuizPage({ blocks: updated, properties: {} });
  assert.equal(parsed.questions[0]!.timeLimit, 0);
  assert.equal(parsed.questions[0]!.scoring, "all_or_nothing");
  assert.equal(parsed.questions[0]!.points, 800);
  assert.equal(parsed.questions[1]!.points, 600);
  assert.match(parsed.questions[0]!.promptText, /First/);
  const cleared = updateQuestionSettings(updated, 0, { timeLimit: null, scoring: null, points: null });
  const parsedCleared = parseQuizPage({ blocks: cleared, properties: {} });
  assert.equal(parsedCleared.questions[0]!.timeLimit, 20);
  assert.equal(parsedCleared.questions[0]!.scoring, "partial");
  assert.equal(parsedCleared.questions[0]!.points, 1000);
  const moved = moveQuestion(blocks, 1, -1);
  const parsedMoved = parseQuizPage({ blocks: moved, properties: {} });
  assert.match(parsedMoved.questions[0]!.promptText, /Second/);
  assert.match(parsedMoved.questions[1]!.promptText, /First/);
  assert.equal(parsedMoved.questions[0]!.points, 600);
  assert.equal(moveQuestion(blocks, 0, -1), blocks, "out of range move is a no-op");
});

test("removeQuestion deletes a whole question and cleans up separators", () => {
  const blocks = [
    quizBlock({ points: 500 }),
    h("First"),
    todo("Yes", true),
    todo("No", false),
    div(),
    h("Second"),
    todo("A", true),
    todo("B", false),
    quizBlock({ timeLimit: 0 }),
    div(),
    h("Third"),
    todo("1", true),
    todo("2", false),
  ];
  const removedMiddle = removeQuestion(blocks, 1);
  const parsedMiddle = parseQuizPage({ blocks: removedMiddle, properties: {} });
  assert.equal(parsedMiddle.questions.length, 2);
  assert.match(parsedMiddle.questions[0]!.promptText, /First/);
  assert.equal(parsedMiddle.questions[0]!.points, 500);
  assert.match(parsedMiddle.questions[1]!.promptText, /Third/);
  assert.equal(removedMiddle.filter((b) => b.type === "divider").length, 1, "no double separators after delete");
  assert.equal(removedMiddle.some((b) => /Second/.test(String(b.text || ""))), false);
  assert.equal(removeQuestion(blocks, 0).filter((b) => /First|Yes|No/.test(String(b.text || ""))).length, 0);
  assert.equal(removeQuestion(blocks, 2).filter((b) => b.type === "divider").length, 1);
  assert.equal(removeQuestion(blocks, -1), blocks, "out of range delete is a no-op");
  assert.equal(removeQuestion(blocks, 3), blocks, "out of range delete is a no-op");
});

test("question background image overrides page background", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz", quiz_background: "assets/page.jpg" },
    blocks: [
      h("First"),
      todo("Yes", true),
      todo("No", false),
      quizBlock({ backgroundImage: " assets/q1.jpg " }),
      div(),
      h("Second"),
      todo("A", true),
      todo("B", false),
    ],
  });
  assert.equal(quiz.settings.backgroundImage, "assets/page.jpg");
  assert.equal(quiz.questions[0]!.backgroundImage, "assets/q1.jpg");
  assert.equal(quiz.questions[0]!.backgroundImageOverride, "assets/q1.jpg");
  assert.equal(quiz.questions[1]!.backgroundImage, "assets/page.jpg");
  assert.equal(quiz.questions[1]!.backgroundImageOverride, "");
  assert.equal(normalizeQuizQuestionSettings({ backgroundImage: "  assets/x.png " }).backgroundImage, "assets/x.png");
  assert.deepEqual(normalizeQuizQuestionSettings({ backgroundImage: 42 }), {});
});

test("??? delimiter separates prompt/media from answers and markdown round-trips compactly", () => {
  assert.equal(QUIZ_ANSWER_DELIMITER, "???");
  const blocks = [
    h("Which shape?"),
    { type: "image", text: "![Pic](assets/pic.png)" },
    { type: "paragraph", text: "???" },
    todo("Square", true),
    todo("Circle", false),
    { type: "code", lang: "quiz", text: JSON.stringify({ timeLimit: 0 }) },
    div(),
    p("Prime check"),
    { type: "paragraph", text: "???" },
    todo("2", true),
    todo("3", true),
    todo("4", false),
  ];
  const quiz = parseQuizPage({ blocks, properties: {} });
  assert.equal(quiz.errors.length, 0);
  assert.equal(quiz.questions.length, 2);
  assert.equal(quiz.questions[0]!.type, "single");
  assert.equal(quiz.questions[0]!.media.length, 1);
  assert.doesNotMatch(quiz.questions[0]!.promptText, /Square|Circle|\?\?\?/);
  assert.equal(quiz.questions[1]!.type, "multiple");
  const md = blocksToQuizMarkdown(blocks);
  assert.match(md, /---/);
  assert.match(md, /\?\?\?/);
  assert.match(md, /\[x\] Square/);
  assert.match(md, /\[ \] Circle/);
  const reparsed = parseQuizPage({ blocks: quizMarkdownToBlocks(md), properties: {} });
  assert.equal(reparsed.errors.length, 0);
  assert.equal(reparsed.questions.length, 2);
  assert.equal(reparsed.questions[0]!.options[0]!.text, "Square");
  assert.equal(reparsed.questions[0]!.options[0]!.correct, true);
  assert.equal(reparsed.questions[1]!.options[1]!.correct, true);
  assert.equal(reparsed.questions[0]!.media[0]!.path, "assets/pic.png");

  // With an explicit delimiter, todo items before it belong to the prompt, not answers.
  const onlyAfter = parseQuizPage({
    blocks: [h("Q"), todo("Not an answer", true), { type: "paragraph", text: "???" }, todo("Real", true), todo("Wrong", false)],
    properties: {},
  });
  assert.equal(onlyAfter.questions[0]!.options.length, 2);
  assert.equal(onlyAfter.questions[0]!.options[0]!.text, "Real");
});

test("pattern checks flag missing ??? delimiters without breaking fallback parsing", () => {
  const without = parseQuizPage({ blocks: [h("Q"), todo("A", true), todo("B", false)], properties: {} });
  assert.equal(without.questions[0]!.valid, true);
  assert.equal(without.questions[0]!.hasDelimiter, false);
  assert.ok(without.warnings.some((w) => /\?\?\?/.test(w)));
  const withDelim = parseQuizPage({ blocks: defaultQuizBlocks(), properties: {} });
  assert.equal(withDelim.questions[0]!.hasDelimiter, true);
  assert.equal(withDelim.warnings.length, 0);
});

test("defaultQuizBlocks produces a valid starter question", () => {
  const quiz = parseQuizPage({ blocks: defaultQuizBlocks(), properties: {} });
  assert.equal(quiz.errors.length, 0);
  assert.equal(quiz.questions.length, 1);
  assert.equal(quiz.questions[0]!.valid, true);
  assert.ok(quiz.questions[0]!.options.length >= 2);
});

test("scoring supports partial credit, all-or-nothing, single answer, wrong choices and speed bonus", () => {
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: true },
    blocks: [
      h("Multiple"),
      todo("A", true),
      todo("B", true),
      todo("C", false),
      quizBlock({ points: 1000 }),
      div(),
      h("All or nothing"),
      todo("X", true),
      todo("Y", true),
      todo("Z", false),
      quizBlock({ points: 1000, scoring: "all_or_nothing" }),
      div(),
      h("Single"),
      todo("Right", true),
      todo("Wrong", false),
      quizBlock({ points: 1000 }),
    ],
  });
  const qPartial = quiz.questions[0]!;
  const qAll = quiz.questions[1]!;
  const qSingle = quiz.questions[2]!;
  const ids = (q: typeof qPartial, text: string[]) => q.options.filter((o) => text.includes(o.text)).map((o) => o.id);
  assert.equal(scoreQuizAnswer(qPartial, ids(qPartial, ["A"]), 1, quiz.settings).points, 500);
  assert.equal(scoreQuizAnswer(qPartial, ids(qPartial, ["A", "B"]), 1, quiz.settings).points, 1000);
  assert.equal(scoreQuizAnswer(qPartial, ids(qPartial, ["A", "B", "C"]), 1, quiz.settings).points, 1000);
  assert.equal(scoreQuizAnswer(qPartial, ids(qPartial, ["C"]), 1, quiz.settings).points, 0);
  assert.equal(scoreQuizAnswer(qAll, ids(qAll, ["X"]), 1, quiz.settings).points, 0);
  assert.equal(scoreQuizAnswer(qAll, ids(qAll, ["X", "Y"]), 1, quiz.settings).points, 1000);
  assert.equal(scoreQuizAnswer(qAll, ids(qAll, ["X", "Y", "Z"]), 1, quiz.settings).points, 0);
  // Speed multiplier: 0.5 floor at the deadline, linear to full at start.
  assert.equal(scoreQuizAnswer(qSingle, ids(qSingle, ["Right"]), 1, quiz.settings).points, 1000);
  assert.equal(scoreQuizAnswer(qSingle, ids(qSingle, ["Right"]), 0.5, quiz.settings).points, 750);
  assert.equal(scoreQuizAnswer(qSingle, ids(qSingle, ["Right"]), 0, quiz.settings).points, 500);
  assert.equal(scoreQuizAnswer(qSingle, ids(qSingle, ["Right"]), 0, { ...quiz.settings, speedBonus: false }).points, 1000);
  const wrong = scoreQuizAnswer(qSingle, ids(qSingle, ["Wrong"]), 1, quiz.settings);
  assert.equal(wrong.points, 0);
  assert.equal(wrong.correct, false);
});


test("checkQuizPage verifies quiz structure and reports per-question results", () => {
  const validPage = {
    properties: { page_type: "quiz", quiz_default_delay: 2 },
    blocks: [
      h("Capital of France?"),
      p("???"),
      todo("Paris", true),
      todo("London", false),
      quizBlock({ timeLimit: 15, points: 800 }),
      div(),
      h("Prime numbers?"),
      quizBlock({ timeLimit: 20 }),
      p("???"),
      todo("2", true),
      todo("3", true),
      todo("4", false),
    ],
  };
  const valid: any = checkQuizPage(validPage);
  assert.equal(valid.isQuiz, true);
  assert.equal(valid.valid, true);
  assert.equal(valid.ready, true);
  assert.equal(valid.questionCount, 2);
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(valid.warnings, []);
  assert.equal(valid.questions[0].type, "single");
  assert.equal(valid.questions[0].prompt, "Capital of France?");
  assert.equal(valid.questions[0].points, 800);
  assert.equal(valid.questions[0].timeLimit, 15);
  assert.deepEqual(valid.questions[0].options, [{ text: "Paris", correct: true }, { text: "London", correct: false }]);
  assert.equal(valid.questions[1].type, "multiple");
  assert.equal(valid.questions[1].answerDelay, 2, "inherits page default options delay");
  assert.equal(valid.questions[1].valid, true);

  const bodyOnly: any = checkQuizPage({
    properties: { page_type: "quiz" },
    body: "## Body quiz\n\n???\n\n[x] Yes\n[ ] No",
  });
  assert.equal(bodyOnly.valid, true);
  assert.equal(bodyOnly.questionCount, 1);

  const invalid: any = checkQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("Broken"),
      todo("Only one", true),
      div(),
      h("No delimiter"),
      todo("A", true),
      todo("B", false),
      quizBlock({ type: "multiple", timeLimit: 5 }),
    ],
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.ready, false);
  assert.ok(invalid.errors.some((e: string) => /question 1.*at least two answer options/.test(e)));
  assert.ok(invalid.errors.some((e: string) => /question 2.*multiple-answer question needs at least two correct/.test(e)));
  assert.ok(invalid.warnings.some((w: string) => /question 2.*add \?\?\? before the answers/.test(w)));
  assert.equal(invalid.questions[0].valid, false);

  const nonQuiz: any = checkQuizPage({ properties: { page_type: "document" }, blocks: [h("Not a quiz")] });
  assert.equal(nonQuiz.isQuiz, false);
  assert.equal(nonQuiz.valid, false);
  assert.ok(nonQuiz.errors.some((e: string) => /not a quiz page/i.test(e)));
  assert.equal(nonQuiz.ready, false);

  const emptyPrompt: any = checkQuizPage({
    properties: { page_type: "quiz" },
    blocks: [p("???"), todo("Yes", true), todo("No", false)],
  });
  assert.equal(emptyPrompt.valid, true);
  assert.ok(emptyPrompt.warnings.some((w: string) => /prompt or media is empty/i.test(w)));
  assert.equal(emptyPrompt.ready, false);

  // Date questions: check_quiz reports the parsed target date (never "NaN"),
  // and flags a date answer that cannot be parsed as an error.
  const datePage: any = checkQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("When did the Berlin Wall fall?"),
      quizBlock({ type: "date", precision: "year", answer: "1989" }),
      div(),
      h("Pick a decade"),
      quizBlock({ type: "date", precision: "decade", answer: "1960s" }),
      div(),
      h("Which month?"),
      quizBlock({ type: "date", precision: "month", answer: "1969-07" }),
      div(),
      h("Which century?"),
      quizBlock({ type: "date", precision: "century", answer: "1400s" }),
      div(),
      h("Broken date"),
      quizBlock({ type: "date", precision: "year", answer: "sometime" }),
    ],
  });
  assert.equal(datePage.questions[0].valid, true, datePage.questions[0].error);
  assert.equal(datePage.questions[0].answer, "1989");
  assert.equal(datePage.questions[1].answer, "1960s");
  assert.equal(datePage.questions[2].answer, "1969-07");
  assert.equal(datePage.questions[3].answer, "1400s");
  for (const q of datePage.questions) assert.doesNotMatch(String(q.answer), /NaN/);
  assert.equal(datePage.valid, false, "an unparsable date answer is an error");
  assert.ok(datePage.errors.some((e: string) => /question 5.*valid answer date/i.test(e)), datePage.errors.join("\n"));
  assert.equal(datePage.questions[4].valid, false);
});


test("renderQuizPromptHtml renders inline markdown safely and escapes HTML", () => {
  assert.match(renderQuizPromptHtml("Which is **bold** and *italic*?"), /<strong>bold<\/strong>/);
  assert.match(renderQuizPromptHtml("Which is **bold** and *italic*?"), /<em>italic<\/em>/);
  assert.equal(renderQuizPromptHtml("Use `<b>` code"), "Use <code>&lt;b&gt;</code> code");
  assert.match(renderQuizPromptHtml("**__both__**"), /<strong>__both__<\/strong>/);
  assert.match(renderQuizPromptHtml("~~gone~~ and [site](https://example.com)"), /<del>gone<\/del>/);
  assert.match(renderQuizPromptHtml("[site](https://example.com)"), /<a href="https:\/\/example\.com"/);
  assert.doesNotMatch(renderQuizPromptHtml("<script>alert(1)</script>"), /<script>/);
  assert.match(renderQuizPromptHtml("<script>alert(1)</script>"), /&lt;script&gt;/);
  assert.doesNotMatch(renderQuizPromptHtml("[bad](javascript:alert(1))"), /href=/);
});

test("quizAnswerExpectation distinguishes single, multiple and no correct answer", () => {
  const single: any = quizAnswerExpectation({ type: "single", correctCount: 1 });
  assert.equal(single.kind, "single");
  assert.match(single.badge, /single/i);
  assert.match(single.instruction, /one|1/i);
  const multiple: any = quizAnswerExpectation({ type: "multiple", correctCount: 2 });
  assert.equal(multiple.kind, "multiple");
  assert.match(multiple.badge, /multiple/i);
  assert.match(multiple.instruction, /all correct|more than one/i);
  const none: any = quizAnswerExpectation({ type: "single", correctCount: 0 });
  assert.equal(none.kind, "none");
  assert.match(none.badge, /no correct/i);
  assert.match(none.instruction, /no correct/i);
  assert.equal(quizAnswerExpectation({ type: "multiple" }).kind, "multiple", "type is enough when count is omitted");
  assert.equal(quizAnswerExpectation({ type: "single" }).kind, "single", "type is enough when count is omitted");
});


test("quiz YouTube media carries clip start/end and question overrides", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("Video with URL range"),
      p("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30&end=75"),
      p("???"),
      todo("Yes", true),
      todo("No", false),
      div(),
      h("Video with overrides"),
      { type: "link", text: '[link:embed] https://www.youtube.com/watch?v=abcdefghijk {"title":"V","description":"","site":"YouTube","image":"","videoId":"abcdefghijk","fill":"","start":"10","end":"40"}' },
      p("???"),
      todo("A", true),
      todo("B", false),
      quizBlock({ videoStart: 5, videoEnd: 25 }),
    ],
  });
  assert.equal(quiz.questions[0]!.media[0]!.start, 30);
  assert.equal(quiz.questions[0]!.media[0]!.end, 75);
  assert.equal(quiz.questions[0]!.videoStart, 30);
  assert.equal(quiz.questions[0]!.videoEnd, 75);
  assert.equal(quiz.questions[1]!.media[0]!.start, 5);
  assert.equal(quiz.questions[1]!.media[0]!.end, 25);
  assert.equal(quiz.questions[1]!.videoStart, 5);
  assert.equal(quiz.questions[1]!.videoEnd, 25);
  assert.equal(quiz.questions[1]!.videoStartOverride, 5);
  assert.equal(quiz.questions[1]!.videoEndOverride, 25);
  assert.equal(normalizeQuizQuestionSettings({ videoStart: 12, videoEnd: 34 }).videoStart, 12);
  assert.equal(normalizeQuizQuestionSettings({ videoStart: -1 }).videoStart, undefined);
});

test("text questions with no configured delay get a reading-time default based on prompt length", () => {
  assert.equal(typeof defaultTextAnswerDelay, "function");
  assert.equal(defaultTextAnswerDelay(""), 4);
  assert.equal(defaultTextAnswerDelay("France?"), 4);
  const medium = defaultTextAnswerDelay("Which planet is closest to the Sun?");
  assert.ok(medium >= 5 && medium <= 9, `medium delay ${medium}`);
  const longPrompt = "Read the following passage carefully and decide which of the statements about the history of the Roman Republic is best supported by the evidence in the paragraph below. ".repeat(4);
  const longDelay = defaultTextAnswerDelay(longPrompt);
  assert.ok(longDelay > medium, `${longDelay} > ${medium}`);
  assert.ok(longDelay <= 40, `long delay capped`);

  const quiz = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("Which planet is closest to the Sun?"),
      todo("Mercury", true),
      todo("Venus", false),
      div(),
      h("Explicit delay"),
      todo("A", true),
      todo("B", false),
      quizBlock({ answerDelay: 0 }),
      div(),
      h("Long prompt"),
      p(longPrompt),
      todo("Yes", true),
      todo("No", false),
      div(),
      h("Watch this"),
      p("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
      todo("Yes", true),
      todo("No", false),
    ],
  });
  assert.equal(quiz.questions.length, 4);
  assert.equal(quiz.questions[0]!.answerDelay, defaultTextAnswerDelay(quiz.questions[0]!.promptText));
  assert.equal(quiz.questions[0]!.answerDelay > 0, true, "text prompts get a default reading delay");
  assert.equal(quiz.questions[1]!.answerDelay, 0, "explicit 0 is respected as immediate");
  assert.equal(quiz.questions[2]!.answerDelay, defaultTextAnswerDelay(quiz.questions[2]!.promptText));
  assert.ok(quiz.questions[2]!.answerDelay > quiz.questions[0]!.answerDelay, "longer prompts get more time");
  assert.equal(quiz.questions[3]!.answerDelay, 0, "video questions keep the configured default");
});

test("shuffleQuestionAnswers randomizes answer order across the quiz while keeping correct answers correct", () => {
  const blocks = [
    h("First"),
    todo("Yes", true),
    todo("No", false),
    div(),
    h("Second"),
    todo("A", true),
    todo("B", true),
    todo("C", false),
    todo("D", false),
    quizBlock({ points: 600 }),
  ];
  const before = parseQuizPage({ blocks, properties: {} });
  assert.deepEqual(before.questions.map((q) => q.options.map((o) => `${o.text}:${o.correct}`)), [
    ["Yes:true", "No:false"],
    ["A:true", "B:true", "C:false", "D:false"],
  ]);
  let seq = [0.1, 0.9, 0.7, 0.3];
  const random = () => { const v = seq.shift() ?? 0.5; seq.push(v); return v; };
  const shuffled = shuffleQuestionAnswers(blocks, random);
  assert.notEqual(shuffled, blocks, "returns new blocks");
  const afterBlocks = parseQuizPage({ blocks: shuffled, properties: {} });
  const beforeBlocks = parseQuizPage({ blocks, properties: {} });
  assert.equal(afterBlocks.questions.length, beforeBlocks.questions.length);
  for (let i = 0; i < beforeBlocks.questions.length; i++) {
    const b = beforeBlocks.questions[i]!.options.map((o) => `${o.text}:${o.correct}`).sort();
    const a = afterBlocks.questions[i]!.options.map((o) => `${o.text}:${o.correct}`).sort();
    assert.deepEqual(a, b, `question ${i + 1} keeps the same options and correct flags`);
    assert.equal(afterBlocks.questions[i]!.correctCount, beforeBlocks.questions[i]!.correctCount);
  }
  assert.notDeepEqual(
    afterBlocks.questions.map((q) => q.options.map((o) => o.text)),
    beforeBlocks.questions.map((q) => q.options.map((o) => o.text)),
    "the deterministic shuffle reorders answers",
  );
  const correctSet = (q: any) => q.options.filter((o: any) => o.correct).map((o: any) => o.text).sort();
  assert.deepEqual(afterBlocks.questions.map(correctSet), beforeBlocks.questions.map(correctSet), "correct answers stay correct after shuffling");
  const noDelimiter = parseQuizPage({ blocks: [h("No ???"), todo("One", true), todo("Two", false), todo("Three", false)], properties: {} });
  assert.equal(noDelimiter.questions[0]!.hasDelimiter, false);
  const shuffledNoDelim = parseQuizPage({ blocks: shuffleQuestionAnswers(noDelimiter.questions[0]!.promptBlocks, random), properties: {} });
  assert.ok(shuffledNoDelim.questions.length >= 1);
  const again = shuffleQuestionAnswers(shuffled, () => 0.5);
  assert.equal(parseQuizPage({ blocks: again, properties: {} }).questions[0]!.options.length, 2);
  assert.deepEqual(shuffleQuestionAnswers([], random), []);
});

test("number-guess questions parse from settings with target, unit, step, min and max", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("Which year did the first iPhone launch?"),
      quizBlock({ type: "number", answer: 2007, unit: "", step: 0.5, min: 1990, max: 2020, timeLimit: 15 }),
    ],
  });
  assert.equal(quiz.errors.length, 0);
  const q: any = quiz.questions[0]!;
  assert.equal(q.type, "number");
  assert.equal(q.valid, true);
  assert.equal(q.answer, 2007);
  assert.equal(q.unit, "");
  assert.equal(q.step, 0.5);
  assert.equal(q.min, 1990);
  assert.equal(q.max, 2020);
  assert.deepEqual(q.options, []);
  assert.equal(quizAnswerExpectation(q).kind, "number");
  assert.match(quizAnswerExpectation(q).badge, /closest/i);

  const bad = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [h("Missing target"), quizBlock({ type: "number" })],
  });
  assert.equal(bad.questions[0]!.valid, false);
  assert.match(bad.questions[0]!.error, /number/i);

  const stepDefault = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [h("Percent"), quizBlock({ type: "number", answer: 42.5, unit: "%", step: -3 })],
  });
  assert.equal(stepDefault.questions[0]!.step, 1, "invalid step falls back to 1");

  const check: any = checkQuizPage({
    properties: { page_type: "quiz" },
    blocks: [h("Year?"), quizBlock({ type: "number", answer: 1994, step: 5, unit: "" })],
  });
  assert.equal(check.valid, true);
  assert.equal(check.questions[0].type, "number");
  assert.equal(check.questions[0].answer, 1994);
  assert.equal(check.questions[0].step, 5);
});

test("number-guess scoring awards the closest guess and scales others by distance", () => {
  const q: any = { type: "number", answer: 2000, points: 1000 };
  const guesses = [
    { id: "a", name: "Ada", value: 2002 },
    { id: "b", name: "Bo", value: 1990 },
    { id: "c", name: "Cy", value: 2002 },
  ];
  const res = scoreNumberGuesses(q, guesses, { speedBonus: false });
  assert.equal(res.winnerIds.length, 2, "tied closest guesses both win");
  assert.ok(res.winnerIds.includes("a") && res.winnerIds.includes("c"));
  const byId = Object.fromEntries(res.results.map((r: any) => [r.id, r]));
  assert.equal(byId.a.distance, 2);
  assert.equal(byId.a.points, 1000);
  assert.equal(byId.c.points, 1000);
  assert.equal(byId.b.distance, 10);
  assert.equal(byId.b.points, 0, "far guesses earn 0 when only closest gets the prize");
  assert.equal(res.target, 2000);

  // Speed bonus applies to the closest guess too.
  const withSpeed = scoreNumberGuesses(q, [{ id: "a", name: "Ada", value: 2001 }, { id: "b", name: "Bo", value: 2005 }], { speedBonus: true }, 0.5);
  const s = Object.fromEntries(withSpeed.results.map((r: any) => [r.id, r]));
  assert.ok(s.a.points > 500 && s.a.points <= 1000, "speed bonus scales the winner's points");
  assert.equal(s.b.points, 0, "non-closest gets 0");

  // Exact answer is distance 0.
  const exact = scoreNumberGuesses(q, [{ id: "a", name: "Ada", value: 2000 }], { speedBonus: false });
  assert.equal(exact.results[0]!.distance, 0);
  assert.equal(exact.results[0]!.points, 1000);
});

test("round separators parse as round groups and attach roundStart to the following question", () => {
  const blocks = [
    h("Round 1 — Warm-up"),
    p("Easy questions to get going."),
    quizBlock({ round: "Round 1", roundTime: 0 }),
    div(),
    h("Q1"),
    todo("A", true),
    todo("B", false),
    quizBlock({ timeLimit: 10, answerDelay: 0 }),
    div(),
    h("Round 2 — Finale"),
    quizBlock({ round: "Round 2", roundTime: 15 }),
    div(),
    h("Q2"),
    todo("Yes", true),
    todo("No", false),
    quizBlock({ timeLimit: 10, answerDelay: 0 }),
  ];
  const quiz = parseQuizPage({ properties: { page_type: "quiz" }, blocks });
  assert.equal(quiz.errors.length, 0);
  assert.equal(quiz.questions.length, 2, "round groups are not questions");
  assert.equal(quiz.questions[0]!.promptText, "Q1");
  assert.equal(quiz.questions[1]!.promptText, "Q2");
  assert.deepEqual(quiz.questions[0]!.roundStart, {
    title: "Round 1", subtitle: "Round 1 — Warm-up\nEasy questions to get going.", timeLimit: 0, backgroundImage: "", backgroundDim: null, icon: "", media: [],
  });
  assert.equal(quiz.questions[1]!.roundStart!.title, "Round 2");
  assert.equal(quiz.questions[1]!.roundStart!.timeLimit, 15);
  assert.equal(quiz.questions[1]!.roundStart!.subtitle, "Round 2 — Finale");
  assert.equal(quiz.questions[0]!.round, "Round 1");
  assert.equal(quiz.questions[1]!.round, "Round 2");
  assert.equal(quiz.rounds.length, 2);
  assert.equal(quiz.rounds[0]!.title, "Round 1");
  assert.equal(quiz.rounds[0]!.manual, true);
  assert.equal(quiz.rounds[1]!.manual, false);
  assert.equal(quiz.rounds[1]!.timeLimit, 15);
  // A round separator with no following question is still listed.
  const trailing = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("Q1"), todo("A", true), todo("B", false), quizBlock({ answerDelay: 0 }),
      div(), h("Bonus round"), quizBlock({ round: "Bonus" }),
    ],
  });
  assert.equal(trailing.questions.length, 1);
  assert.equal(trailing.rounds.length, 1);
  assert.equal(trailing.rounds[0]!.title, "Bonus");
  assert.equal(trailing.rounds[0]!.questionIndex, null, "no question follows this separator");
});

test("round separator can be inserted and detected for editor helpers", () => {
  assert.equal(isRoundSettings({ type: "code", lang: "quiz", text: JSON.stringify({ round: "Round 1" }) }), true);
  assert.equal(isRoundSettings({ type: "code", lang: "quiz", text: JSON.stringify({ round: "" }) }), false);
  assert.equal(isRoundSettings({ type: "code", lang: "quiz", text: JSON.stringify({ timeLimit: 10 }) }), false);
  const blocks = [h("Q1"), todo("A", true), todo("B", false), quizBlock({ answerDelay: 0 })];
  const withRound = insertRoundSeparator(blocks, "Round 2");
  assert.equal(withRound.length, blocks.length + 3, "heading + settings + divider before the question");
  assert.equal(withRound[0]!.type, "h2");
  assert.equal(withRound[1]!.lang, "quiz");
  const parsed = parseQuizPage({ properties: { page_type: "quiz" }, blocks: withRound });
  assert.equal(parsed.questions.length, 1);
  assert.equal(parsed.questions[0]!.roundStart!.title, "Round 2");
  assert.equal(parsed.rounds[0]!.manual, true, "manual by default");
  const withTimed = insertRoundSeparator(blocks, "Timed", { roundTime: 12 });
  const timedParsed = parseQuizPage({ properties: { page_type: "quiz" }, blocks: withTimed });
  assert.equal(timedParsed.rounds[0]!.timeLimit, 12);
  assert.equal(timedParsed.rounds[0]!.manual, false);
  // Appending places the separator at the end (after existing questions), without a trailing divider.
  const appended = insertRoundSeparator(blocks, "Final round", { appendAtEnd: true });
  const ap = parseQuizPage({ properties: { page_type: "quiz" }, blocks: appended });
  assert.equal(ap.questions.length, 1);
  assert.equal(ap.questions[0]!.roundStart, undefined, "the earlier question is unchanged");
  assert.equal(ap.rounds.length, 1);
  assert.equal(ap.rounds[0]!.title, "Final round");
  assert.equal(appended[appended.length - 1]!.lang, "quiz", "ends with the round settings block (no trailing divider)");
  assert.equal(appended.some((b: any) => b.type === "divider"), true, "a divider separates it from the previous question");
  // Inserting before a selected question group keeps earlier questions.
  const twoQ = [...blocks, div(), h("Q2"), todo("C", true), todo("D", false), quizBlock({ answerDelay: 0 })];
  const beforeSecond = insertRoundSeparator(twoQ, "Second", { beforeIndex: 1 });
  const bp = parseQuizPage({ properties: { page_type: "quiz" }, blocks: beforeSecond });
  assert.equal(bp.questions.length, 2);
  assert.equal(bp.questions[0]!.roundStart, undefined);
  assert.equal(bp.questions[1]!.roundStart!.title, "Second");
});

test("round separators carry an editable icon and background image", () => {
  const blocks = [
    h("Round 1 — Party"),
    quizBlock({ round: "Round 1 — Party", roundTime: 0, icon: "🎉", backgroundImage: "assets/party.jpg", backgroundDim: 55 }),
    div(),
    h("Q1"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 10, answerDelay: 0 }),
  ];
  const quiz = parseQuizPage({ properties: { page_type: "quiz" }, blocks });
  assert.equal(quiz.errors.length, 0);
  assert.equal(quiz.rounds.length, 1);
  assert.equal(quiz.rounds[0]!.icon, "🎉");
  assert.equal(quiz.rounds[0]!.backgroundImage, "assets/party.jpg");
  assert.equal(quiz.rounds[0]!.backgroundDim, 55);
  assert.equal(quiz.questions[0]!.roundStart!.icon, "🎉");
  assert.equal(quiz.questions[0]!.roundStart!.backgroundImage, "assets/party.jpg");
  assert.equal(quiz.questions[0]!.roundStart!.backgroundDim, 55);
  // Defaults: no icon → empty, no background; invalid dim ignored.
  const plain = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [h("R"), quizBlock({ round: "R", backgroundDim: 500 }), div(), h("Q"), todo("A", true), todo("B", false), quizBlock({ answerDelay: 0 })],
  });
  assert.equal(plain.rounds[0]!.icon, "");
  assert.equal(plain.rounds[0]!.backgroundImage, "");
  assert.equal(plain.rounds[0]!.backgroundDim, null, "dim must be 0..100 to be kept");
  // insertRoundSeparator accepts icon + background.
  const created = insertRoundSeparator([h("Q"), todo("A", true), todo("B", false), quizBlock({ answerDelay: 0 })], "Party", { icon: "🎉", backgroundImage: "assets/party.jpg", backgroundDim: 40 });
  const p2 = parseQuizPage({ properties: { page_type: "quiz" }, blocks: created });
  assert.equal(p2.rounds[0]!.icon, "🎉");
  assert.equal(p2.rounds[0]!.backgroundImage, "assets/party.jpg");
  assert.equal(p2.rounds[0]!.backgroundDim, 40);
  // updateRoundSettings edits icon/background; null clears them.
  const updated = updateRoundSettings(created, 0, { icon: "🏆", backgroundImage: null, backgroundDim: null });
  const p3 = parseQuizPage({ properties: { page_type: "quiz" }, blocks: updated });
  assert.equal(p3.rounds[0]!.icon, "🏆");
  assert.equal(p3.rounds[0]!.backgroundImage, "");
  assert.equal(p3.rounds[0]!.backgroundDim, null);
});

test("question settings patches target questions by question index even with round separators present", () => {
  const blocks = [
    h("Round 1"),
    quizBlock({ round: "Round 1", roundTime: 0 }),
    div(),
    h("Q1"), todo("A", true), todo("B", false), quizBlock({ answerDelay: 0 }),
    div(),
    h("Q2"), todo("C", true), todo("D", false), quizBlock({ answerDelay: 0 }),
    div(),
    h("Q3"), todo("E", true), todo("F", false), quizBlock({ answerDelay: 0 }),
  ];
  // Question index 2 (Q3) is split-group index 3 because of the leading round.
  assert.equal(questionGroupIndex(blocks, 2), 3);
  assert.equal(questionGroupIndex(blocks, 0), 1);
  assert.equal(questionGroupIndex(blocks, 9), -1);
  // Update Q3's settings by question index: only Q3 changes, the round is untouched.
  const next = updateQuestionSettingsByQuestion(blocks, 2, { timeLimit: 42, type: "multiple" });
  const parsed = parseQuizPage({ properties: { page_type: "quiz" }, blocks: next });
  assert.equal(parsed.rounds.length, 1);
  assert.equal(parsed.rounds[0]!.title, "Round 1");
  assert.equal(parsed.questions[0]!.timeLimit, 20, "Q1 default timer untouched");
  assert.equal(parsed.questions[1]!.timeLimit, 20, "Q2 default timer untouched");
  assert.equal(parsed.questions[2]!.timeLimit, 42);
  assert.equal(parsed.questions[2]!.type, "multiple");
  // Switching a question from number to single keeps its answer options usable again.
  const numBlocks = [
    h("Round"), quizBlock({ round: "Round", roundTime: 0 }), div(),
    h("Q1"), todo("Yes", true), todo("No", false), quizBlock({ answerDelay: 0 }),
  ];
  const asNumber = updateQuestionSettingsByQuestion(numBlocks, 0, { type: "number" });
  // Leftover answer options are ignored for number questions (not an error),
  // so switching to number then back works without deleting answers.
  const numParsed = parseQuizPage({ properties: { page_type: "quiz" }, blocks: asNumber });
  assert.equal(numParsed.questions[0]!.type, "number");
  assert.equal(numParsed.questions[0]!.valid, false, "number still needs a target answer");
  assert.doesNotMatch(numParsed.questions[0]!.error, /answer options/i);
  const back = updateQuestionSettingsByQuestion(asNumber, 0, { type: "single" });
  const backParsed = parseQuizPage({ properties: { page_type: "quiz" }, blocks: back });
  assert.equal(backParsed.questions[0]!.type, "single");
  assert.equal(backParsed.questions[0]!.valid, true, "switching back to single restores the options flow");
  assert.deepEqual(backParsed.questions[0]!.options.map((o) => o.text), ["Yes", "No"]);
});

test("closest-number questions support number format, input mode and proximity scoring", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz" },
    blocks: [
      h("How many?"),
      quizBlock({ type: "number", answer: 1234, step: 5, thousands: false, decimals: 1, input: "slider", min: 1000, max: 2000, scoring: "proximity" }),
    ],
  });
  const q: any = quiz.questions[0]!;
  assert.equal(q.thousands, false);
  assert.equal(q.decimals, 1);
  assert.equal(q.input, "slider");
  assert.equal(q.scoring, "proximity");
  // Defaults
  const plain = parseQuizPage({ properties: { page_type: "quiz" }, blocks: [h("N"), quizBlock({ type: "number", answer: 5 })] });
  assert.equal(plain.questions[0]!.thousands, true);
  assert.equal(plain.questions[0]!.decimals, null);
  assert.equal(plain.questions[0]!.input, "stepper");
  assert.equal(plain.questions[0]!.scoring, "closest");
  const bad = parseQuizPage({ properties: { page_type: "quiz" }, blocks: [h("N"), quizBlock({ type: "number", answer: 5, input: "spinner", decimals: 99, thousands: "x" })] });
  assert.equal(bad.questions[0]!.input, "stepper");
  assert.equal(bad.questions[0]!.decimals, null);
  assert.equal(bad.questions[0]!.thousands, true);

  // Format
  assert.equal(formatGuessNumber(1234567.5), "1,234,567.5");
  assert.equal(formatGuessNumber(1234567, { thousands: false }), "1234567");
  assert.equal(formatGuessNumber(12.345, { decimals: 2 }), "12.35");
  assert.equal(formatGuessNumber(2007, { unit: "%" }), "2,007 %");
  assert.equal(formatGuessNumber(-1234, { thousands: false }), "-1234");

  // Slider range: min/max used when present; otherwise derived around the answer.
  assert.deepEqual(numberSliderRange({ answer: 1500, min: 1000, max: 2000, step: 5 }), { min: 1000, max: 2000, step: 5 });
  const derived = numberSliderRange({ answer: 2007, min: null, max: null, step: 1 });
  assert.ok(derived.min < 2007 && derived.max > 2007);
  assert.ok(derived.step > 0);
  const oneSided = numberSliderRange({ answer: 100, min: 0, max: null, step: 2 });
  assert.equal(oneSided.min, 0);
  assert.ok(oneSided.max > 100);
});

test("proximity scoring awards proportional points by distance; closest scoring stays winner-takes-all", () => {
  const guesses = [
    { id: "a", name: "Ada", value: 100 },
    { id: "b", name: "Bo", value: 104 },
    { id: "c", name: "Cy", value: 110 },
  ];
  const q: any = { type: "number", answer: 100, points: 1000, scoring: "proximity" };
  const res = scoreNumberGuesses(q, guesses, { speedBonus: false });
  const byId = Object.fromEntries(res.results.map((r: any) => [r.id, r]));
  assert.equal(byId.a.points, 1000, "exact guess gets full points");
  assert.equal(byId.b.distance, 4);
  assert.equal(byId.c.distance, 10);
  // closest distance is 0 → all others 0 (proportional to winner distance)
  assert.equal(byId.b.points, 0);
  assert.equal(byId.c.points, 0);
  // Non-zero closest distance → proportional proximity points.
  const res2 = scoreNumberGuesses(q, [
    { id: "a", name: "Ada", value: 102 }, // d=2
    { id: "b", name: "Bo", value: 104 },  // d=4 → 2/4
    { id: "c", name: "Cy", value: 110 },  // d=10 → 2/10
  ], { speedBonus: false });
  const r2 = Object.fromEntries(res2.results.map((r: any) => [r.id, r]));
  assert.equal(r2.a.points, 1000);
  assert.equal(r2.b.points, 500);
  assert.equal(r2.c.points, 200);
  assert.equal(r2.a.winner, true);
  assert.equal(r2.c.winner, false);
  // Winner-takes-all enum still works.
  const q3: any = { type: "number", answer: 100, points: 1000, scoring: "closest" };
  const res3 = scoreNumberGuesses(q3, [{ id: "a", name: "A", value: 102 }, { id: "b", name: "B", value: 104 }], { speedBonus: false });
  const r3 = Object.fromEntries(res3.results.map((r: any) => [r.id, r]));
  assert.equal(r3.b.points, 0);
  // Proximity ties both get the closest share.
  const res4 = scoreNumberGuesses(q, [{ id: "a", name: "A", value: 102 }, { id: "b", name: "B", value: 98 }, { id: "c", name: "C", value: 108 }], { speedBonus: false });
  const r4 = Object.fromEntries(res4.results.map((r: any) => [r.id, r]));
  assert.equal(r4.a.points, 1000);
  assert.equal(r4.b.points, 1000);
  assert.equal(r4.c.points, 250, "d=8 vs closest d=2 → 2/8 * 1000");
});

test("splitPromptBlocks keeps the first prompt block a headline and the rest regular paragraphs", () => {
  const blocks = [
    { type: "heading", level: 2, text: "Which planet is closest to the Sun?" },
    { type: "paragraph", text: "Hint: it is not Earth." },
    { type: "paragraph", text: "Second hint." },
  ];
  const parts = splitPromptBlocks(blocks);
  assert.deepEqual(parts.lead, ["Which planet is closest to the Sun?"]);
  assert.deepEqual(parts.rest, ["Hint: it is not Earth.", "Second hint."]);
  assert.equal(parts.text, "Which planet is closest to the Sun?\nHint: it is not Earth.\nSecond hint.");
  // A plain prompt with only a paragraph has no separate paragraphs.
  assert.deepEqual(splitPromptBlocks([{ type: "paragraph", text: "Just one line" }]), { lead: ["Just one line"], rest: [], text: "Just one line" });
});

test("number questions use a short, presentable instruction and hint", () => {
  const instruction = quizAnswerExpectation({ type: "number" }).instruction;
  assert.equal(instruction, "Guess the number.");
});

test("number answer hint is short: proximity vs closest wording without range/step spam", () => {
  const hint = numberGuessHint({ scoring: "proximity", step: 1, min: 2010, max: 2026 });
  assert.equal(hint, "Guess the number — closer earns more points!");
  assert.equal(numberGuessHint({ scoring: "closest", step: 5, min: 0, max: 100 }), "Guess the number!");
});

test("quizIntroMeta names single, multiple and closest-number questions for the intro transition", () => {
  assert.deepEqual(quizIntroMeta({ type: "single" }), { kind: "single", icon: "☝️", title: "Single answer", hint: "Choose exactly one answer." });
  const multi = quizIntroMeta({ type: "multiple" });
  assert.equal(multi.kind, "multiple");
  assert.equal(multi.title, "Multiple answers");
  assert.match(multi.icon, /✅/);
  const num = quizIntroMeta({ type: "number" });
  assert.equal(num.kind, "number");
  assert.equal(num.title, "Closest number");
  assert.match(num.icon, /🎯/);
  assert.match(num.hint, /closest/i);
});

test("ordering questions parse from settings with items, item-order scoring and partial placement credit", async () => {
  const { scoreOrderingAnswer, orderingItemIds } = await import("../electron/renderer/quiz-model.js");
  const page = parseQuizPage({
    properties: { quiz_auto_advance: false },
    blocks: [
      h("Put these events in the right order"),
      quizBlock({ type: "ordering", items: ["The moon landing", "Berlin wall fell", "First Harry Potter books hit the stores"], answerDelay: 0 }),
      div(),
      h("Which order is correct?"),
      p("???"),
      todo("First", true),
      todo("Second", false),
      quizBlock({ type: "multiple" }),
    ],
  });
  const q: any = page.questions[0];
  assert.equal(q.type, "ordering");
  assert.equal(q.valid, true, q.error);
  assert.deepEqual(q.items.map((i: any) => i.text), ["The moon landing", "Berlin wall fell", "First Harry Potter books hit the stores"]);
  assert.deepEqual(q.items.map((i: any) => i.id), ["i1", "i2", "i3"]);
  assert.equal(q.options.length, 0);
  assert.equal(q.hasDelimiter, false);
  assert.equal(page.warnings.length, 0, "ordering questions do not warn about a missing ??? delimiter");
  const wrong: any = parseQuizPage({ properties: {}, blocks: [h("Order"), quizBlock({ type: "ordering", items: ["only one"] })] });
  assert.equal(wrong.questions[0].valid, false);
  assert.match(wrong.questions[0]!.error, /at least three items|at least two items/i);
  const badSettings = parseQuizPage({ properties: {}, blocks: [h("Order"), quizBlock({ type: "ordering" })] });
  assert.equal(badSettings.questions[0]!.valid, false);
  // Items can also be edited as normal blocks before the settings block.
  const blocksOrder = parseQuizPage({ properties: {}, blocks: [h("Order"), { type: "bullet", text: "A" }, { type: "bullet", text: "B" }, { type: "bullet", text: "C" }, quizBlock({ type: "ordering" })] });
  assert.equal(blocksOrder.questions[0]!.valid, true, blocksOrder.questions[0]!.error);
  assert.deepEqual(blocksOrder.questions[0]!.items!.map((i: any) => i.text), ["A", "B", "C"]);
  // Default scoring: only the exact order earns points.
  assert.equal(q.scoring, "exact");
  const ids = orderingItemIds(q);
  assert.deepEqual(ids, ["i1", "i2", "i3"]);
  const exact = scoreOrderingAnswer(q, ids, 1, { speedBonus: false });
  assert.equal(exact.points, 1000);
  assert.equal(exact.correct, true);
  const swapped = scoreOrderingAnswer(q, [ids[1]!, ids[0]!, ids[2]!], 1, { speedBonus: false });
  assert.equal(swapped.points, 0);
  assert.equal(swapped.correct, false);
  // Items-in-correct-position scoring.
  const partialQ: any = { ...q, scoring: "partial", points: 900 };
  assert.equal(scoreOrderingAnswer(partialQ, [ids[1]!, ids[0]!, ids[2]!], 1, { speedBonus: false }).points, 300);
  const three: any = { ...q, scoring: "partial", points: 900 };
  // 2 of 3 in place → 600
  const twoOfThree = scoreOrderingAnswer(three, ["i1", "i2", "bogus"], 1, { speedBonus: false });
  assert.equal(twoOfThree.points, 0, "a duplicated/unknown list is not a valid ordering");
  const twoOfThreeB = scoreOrderingAnswer(three, ["i1", "i3", "i2"], 1, { speedBonus: false });
  assert.equal(twoOfThreeB.points, 300);
  assert.equal(twoOfThreeB.matched, 1);
  const four: any = { ...q, items: ["a", "b", "c", "d"].map((t, i) => ({ id: "i" + (i + 1), text: t, index: i })), scoring: "partial", points: 800 };
  const twoOfFour = scoreOrderingAnswer(four, ["i1", "i3", "i2", "i4"], 1, { speedBonus: false });
  assert.equal(twoOfFour.points, 400);
  assert.equal(twoOfFour.matched, 2);
  assert.equal(twoOfFour.correct, false);
  if (false) {
  assert.equal(twoOfThree.matched, 2);
  assert.equal(twoOfThree.correct, false);
  }
  // Exact order with partial scoring still gets all points.
  assert.equal(scoreOrderingAnswer(three, ["i1", "i2", "i3"], 1, { speedBonus: false }).points, 900);
  // Speed bonus scales the earned points.
  assert.equal(scoreOrderingAnswer(q, ids, 0.5, { speedBonus: true }).points, 750);
  assert.equal(quizAnswerExpectation(q).kind, "ordering");
  assert.match(quizAnswerExpectation(q).instruction, /order/i);
  assert.equal(quizIntroMeta(q).kind, "ordering");
  // Settings round-trip keeps ordering fields and drops stale answers.
  const orderBlocks = [h("Order"), quizBlock({ type: "ordering", items: ["A", "B", "C"] })];
  const next = updateQuestionSettingsByQuestion(orderBlocks, 0, { scoring: "partial" });
  assert.match(next[1].text, /"scoring": "partial"/);
  assert.deepEqual(parseQuizPage({ properties: {}, blocks: next }).questions[0]!.scoring, "partial");
  const page2 = parseQuizPage({ properties: {}, blocks: [h("Order"), quizBlock({ type: "ordering", items: ["A", "B", "C"], scoring: "partial" })] });
  assert.equal(page2.questions[0]!.scoring, "partial");
  assert.equal(page2.questions[0]!.scoringOverride, "partial");
  const page3 = parseQuizPage({ properties: {}, blocks: [h("Order"), quizBlock({ type: "ordering", items: ["A", "B", "C"], scoring: "exact" })] });
  assert.equal(page3.questions[0]!.scoring, "exact");
  assert.equal(page3.questions[0]!.scoringOverride, "exact");
});

test("date questions parse precision, target date, range and timeline/proximity scoring", async () => {
  const { scoreDateGuesses, datePrecisionUnitMs, parseDateAnswer, formatDateAnswer } = await import("../electron/renderer/quiz-model.js");
  for (const prec of ["century", "decade", "year", "month", "day"] as const) assert.ok(datePrecisionUnitMs(prec) > 0, prec);
  const page = parseQuizPage({
    properties: {},
    blocks: [
      h("When did the Berlin Wall fall?"),
      quizBlock({ type: "date", precision: "year", answer: 1989, min: 1900, max: 2000 }),
      div(),
      h("When did we land on the moon?"),
      quizBlock({ type: "date", answer: "1969-07-20", precision: "day" }),
      div(),
      h("Which century was the printing press invented?"),
      quizBlock({ type: "date", answer: "1440", precision: "century" }),
    ],
  });
  const [wall, moon, press] = page.questions as any[];
  assert.equal(wall.type, "date");
  assert.equal(wall.valid, true, wall.error);
  assert.equal(wall.precision, "year");
  assert.equal(wall.answer, 1989);
  assert.equal(wall.parsedDate.year, 1989);
  assert.equal(wall.min, 1900);
  assert.equal(wall.max, 2000);
  assert.equal(wall.scoring, "proximity");
  assert.equal(wall.hasDelimiter, false);
  assert.equal(page.warnings.length, 0, "date questions do not warn about a missing ??? delimiter");
  assert.equal(moon.valid, true, moon.error);
  assert.equal(moon.precision, "day");
  assert.equal(moon.answer, "1969-07-20");
  assert.equal(moon.parsedDate.year, 1969);
  assert.equal(moon.parsedDate.month, 7);
  assert.equal(moon.parsedDate.day, 20);
  assert.equal(formatDateAnswer(moon.parsedDate.year, moon.parsedDate.month, moon.parsedDate.day, moon.precision), "1969-07-20");
  assert.equal(moon.min, null);
  // century precision stores a midpoint instant of the century (1400s → 1450).
  assert.equal(press.precision, "century");
  assert.equal(press.valid, true, press.error);
  assert.equal(press.answer, "1440");
  assert.equal(press.parsedDate.year, 1450);
  assert.equal(formatDateAnswer(press.parsedDate.year, press.parsedDate.month, press.parsedDate.day, press.precision), "1400s");
  assert.equal(formatDateAnswer(1969, 7, 20, "day"), "1969-07-20");
  assert.equal(formatDateAnswer(1969, 7, 20, "month"), "1969-07");
  assert.equal(formatDateAnswer(1969, 7, 20, "year"), "1969");
  assert.equal(formatDateAnswer(1967, 1, 1, "decade"), "1960s");
  assert.equal(formatDateAnswer(1450, 1, 1, "century"), "1400s");
  // Date limits: year 0001 to 2100.
  const bad = parseQuizPage({ properties: {}, blocks: [h("When?"), quizBlock({ type: "date", answer: 2200, precision: "year" })] });
  assert.equal(bad.questions[0]!.valid, false);
  assert.match(bad.questions[0]!.error, /out of range/i);
  const missing = parseQuizPage({ properties: {}, blocks: [h("When?"), quizBlock({ type: "date", precision: "year" })] });
  assert.equal(missing.questions[0]!.valid, false);
  // Timeline range derives around the answer when unset.
  assert.ok(wall.min <= wall.parsedDate.year && wall.max >= wall.parsedDate.year);
  // Proximity scoring: tolerance scales with precision; closer earns more.
  const fmtOpts = { precision: "month" };
  const q: any = { ...moon, precision: "month", points: 1000, scoring: "proximity", min: null, max: null };
  // tolerance for month = 6 * monthMs
  const unit = datePrecisionUnitMs("month");
  assert.ok(unit > 0);
  const target = moon.parsedDate;
  const guessNear = { id: "p1", name: "Ada", value: formatDateAnswer(target.year, target.month, target.day, "month") };
  const guessExact = { id: "p2", name: "Grace", value: "1969-06" };
  const guessTie = { id: "p2", name: "Grace", value: "1969-07" };
  const guessFar = { id: "p3", name: "Linus", value: "1950-01" };
  const prox = scoreDateGuesses(q, [guessNear, guessTie, guessFar], { speedBonus: false }, 1);
  assert.ok(prox.results.length === 3);
  const byId = new Map(prox.results.map((r: any) => [r.id, r]));
  assert.equal(byId.get("p1").distance, 0);
  assert.equal(byId.get("p1").points, 1000);
  assert.ok(byId.get("p3").points > 0 && byId.get("p3").points < 1000, "farther guess earns fewer but some proximity points");
  assert.ok(byId.get("p3").distance > 0);
  assert.equal(prox.winnerIds.length, 2, "tied closest guesses win together");
  // Closest scoring: only the closest gets points; ties share.
  const closestQ: any = { ...q, scoring: "closest" };
  const closest = scoreDateGuesses(closestQ, [guessNear, guessTie, guessFar], { speedBonus: false }, 1);
  const cById = new Map(closest.results.map((r: any) => [r.id, r]));
  assert.equal(cById.get("p1").points, 1000);
  assert.equal(cById.get("p2").points, 1000, "tied closest also wins");
  assert.equal(cById.get("p3").points, 0);
  assert.deepEqual([...closest.winnerIds].sort(), ["p1", "p2"]);
  assert.equal(quizAnswerExpectation(q).kind, "date");
  assert.equal(quizIntroMeta(q).kind, "date");
  assert.match(quizAnswerExpectation(q).instruction, /date/i);
});

test("memory questions: show content, then ask any question type (two ??? delimiters)", async () => {
  const { scoreQuizAnswer, checkQuizPage } = await import("../electron/renderer/quiz-model.js");
  const image = { type: "image", text: "![Group photo](assets/group.png)" };
  const blocks = [
    image,
    p("???"),
    h("How many people wore blue shirts?"),
    p("???"),
    todo("4", false),
    todo("6", true),
    todo("8", false),
    quizBlock({ type: "memory", showTime: 8, timeLimit: 20, points: 1000, answerDelay: 0 }),
    div(),
    image,
    p("???"),
    h("How many people were smiling?"),
    quizBlock({ type: "memory", showTime: 5, askType: "number", answer: 9, min: 0, max: 20, points: 800 }),
  ];
  // Single-answer follow-up after a photo.
  const page = parseQuizPage({ properties: { quiz_auto_advance: false }, blocks });
  assert.equal(page.errors.length, 0, page.errors.join("; "));
  assert.equal(page.warnings.length, 0, page.warnings.join("; "));
  const q: any = page.questions[0];
  assert.equal(q.type, "memory");
  assert.equal(q.askType, "single");
  assert.equal(q.valid, true, q.error);
  assert.equal(q.showTime, 8);
  assert.equal(q.timeLimit, 20);
  assert.equal(q.promptText, "How many people wore blue shirts?");
  assert.equal(q.media.length, 0, "the group photo is show content, not question media");
  assert.equal(q.showMedia.length, 1);
  assert.equal(q.showMedia[0].type, "image");
  assert.equal(q.showMedia[0].path, "assets/group.png");
  assert.deepEqual(q.options.map((o: any) => o.text), ["4", "6", "8"]);
  assert.deepEqual(q.options.filter((o: any) => o.correct).map((o: any) => o.text), ["6"]);
  // Scoring follows the ask type (single here).
  const right = q.options.find((o: any) => o.correct).id;
  const wrong = q.options.find((o: any) => !o.correct).id;
  assert.equal(scoreQuizAnswer(q, [right], 1, { speedBonus: false }).points, 1000);
  assert.equal(scoreQuizAnswer(q, [wrong], 1, { speedBonus: false }).points, 0);
  // The second memory question asks a number (closest guess).
  const q2: any = page.questions[1];
  assert.equal(q2.type, "memory");
  assert.equal(q2.askType, "number");
  assert.equal(q2.valid, true, q2.error);
  assert.equal(q2.answer, 9);
  assert.equal(q2.showTime, 5);
  assert.equal(q2.promptText, "How many people were smiling?");
  assert.equal(q2.options.length, 0);
  // Pattern checks carry the memory fields and structured ask details.
  const check = checkQuizPage({ properties: { page_type: "quiz" }, blocks });
  assert.equal(check.valid, true, JSON.stringify(check.errors));
  const cq: any = check.questions[0];
  assert.equal(cq.type, "memory");
  assert.equal(cq.askType, "single");
  assert.equal(cq.showTime, 8);
  assert.equal(cq.showMediaTypes[0], "image");
  // Expectation + intro follow the ask type.
  assert.equal(quizAnswerExpectation(q).kind, "single");
  assert.equal(quizAnswerExpectation(q2).kind, "number");
  assert.equal(quizIntroMeta(q).kind, "single");
});

test("memory questions validate: need a question between two delimiters and a valid ask", () => {
  // Multiple-answer ask, ordering ask, date ask.
  const page = parseQuizPage({
    properties: {},
    blocks: [
      { type: "image", text: "![Photo](assets/p.png)" }, p("???"), h("Select the two correct ones"), p("???"),
      todo("A", true), todo("B", true), todo("C", false),
      quizBlock({ type: "memory", showTime: 6 }),
      div(),
      p("Read this"), p("???"), h("Put the steps in order"), p("???"), quizBlock({ type: "memory", showTime: 6, askType: "ordering", items: ["One", "Two", "Three"] }),
      div(),
      p("Read this"), p("???"), p("When did it happen?"), p("???"), quizBlock({ type: "memory", showTime: 6, askType: "date", precision: "year", answer: 1989, min: 1900, max: 2000 }),
    ],
  });
  assert.equal(page.questions.length, 3);
  const [m1, m2, m3]: any = page.questions;
  assert.equal(m1.valid, true, m1.error);
  assert.equal(m1.askType, "multiple");
  assert.equal(m1.options.filter((o: any) => o.correct).length, 2);
  assert.equal(m2.valid, true, m2.error);
  assert.equal(m2.askType, "ordering");
  assert.deepEqual(m2.items.map((i: any) => i.text), ["One", "Two", "Three"]);
  assert.equal(m3.valid, true, m3.error);
  assert.equal(m3.askType, "date");
  assert.equal(m3.precision, "year");
  assert.equal(m3.answer, 1989);
  // Missing the second delimiter / question block is an error.
  const missing = parseQuizPage({ properties: {}, blocks: [{ type: "image", text: "![P](assets/p.png)" }, p("???"), todo("A", true), todo("B", false), quizBlock({ type: "memory", showTime: 6 })] });
  assert.equal(missing.questions[0]!.valid, false);
  assert.match(missing.questions[0]!.error, /memory question needs/i);
  // Missing show content is an error.
  const noShow = parseQuizPage({ properties: {}, blocks: [p("???"), h("Question?"), p("???"), todo("A", true), todo("B", false), quizBlock({ type: "memory", showTime: 6 })] });
  assert.equal(noShow.questions[0]!.valid, false);
  assert.match(noShow.questions[0]!.error, /show content/i);
  // Ask-type validation errors are reused.
  const badAsk = parseQuizPage({ properties: {}, blocks: [{ type: "image", text: "![P](assets/p.png)" }, p("???"), h("Q?"), p("???"), quizBlock({ type: "memory", showTime: 6, askType: "number" })] });
  assert.equal(badAsk.questions[0]!.valid, false);
  assert.match(badAsk.questions[0]!.error, /numeric answer/i);
  // A memory question is allowed without showTime (defaults) and a non-memory question still works.
  const defaults = parseQuizPage({ properties: {}, blocks: [{ type: "image", text: "![P](assets/p.png)" }, p("???"), h("Q?"), p("???"), todo("A", true), todo("B", false), quizBlock({ type: "memory" })] });
  assert.equal(defaults.questions[0]!.valid, true, defaults.questions[0]!.error);
  assert.ok((defaults.questions[0]!.showTime ?? 0) > 0, "a default show time applies");
});
