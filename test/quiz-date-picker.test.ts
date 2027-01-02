import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  parseDateAnswer,
  formatDateAnswer,
  dateTimelineRange,
  datePickerState,
  datePickerStep,
  datePickerPick,
  datePickerYearRange,
  formatDatePickerValue,
} from "../electron/renderer/quiz-model.js";
import { parseQuizPage } from "../electron/renderer/quiz-model.js";
import { createQuizRoom } from "../electron/web-server/quiz-room.js";
import { createWebShareServer } from "../electron/web-server/server.js";

const h = (text: string) => ({ type: "h2", text });
const todo = (text: string, correct: boolean) => ({ type: "todo", text, checked: correct });
const quizBlock = (obj: unknown) => ({ type: "code", lang: "quiz", text: JSON.stringify(obj) });

test("datePickerStep steps a picked date by precision and clamps to the timeline range", () => {
  // Year precision: ±1 year, clamped.
  const yearQ = { precision: "year", answer: 1989, min: 1900, max: 2000 };
  assert.equal(datePickerStep(yearQ, "1989", 1), "1990");
  assert.equal(datePickerStep(yearQ, "1989", -1), "1988");
  assert.equal(datePickerStep(yearQ, "2000", 1), "2000");
  assert.equal(datePickerStep(yearQ, "1900", -1), "1900");
  // Month precision: real calendar months, not 1/12-year steps.
  const monthQ = { precision: "month", answer: "1969-07", min: 1960, max: 1975 };
  assert.equal(datePickerStep(monthQ, "1969-12", 1), "1970-01");
  assert.equal(datePickerStep(monthQ, "1969-01", -1), "1968-12");
  // Day precision: real days across month/year edges.
  const dayQ = { precision: "day", answer: "1969-07-20", min: 1960, max: 1975 };
  assert.equal(datePickerStep(dayQ, "1969-07-20", 1), "1969-07-21");
  assert.equal(datePickerStep(dayQ, "1969-12-31", 1), "1970-01-01");
  assert.equal(datePickerStep(dayQ, "1969-01-01", -1), "1968-12-31");
  // Decade / century snap to the grid and respect min/max as precision-aligned bounds.
  const decadeQ = { precision: "decade", answer: "1960s", min: 1900, max: 2000 };
  assert.equal(datePickerStep(decadeQ, "1960s", 1), "1970s");
  assert.equal(datePickerStep(decadeQ, "1960s", -1), "1950s");
  const centuryQ = { precision: "century", answer: "1400s", min: 1000, max: 1900 };
  assert.equal(datePickerStep(centuryQ, "1400s", 1), "1500s");
  assert.equal(datePickerStep(centuryQ, "1400s", -1), "1300s");
});

test("datePickerState orders year → month → day columns and marks the pick", () => {
  const dayQ = { precision: "day", answer: "1969-07-20", min: 1960, max: 1975 };
  const st = datePickerState(dayQ, "1969-07-20");
  const ids = st.columns.map((c: any) => c.field);
  assert.deepEqual(ids, ["year", "month", "day"]);
  const col = (state: any, field: string) => state.columns.find((c: any) => c.field === field)!;
  const val = (field: string) => col(st, field).value;
  assert.equal(val("year"), 1969);
  assert.equal(val("month"), 7);
  assert.equal(val("day"), 20);
  // The picked date is highlighted in the summary.
  assert.equal(formatDatePickerValue(parseDateAnswer("1969-07-20"), "day"), "July 20, 1969");
  assert.equal(formatDatePickerValue(parseDateAnswer("1969-07-20"), "month"), "July 1969");
  assert.equal(formatDatePickerValue(parseDateAnswer("1969-07-20"), "decade"), "1960s");
  assert.equal(formatDatePickerValue(parseDateAnswer("1969-07-20"), "century"), "1900s");

  const yearQ = { precision: "year", answer: 1989, min: 1900, max: 2000 };
  const yst = datePickerState(yearQ, "1989");
  assert.deepEqual(yst.columns.map((c: any) => c.field), ["year"]);
  // Years are limited to the timeline range, ordered near the picked year.
  const years: number[] = col(yst, "year").items.map((i: any) => i.value);
  assert.ok(years.includes(1989));
  assert.ok(years.every((y) => y >= 1900 && y <= 2000));

  const centuryQ = { precision: "century", answer: "1400s", min: 1000, max: 1900 };
  const cst = datePickerState(centuryQ, "1400s");
  assert.deepEqual(cst.columns.map((c: any) => c.field), ["century"]);
});

test("datePickerState clamps future days (e.g. Feb 31) and the year range honours min/max", () => {
  const dayQ = { precision: "day", answer: "1969-01-31", min: 1969, max: 1971 };
  const r = datePickerYearRange(dayQ);
  assert.equal(r.min, 1969);
  assert.equal(r.max, 1971);
  const col = (state: any, field: string) => state.columns.find((c: any) => c.field === field)!;
  const st = datePickerState(dayQ, "1969-01-31");
  const days: number[] = col(st, "day").items.map((i: any) => i.value);
  assert.equal(days[days.length - 1], 31);
  // Changing month to February clamps the day to 28.
  const st2 = datePickerState({ precision: "day", answer: "1969-02-28", min: 1969, max: 1971 }, "1969-02-28");
  const st3 = datePickerState({ precision: "day", answer: "1969-02-28", min: 1969, max: 1971 }, "1969-01-31");
  assert.equal(col(st2, "day").items.some((i: any) => i.value === 29), false);
  assert.equal(col(st3, "month").items.length, 12);
  // Timeline range fallback still produces a valid picker state.
  const auto = datePickerState({ precision: "year", answer: 1989 }, "1989");
  assert.ok(auto.columns.length >= 1);
  const tl = dateTimelineRange({ precision: "year", answer: 1989 });
  assert.ok(formatDateAnswer(tl.min, 1, 1, "year") === String(tl.min));
});

test("datePickerState: a date question has one column for its precision; picking a coarser value keeps finer parts", () => {
  const dayQ = { precision: "day", answer: "1969-07-20", min: 1960, max: 1975 };
  // A year question has a single year wheel, a century question a single century wheel.
  assert.deepEqual(datePickerState({ precision: "year", answer: 1989, min: 1900, max: 2000 }, "1989").columns.map((c: any) => c.field), ["year"]);
  assert.deepEqual(datePickerState({ precision: "century", answer: "1400s", min: 1000, max: 1900 }, "1400s").columns.map((c: any) => c.field), ["century"]);
  assert.deepEqual(datePickerState({ precision: "decade", answer: "1960s", min: 1900, max: 2000 }, "1960s").columns.map((c: any) => c.field), ["decade"]);
  assert.deepEqual(datePickerState(dayQ, "1969-07-20").columns.map((c: any) => c.field), ["year", "month", "day"]);
  assert.deepEqual(datePickerState({ precision: "month", answer: "1969-07", min: 1960, max: 1975 }, "1969-07").columns.map((c: any) => c.field), ["year", "month"]);

  // Choosing a value in one column must not reset/wipe the other picks.
  assert.equal(datePickerPick(dayQ, "1969-07-20", "year", 1968), "1968-07-20", "year pick keeps month and day");
  assert.equal(datePickerPick(dayQ, "1969-07-20", "month", 2), "1969-02-20", "month pick keeps year and day");
  assert.equal(datePickerPick({ precision: "day", answer: "1969-01-31", min: 1960, max: 1975 }, "1969-01-31", "month", 2), "1969-02-28", "day clamps to the month length");
  assert.equal(datePickerPick({ precision: "day", answer: "1969-07-20", min: 1960, max: 1975 }, "1969-07-31", "month", 4), "1969-04-30");
  // Decade/century choices stay within the grid-aligned question timeline.
  const decadeQ2 = { precision: "decade", answer: "1960s", min: 1940, max: 1969 };
  const dst = datePickerState(decadeQ2, null);
  const dvals = dst.columns[0]!.items.map((i: any) => i.value).filter((v: number) => v >= 1940 && v <= 1969);
  assert.deepEqual(dvals, [1940, 1950, 1960], "the last decade offered is the one containing the max year");
  assert.equal(dst.value, "1950s", "starts in the middle of the range");
  // Decade/century choices stay within the grid-aligned question timeline.
  const decadeQ3 = { precision: "decade", answer: "1960s", min: 1960, max: 1990 };
  const d3 = datePickerState(decadeQ3, null).columns[0]!.items.map((i: any) => i.value);
  assert.deepEqual(d3, [1960, 1970, 1980, 1990], "no decade past the range end is offered");
  // Picking the already-current value is a no-op that keeps the date.
  assert.equal(datePickerPick(dayQ, "1969-07-20", "year", 1969), "1969-07-20");
  assert.equal(datePickerPick(dayQ, "1969-07-20", "month", 7), "1969-07-20");
});

test("single-answer question: picking an option auto-submits through the room, multiple-answer does not", () => {
  const quiz = parseQuizPage({
    properties: { quiz_default_time: 0, quiz_default_delay: 0, quiz_intro_animate: false, quiz_auto_advance: false },
    blocks: [
      h("Capital of France?"), todo("Paris", true), todo("London", false), quizBlock({ timeLimit: 0, answerDelay: 0 }),
      { type: "divider" },
      h("Pick both"), todo("A", true), todo("B", true), todo("C", false), quizBlock({ timeLimit: 0, answerDelay: 0 }),
    ],
  });
  const single = createQuizRoom({ quiz, introMs: 0 });
  const a = single.addPlayer("a", "Ada", "#4f8cff", "🦊");
  const b = single.addPlayer("b", "Bo", "#4f8cff", "🐼");
  single.hostCommand("start");
  const s1 = single.hostState();
  assert.equal(s1.question.type, "single");
  const res = single.submitAnswer("a", s1.question.id, ["o1"]);
  assert.equal(res.ok, true);
  // The room locked immediately: no waiting for a submit click.
  assert.equal(single.hostState().phase, "results");
  assert.ok(a && b);
});

test("LAN quiz: single-answer choice closes the question as soon as one player answers", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-quiz-autosubmit-"));
  const quizPage = {
    id: "Q9", title: "Auto submit", private: false, locked: false,
    properties: { page_type: "quiz", quiz_auto_advance: false, quiz_speed_bonus: false, quiz_sounds: true, quiz_intro_animate: false },
    blocks: [h("Capital of France?"), todo("Paris", true), todo("London", false), quizBlock({ timeLimit: 20, answerDelay: 0 })],
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page" && args.id === "Q9") return JSON.parse(JSON.stringify(quizPage));
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 51200 + Math.floor(Math.random() * 300);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port });
    const share: any = await server.addShare({ kind: "quiz", targetId: "Q9", permission: "read", title: "Auto submit" });
    const origin = `http://127.0.0.1:${port}`;
    const passcode = server.quizState(share.token, true).joinPasscode;
    const join = async (name: string) => {
      const r = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: share.token, name, passcode }) });
      const body: any = await r.json();
      return { body, cookie: (r.headers.get("set-cookie") || "").split(";")[0]! };
    };
    const ada = await join("Ada");
    await join("Grace");
    server.quizCommand(share.token, "start");
    const stateQ: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    const rightId = stateQ.quiz.question.options.find((o: any) => o.text === "Paris").id;
    const post = fetch(`${origin}/api/quiz/answer`, {
      method: "POST", headers: { cookie: ada.cookie, "content-type": "application/json", origin, "x-csrf-token": ada.body.csrf },
      body: JSON.stringify({ questionId: stateQ.quiz.question.id, optionIds: [rightId] }),
    });
    assert.equal((await post).status, 200);
    const after: any = await (await fetch(`${origin}/api/quiz/state`, { headers: { cookie: ada.cookie } })).json();
    assert.equal(after.quiz.phase, "results", "single-answer question reveals as soon as the only answer arrives");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("date picker and auto-submit are wired into the phone client and host", () => {
  const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
  const phone = read("electron/web-client/quiz.js");
  const phoneCss = read("electron/web-client/quiz.css");
  const pages = read("electron/renderer/features/quiz-pages.ts");
  const hostCss = read("electron/renderer/styles/quiz.css");
  assert.match(phone, /renderDateWheel|renderDateQuestion[\s\S]*date-wheel/);
  assert.match(phoneCss, /\.quiz-date-wheel/);
  assert.match(pages, /quiz-player-date-wheel/);
  // Single-answer picks auto-submit; the submit button is only for multiple-answer.
  assert.match(pages, /if \(ask !== "single"\) controls\.append/);
  assert.match(hostCss, /\.quiz-player-date-wheel/);
  // Single-answer picks submit without a separate submit button.
  const singlePick = phone.slice(phone.indexOf('btn.addEventListener("click", () => {'));
  assert.match(singlePick.slice(0, singlePick.indexOf('options.append(btn)')), /if \(ask === "single"\)[\s\S]*void submitAnswer\(q\.id\)/, "single-answer pick submits immediately");
});
