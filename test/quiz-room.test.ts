import assert from "node:assert/strict";
import { test } from "node:test";
import { parseQuizPage } from "../electron/renderer/quiz-model.js";
import { createQuizRoom } from "../electron/web-server/quiz-room.js";

const h = (text: string) => ({ type: "h2", text });
const p = (text: string) => ({ type: "paragraph", text });
const todo = (text: string, correct: boolean) => ({ type: "todo", text, checked: correct });
const div = () => ({ type: "divider" });
const quizBlock = (obj: unknown) => ({ type: "code", lang: "quiz", text: JSON.stringify(obj) });

function sampleQuiz() {
  return parseQuizPage({
    properties: { quiz_auto_advance: true, quiz_auto_advance_seconds: 5, quiz_speed_bonus: true },
    blocks: [
      h("Q1 multiple partial"),
      todo("A", true),
      todo("B", true),
      todo("C", false),
      quizBlock({ timeLimit: 10, points: 1000, answerDelay: 0 }),
      div(),
      h("Q2 untimed single"),
      todo("Yes", true),
      todo("No", false),
      quizBlock({ timeLimit: 0, points: 500, answerDelay: 0 }),
    ],
  });
}

test("quiz room runs lobby -> question -> results -> auto-advance -> finished with ephemeral state", () => {
  const room = createQuizRoom({ quiz: sampleQuiz(), code: "ABC123", hostToken: "secret-host", passcode: "PASS99" });
  assert.equal(room.phase, "lobby");
  assert.equal(room.revision, 0);
  assert.equal(room.verifyPasscode("PASS99"), true);
  assert.equal(room.verifyPasscode("wrong"), false);
  assert.equal(room.hostState().joinPasscode, "PASS99");
  room.addPlayer("s1", "Ada", "#4f8cff", "🦊");
  room.addPlayer("s2", "Grace", "not-a-color", "x".repeat(20));
  let p1: any = room.playerState("s1");
  assert.equal("joinPasscode" in p1, false);
  assert.equal(p1.phase, "lobby");
  assert.equal(p1.playerCount, 2);
  assert.equal(p1.question, null);
  assert.equal(p1.you.color, "#4f8cff");
  assert.equal(p1.you.emoji, "🦊");
  assert.notEqual(room.playerState("s2").you.color, "not-a-color", "invalid colors fall back");
  assert.ok(room.playerState("s2").you.emoji.length <= 8);

  room.start(1000);
  assert.equal(room.phase, "question");
  p1 = room.playerState("s1");
  assert.equal(p1.questionIndex, 0);
  assert.equal(p1.totalQuestions, 2);
  assert.equal(p1.deadlineAt, 11000);
  assert.deepEqual(p1.question.options.map((o: any) => o.text), ["A", "B", "C"]);
  assert.equal("correct" in p1.question.options[0], false, "player payload hides correct flags");
  const host: any = room.hostState();
  assert.equal(host.question.options[0].correct, true, "host payload includes correctness");
  assert.equal(JSON.stringify(host).includes("secret-host"), false, "host token never in state");

  const a = p1.question.options[0].id;
  const b = p1.question.options[1].id;
  const c = p1.question.options[2].id;
  assert.equal(room.submitAnswer("s1", "q1", [a], 6000).ok, true);
  assert.equal(room.submitAnswer("s1", "q1", [a], 6500).duplicate, true, "same answer retry is idempotent");
  assert.equal(room.submitAnswer("s1", "q1", [b], 6500).ok, false, "changed answer rejected");
  assert.equal(room.submitAnswer("nobody", "q1", [a], 5000).ok, false);
  assert.equal(room.submitAnswer("s2", "q1", ["not-an-option"], 5000).ok, false);
  assert.equal(room.playerState("s1").you.answered, true);
  assert.equal(room.playerState("s1").results, undefined, "results hidden while question open");
  const midHost: any = room.hostState();
  assert.equal(midHost.players.find((p: any) => p.id === "s1").answered, true);
  assert.equal(midHost.players.find((p: any) => p.id === "s2").answered, false);

  assert.equal(room.tick(10999), false);
  assert.equal(room.phase, "question");
  assert.equal(room.tick(11000), true, "deadline locks the question");
  assert.equal(room.phase, "results");
  const res: any = room.playerState("s1");
  assert.deepEqual(res.correctIds, [a, b]);
  assert.equal(res.results.answered, 1);
  assert.equal(res.results.counts[c], 0);
  assert.ok(res.you.score > 0);
  assert.equal(res.leaderboard.length, 2);
  assert.equal(res.leaderboard[0].score >= res.leaderboard[1].score, true);
  assert.equal(room.submitAnswer("s1", "q1", [b], 12000).ok, false, "late answer rejected");

  assert.equal(room.tick(15999), false);
  assert.equal(room.tick(16000), true, "auto-advance after results delay");
  assert.equal(room.phase, "question");
  assert.equal(room.playerState("s1").questionIndex, 1);
  assert.equal(room.playerState("s1").deadlineAt, null, "untimed question has no deadline");
  assert.equal(room.tick(999999), false, "untimed question never auto-locks");

  // Single-answer questions auto-submit: the pick locks the question right away.
  assert.equal(room.submitAnswer("s1", "q2", [room.playerState("s1").question.options[0].id], 20000).ok, true);
  assert.equal(room.phase, "results");
  assert.equal(room.tick(26000), true);
  assert.equal(room.phase, "finished");
  assert.equal(room.hostState().phase, "finished");
});

test("all players answering locks the question and exposes score gains", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [h("Q"), todo("Yes", true), todo("No", true), todo("Maybe", false), todo("Never", false), quizBlock({ timeLimit: 20, points: 600, answerDelay: 0, scoring: "all_or_nothing" })],
  });
  const room = createQuizRoom({ quiz, code: "ALL", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.start(1000);
  const opts = room.playerState("a").question.options;
  assert.equal(room.submitAnswer("a", "q1", [opts[0].id, opts[1].id], 2000).ok, true);
  assert.equal(room.phase, "question", "waits for the other player");
  const submit = room.submitAnswer("b", "q1", [opts[2].id], 3000);
  assert.equal(submit.ok, true);
  assert.equal(submit.locked, true);
  assert.equal(room.phase, "results");
  const host: any = room.hostState();
  const ada = host.players.find((p: any) => p.id === "a");
  const grace = host.players.find((p: any) => p.id === "b");
  assert.equal(ada.answered, true);
  assert.equal(ada.pointsGained, 600);
  assert.equal(ada.correct, true);
  assert.equal(grace.pointsGained, 0);
  assert.equal(host.leaderboard[0].id, "a");
});

test("question answer delay reveals options after the configured delay and starts the timer then", () => {
  const quiz = parseQuizPage({
    properties: { quiz_default_delay: 2 },
    blocks: [h("Delayed"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 5, answerDelay: 3, points: 500 })],
  });
  const room = createQuizRoom({ quiz, code: "DLY", hostToken: "h" });
  room.addPlayer("p", "Pat");
  room.start(1000);
  let state: any = room.playerState("p");
  assert.equal(state.optionsReady, false);
  assert.equal(state.optionsAvailableAt, 4000);
  assert.equal(state.shownAt, 1000);
  assert.equal(state.startedAt, 4000);
  assert.equal(state.deadlineAt, 9000, "timer starts when options become available");
  assert.deepEqual(state.question.options, [], "options are withheld until ready");
  assert.equal(room.submitAnswer("p", "q1", ["o1"], 2000).ok, false);
  assert.equal(room.tick(3999), false);
  assert.equal(room.tick(4000), true, "delay completion bumps revision");
  state = room.playerState("p");
  assert.equal(state.optionsReady, true);
  assert.equal(state.question.options.length, 2);
  assert.equal(room.submitAnswer("p", "q1", [state.question.options[0].id], 5000).ok, true);
  assert.equal(room.phase, "results", "single player answering also locks");
});

test("every question starts with an intro cue that delays the options and the timer until it is done", () => {
  const quiz = parseQuizPage({
    properties: { quiz_default_delay: 0 },
    blocks: [
      h("Single"),
      todo("Yes", true),
      todo("No", false),
      quizBlock({ timeLimit: 5, answerDelay: 0 }),
      div(),
      h("Multi"),
      todo("A", true),
      todo("B", true),
      todo("C", false),
      quizBlock({ timeLimit: 10, answerDelay: 0 }),
      div(),
      h("Year?"),
      quizBlock({ type: "number", answer: 2007, timeLimit: 15, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "INTRO", hostToken: "h", introMs: 2200 });
  room.addPlayer("p", "Pat");
  room.start(1000);
  let state: any = room.playerState("p");
  assert.equal(state.question.kind, "single", "intro cue names the question type");
  assert.equal(state.introUntil, 3200, "intro cue lasts introMs from the start");
  assert.equal(state.optionsReady, false, "the question has not started while the intro plays");
  assert.deepEqual(state.question.options, [], "options are withheld during the intro");
  assert.equal(state.startedAt, null, "the timer has not started during the intro");
  assert.equal(state.deadlineAt, null, "no deadline during the intro");
  assert.equal(room.submitAnswer("p", "q1", ["o1"], 2000).ok, false, "no answering during the intro");
  assert.equal(room.tick(3199), false);
  assert.equal(room.tick(3200), true, "intro completion bumps revision and starts the question");
  state = room.playerState("p");
  assert.equal(state.introUntil, null, "intro cleared once it has finished");
  assert.equal(state.optionsReady, true);
  assert.equal(state.startedAt, 3200, "timer starts when the intro is done");
  assert.equal(state.deadlineAt, 8200, "a full timeLimit runs after the intro");
  assert.equal(state.question.options.length, 2);
  assert.equal(room.submitAnswer("p", "q1", [state.question.options[0].id], 3300).ok, true);

  room.advance(3300); // results -> next question
  assert.equal(room.phase, "question");
  state = room.playerState("p");
  assert.equal(state.question.kind, "multiple");
  assert.equal(state.introUntil, 5500);
  assert.equal(state.deadlineAt, null);
  assert.equal(room.tick(5500), true);
  state = room.playerState("p");
  assert.equal(state.deadlineAt, 15500);

  // Number questions get the same cue; tiny configured intros are clamped.
  const numberRoom = createQuizRoom({ quiz, code: "NUM", hostToken: "h", introMs: 50 });
  numberRoom.addPlayer("p", "Pat");
  numberRoom.start(0, { startIndex: 2 });
  const s2: any = numberRoom.playerState("p");
  assert.equal(s2.question.kind, "number");
  assert.equal(s2.introUntil, 250, "intro cues never run shorter than 250ms");
  assert.equal(numberRoom.tick(250), true);
  assert.equal(numberRoom.playerState("p").deadlineAt, 15250);

  // Disabled via introMs: 0 — no cue, the question starts immediately.
  const noIntroQuiz = parseQuizPage({ properties: { quiz_default_delay: 0 }, blocks: [h("Q"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 5, answerDelay: 0 })] });
  const noIntro = createQuizRoom({ quiz: noIntroQuiz, code: "NI", hostToken: "h", introMs: 0 });
  noIntro.addPlayer("p", "Pat");
  noIntro.start(1000);
  const s3: any = noIntro.playerState("p");
  assert.equal(s3.introUntil, null);
  assert.equal(s3.optionsReady, true);
  assert.equal(s3.deadlineAt, 6000);
  assert.equal(noIntro.submitAnswer("p", "q1", [s3.question.options[0].id], 1100).ok, true);
});

test("the answer delay and video wait run after the intro; skip-wait ends the intro too", () => {
  const quiz = parseQuizPage({
    properties: { quiz_default_delay: 0 },
    blocks: [h("Delayed"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 5, answerDelay: 3 })],
  });
  const room = createQuizRoom({ quiz, code: "DLYI", hostToken: "h", introMs: 2200 });
  room.addPlayer("p", "Pat");
  room.start(1000);
  let state: any = room.playerState("p");
  assert.equal(state.question.kind, "single");
  assert.equal(state.introUntil, 3200, "intro plays first");
  assert.equal(state.optionsReady, false);
  assert.equal(state.optionsAvailableAt, null, "the answer delay has not started during the intro");
  assert.equal(state.deadlineAt, null);
  assert.deepEqual(state.question.options, []);
  assert.equal(room.tick(3199), false);
  assert.equal(room.tick(3200), true, "intro ends, the answer delay starts");
  state = room.playerState("p");
  assert.equal(state.introUntil, null);
  assert.equal(state.optionsReady, false, "the configured answer delay still runs after the intro");
  assert.equal(state.optionsAvailableAt, 6200, "delay counts from the end of the intro");
  assert.equal(state.startedAt, 6200);
  assert.equal(state.deadlineAt, 11200, "timer starts when options arrive");
  assert.equal(room.tick(6199), false);
  assert.equal(room.tick(6200), true);
  state = room.playerState("p");
  assert.equal(state.optionsReady, true);
  assert.equal(state.question.options.length, 2);
  assert.equal(room.submitAnswer("p", "q1", [state.question.options[0].id], 6300).ok, true);

  // skip-wait during the intro jumps straight to answerable options.
  const room2 = createQuizRoom({ quiz, code: "SKIPI", hostToken: "h", introMs: 2200 });
  room2.addPlayer("p", "Pat");
  room2.start(1000);
  assert.equal(room2.hostCommand("skip-wait", 1500).ok, true);
  const s2: any = room2.playerState("p");
  assert.equal(s2.introUntil, null);
  assert.equal(s2.optionsReady, true);
  assert.equal(s2.startedAt, 1500);
  assert.equal(s2.deadlineAt, 6500);
  assert.equal(s2.deadlineAt, 6500, "skip-wait starts the timer now");

  // Video wait: the video itself plays after the intro; timer after the video.
  const videoQuiz = parseQuizPage({
    properties: { quiz_default_delay: 0 },
    blocks: [
      h("Watch this"),
      { type: "paragraph", text: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10&end=25" },
      { type: "paragraph", text: "???" },
      todo("Yes", true),
      todo("No", false),
      quizBlock({ timeLimit: 10, points: 500 }),
    ],
  });
  const room3 = createQuizRoom({ quiz: videoQuiz, code: "VIDI", hostToken: "h", introMs: 2200 });
  room3.addPlayer("p", "Pat");
  room3.start(1000);
  assert.equal(room3.playerState("p").introUntil, 3200);
  assert.equal(room3.playerState("p").waitingForVideo, true);
  assert.equal(room3.playerState("p").deadlineAt, null);
  assert.equal(room3.tick(3200), true);
  const afterIntro: any = room3.playerState("p");
  assert.equal(afterIntro.introUntil, null);
  assert.equal(afterIntro.waitingForVideo, true, "video still waits after the intro");
  assert.equal(afterIntro.optionsReady, false);
  assert.equal(afterIntro.deadlineAt, null);
  assert.equal(room3.hostCommand("video-done", 5000).ok, true);
  assert.equal(room3.playerState("p").deadlineAt, 15000, "timer starts after the video, after intro+video");
});

test("question payload carries promptParts so host and phones style a paragraph below the question as body text", () => {
  const quiz = parseQuizPage({
    properties: {},
    blocks: [
      { type: "heading", level: 2, text: "Mor tager en pause på en bænk..." },
      { type: "paragraph", text: "Hvor er vi henne?" },
      todo("A", true), todo("B", false),
      quizBlock({ timeLimit: 20, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "PARTS", hostToken: "h" });
  room.addPlayer("p", "Pat");
  room.start(1000);
  for (const st of [room.hostState(), room.playerState("p")]) {
    assert.deepEqual(st.question.promptParts.lead, ["Mor tager en pause på en bænk..."]);
    assert.deepEqual(st.question.promptParts.rest, ["Hvor er vi henne?"]);
  }
});

test("Skip wait reveals the answer options immediately during a text answer delay", () => {
  const quiz = parseQuizPage({
    properties: { quiz_default_delay: 2 },
    blocks: [h("Delayed"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 5, answerDelay: 30 })],
  });
  const room = createQuizRoom({ quiz, code: "SKIP", hostToken: "h" });
  room.addPlayer("p", "Pat");
  room.start(1000);
  assert.equal(room.playerState("p").optionsReady, false);
  const before = room.hostState().revision;
  const res = room.hostCommand("skip-wait", 2000);
  assert.equal(res.ok, true);
  const state = room.playerState("p");
  assert.equal(state.optionsReady, true, "skip-wait makes the options available now");
  assert.equal(state.optionsAvailableAt, 2000);
  assert.equal(state.startedAt, 2000, "the timer starts when the host skipped the wait");
  assert.equal(state.deadlineAt, 7000);
  assert.ok(state.revision > before, "state change is broadcast");
  assert.equal(state.question.options.length, 2);
  assert.equal(room.hostCommand("skip-wait", 3000).ok, false, "nothing left to skip once options are ready");
});

test("all-or-nothing override, speed bonus toggle and manual host controls", () => {
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [
      h("Multi hard"),
      todo("1", true),
      todo("2", true),
      todo("3", false),
      quizBlock({ timeLimit: 10, points: 1000, scoring: "all_or_nothing", answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "XYZ", hostToken: "h" });
  room.addPlayer("p", "Pat");
  assert.equal(room.hostCommand("next", 0).ok, false, "cannot advance from lobby with next");
  room.start(1000);
  const options = room.playerState("p").question.options;
  const [o1, o2] = options;
  assert.equal(room.submitAnswer("p", "q1", [o1.id], 1500).ok, true);
  room.hostCommand("lock", 2000);
  assert.equal(room.playerState("p").you.score, 0, "partial selection earns nothing in all-or-nothing");
  assert.equal(room.phase, "results");
  assert.equal(room.tick(999999), false, "autoAdvance false stays on results");
  assert.equal(room.hostCommand("next", 3000).ok, true);
  assert.equal(room.phase, "finished");
});

test("shuffle flags, invalid/empty quiz and host commands are safe", () => {
  const bad = createQuizRoom({ quiz: parseQuizPage({ blocks: [], properties: {} }), code: "BAD", hostToken: "h" });
  assert.equal(bad.start(0).ok, false);
  assert.equal(bad.start(0).ok, false);
  const quiz = parseQuizPage({
    properties: { quiz_shuffle_answers: false },
    blocks: [h("Q"), todo("Correct", true), todo("Wrong", false), quizBlock({ timeLimit: 0 })],
  });
  const room = createQuizRoom({ quiz, code: "ONE", hostToken: "h" });
  room.addPlayer("p", "P");
  assert.equal(room.hostCommand("start", 100).ok, true);
  assert.equal(room.hostCommand("bogus", 200).ok, false);
  assert.equal(room.hostCommand("finish", 300).ok, true);
  assert.equal(room.phase, "finished");
  assert.deepEqual(room.playerState("p").leaderboard, [{ id: "p", name: "P", score: 0, rank: 1, color: "#4f8cff", emoji: "🙂" }]);
});


test("quiz room authorizes page and per-question background media paths", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz", quiz_background: "assets/page-bg.jpg" },
    blocks: [
      h("Q1"),
      todo("Yes", true),
      todo("No", false),
      quizBlock({ backgroundImage: "assets/q1-bg.jpg" }),
      div(),
      h("Q2"),
      todo("A", true),
      todo("B", false),
    ],
  });
  const room = createQuizRoom({ quiz, code: "BG", hostToken: "h" });
  assert.equal(room.hasMediaPath("assets/page-bg.jpg"), true);
  assert.equal(room.hasMediaPath("assets/q1-bg.jpg"), true);
  assert.equal(room.hasMediaPath("assets/other.jpg"), false);
  room.addPlayer("local", "You");
  room.start(1000);
  const player: any = room.playerState("local");
  assert.equal(player.question.backgroundImage, "assets/q1-bg.jpg");
  room.advance(2000);
  const host: any = room.hostState();
  room.advance(2000);
  assert.equal(room.playerState("local").question.backgroundImage, "assets/page-bg.jpg");
});


test("quiz room withholds options until a YouTube video finishes, then starts the timer", () => {
  const quiz = parseQuizPage({
    properties: { page_type: "quiz", quiz_default_delay: 1 },
    blocks: [
      h("Watch this"),
      p("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10&end=25"),
      p("???"),
      todo("Yes", true),
      todo("No", false),
      quizBlock({ timeLimit: 10, points: 500 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "VID", hostToken: "h" });
  room.addPlayer("p", "Pat");
  room.start(1000);
  let state: any = room.playerState("p");
  assert.equal(state.waitingForVideo, true);
  assert.equal(state.optionsReady, false);
  assert.equal(state.deadlineAt, null);
  assert.equal(state.question.media[0].start, 10);
  assert.equal(state.question.media[0].end, 25);
  assert.deepEqual(state.question.options, []);
  assert.equal(room.submitAnswer("p", "q1", ["o1"], 2000).ok, false);
  assert.equal(room.tick(1500), false);
  const done = room.hostCommand("video-done", 3000);
  assert.equal(done.ok, true);
  state = room.playerState("p");
  assert.equal(state.waitingForVideo, false);
  assert.equal(state.optionsReady, true);
  assert.equal(state.startedAt, 3000);
  assert.equal(state.deadlineAt, 13000, "question timer starts after the video ends");
  assert.equal(state.question.options.length, 2);
});

test("number-guess question: guesses accepted, closest wins on lock, results expose target and distances", () => {
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [
      h("Which year did the first iPhone launch?"),
      quizBlock({ type: "number", answer: 2007, step: 1, unit: "", timeLimit: 30, points: 1000, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "NUM", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Bo", "#4fb286", "🐼");
  room.addPlayer("c", "Cy", "#e6a23c", "🦊");
  room.start(1000);
  let state: any = room.playerState("a");
  assert.equal(state.question.type, "number");
  assert.equal(state.question.answer, undefined, "target is hidden while the question is open");
  assert.equal(state.question.unit, "");
  assert.equal(state.question.step, 1);
  assert.equal(state.question.options.length, 0);
  assert.equal(room.submitAnswer("a", "q1", [2012], 5000).ok, true);
  assert.equal(room.submitAnswer("b", "q1", [1990], 5000).ok, true);
  assert.equal(room.submitAnswer("c", "q1", [2005], 6000).ok, true);
  // duplicate / invalid guesses
  assert.equal(room.submitAnswer("c", "q1", [2006], 6500).ok, false);
  assert.equal(room.submitAnswer("c", "q1", [2005], 6500).duplicate, true);
  assert.equal(room.phase, "results", "all players guessed → locks");
  state = room.playerState("a");
  assert.equal(state.question.answer, 2007, "target revealed in results");
  assert.equal(state.correctIds, undefined);
  assert.equal(state.numberResults.target, 2007);
  assert.deepEqual(state.numberResults.winnerIds, ["c"]);
  const guesses = Object.fromEntries(state.numberResults.results.map((r: any) => [r.id, r]));
  assert.equal(guesses.c.value, 2005);
  assert.equal(guesses.c.distance, 2);
  assert.equal(guesses.c.points, 1000);
  assert.equal(guesses.a.distance, 5);
  assert.equal(guesses.a.points, 0);
  assert.equal(guesses.b.distance, 17);
  assert.equal(guesses.b.points, 0);
  // host state includes the guess values + distances too
  const host: any = room.hostState();
  assert.equal(host.numberResults.target, 2007);
  assert.equal(host.players.find((p: any) => p.id === "c").pointsGained, 1000);
  assert.equal(host.players.find((p: any) => p.id === "c").answered, true);
  assert.equal(host.players.find((p: any) => p.id === "a").pointsGained, 0);
  // Tie: two closest guesses both win.
  const quiz2 = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [h("Tie"), quizBlock({ type: "number", answer: 100, timeLimit: 30, points: 500, answerDelay: 0 })],
  });
  const room2 = createQuizRoom({ quiz: quiz2, code: "TIE", hostToken: "h" });
  room2.addPlayer("a", "Ada"); room2.addPlayer("b", "Bo");
  room2.start(1000);
  room2.submitAnswer("a", "q1", [102], 2000);
  room2.submitAnswer("b", "q1", [98], 2000);
  const r2: any = room2.hostState();
  assert.deepEqual([...r2.numberResults.winnerIds].sort(), ["a", "b"]);
  assert.equal(r2.players.find((p: any) => p.id === "a").pointsGained, 500);
  assert.equal(r2.players.find((p: any) => p.id === "b").pointsGained, 500);
  // One player only locks on guess.
  const room3 = createQuizRoom({ quiz: quiz2, code: "ONE", hostToken: "h" });
  room3.addPlayer("a", "Ada");
  room3.start(1000);
  assert.equal(room3.submitAnswer("a", "q1", [100], 2000).locked, true);
  assert.equal(room3.phase, "results");
});

test("round separator pauses on a round title card until the host resumes, or auto-resumes when timed", () => {
  const h2 = (text: string) => ({ type: "h2", text });
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [
      h2("Round 1 — Warm-up"),
      { type: "paragraph", text: "Easy questions first." },
      quizBlock({ round: "Round 1", roundTime: 0, icon: "🎉", backgroundImage: "assets/round.jpg", backgroundDim: 60 }),
      div(),
      h2("Q1"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 20, answerDelay: 0, points: 500 }),
      div(),
      h2("Round 2 — Finale"),
      quizBlock({ round: "Round 2", roundTime: 5 }),
      div(),
      h2("Q2"), todo("C", true), todo("D", false), quizBlock({ timeLimit: 20, answerDelay: 0, points: 500 }),
    ],
  });
  assert.equal(quiz.questions.length, 2);
  const room = createQuizRoom({ quiz, code: "RND", hostToken: "h" });
  room.addPlayer("a", "Ada");
  room.addPlayer("b", "Bo");
  // start → round 1 card first (manual: no auto timer)
  room.start(1000);
  let host: any = room.hostState();
  assert.equal(room.phase, "round");
  assert.equal(host.round.title, "Round 1");
  assert.equal(host.round.subtitle, "Round 1 — Warm-up\nEasy questions first.");
  assert.equal(host.round.manual, true);
  assert.equal(host.round.autoResumeAt, null);
  assert.equal(host.round.icon, "🎉");
  assert.equal(host.round.backgroundImage, "assets/round.jpg");
  assert.equal(host.round.backgroundDim, 60);
  assert.equal(room.hasMediaPath("assets/round.jpg"), true, "round background image is allowed for phones");
  assert.equal(room.questionIndex, 0);
  assert.equal(room.tick(999999), false, "manual round waits for the host");
  assert.equal(room.phase, "round");
  // host resumes
  const resumed = room.hostCommand("next", 2000);
  assert.equal(resumed.ok, true);
  assert.equal(room.phase, "question");
  const q1 = room.playerState("a");
  assert.equal(q1.question.id, "q1");
  assert.equal(q1.deadlineAt, 22000, "timer starts when the round is resumed");
  // answer + lock + next → round 2 (timed 5s)
  room.submitAnswer("a", "q1", ["o1"], 3000);
  room.submitAnswer("b", "q1", ["o2"], 3000);
  assert.equal(room.phase, "results");
  assert.equal(room.hostCommand("next", 4000).ok, true);
  host = room.hostState();
  assert.equal(room.phase, "round");
  assert.equal(host.round.title, "Round 2");
  assert.equal(host.round.manual, false);
  assert.equal(host.round.timeLimit, 5);
  assert.equal(host.round.autoResumeAt, 9000);
  assert.deepEqual(host.round.media, []);
  assert.equal(room.tick(8999), false);
  assert.equal(room.tick(9000), true, "timed round auto-resumes");
  assert.equal(room.phase, "question");
  const q2 = room.playerState("a");
  assert.equal(q2.question.id, "q2");
  assert.equal(q2.deadlineAt, 29000, "timer starts when the round auto-resumes");
  // host can also resume a timed round early
  const room2 = createQuizRoom({ quiz, code: "RND2", hostToken: "h" });
  room2.addPlayer("a", "Ada");
  room2.start(1000);
  assert.equal(room2.phase, "round");
  assert.equal(room2.hostCommand("round-done", 1500).ok, true);
  assert.equal(room2.phase, "question");
  // player state exposes the round card too (phones)
  const room3 = createQuizRoom({ quiz, code: "RND3", hostToken: "h" });
  room3.addPlayer("p", "Pat");
  room3.start(1000);
  const ps: any = room3.playerState("p");
  assert.equal(ps.phase, "round");
  assert.equal(ps.round.title, "Round 1");
  assert.equal(ps.round.manual, true);
});

test("start can begin at a chosen question index, skipping earlier questions and round cards", () => {
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [
      h("Q1"), todo("A", true), todo("B", false), quizBlock({ timeLimit: 10, answerDelay: 0, points: 100 }),
      div(),
      h("Round 2"),
      quizBlock({ round: "Round 2", roundTime: 0 }),
      div(),
      h("Q2"), todo("C", true), todo("D", false), quizBlock({ timeLimit: 10, answerDelay: 0, points: 200 }),
      div(),
      h("Q3"), todo("E", true), todo("F", false), quizBlock({ timeLimit: 10, answerDelay: 0, points: 300 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "MID", hostToken: "h" });
  room.addPlayer("a", "Ada");
  const res: any = room.start(1000, { startIndex: 1 });
  assert.equal(res.ok, true);
  assert.equal(room.phase, "question", "round card is skipped when jumping straight to a question");
  const st: any = room.playerState("a");
  assert.equal(st.questionIndex, 1);
  assert.equal(st.question.id, "q2");
  assert.equal(st.deadlineAt, 11000, "timer starts at the chosen question");
  // Advance goes on to q3 normally.
  room.hostCommand("lock", 2000);
  assert.equal(room.phase, "results");
  room.hostCommand("next", 3000);
  assert.equal(room.playerState("a").question.id, "q3");
  // Out-of-range indexes clamp safely.
  const room2 = createQuizRoom({ quiz, code: "MID2", hostToken: "h" });
  room2.addPlayer("a", "Ada");
  room2.start(1000, { startIndex: 99 });
  assert.equal(room2.playerState("a").question.id, "q3");
  const room3 = createQuizRoom({ quiz, code: "MID3", hostToken: "h" });
  room3.addPlayer("a", "Ada");
  room3.start(1000, { startIndex: -4 });
  assert.equal(room3.playerState("a").question.id, "q1", "negative startIndex clamps to the first question");
});

test("closest-number question exposes format/input/scoring options and proximity scoring pays runners-up", () => {
  const quiz = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [
      h("How many?"),
      quizBlock({ type: "number", answer: 100, step: 2, thousands: false, decimals: 0, input: "slider", min: 50, max: 150, scoring: "proximity", timeLimit: 30, points: 1000, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "PRX", hostToken: "h" });
  room.addPlayer("a", "Ada"); room.addPlayer("b", "Bo"); room.addPlayer("c", "Cy");
  room.start(1000);
  const st: any = room.playerState("a");
  assert.equal(st.question.input, "slider");
  assert.equal(st.question.thousands, false);
  assert.equal(st.question.decimals, 0);
  assert.equal(st.question.scoring, "proximity");
  assert.equal(st.question.answer, undefined, "target hidden while open");
  room.submitAnswer("a", "q1", [102], 2000); // d=2
  room.submitAnswer("b", "q1", [104], 2000); // d=4 → 500
  room.submitAnswer("c", "q1", [110], 2000); // d=10 → 200
  const host: any = room.hostState();
  assert.equal(host.phase, "results");
  assert.equal(host.question.answer, 100);
  assert.equal(host.numberResults.input, "slider");
  assert.equal(host.numberResults.thousands, false);
  const byId = Object.fromEntries(host.players.map((p: any) => [p.id, p]));
  assert.equal(byId.a.pointsGained, 1000);
  assert.equal(byId.b.pointsGained, 500);
  assert.equal(byId.c.pointsGained, 200);
  // Default scoring is still winner-takes-all.
  const quiz2 = parseQuizPage({
    properties: { quiz_speed_bonus: false, quiz_auto_advance: false },
    blocks: [h("N"), quizBlock({ type: "number", answer: 100, timeLimit: 30, points: 1000, answerDelay: 0 })],
  });
  const room2 = createQuizRoom({ quiz: quiz2, code: "CLS", hostToken: "h" });
  room2.addPlayer("a", "Ada"); room2.addPlayer("b", "Bo");
  room2.start(1000);
  assert.equal(room2.playerState("a").question.scoring, "closest");
  room2.submitAnswer("a", "q1", [102], 2000);
  room2.submitAnswer("b", "q1", [104], 2000);
  const h2: any = room2.hostState();
  const p2 = Object.fromEntries(h2.players.map((p: any) => [p.id, p]));
  assert.equal(p2.a.pointsGained, 1000);
  assert.equal(p2.b.pointsGained, 0);
});

test("results include a per-question summary: correct answer, distribution counts and who chose what", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [h("Capital?"), todo("Paris", true), todo("London", false), todo("Rome", false), quizBlock({ timeLimit: 30, answerDelay: 0 })],
  });
  // Single-answer questions auto-submit (one pick locks the room), so the
  // distribution is exercised with a two-correct-answer question.
  const quizMulti = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [h("Capital?"), todo("Paris", true), todo("London", true), todo("Rome", false), quizBlock({ timeLimit: 30, answerDelay: 0 })],
  });
  const roomM = createQuizRoom({ quiz: quizMulti, code: "SUM", hostToken: "h" });
  roomM.addPlayer("a", "Ada", "#4f8cff", "🦊");
  roomM.addPlayer("b", "Bo", "#4fb286", "🐼");
  roomM.addPlayer("c", "Cleo", "#e6a23c", "🐸");
  roomM.start(1000);
  const optsM = roomM.playerState("a").question.options;
  const [parisM, londonM, romeM] = optsM.map((o: any) => o.id);
  roomM.submitAnswer("a", "q1", [parisM], 2000);
  roomM.submitAnswer("b", "q1", [parisM], 2100);
  roomM.submitAnswer("c", "q1", [londonM], 2200);
  assert.equal(roomM.phase, "results");
  for (const st of [roomM.hostState(), roomM.playerState("a")]) {
    assert.ok(st.questionSummary, "summary present when results are revealed");
    assert.equal(st.questionSummary.kind, "options");
    assert.deepEqual(st.questionSummary.correctIds, [parisM, londonM]);
    const byId = Object.fromEntries(st.questionSummary.options.map((o: any) => [o.id, o]));
    assert.equal(byId[parisM].correct, true);
    assert.equal(byId[parisM].count, 2);
    assert.deepEqual(byId[parisM].players.map((p: any) => p.id).sort(), ["a", "b"]);
    assert.equal(byId[parisM].players.find((p: any) => p.id === "a").emoji, "🦊");
    assert.equal(byId[parisM].players.find((p: any) => p.id === "a").name, "Ada");
    assert.equal(byId[londonM].count, 1);
    assert.deepEqual(byId[londonM].players.map((p: any) => p.id), ["c"]);
    assert.equal(byId[romeM].count, 0);
    assert.deepEqual(byId[romeM].players, []);
    assert.equal(st.questionSummary.totalAnswered, 3);
    assert.equal(st.questionSummary.playerCount, 3);
  }
  assert.equal(roomM.hostState().questionSummary.options.find((o: any) => o.id === parisM).players.find((p: any) => p.id === "a").color, "#4f8cff");
  // Summary is exposed only when the results are revealed, never while open.
  const quiz2 = parseQuizPage({ properties: { quiz_auto_advance: false }, blocks: [h("Q"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 30, answerDelay: 0 })] });
  const room2 = createQuizRoom({ quiz: quiz2, code: "SUM2", hostToken: "h" });
  room2.addPlayer("a", "Ada");
  room2.start(1000);
  assert.equal(room2.playerState("a").questionSummary, undefined, "no summary while the question is open");
});

test("ordering questions: players submit a permutation, exact order wins, partial placement earns share", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [
      h("Put these events in the right order"),
      quizBlock({ type: "ordering", items: ["Moon landing", "Berlin wall fell", "Obama elected"], timeLimit: 0, points: 1000, answerDelay: 0 }),
      div(),
      h("Order (partial)"),
      quizBlock({ type: "ordering", items: ["A", "B", "C", "D"], scoring: "partial", points: 800, timeLimit: 0, answerDelay: 0 }),
    ],
  });
  const t0 = 1_000_000;
  const room = createQuizRoom({ quiz, now: () => t0 });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.addPlayer("c", "Linus", "#e6a23c", "🦉");
  room.start(t0);
  let s: any = room.hostState();
  assert.equal(s.phase, "question");
  assert.equal(s.question.type, "ordering");
  assert.equal(s.question.kind, "ordering");
  assert.deepEqual([...s.question.items.map((i: any) => i.text)].sort(), ["Berlin wall fell", "Moon landing", "Obama elected"]);
  assert.deepEqual([...s.question.items.map((i: any) => i.text)], s.question.items.map((i: any) => i.text), "items listed");
  assert.equal(s.question.correctOrder, undefined, "correct order stays hidden while the question is open");
  assert.equal(room.playerState("a").question.correctOrder, undefined);
  // Display order is shuffled: it is not the correct order (i1, i2, i3) nor its reverse.
  const display = s.question.items.map((i: any) => i.id);
  assert.notDeepEqual(display, ["i1", "i2", "i3"]);
  assert.notDeepEqual(display, ["i3", "i2", "i1"]);
  const correct = ["i1", "i2", "i3"];
  const wrong = ["i3", "i2", "i1"];
  // Invalid submissions are rejected.
  assert.equal(room.submitAnswer("a", s.question.id, ["i1"], t0 + 10).ok, false);
  assert.equal(room.submitAnswer("a", s.question.id, ["i1", "i1", "i2"], t0 + 10).ok, false);
  assert.equal(room.submitAnswer("a", s.question.id, ["i1", "i2", "i9"], t0 + 10).ok, false);
  assert.equal(room.submitAnswer("a", s.question.id, correct, t0 + 10).ok, true);
  assert.equal(room.submitAnswer("b", s.question.id, wrong, t0 + 20).ok, true);
  assert.equal(room.submitAnswer("c", s.question.id, wrong, t0 + 30).ok, true);
  const done: any = room.hostState();
  assert.equal(done.phase, "results", "everyone answered → lock");
  assert.equal(done.questionSummary.kind, "ordering");
  assert.deepEqual(done.questionSummary.correctOrder, correct);
  assert.deepEqual(done.questionSummary.correctTexts, ["Moon landing", "Berlin wall fell", "Obama elected"]);
  // Each player's submitted order is in the summary.
  const byId = new Map<string, any>(done.questionSummary.results.map((r: any) => [r.id, r]));
  assert.deepEqual(byId.get("a").order, correct);
  assert.equal(byId.get("a").correct, true);
  assert.equal(byId.get("a").points, 1000);
  assert.equal(byId.get("b").correct, false);
  assert.equal(byId.get("b").points, 0);
  assert.equal(byId.get("c").points, 0);
  // Duplicate after lock is idempotent; different answer rejected.
  assert.equal(room.submitAnswer("a", s.question.id, correct, t0 + 40).duplicate, true);
  assert.equal(room.submitAnswer("a", s.question.id, wrong, t0 + 40).ok, false);
  // Next question: partial scoring.
  room.advance(t0 + 50);
  s = room.hostState();
  assert.equal(s.question.type, "ordering");
  // First answer in option-id-style payload order = [i1, i2, i3, i4] correct.
  room.submitAnswer("a", s.question.id, ["i1", "i2", "i3", "i4"], t0 + 60);
  room.submitAnswer("b", s.question.id, ["i1", "i3", "i2", "i4"], t0 + 70); // 2 of 4 in place
  room.lock(t0 + 80);
  const res2: any = room.hostState();
  assert.equal(res2.phase, "results");
  const rows2 = new Map<string, any>(res2.questionSummary.results.map((r: any) => [r.id, r]));
  assert.equal(rows2.get("a").points, 800);
  assert.equal(rows2.get("b").points, 400);
  assert.equal(rows2.get("b").matched, 2);
  assert.equal([...res2.leaderboard].find((r: any) => r.id === "a").score, 1800);
  assert.equal([...res2.leaderboard].find((r: any) => r.id === "b").score, 400);
});

test("date questions: players submit dates, proximity and closest scoring on the timeline", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [
      h("When did the Berlin Wall fall?"),
      quizBlock({ type: "date", precision: "year", answer: 1989, min: 1900, max: 2000, scoring: "proximity", points: 1000, timeLimit: 0, answerDelay: 0 }),
      div(),
      h("When did we land on the moon?"),
      quizBlock({ type: "date", precision: "day", answer: "1969-07-20", min: 1960, max: 1975, scoring: "closest", points: 500, timeLimit: 0, answerDelay: 0 }),
    ],
  });
  const t0 = 2_000_000;
  const room = createQuizRoom({ quiz, now: () => t0 });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.start(t0);
  let s: any = room.hostState();
  assert.equal(s.question.type, "date");
  assert.equal(s.question.kind, "date");
  assert.equal(s.question.precision, "year");
  assert.equal(s.question.scoring, "proximity");
  assert.equal(s.question.timeline.min, 1900);
  assert.equal(s.question.timeline.max, 2000);
  assert.equal(s.question.answer, undefined, "target stays hidden while the question is open");
  assert.equal(room.playerState("a").question.answer, undefined);
  assert.equal(room.submitAnswer("a", s.question.id, ["not a date"], t0 + 10).ok, false);
  assert.equal(room.submitAnswer("a", s.question.id, ["1989"], t0 + 10).ok, true);
  assert.equal(room.submitAnswer("b", s.question.id, ["1979"], t0 + 20).ok, true);
  const done: any = room.hostState();
  assert.equal(done.phase, "results");
  assert.equal(done.dateResults.target, "1989");
  assert.equal(done.dateResults.precision, "year");
  assert.equal(done.dateResults.scoring, "proximity");
  assert.deepEqual(done.dateResults.winnerIds, ["a"]);
  const byId = new Map<string, any>(done.dateResults.results.map((r: any) => [r.id, r]));
  assert.equal(byId.get("a").distance, 0);
  assert.equal(byId.get("a").points, 1000);
  assert.ok(byId.get("b").points > 0 && byId.get("b").points < 1000, "closer-to-answer ordering: 10 years off earns partial points");
  assert.equal(byId.get("b").value, "1979");
  assert.equal(done.questionSummary.kind, "date");
  assert.equal(done.questionSummary.target, "1989");
  assert.equal(done.questionSummary.results.length, 2);
  // Phone player sees the date results too.
  const ps: any = room.playerState("a");
  assert.equal(ps.dateResults.target, "1989");
  assert.equal(ps.you.date, "1989");
  // Duplicate after lock; wrong date rejected.
  assert.equal(room.submitAnswer("a", s.question.id, ["1989"], t0 + 30).duplicate, true);
  assert.equal(room.submitAnswer("a", s.question.id, ["1988"], t0 + 30).ok, false);
  // Next question: closest scoring gives all points to the closest date, ties share.
  room.advance(t0 + 40);
  s = room.hostState();
  assert.equal(s.question.precision, "day");
  assert.equal(s.question.timeline.max, 1975);
  room.submitAnswer("a", s.question.id, ["1969-07-21"], t0 + 60);
  room.submitAnswer("b", s.question.id, ["1969-07-19"], t0 + 70);
  const res2: any = room.hostState();
  const rows2 = new Map<string, any>(res2.questionSummary.results.map((r: any) => [r.id, r]));
  assert.equal(rows2.get("a").points, 500);
  assert.equal(rows2.get("b").points, 500, "both one day off — tie shares the win");
  assert.equal(rows2.get("a").winner, true);
  assert.equal(rows2.get("b").winner, true);
  assert.equal(res2.dateResults.results.length, 2);
});

test("test mode: simulated players answer questions, add bots, and try scoring modes", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_speed_bonus: false },
    blocks: [
      h("Capital of France?"),
      p("???"),
      todo("Paris", true),
      todo("London", false),
      todo("Rome", false),
      quizBlock({ timeLimit: 0, points: 1000, answerDelay: 0 }),
      div(),
      h("Put in order"),
      quizBlock({ type: "ordering", items: ["A", "B", "C"], points: 900, timeLimit: 0, answerDelay: 0 }),
      div(),
      h("When did the Berlin Wall fall?"),
      quizBlock({ type: "date", precision: "year", answer: 1989, min: 1950, max: 2000, points: 700, timeLimit: 0, answerDelay: 0 }),
    ],
  });
  let now = 5_000_000;
  const room = createQuizRoom({ quiz, now: () => now });
  // No simulated players in a normal room.
  assert.equal(room.hostState().testMode, false);
  // Test mode: preset simulated players in the lobby, not flagged as "you".
  const tm = createQuizRoom({ quiz, now: () => now, testMode: true });
  assert.equal(tm.hostState().testMode, true);
  assert.deepEqual(tm.hostState().players.map((p: any) => p.name), ["Ada", "Grace"]);
  assert.equal(tm.hostState().players.every((p: any) => p.simulated && !p.you), true);
  const added = tm.addSimulatedPlayer("Linus");
  assert.ok(added && added.id);
  assert.equal(tm.hostState().playerCount, 3);
  // Simulated players answer through the same submitAnswer path.
  tm.hostCommand("start", now);
  let s: any = tm.hostState();
  assert.equal(s.question.type, "single");
  const correctOpt = s.question.options.find((o: any) => o.text === "Paris");
  assert.ok(correctOpt);
  const wrongOpt = s.question.options.find((o: any) => o.text === "London");
  assert.ok(wrongOpt);
  // Simulated players are not auto-locked: host locks explicitly.
  assert.equal(s.phase, "question");
  assert.equal(tm.simulatedAnswer("sim1", now + 1000, [correctOpt.id]).ok, true);
  assert.equal(tm.hostState().answeredCount, 1);
  // A simulated player can still be overridden with an explicit option choice.
  assert.equal(tm.simulatedAnswer("sim2", now + 1500, [wrongOpt.id]).ok, true);
  assert.equal(tm.hostState().answeredCount, 2);
  tm.hostCommand("lock", now + 2000);
  s = tm.hostState();
  assert.equal(s.phase, "results");
  const byId = new Map<string, any>(s.players.map((p: any) => [p.id, p]));
  assert.equal(byId.get("sim1").correct, true);
  assert.equal(byId.get("sim2").correct, false);
  // Advance to the ordering question and simulate a partial attempt.
  tm.hostCommand("next", now + 3000);
  s = tm.hostState();
  assert.equal(s.question.type, "ordering");
  assert.equal(tm.simulatedAnswer("sim1", now + 4000, ["i1", "i2", "i3"]).ok, true);
  assert.equal(tm.simulatedAnswer("sim2", now + 4500, ["i1", "i3", "i2"]).ok, true);
  tm.hostCommand("lock", now + 5000);
  s = tm.hostState();
  assert.equal(s.phase, "results");
  const rows = new Map<string, any>(s.orderingResults.results.map((r: any) => [r.id, r]));
  assert.equal(rows.get("sim1").points, 900);
  // Simulated players may have been wrong via the default heuristic; explicit answer not needed.
  assert.ok(rows.has("sim2"));
  // Date question: explicit date and heuristic date both accepted.
  tm.hostCommand("next", now + 6000);
  s = tm.hostState();
  assert.equal(s.question.type, "date");
  assert.equal(tm.simulatedAnswer("sim1", now + 7000, ["1989"]).ok, true);
  assert.equal(tm.simulatedAnswer("sim2", now + 7500).ok, true);
  tm.hostCommand("lock", now + 8000);
  s = tm.hostState();
  assert.equal(s.phase, "results");
  assert.equal(s.dateResults.results.find((r: any) => r.id === "sim1").points, 700);
  // Finishing the test ends the test session.
  tm.hostCommand("finish", now + 9000);
  assert.equal(tm.hostState().phase, "finished");
  tm.dispose();
  assert.equal(room.hostState().testMode, false);
});

test("players can vote to continue a round card; everyone voting moves on", () => {
  const quiz = () => parseQuizPage({
    properties: { quiz_auto_advance: false },
    blocks: [
      h("Round 1"), quizBlock({ round: "Round 1", roundTime: 0 }), div(),
      h("First question?"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 20, points: 1000, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz: quiz(), code: "R1", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.start(1000);
  assert.equal(room.phase, "round");
  let host: any = room.hostState();
  assert.equal(host.round.voteEnabled, true, "vote-to-continue is on by default");
  assert.equal(host.round.votes, 0);
  assert.equal(host.round.playerCount, 2);
  assert.equal(room.playerState("a").you.votedRound, false);
  // One vote is not enough.
  assert.equal(room.voteRound("a", 1500).ok, true);
  assert.equal(room.phase, "round");
  host = room.hostState();
  assert.equal(host.round.votes, 1);
  assert.equal(host.players.find((p: any) => p.id === "a").votedRound, true);
  assert.equal(host.players.find((p: any) => p.id === "b").votedRound, false);
  assert.equal(room.playerState("a").you.votedRound, true);
  assert.equal(room.playerState("b").you.votedRound, false);
  // A duplicate vote is idempotent and does not continue the round.
  const dup: any = room.voteRound("a", 1600);
  assert.equal(dup.ok, true);
  assert.equal(dup.duplicate, true);
  assert.equal(room.phase, "round");
  // The last vote continues the round into the first question.
  const last: any = room.voteRound("b", 2000);
  assert.equal(last.ok, true);
  assert.equal(last.continued, true);
  assert.equal(room.phase, "question");
  assert.equal(room.hostState().questionIndex, 0, "the round card belongs to the first question");
  // Unknown players are rejected.
  assert.equal(room.voteRound("nobody", 2100).ok, false);
});

test("round vote can be disabled, and removing a voter lets the remaining players continue", () => {
  const quiz = (props: any) => parseQuizPage({
    properties: props,
    blocks: [
      h("Round 1"), quizBlock({ round: "Round 1", roundTime: 0 }), div(),
      h("First question?"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 20, points: 1000, answerDelay: 0 }),
    ],
  });
  const off = createQuizRoom({ quiz: quiz({ quiz_round_vote: false }), code: "R2", hostToken: "h" });
  off.addPlayer("a", "Ada", "#4f8cff", "🦊");
  off.start(1000);
  assert.equal(off.phase, "round");
  assert.equal(off.hostState().round.voteEnabled, false);
  const refused = off.voteRound("a", 1500);
  assert.equal(refused.ok, false);
  assert.equal(off.phase, "round", "voting does nothing when disabled; the host still starts the round");
  assert.equal(off.hostCommand("next", 1600).ok, true);
  assert.equal(off.phase, "question");

  // Removing the only remaining non-voter completes the vote.
  const room = createQuizRoom({ quiz: quiz({}), code: "R3", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.start(1000);
  assert.equal(room.voteRound("a", 1500).ok, true);
  assert.equal(room.phase, "round");
  room.removePlayer("b");
  assert.equal(room.phase, "question", "everyone still in the room has voted, so the round continues");
});

test("memory question shows content for showTime seconds, then asks the follow-up (single/number)", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_intro_animate: false },
    blocks: [
      { type: "image", text: "![Group photo](assets/group.png)" },
      p("???"),
      h("How many people wore blue shirts?"),
      p("???"),
      todo("4", false),
      todo("6", true),
      quizBlock({ type: "memory", showTime: 8, timeLimit: 20, points: 1000, answerDelay: 0 }),
      div(),
      { type: "image", text: "![Group photo](assets/group.png)" },
      p("???"),
      h("How many people were smiling?"),
      quizBlock({ type: "memory", showTime: 5, askType: "number", answer: 9, min: 0, max: 20, points: 800, timeLimit: 0, answerDelay: 0 }),
    ],
  });
  assert.equal(quiz.questions.length, 2);
  const room = createQuizRoom({ quiz, code: "MEM", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.addPlayer("b", "Grace", "#4fb286", "🐼");
  room.start(1000);
  assert.equal(room.phase, "question");
  let host: any = room.hostState();
  assert.equal(host.question.type, "memory");
  assert.equal(host.question.kind, "single");
  assert.equal(host.question.askType, "single");
  assert.equal(host.showUntil, 9000, "show picture for 8 seconds");
  assert.equal(host.optionsReady, false, "answers stay hidden during the show");
  assert.equal(host.deadlineAt, null, "the question timer has not started");
  assert.equal(host.question.showMedia[0].path, "assets/group.png");
  assert.equal(host.question.promptText, "How many people wore blue shirts?");
  const player: any = room.playerState("a");
  assert.equal(player.showUntil, 9000);
  assert.equal(player.optionsReady, false);
  assert.deepEqual(player.question.options, [], "options are withheld while showing");
  assert.deepEqual(player.question.showMedia.map((m: any) => m.path), ["assets/group.png"]);
  assert.equal("correct" in (player.question.showMedia[0] || {}), false);
  // Answers are rejected while the content is still being shown.
  assert.equal(room.submitAnswer("a", host.question.id, ["o1"], 2000).ok, false);
  assert.equal(room.tick(8999), false);
  assert.equal(room.phase, "question");
  // The show ends: options appear and the timer starts.
  assert.equal(room.tick(9000), true);
  host = room.hostState();
  assert.equal(host.showUntil, null);
  assert.equal(host.optionsReady, true);
  assert.equal(host.deadlineAt, 29000, "timer starts when the question appears");
  const rightId = host.question.options.find((o: any) => o.text === "6").id;
  // Single-answer auto-submit: the first pick locks and reveals the result.
  assert.equal(room.submitAnswer("a", host.question.id, [rightId], 10000).ok, true);
  host = room.hostState();
  assert.equal(host.phase, "results", "single-answer pick locks the question");
  assert.equal(host.questionSummary.kind, "options");
  assert.equal(host.players.find((p: any) => p.name === "Ada").correct, true);

  // Next: the number memory question (no second delimiter needed).
  room.hostCommand("next", 11000);
  host = room.hostState();
  assert.equal(host.question.type, "memory");
  assert.equal(host.question.kind, "number");
  assert.equal(host.question.askType, "number");
  assert.equal(host.showUntil, 16000, "show for 5 seconds");
  assert.equal(host.optionsReady, false);
  assert.equal(host.question.answer, undefined, "number target hidden while showing");
  assert.equal(room.submitAnswer("a", host.question.id, ["9"], 12000).ok, false);
  assert.equal(room.tick(16000), true);
  host = room.hostState();
  assert.equal(host.optionsReady, true);
  assert.equal(host.question.answer, 9);
  assert.equal(room.submitAnswer("a", host.question.id, ["9"], 17000).ok, true);
  room.hostCommand("lock", 18000);
  host = room.hostState();
  assert.equal(host.phase, "results");
  assert.equal(host.numberResults.target, 9);
  assert.equal(host.numberResults.results.find((r: any) => r.name === "Ada").points, 800);
});

test("the host can reveal a memory question early, skipping the rest of the show countdown", () => {
  const quiz = parseQuizPage({
    properties: { quiz_auto_advance: false, quiz_intro_animate: false },
    blocks: [
      { type: "image", text: "![Group photo](assets/group.png)" },
      p("???"),
      h("How many people?") , p("???"), todo("5", true), todo("7", false),
      quizBlock({ type: "memory", showTime: 30, timeLimit: 0, answerDelay: 0 }),
    ],
  });
  const room = createQuizRoom({ quiz, code: "MEM2", hostToken: "h" });
  room.addPlayer("a", "Ada", "#4f8cff", "🦊");
  room.start(1000);
  assert.equal(room.hostState().showUntil, 31000);
  const skipped: any = room.hostCommand("skip-show", 3000);
  assert.equal(skipped.ok, true);
  const host: any = room.hostState();
  assert.equal(host.showUntil, null);
  assert.equal(host.optionsReady, true);
  assert.equal(host.question.options.length, 2);
  // Host reaching the same command again is harmless (nothing to skip).
  assert.equal(room.hostCommand("skip-show", 3100).ok, false);
});
