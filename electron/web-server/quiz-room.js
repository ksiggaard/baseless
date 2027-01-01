// Ephemeral, in-memory quiz room state machine. No filesystem, network or
// Electron imports: the LAN server, desktop host player and tests share it.
import { scoreQuizAnswer, scoreNumberGuesses, splitPromptBlocks } from "../renderer/quiz-model.js";

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const PLAYER_COLORS = ["#4f8cff", "#4fb286", "#e6a23c", "#e05d6f", "#c07be0", "#3fb7c8"];
export const DEFAULT_PLAYER_COLOR = PLAYER_COLORS[0];
export const DEFAULT_PLAYER_EMOJI = "🙂";

export const INTRO_MIN_MS = 250;
// Question-type intro card duration: long enough to read the type announcement
// (badge pop + title + hint + exit animation) before the question starts.
export const INTRO_DEFAULT_MS = 2200;

export function createQuizRoom({ quiz, code = "", hostToken = "", passcode = "", now = () => Date.now(), random = Math.random, introMs = undefined }) {
  const settings = { ...(quiz?.settings || {}) };
  // Question-type intro cue: a short "Single answer / Multiple answers /
  // Closest number" transition that plays *before* a question starts. Enabled
  // via the page setting `quiz_intro_animate` (settings.intro) or an explicit
  // `introMs` option. While the cue runs the options are withheld, the clock
  // is not running yet: the question timer (and any answer delay) starts only
  // when the intro finishes. Bare rooms without `introMs` and with the page
  // setting off produce no cue at all.
  const explicitIntro = introMs === undefined ? null : Number(introMs);
  // Only an explicit `introMs` turns the cue on (the server and the local
  // desktop room pass it from the page's `quiz_intro_animate` setting); rooms
  // created without it keep the old immediate-start behaviour.
  const introEnabled = explicitIntro !== null && Number.isFinite(explicitIntro) && explicitIntro > 0;
  const introDuration = Math.max(INTRO_MIN_MS, Number.isFinite(explicitIntro) ? explicitIntro : INTRO_DEFAULT_MS);
  const joinPasscode = String(passcode || "").trim().toUpperCase();
  const valid = (Array.isArray(quiz?.questions) ? quiz.questions : []).filter((q) => q && q.valid !== false);
  const baseQuestions = valid.map((q) => ({
    ...q,
    options: settings.shuffleAnswers ? shuffled(q.options, random) : [...q.options],
  }));
  const questions = settings.shuffleQuestions ? shuffled(baseQuestions, random) : baseQuestions;
  const players = new Map();
  let phase = "lobby";
  let revision = 0;
  let questionIndex = -1;
  let startedAt = null;
  let deadlineAt = null;
  let resultsAt = null;
  let autoAdvanceAt = null;
  let lockedAt = null;
  let shownAt = null;
  let optionsAvailableAt = null;
  let optionsReady = true;
  let waitingForVideo = false;
  let videoDone = true;
  let introUntil = null;
  let roundAutoResumeAt = null;
  let pendingRoundQuestion = null;

  const bump = () => { revision++; };
  const currentQuestion = () => (questionIndex >= 0 && questionIndex < questions.length ? questions[questionIndex] : null);

  function publicQuestion(includeCorrect) {
    const q = currentQuestion();
    if (!q) return null;
    const showOptions = (optionsReady && phase === "question") || phase === "results" || phase === "finished";
    const isNumber = q.type === "number";
    const base = {
      id: q.id,
      index: questionIndex,
      type: q.type,
      kind: isNumber ? "number" : q.type === "multiple" ? "multiple" : "single",
      promptText: q.promptText,
      // Headline + following paragraphs, so host and phones style the first
      // prompt block as the headline and the rest as smaller body text.
      promptParts: (() => { const p = splitPromptBlocks(q.promptBlocks); return { lead: p.lead, rest: p.rest }; })(),
      media: Array.isArray(q.media) ? JSON.parse(JSON.stringify(q.media)) : [],
      backgroundImage: q.backgroundImage || "",
      timeLimit: q.timeLimit,
      answerDelay: q.answerDelay || 0,
      points: q.points,
      options: isNumber
        ? []
        : (showOptions
          ? q.options.map((o) => (includeCorrect ? { id: o.id, text: o.text, correct: !!o.correct } : { id: o.id, text: o.text }))
          : []),
      ...(isNumber ? { unit: q.unit || "", step: q.step || 1, min: q.min ?? null, max: q.max ?? null, thousands: q.thousands !== false, decimals: q.decimals ?? null, input: q.input === "slider" ? "slider" : "stepper", scoring: q.scoring || "closest" } : {}),
    };
    if (isNumber && (includeCorrect || phase !== "question")) base.answer = q.answer;
    return base;
  }

  function hasYouTubeMedia(q) {
    return !!(q && Array.isArray(q.media) && q.media.some((m) => m && m.type === "video" && m.youtubeId));
  }

  function roundInfo() {
    const q = currentQuestion();
    const rs = q && q.roundStart;
    if (!rs || phase !== "round") return null;
    return {
      title: rs.title || "Round",
      subtitle: rs.subtitle || "",
      timeLimit: Math.max(0, Number(rs.timeLimit) || 0),
      manual: !(Number(rs.timeLimit) > 0),
      backgroundImage: rs.backgroundImage || "",
      backgroundDim: typeof rs.backgroundDim === "number" ? rs.backgroundDim : null,
      icon: rs.icon || "",
      media: Array.isArray(rs.media) ? JSON.parse(JSON.stringify(rs.media)) : [],
      autoResumeAt: roundAutoResumeAt,
      questionIndex,
    };
  }

  function finishRound(at = now()) {
    if (phase !== "round") return false;
    const idx = questionIndex;
    roundAutoResumeAt = null;
    pendingRoundQuestion = null;
    startQuestion(idx, at);
    return true;
  }

  function openQuestion(index, at) {
    const nextQ = questions[index];
    questionIndex = index;
    roundAutoResumeAt = null;
    if (nextQ && nextQ.roundStart) {
      phase = "round";
      shownAt = at;
      optionsReady = false;
      waitingForVideo = false;
      introUntil = null;
      startedAt = null;
      deadlineAt = null;
      optionsAvailableAt = null;
      resultsAt = null;
      autoAdvanceAt = null;
      lockedAt = null;
      pendingRoundQuestion = index;
      const t = Math.max(0, Number(nextQ.roundStart.timeLimit) || 0);
      roundAutoResumeAt = t > 0 ? at + t * 1000 : null;
      bump();
      return;
    }
    startQuestion(index, at);
  }

  function startQuestion(index, at) {
    questionIndex = index;
    phase = "question";
    shownAt = at;
    const q = currentQuestion();
    const delayMs = Math.max(0, Number(q && q.answerDelay) || 0) * 1000;
    waitingForVideo = hasYouTubeMedia(q);
    videoDone = !waitingForVideo;
    // Intro cue first: the question is on screen, but the options are withheld
    // and the timer has not started. Everything else is measured from when the
    // intro finishes.
    if (introEnabled) {
      introUntil = at + introDuration;
      optionsReady = false;
      optionsAvailableAt = null;
      startedAt = null;
      deadlineAt = null;
    } else {
      introUntil = null;
      optionsReady = !waitingForVideo && delayMs <= 0;
      optionsAvailableAt = optionsReady ? at : (delayMs > 0 ? at + delayMs : null);
      if (optionsReady) {
        startedAt = at;
        deadlineAt = q && q.timeLimit > 0 ? at + q.timeLimit * 1000 : null;
      } else if (!waitingForVideo) {
        startedAt = optionsAvailableAt;
        deadlineAt = q && q.timeLimit > 0 ? optionsAvailableAt + q.timeLimit * 1000 : null;
      } else {
        startedAt = null;
        deadlineAt = null;
      }
    }
    resultsAt = null;
    autoAdvanceAt = null;
    lockedAt = null;
    roundAutoResumeAt = null;
    pendingRoundQuestion = null;
    bump();
  }

  /** The intro card finished: now the question really starts. A video wait
   *  still holds the options; otherwise the answer delay (if any) runs from
   *  here and the timer starts when the options open. */
  function finishIntro(at) {
    introUntil = null;
    const q = currentQuestion();
    if (waitingForVideo) {
      optionsReady = false;
      optionsAvailableAt = null;
      startedAt = null;
      deadlineAt = null;
      return;
    }
    const delayMs = Math.max(0, Number(q && q.answerDelay) || 0) * 1000;
    optionsReady = delayMs <= 0;
    optionsAvailableAt = optionsReady ? at : at + delayMs;
    startedAt = optionsAvailableAt;
    deadlineAt = q && q.timeLimit > 0 ? optionsAvailableAt + q.timeLimit * 1000 : null;
  }

  function finishVideo(at = now(), { skipWait = false } = {}) {
    if (phase !== "question") return false;
    // Skip wait / Show answer options: the host wants the answers now, whether
    // the wait is a video or the pre-options answer delay. Without skipWait this
    // is the video-ended signal and only applies while a video is pending.
    if (!skipWait && !waitingForVideo) return false;
    if (optionsReady) return false;
    waitingForVideo = false;
    videoDone = true;
    introUntil = null;
    const q = currentQuestion();
    optionsAvailableAt = at;
    optionsReady = true;
    startedAt = at;
    deadlineAt = q && q.timeLimit > 0 ? at + q.timeLimit * 1000 : null;
    bump();
    return true;
  }

  function normColor(v) {
    return PLAYER_COLORS.includes(String(v || "")) ? String(v) : DEFAULT_PLAYER_COLOR;
  }
  function normEmoji(v) {
    const s = String(v || "").trim().slice(0, 8);
    return s || DEFAULT_PLAYER_EMOJI;
  }

  function addPlayer(id, name, color, emoji) {
    const pid = String(id || "").trim();
    const pname = String(name || "").trim().slice(0, 64);
    if (!pid || !pname) return null;
    const existing = players.get(pid);
    if (existing) {
      existing.name = pname;
      if (color !== undefined) existing.color = normColor(color);
      if (emoji !== undefined) existing.emoji = normEmoji(emoji);
      bump();
      return existing;
    }
    const player = { id: pid, name: pname, color: normColor(color), emoji: normEmoji(emoji), score: 0, answers: new Map() };
    players.set(pid, player);
    bump();
    return player;
  }

  function verifyPasscode(input) {
    if (!joinPasscode) return true;
    return String(input || "").trim().toUpperCase() === joinPasscode;
  }

  function hasMediaPath(path) {
    const p = String(path || "");
    if (!p) return false;
    if (settings.backgroundImage && settings.backgroundImage === p) return true;
    return questions.some((q) => q.backgroundImage === p || (q.roundStart && q.roundStart.backgroundImage === p) || (q.roundStart && (q.roundStart.media || []).some((m) => m && m.path === p)) || (q.media || []).some((m) => m && m.path === p));
  }

  function removePlayer(id) {
    const ok = players.delete(String(id || ""));
    if (ok) bump();
    return ok;
  }

  function start(at = now(), opts = {}) {
    if (phase !== "lobby") return { ok: false, error: "quiz already started" };
    if (!questions.length) return { ok: false, error: "quiz has no valid questions" };
    const raw = Number(opts && opts.startIndex);
    const idx = Number.isFinite(raw) ? Math.max(0, Math.min(questions.length - 1, Math.trunc(raw))) : 0;
    if (idx > 0) {
      // Jumping straight to a question (editor "Test from here") starts that
      // question immediately, without pausing on its round title card.
      roundAutoResumeAt = null;
      questionIndex = idx;
      startQuestion(idx, at);
    } else {
      openQuestion(0, at);
    }
    return { ok: true, state: hostState() };
  }

  function lock(at = now()) {
    if (phase !== "question") return false;
    scoreOpenNumberQuestion(at);
    phase = "results";
    lockedAt = at;
    resultsAt = at;
    autoAdvanceAt = settings.autoAdvance ? at + Math.max(1, Number(settings.autoAdvanceSeconds) || 5) * 1000 : null;
    bump();
    return true;
  }

  /** Number-guess questions are scored when the question locks: the closest
   * guess(es) win the points, so awarding happens here for every player. */
  function scoreOpenNumberQuestion(at) {
    const q = currentQuestion();
    if (!q || q.type !== "number") return;
    const guesses = [];
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (a && typeof a.value === "number") guesses.push({ id: p.id, name: p.name, value: a.value });
    }
    if (!guesses.length) return;
    const scored = scoreNumberGuesses(q, guesses, settings, 1, (id) => {
      const p = players.get(String(id));
      const a = p ? p.answers.get(q.id) : null;
      return a ? { at: a.at, startedAt, deadlineAt } : null;
    });
    for (const r of scored.results) {
      const p = players.get(String(r.id));
      const a = p ? p.answers.get(q.id) : null;
      if (!p || !a) continue;
      a.points = r.points;
      a.correct = r.winner;
      a.distance = r.distance;
      p.score += r.points;
    }
  }

  function finish(at = now()) {
    if (phase === "finished") return { ok: false, error: "quiz is finished" };
    phase = "finished";
    resultsAt = resultsAt ?? at;
    autoAdvanceAt = null;
    bump();
    return { ok: true, state: hostState() };
  }

  function advance(at = now()) {
    if (phase === "lobby") return { ok: false, error: "quiz has not started" };
    if (phase === "question") {
      lock(at);
      return { ok: true, state: hostState() };
    }
    if (phase === "results") {
      if (questionIndex + 1 < questions.length) openQuestion(questionIndex + 1, at);
      else finish(at);
      return { ok: true, state: hostState() };
    }
    return { ok: false, error: "quiz is finished" };
  }

  function submitAnswer(playerId, questionId, optionIds, at = now()) {
    const p = players.get(String(playerId || ""));
    if (!p) return { ok: false, error: "unknown player" };
    if (phase !== "question") {
      const qq = currentQuestion();
      const ex = qq && qq.id === String(questionId || "") ? p.answers.get(qq.id) : null;
      // Number guesses: a repeated identical guess after the question locked
      // is idempotent (matches how option answers behave while open).
      if (ex && qq && qq.type === "number") {
        const raw = Array.isArray(optionIds) ? optionIds[0] : optionIds;
        const value = Number(raw);
        if (Number.isFinite(value) && ex.value === value) return { ok: true, accepted: true, duplicate: true };
        if (Number.isFinite(value)) return { ok: false, error: "already answered" };
      }
      return { ok: false, error: "question is not open" };
    }
    const q = currentQuestion();
    if (!q || q.id !== String(questionId || "")) return { ok: false, error: "question mismatch" };
    if (!optionsReady || (optionsAvailableAt != null && at < optionsAvailableAt)) return { ok: false, error: "options are not available yet" };
    if (deadlineAt != null && at >= deadlineAt) {
      lock(at);
      return { ok: false, error: "time is up" };
    }
    if (q.type === "number") {
      const raw = Array.isArray(optionIds) ? optionIds[0] : optionIds;
      const value = Number(raw);
      if (!Number.isFinite(value)) return { ok: false, error: "enter a number" };
      const existing = p.answers.get(q.id);
      if (existing) {
        const same = existing.value === value;
        return same ? { ok: true, accepted: true, duplicate: true } : { ok: false, error: "already answered" };
      }
      p.answers.set(q.id, { optionIds: [], value, at, points: 0, correct: false, matched: 0 });
      const everyoneAnswered = players.size > 0 && [...players.values()].every((pl) => pl.answers.has(q.id));
      if (everyoneAnswered) {
        lock(at);
        return { ok: true, accepted: true, duplicate: false, locked: true };
      }
      bump();
      return { ok: true, accepted: true, duplicate: false };
    }
    if (!Array.isArray(optionIds) || !optionIds.length) return { ok: false, error: "answer is empty" };
    const ids = [...new Set(optionIds.map(String))];
    const validIds = new Set(q.options.map((o) => o.id));
    if (ids.some((id) => !validIds.has(id))) return { ok: false, error: "unknown option" };
    if (q.type === "single" && ids.length !== 1) return { ok: false, error: "single-answer question takes one option" };
    const existing = p.answers.get(q.id);
    if (existing) {
      const same = existing.optionIds.length === ids.length && ids.every((id) => existing.optionIds.includes(id));
      return same ? { ok: true, accepted: true, duplicate: true } : { ok: false, error: "already answered" };
    }
    const ratio = deadlineAt != null && q.timeLimit > 0 ? Math.max(0, (deadlineAt - at) / (q.timeLimit * 1000)) : 1;
    const score = scoreQuizAnswer(q, ids, ratio, settings);
    p.answers.set(q.id, { optionIds: ids, at, points: score.points, correct: score.correct, matched: score.matched });
    p.score += score.points;
    const everyoneAnswered = players.size > 0 && [...players.values()].every((pl) => pl.answers.has(q.id));
    if (everyoneAnswered) {
      lock(at);
      return { ok: true, accepted: true, duplicate: false, locked: true };
    }
    bump();
    return { ok: true, accepted: true, duplicate: false };
  }

  function tick(at = now()) {
    if (phase === "round") {
      if (roundAutoResumeAt != null && at >= roundAutoResumeAt) {
        finishRound(roundAutoResumeAt);
        return true;
      }
      return false;
    }
    if (phase === "question") {
      let changed = false;
      if (introUntil != null && at >= introUntil) {
        finishIntro(at);
        bump();
        changed = true;
      }
      if (introUntil == null && !optionsReady && videoDone && optionsAvailableAt != null && at >= optionsAvailableAt) {
        optionsReady = true;
        if (startedAt == null) {
          const q = currentQuestion();
          startedAt = optionsAvailableAt;
          deadlineAt = q && q.timeLimit > 0 ? startedAt + q.timeLimit * 1000 : null;
        }
        bump();
        changed = true;
      }
      if (deadlineAt != null && at >= deadlineAt) {
        lock(deadlineAt);
        return true;
      }
      return changed;
    }
    if (phase === "results" && autoAdvanceAt != null && at >= autoAdvanceAt) {
      advance(autoAdvanceAt);
      return true;
    }
    return false;
  }

  function hostCommand(command, at = now(), opts = {}) {
    const cmd = String(command || "").toLowerCase();
    if (cmd === "start") return start(at, opts);
    if (cmd === "round-done" || cmd === "round-ended" || cmd === "continue-round") {
      if (phase !== "round") return { ok: false, error: "no round screen open" };
      finishRound(at);
      return { ok: true, state: hostState() };
    }
    if (cmd === "next" && phase === "round") {
      finishRound(at);
      return { ok: true, state: hostState() };
    }
    if (cmd === "lock" || cmd === "reveal") {
      if (phase !== "question") return { ok: false, error: "no open question" };
      lock(at);
      return { ok: true, state: hostState() };
    }
    if (cmd === "video-done" || cmd === "video-ended" || cmd === "video-finished" || cmd === "skip-wait") {
      if (phase !== "question") return { ok: false, error: "no open question" };
      const skipWait = cmd === "skip-wait" || !!opts.skipWait;
      if (!finishVideo(at, { skipWait })) return { ok: false, error: "answers are already available" };
      return { ok: true, state: hostState() };
    }
    if (cmd === "next" || cmd === "advance" || cmd === "skip") return advance(at);
    if (cmd === "finish") return finish(at);
    return { ok: false, error: "unknown command" };
  }

  function leaderboard() {
    return [...players.values()]
      .map((p) => ({ id: p.id, name: p.name, color: p.color, emoji: p.emoji, score: p.score }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      .map((p, i) => ({ ...p, rank: i + 1 }));
  }

  function numberResults(q) {
    if (!q || q.type !== "number") return null;
    const guesses = [];
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (a && typeof a.value === "number") guesses.push({ id: p.id, name: p.name, value: a.value });
    }
    const scored = scoreNumberGuesses(q, guesses, settings, 1);
    return {
      target: q.answer,
      unit: q.unit || "",
      step: q.step || 1,
      thousands: q.thousands !== false,
      decimals: q.decimals ?? null,
      input: q.input === "slider" ? "slider" : "stepper",
      scoring: q.scoring || "closest",
      winnerIds: scored.winnerIds,
      results: scored.results,
    };
  }

  /** Per-question summary shown on the results screen: the correct answer,
   *  how the answers were distributed and which player (colour/emoji) chose
   *  each option. Host and phones both read this. */
  function questionSummary(q) {
    if (!q) return null;
    if (q.type === "number") {
      const nr = numberResults(q);
      return {
        kind: "number",
        target: nr.target,
        unit: nr.unit,
        step: nr.step,
        thousands: nr.thousands,
        decimals: nr.decimals,
        scoring: nr.scoring,
        winnerIds: nr.winnerIds,
        results: (nr.results || []).map((r) => {
          const p = players.get(String(r.id));
          return { id: r.id, name: r.name, color: p ? p.color : "", emoji: p ? p.emoji : "", value: r.value, distance: r.distance, winner: r.winner, points: r.points };
        }),
        totalAnswered: (nr.results || []).length,
        playerCount: players.size,
      };
    }
    const options = q.options.map((o) => ({ id: o.id, text: o.text, correct: !!o.correct, count: 0, players: [] }));
    const byId = new Map(options.map((o) => [o.id, o]));
    let totalAnswered = 0;
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (!a) continue;
      totalAnswered++;
      for (const id of a.optionIds) {
        const o = byId.get(id);
        if (!o) continue;
        o.count++;
        o.players.push({ id: p.id, name: p.name, color: p.color, emoji: p.emoji });
      }
    }
    return {
      kind: "options",
      correctIds: q.options.filter((o) => o.correct).map((o) => o.id),
      options,
      totalAnswered,
      playerCount: players.size,
    };
  }

  function questionResults(q) {
    const counts = {};
    for (const o of q.options) counts[o.id] = 0;
    let answered = 0;
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (!a) continue;
      answered++;
      for (const id of a.optionIds) if (counts[id] !== undefined) counts[id]++;
    }
    return { answered, counts };
  }

  function baseState(includeCorrect = false) {
    const q = currentQuestion();
    const revealed = phase === "results" || phase === "finished";
    const answeredCount = q ? [...players.values()].filter((p) => p.answers.has(q.id)).length : 0;
    return {
      code,
      revision,
      phase,
      questionIndex,
      totalQuestions: questions.length,
      playerCount: players.size,
      answeredCount,
      theme: settings.theme || "",
      themeVars: settings.themeVars || null,
      settings: {
        sounds: settings.sounds !== false,
        speedBonus: settings.speedBonus !== false,
        autoAdvance: settings.autoAdvance !== false,
        autoAdvanceSeconds: settings.autoAdvanceSeconds || 5,
        scoring: settings.scoring || "partial",
        backgroundImage: settings.backgroundImage || "",
      },
      shownAt,
      startedAt,
      optionsAvailableAt,
      optionsReady,
      introUntil,
      round: roundInfo(),
      roundAutoResumeAt,
      waitingForVideo,
      videoDone,
      deadlineAt,
      autoAdvanceAt,
      lockedAt,
      question: q ? publicQuestion(revealed || includeCorrect) : null,
      ...(revealed && q ? {
        correctIds: q.type === "number" ? undefined : q.options.filter((o) => o.correct).map((o) => o.id),
        results: q.type === "number" ? undefined : questionResults(q),
        numberResults: q.type === "number" ? numberResults(q) : undefined,
        questionSummary: questionSummary(q),
        leaderboard: leaderboard(),
      } : {}),
    };
  }

  function hostState() {
    const q = currentQuestion();
    const playersOut = [...players.values()].map((p) => {
      const a = q ? p.answers.get(q.id) : null;
      return {
        id: p.id, name: p.name, color: p.color, emoji: p.emoji, score: p.score,
        answered: !!a, pointsGained: a ? a.points : 0, correct: !!(a && a.correct),
        ...(q && q.type === "number" ? { guess: a && typeof a.value === "number" ? a.value : null, distance: a && typeof a.distance === "number" ? a.distance : null } : {}),
      };
    });
    return { ...baseState(true), host: true, joinPasscode, players: playersOut };
  }

  function playerState(playerId) {
    const p = players.get(String(playerId || ""));
    if (!p) return null;
    const q = currentQuestion();
    const answer = q ? p.answers.get(q.id) : null;
    return {
      ...baseState(),
      you: { id: p.id, name: p.name, color: p.color, emoji: p.emoji, score: p.score, answered: !!answer, ...(q && q.type === "number" && answer && typeof answer.value === "number" ? { guess: answer.value } : {}) },
    };
  }

  function dispose() {
    players.clear();
    phase = "finished";
    roundAutoResumeAt = null;
    pendingRoundQuestion = null;
    bump();
  }

  return {
    addPlayer, removePlayer, verifyPasscode, hasMediaPath, start, lock, advance, finish, submitAnswer, tick,
    hostCommand, hostState, playerState, dispose,
    get code() { return code; },
    get hostToken() { return hostToken; },
    get joinPasscode() { return joinPasscode; },
    get phase() { return phase; },
    get revision() { return revision; },
    get questionIndex() { return questionIndex; },
    get questionCount() { return questions.length; },
    get playerCount() { return players.size; },
    get settings() { return settings; },
    get deadlineAt() { return deadlineAt; },
    get autoAdvanceAt() { return autoAdvanceAt; },
  };
}
