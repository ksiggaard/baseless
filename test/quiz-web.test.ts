import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createWebShareServer } from "../electron/web-server/server.js";

const h = (text: string) => ({ type: "h2", text });
const todo = (text: string, correct: boolean) => ({ type: "todo", text, checked: correct });
const quizBlock = (obj: unknown) => ({ type: "code", lang: "quiz", text: JSON.stringify(obj) });

test("LAN quiz room shares markdown quiz, joins players, accepts answers, reveals results and stops", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-web-"));
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "assets", "pic.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const quizPage = {
    id: "Q1",
    title: "Trivia",
    private: false,
    locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_sounds: true, quiz_intro_animate: false, quiz_background: "assets/pic.png" },
    blocks: [
      h("Capital of France?"),
      { type: "image", text: "![Pic](assets/pic.png)" },
      todo("Paris", true),
      todo("London", false),
      quizBlock({ timeLimit: 20, points: 1000, answerDelay: 0 }),
    ],
  };
  const docPage = { id: "P1", title: "Doc", private: false, locked: false, properties: {}, blocks: [] };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page") return args.id === "Q1" ? JSON.parse(JSON.stringify(quizPage)) : JSON.parse(JSON.stringify(docPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49000 + Math.floor(Math.random() * 500);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port, password: "pw" });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q1", permission: "read", title: "Trivia" });
    assert.equal(share.kind, "quiz");
    const origin = `http://127.0.0.1:${port}`;
    const hostInfo: any = server.quizState(share.token, true);
    assert.match((server.getState() as any).shares.find((s: any) => s.token === share.token).url, new RegExp(`/join/${share.token}$`));
    assert.match(hostInfo.joinPasscode, /^[A-Z0-9]{6}$/);
    assert.equal(hostInfo.joinUrl, `${origin}/join/${share.token}`);
    assert.equal(hostInfo.qrUrl, `${origin}/join/${share.token}?passcode=${hostInfo.joinPasscode}`);
    assert.match(hostInfo.qrSvg, /^<svg/);
    assert.equal(hostInfo.bindAddress, "127.0.0.1");
    assert.equal(typeof hostInfo.interfaceName, "string");
    assert.equal(typeof hostInfo.networkName, "string");
    assert.equal(hostInfo.settings.backgroundImage, "assets/pic.png");
    const passcode = hostInfo.joinPasscode;
    await assert.rejects(() => server.addShare({ kind: "quiz", targetId: "P1", permission: "read", title: "Doc" }), /not a quiz|quiz page/i);

    const joinPage = await fetch(`${origin}/join/${share.token}`);
    assert.equal(joinPage.status, 200);
    assert.match(joinPage.headers.get("content-security-policy") || "", /script-src 'self'/);
    assert.match(await joinPage.text(), /Baseless quiz/);
    const quizJs = await fetch(`${origin}/quiz.js`);
    assert.equal(quizJs.status, 200);
    assert.match(quizJs.headers.get("content-type") || "", /javascript/);
    assert.match(await quizJs.text(), /api\/quiz\/answer/);
    const emojisRes = await fetch(`${origin}/quiz-emojis.json`);
    assert.equal(emojisRes.status, 200);
    const emojiKeywords: any = await emojisRes.json();
    assert.ok(Object.keys(emojiKeywords).length > 1000, "phone emoji search covers the full emoji set");
    assert.ok(Array.isArray(emojiKeywords["🚀"]), "keyword list for an emoji");
    const sound = await fetch(`${origin}/sounds/correct.wav`);
    assert.equal(sound.status, 200);
    assert.match(sound.headers.get("content-type") || "", /audio\/wav/);

    const badPasscode = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name: "Ada", password: "pw", passcode: "WRONG1" }) });
    assert.equal(badPasscode.status, 401);
    const joinInfo: any = await (await fetch(`${origin}/api/quiz/join-info?token=${encodeURIComponent(share.token)}`)).json();
    assert.equal(joinInfo.ok, true);
    assert.equal("passwordSet" in joinInfo, false, "quiz join never asks for the workspace sharing password; the room passcode is the quiz secret");
    assert.equal(joinInfo.title, "Trivia", "join info carries the quiz title");
    // The room passcode is sufficient even when a workspace sharing password is configured.
    const join = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name: "Ada", passcode, color: "#4fb286", emoji: "🦊" }) });
    assert.equal(join.status, 200);
    const joined: any = await join.json();
    const cookie = (join.headers.get("set-cookie") || "").split(";")[0]!;
    assert.ok(joined.csrf);
    assert.equal(joined.quiz.phase, "lobby");
    assert.equal(joined.quiz.playerCount, 1);
    assert.equal(joined.quiz.question, null);
    assert.equal(joined.quiz.you.color, "#4fb286");
    assert.equal(joined.quiz.you.emoji, "🦊");
    const mediaRes = await fetch(`${origin}/api/quiz/media?path=assets%2Fpic.png`, { headers: { cookie } });
    assert.equal(mediaRes.status, 200);
    assert.match(mediaRes.headers.get("content-type") || "", /image\/png/);
    const rangeRes = await fetch(`${origin}/api/quiz/media?path=assets%2Fpic.png`, { headers: { cookie, range: "bytes=0-1" } });
    assert.equal(rangeRes.status, 206);
    assert.equal((await rangeRes.arrayBuffer()).byteLength, 2);
    const badMedia = await fetch(`${origin}/api/quiz/media?path=assets%2F..%2Fsecret.txt`, { headers: { cookie } });
    assert.equal(badMedia.status, 400);

    const stateLobby: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie } })).json();
    assert.equal(stateLobby.ok, true);
    assert.equal(stateLobby.quiz.phase, "lobby");

    assert.equal(server.quizCommand(share.token, "start").ok, true);
    const stateQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie } })).json();
    assert.equal(stateQ.quiz.phase, "question");
    assert.equal(stateQ.quiz.questionIndex, 0);
    assert.equal(stateQ.quiz.question.options.length, 2);
    assert.equal("correct" in stateQ.quiz.question.options[0], false);
    assert.equal(stateQ.quiz.question.media[0].type, "image");
    assert.equal(stateQ.quiz.question.media[0].path, "assets/pic.png");
    const hostQ: any = server.quizState(share.token, true);
    assert.equal(hostQ.question.options[0].correct, true);

    // A second player keeps the question open so duplicate/change cases can be checked.
    const join2 = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name: "Grace", passcode, color: "#4f8cff", emoji: "🐼" }) });
    assert.equal(join2.status, 200);

    const rightId = stateQ.quiz.question.options.find((o: any) => o.text === "Paris").id;
    const wrongId = stateQ.quiz.question.options.find((o: any) => o.text === "London").id;
    const qid = stateQ.quiz.question.id;
    const postAnswer = (optionIds: string[]) => fetch(`${origin}/api/quiz/answer`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf },
      body: JSON.stringify({ questionId: qid, optionIds }),
    });
    const noCsrf = await fetch(`${origin}/api/quiz/answer`, { method: "POST", headers: { cookie, "content-type": "application/json", origin }, body: JSON.stringify({ questionId: qid, optionIds: [rightId] }) });
    assert.equal(noCsrf.status, 403);
    const invalid = await postAnswer(["nope"]);
    assert.equal(invalid.status, 400);
    const answer = await postAnswer([rightId]);
    assert.equal(answer.status, 200);
    const answerBody: any = await answer.json();
    assert.equal(answerBody.ok, true);
    assert.equal(answerBody.accepted, true);
    // Single-answer questions auto-submit: the first pick already revealed the result.
    assert.equal(server.quizState(share.token, true).phase, "results");
    // Late (after the auto-lock) answers are rejected like any closed question.
    const changed = await postAnswer([wrongId]);
    assert.equal(changed.status, 409);

    const results: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie } })).json();
    assert.equal(results.quiz.phase, "results");
    assert.deepEqual(results.quiz.correctIds, [rightId]);
    assert.ok(results.quiz.you.score > 0);
    assert.equal(results.quiz.leaderboard[0].name, "Ada");
    assert.equal(results.quiz.leaderboard[0].emoji, "🦊");
    assert.equal(results.quiz.leaderboard[0].color, "#4fb286");
    const late = await postAnswer([rightId]);
    assert.equal(late.status, 409);

    assert.equal(server.quizCommand(share.token, "finish").ok, true);
    const finished: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie } })).json();
    assert.equal(finished.quiz.phase, "finished");

    // Removing a quiz share invalidates its room link and sessions.
    await server.removeShare(share.token);
    const gone = await fetch(`${origin}/api/quiz/state`, { headers: { cookie } });
    assert.equal(gone.status, 401);
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN quiz server tick locks expired questions and auto-advances to finished", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-tick-"));
  const quizPage = {
    id: "Q2", title: "Timer quiz", private: false, locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: true, quiz_auto_advance_seconds: 5, quiz_sounds: true, quiz_intro_animate: false },
    blocks: [h("Q"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 10, answerDelay: 0 })],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page" && args.id === "Q2") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49000 + Math.floor(Math.random() * 500);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q2", permission: "read", title: "Timer quiz" });
    const noPassInfo: any = await (await fetch(`http://127.0.0.1:${port}/api/quiz/join-info?token=${encodeURIComponent(share.token)}`)).json();
    assert.equal(noPassInfo.ok, true);
    assert.equal("passwordSet" in noPassInfo, false, "join info never asks for the workspace sharing password");
    const hostPasscode = server.quizState(share.token, true).joinPasscode;
    const joinNoPass = await fetch(`http://127.0.0.1:${port}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name: "Nopass", passcode: hostPasscode }) });
    assert.equal(joinNoPass.status, 200, "joining without a sharing password succeeds when none is set");
    server.quizCommand(share.token, "start");
    const host: any = server.quizState(share.token, true);
    assert.ok(host.deadlineAt > host.startedAt);
    assert.equal(server.quizTick(share.token, host.deadlineAt - 1), false);
    assert.equal(server.quizTick(share.token, host.deadlineAt), true);
    assert.equal(server.quizState(share.token, true).phase, "results");
    assert.equal(server.quizTick(share.token, host.deadlineAt + 4999), false);
    assert.equal(server.quizTick(share.token, host.deadlineAt + 5000), true);
    assert.equal(server.quizState(share.token, true).phase, "finished");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});


test("LAN quiz server accepts number guesses through /api/quiz/answer and reveals closest", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-num-"));
  const quizPage = {
    id: "Q3", title: "Year quiz", private: false, locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_speed_bonus: false, quiz_sounds: true, quiz_intro_animate: false },
    blocks: [h("Which year?"), quizBlock({ type: "number", answer: 2007, step: 5, unit: "", timeLimit: 20, answerDelay: 0, points: 1000 })],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page" && args.id === "Q3") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49000 + Math.floor(Math.random() * 500);
  const origin = `http://127.0.0.1:${port}`;
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q3", permission: "read", title: "Year quiz" });
    const passcode = server.quizState(share.token, true).joinPasscode;
    const join = async (name: string) => {
      const r = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name, passcode }) });
      const data: any = await r.json();
      return { cookie: (r.headers.get("set-cookie") || "").split(";")[0]!, csrf: data.csrf };
    };
    const ada = await join("Ada");
    const bo = await join("Bo");
    server.quizCommand(share.token, "start");
    const stateQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateQ.quiz.question.type, "number");
    assert.equal(stateQ.quiz.question.answer, undefined, "target hidden while question open");
    assert.equal(stateQ.quiz.question.step, 5);
    const post = (who: any, value: any) => fetch(`${origin}/api/quiz/answer`, {
      method: "POST", headers: { cookie: who.cookie, "content-type": "application/json", origin, "x-csrf-token": who.csrf },
      body: JSON.stringify({ questionId: "q1", value }),
    });
    const a1 = await post(ada, 2010);
    assert.equal(a1.status, 200);
    const b1 = await post(bo, 2008);
    assert.equal(b1.status, 200);
    const res: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(res.quiz.phase, "results");
    assert.equal(res.quiz.question.answer, 2007);
    assert.deepEqual(res.quiz.numberResults.winnerIds, [res.quiz.you && res.quiz.numberResults.results.find((r: any) => r.name === "Bo").id]);
    assert.equal(res.quiz.numberResults.results.find((r: any) => r.name === "Bo").distance, 1);
    assert.equal(res.quiz.numberResults.results.find((r: any) => r.name === "Ada").distance, 3);
    // idempotent duplicate of the same guess after lock; different guess rejected.
    assert.equal((await post(ada, 2010)).status, 200);
    assert.equal((await post(ada, 1999)).status, 409);
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN quiz room opens each question with the question-type intro before options and timer start", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-intro-"));
  const quizPage = {
    id: "Q4", title: "Intro quiz", private: false, locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_sounds: true },
    blocks: [h("Which?"), todo("Yes", true), todo("No", false), quizBlock({ timeLimit: 20, answerDelay: 0 })],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page" && args.id === "Q4") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49000 + Math.floor(Math.random() * 500);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q4", permission: "read", title: "Intro quiz" });
    const hostBefore: any = server.quizState(share.token, true);
    assert.equal(hostBefore.introUntil, null, "no intro while in the lobby");
    server.quizCommand(share.token, "start");
    const host: any = server.quizState(share.token, true);
    assert.equal(host.question.kind, "single", "intro cue names the question type");
    assert.ok(host.introUntil > Date.now() - 1000, "intro cue is scheduled");
    assert.equal(host.optionsReady, false, "options are withheld during the intro");
    assert.equal(host.deadlineAt, null, "the question timer waits for the intro");
    // Once the intro finishes the options and timer start.
    assert.equal(server.quizTick(share.token, host.introUntil), true);
    const after: any = server.quizState(share.token, true);
    assert.equal(after.introUntil, null);
    assert.equal(after.optionsReady, true);
    assert.ok(after.deadlineAt > after.introUntil, "timer starts only after the intro ended");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN quiz server accepts ordering and date answers through /api/quiz/answer and reveals results", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-web-new-"));
  const quizPage = {
    id: "Q2",
    title: "New types",
    private: false,
    locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_speed_bonus: false, quiz_intro_animate: false },
    blocks: [
      h("Put these in order"),
      quizBlock({ type: "ordering", items: ["Moon landing", "Berlin wall fell", "Obama elected"], timeLimit: 0, answerDelay: 0, points: 900 }),
      { type: "divider" },
      h("When did the Berlin Wall fall?"),
      quizBlock({ type: "date", precision: "year", answer: 1989, min: 1900, max: 2000, timeLimit: 0, answerDelay: 0, points: 700 }),
    ],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49600 + Math.floor(Math.random() * 400);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port, password: "pw" });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q2", permission: "read", title: "New types" });
    const origin = `http://127.0.0.1:${port}`;
    const hostInfo: any = server.quizState(share.token, true);
    const passcode = hostInfo.joinPasscode;
    const join = async (name: string) => {
      const r = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name, passcode }) });
      const body: any = await r.json();
      return { body, cookie: (r.headers.get("set-cookie") || "").split(";")[0]! };
    };
    const ada = await join("Ada");
    const grace = await join("Grace");
    assert.equal(server.quizCommand(share.token, "start").ok, true);
    const stateQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateQ.quiz.question.type, "ordering");
    assert.equal(stateQ.quiz.question.kind, "ordering");
    assert.equal(stateQ.quiz.question.items.length, 3);
    assert.equal(stateQ.quiz.question.correctOrder, undefined, "correct order hidden while open");
    const qid = stateQ.quiz.question.id;
    const post = (who: any, body: any) => fetch(`${origin}/api/quiz/answer`, {
      method: "POST",
      headers: { cookie: who.cookie, "content-type": "application/json", origin, "x-csrf-token": who.body.csrf },
      body: JSON.stringify({ questionId: qid, ...body }),
    });
    const bad = await post(ada, { optionIds: ["i1"] });
    assert.equal(bad.status, 400);
    const a1 = await post(ada, { optionIds: ["i1", "i2", "i3"] });
    assert.equal(a1.status, 200);
    const b1 = await post(grace, { optionIds: ["i2", "i1", "i3"] });
    assert.equal(b1.status, 200);
    const res1: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(res1.quiz.phase, "results");
    assert.equal(res1.quiz.questionSummary.kind, "ordering");
    assert.deepEqual(res1.quiz.orderingResults.correctOrder, ["i1", "i2", "i3"]);
    const rows1 = new Map<string, any>(res1.quiz.orderingResults.results.map((r: any) => [r.name, r]));
    assert.equal(rows1.get("Ada").points, 900);
    assert.equal(rows1.get("Grace").points, 0);
    assert.equal(res1.quiz.you.score, 900);
    // Next question: date.
    assert.equal(server.quizCommand(share.token, "next").ok, true);
    const stateQ2: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateQ2.quiz.question.type, "date");
    assert.equal(stateQ2.quiz.question.kind, "date");
    assert.equal(stateQ2.quiz.question.answer, undefined, "date target hidden while open");
    assert.equal(stateQ2.quiz.question.timeline.min, 1900);
    const qid2 = stateQ2.quiz.question.id;
    const post2 = (who: any, value: any) => fetch(`${origin}/api/quiz/answer`, {
      method: "POST",
      headers: { cookie: who.cookie, "content-type": "application/json", origin, "x-csrf-token": who.body.csrf },
      body: JSON.stringify({ questionId: qid2, value }),
    });
    const badDate = await post2(ada, "not a date");
    assert.equal(badDate.status, 400);
    const a2 = await post2(ada, "1989");
    assert.equal(a2.status, 200);
    const b2 = await post2(grace, "1979");
    assert.equal(b2.status, 200);
    const res2: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(res2.quiz.phase, "results");
    assert.equal(res2.quiz.dateResults.target, "1989");
    assert.equal(res2.quiz.questionSummary.kind, "date");
    const rows2 = new Map<string, any>(res2.quiz.dateResults.results.map((r: any) => [r.name, r]));
    assert.equal(rows2.get("Ada").points, 700);
    assert.ok(rows2.get("Grace").points > 0 && rows2.get("Grace").points < 700);
    assert.equal(res2.quiz.you.date, "1989");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN quiz players vote to continue a round card through /api/quiz/vote-round", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-web-round-"));
  const quizPage = {
    id: "Q3",
    title: "Round quiz",
    private: false,
    locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_speed_bonus: false, quiz_intro_animate: false },
    blocks: [
      h("Round 1"), quizBlock({ round: "Round 1", roundTime: 0 }),
      { type: "divider" },
      h("Capital of France?"), todo("Paris", true), todo("London", false), quizBlock({ timeLimit: 0, answerDelay: 0 }),
    ],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 50100 + Math.floor(Math.random() * 400);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port, password: "pw" });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q3", permission: "read", title: "Round quiz" });
    const origin = `http://127.0.0.1:${port}`;
    const hostInfo: any = server.quizState(share.token, true);
    const passcode = hostInfo.joinPasscode;
    const join = async (name: string) => {
      const r = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name, passcode }) });
      const body: any = await r.json();
      return { body, cookie: (r.headers.get("set-cookie") || "").split(";")[0]! };
    };
    const ada = await join("Ada");
    const grace = await join("Grace");
    assert.equal(server.quizCommand(share.token, "start").ok, true);
    const stateRound: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateRound.quiz.phase, "round");
    assert.equal(stateRound.quiz.round.voteEnabled, true);
    assert.equal(stateRound.quiz.round.votes, 0);
    assert.equal(stateRound.quiz.round.playerCount, 2);
    assert.equal(stateRound.quiz.you.votedRound, false);
    const vote = (who: any) => fetch(`${origin}/api/quiz/vote-round`, {
      method: "POST",
      headers: { cookie: who.cookie, "content-type": "application/json", origin, "x-csrf-token": who.body.csrf },
      body: JSON.stringify({}),
    });
    // CSRF still guards the vote route.
    const noCsrf = await fetch(`${origin}/api/quiz/vote-round`, { method: "POST", headers: { cookie: ada.cookie, "content-type": "application/json", origin }, body: JSON.stringify({}) });
    assert.equal(noCsrf.status, 403);
    // One vote: still on the round card, visible to host and players.
    assert.equal((await vote(ada)).status, 200);
    const afterOne: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(afterOne.quiz.phase, "round");
    assert.equal(afterOne.quiz.round.votes, 1);
    assert.equal(afterOne.quiz.you.votedRound, true);
    const hostMid: any = server.quizState(share.token, true);
    assert.equal(hostMid.round.votes, 1);
    assert.equal(hostMid.players.find((p: any) => p.name === "Ada").votedRound, true);
    assert.equal(hostMid.players.find((p: any) => p.name === "Grace").votedRound, false);
    // The last vote continues into the first question for everyone.
    assert.equal((await vote(grace)).status, 200);
    const afterAll: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: grace.cookie } })).json();
    assert.equal(afterAll.quiz.phase, "question");
    assert.equal(afterAll.quiz.question.type, "single");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN quiz server serves memory questions: show content first, then the question and answers", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-web-memory-"));
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "assets", "group.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const quizPage = {
    id: "Q4",
    title: "Memory",
    private: false,
    locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_speed_bonus: false, quiz_intro_animate: false },
    blocks: [
      { type: "image", text: "![Group photo](assets/group.png)" },
      { type: "paragraph", text: "???" },
      h("How many people wore blue shirts?"),
      { type: "paragraph", text: "???" },
      todo("4", false), todo("6", true), todo("8", false),
      quizBlock({ type: "memory", showTime: 2, timeLimit: 20, points: 1000, answerDelay: 0 }),
    ],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 50500 + Math.floor(Math.random() * 400);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port, password: "pw" });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q4", permission: "read", title: "Memory" });
    const origin = `http://127.0.0.1:${port}`;
    const hostInfo: any = server.quizState(share.token, true);
    const passcode = hostInfo.joinPasscode;
    const join = async (name: string) => {
      const r = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name, passcode }) });
      const body: any = await r.json();
      return { body, cookie: (r.headers.get("set-cookie") || "").split(";")[0]! };
    };
    const ada = await join("Ada");
    const now = Date.now();
    assert.equal(server.quizCommand(share.token, "start").ok, true);
    const hostShow: any = server.quizState(share.token, true);
    assert.equal(hostShow.question.type, "memory");
    assert.equal(hostShow.question.askType, "single");
    assert.ok(hostShow.showUntil > now + 1000, "show content runs for ~2 seconds");
    assert.equal(hostShow.optionsReady, false);
    const stateShow: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateShow.quiz.question.type, "memory");
    assert.equal(stateShow.quiz.question.askType, "single");
    assert.equal(stateShow.quiz.question.showMedia[0].path, "assets/group.png");
    assert.equal(stateShow.quiz.question.options.length, 0, "options hidden during the show");
    assert.ok(stateShow.quiz.showUntil > now);
    // The media path is allowed for phones.
    const media = await fetch(`${origin}/api/quiz/media?path=assets%2Fgroup.png`, { headers: { cookie: ada.cookie } });
    assert.equal(media.status, 200);
    // The show ends on tick: the question opens with its answers and timer.
    await new Promise((r) => setTimeout(r, Math.max(0, hostShow.showUntil - Date.now()) + 50));
    assert.equal(server.quizTick(share.token, hostShow.showUntil), true);
    const hostQ: any = server.quizState(share.token, true);
    assert.equal(hostQ.showUntil, null);
    assert.equal(hostQ.optionsReady, true);
    assert.equal(hostQ.question.options.length, 3);
    assert.equal(hostQ.question.promptText, "How many people wore blue shirts?");
    const stateQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(stateQ.quiz.question.promptText, "How many people wore blue shirts?");
    const rightId = stateQ.quiz.question.options.find((o: any) => o.text === "6").id;
    const post = (who: any, optionIds: string[]) => fetch(`${origin}/api/quiz/answer`, {
      method: "POST",
      headers: { cookie: who.cookie, "content-type": "application/json", origin, "x-csrf-token": who.body.csrf },
      body: JSON.stringify({ questionId: stateQ.quiz.question.id, optionIds }),
    });
    assert.equal((await post(ada, [rightId])).status, 200);
    const resQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(resQ.quiz.phase, "results");
    assert.equal(resQ.quiz.questionSummary.kind, "options");
    assert.equal(resQ.quiz.you.score, 1000);
    // Phone client renders the memory show screen.
    const quizJs = await (await fetch(`${origin}/quiz.js`)).text();
    assert.match(quizJs, /memoryShowActive/);
    assert.match(quizJs, /quiz-memory-card/);
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});
