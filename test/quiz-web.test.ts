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
    const duplicate = await postAnswer([rightId]);
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json() as any).duplicate, true);
    const changed = await postAnswer([wrongId]);
    assert.equal(changed.status, 409);

    assert.equal(server.quizCommand(share.token, "lock").ok, true);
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
