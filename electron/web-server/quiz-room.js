// Ephemeral, in-memory quiz room state machine. No filesystem, network or
// Electron imports: the LAN server, desktop host player and tests share it.
import { scoreQuizAnswer, scoreNumberGuesses, scoreOrderingAnswer, scoreDateGuesses, parseDateAnswer, formatDateAnswer, dateTimelineRange, orderingItemIds, splitPromptBlocks } from "../renderer/quiz-model.js";

/** The type actually asked: memory questions wrap another question type. */
function askTypeOf(q) {
  if (!q) return "";
  if (q.type === "memory") return ["single", "multiple", "number", "ordering", "date"].includes(q.askType) ? q.askType : "single";
  return q.type;
}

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

export function createQuizRoom({ quiz, code = "", hostToken = "", passcode = "", now = () => Date.now(), random = Math.random, introMs = undefined, testMode = false }) {
  const settings = { ...(quiz?.settings || {}) };
  // Test mode: simulated players play via the normal answer path so the host
  // can try a quiz (or a single question) without phones or starting over.
  const isTest = !!testMode;
  const SIM_NAMES = ["Ada", "Grace", "Linus", "Margaret", "Alan", "Katherine", "Dennis", "Barbara"];
  const SIM_EMOJIS = ["🦊", "🐼", "🦉", "🦁", "🐸", "🦄"];
  const SIM_COLORS = ["#4f8cff", "#4fb286", "#e6a23c", "#e05d6f", "#c07be0", "#3fb7c8"];
  let simSeq = 0;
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
  const questions = (settings.shuffleQuestions ? shuffled(baseQuestions, random) : baseQuestions).map((q) => {
    // Ordering questions: shuffle the display order so the correct sequence is
    // not listed verbatim; the item ids still carry the correct order.
    if (q && askTypeOf(q) === "ordering" && Array.isArray(q.items) && q.items.length > 1) {
      const items = pushedApart(q.items, random);
      return { ...q, items };
    }
    // Date questions: the parsed question answer is already in the page's
    // quiz model; keep it for scoring at the question's precision.
    if (q && askTypeOf(q) === "date") {
      return {
        ...q,
        datePrecision: q.precision || "year",
        dateAnswer: q.parsedDate || q.answer || null,
      };
    }
    return q;
  });

  /** Recover the target date instant for a date question: the parsed date
   *  at the question's precision (falls back to parsing the raw answer). */
  function questionDateTarget(q) {
    if (!q) return null;
    if (q.dateAnswer && typeof q.dateAnswer === "object" && q.dateAnswer.year != null) return q.dateAnswer;
    if (typeof q.answer === "string" || typeof q.answer === "number") return parseDateAnswer(q.answer);
    if (q.answer && typeof q.answer === "object" && q.answer.year != null) return q.answer;
    return null;
  }

  function displayItems(q) {
    return Array.isArray(q && q.items) ? q.items : [];
  }

  /** Shuffle items and make sure the display order is not the correct order. */
  function pushedApart(items, rnd) {
    const correct = items.slice().sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0)).map((it) => it.id);
    let mixed = shuffled(items, rnd);
    for (let attempt = 0; attempt < 8; attempt++) {
      const ids = mixed.map((it) => it.id);
      const same = ids.every((id, i) => id === correct[i]);
      const reverse = ids.every((id, i) => id === correct[correct.length - 1 - i]);
      if (!same && !reverse) break;
      mixed = shuffled(items, rnd);
    }
    return mixed;
  }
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
  let showUntil = null;
  let roundAutoResumeAt = null;
  let pendingRoundQuestion = null;
  // Players who voted to continue the open round card (optional convenience —
  // the host can always start the round; when everyone has voted it continues).
  const roundVotes = new Set();
  const roundVoteEnabled = () => settings.roundVote !== false;

  const bump = () => { revision++; };
  const currentQuestion = () => (questionIndex >= 0 && questionIndex < questions.length ? questions[questionIndex] : null);

  function publicQuestion(includeCorrect) {
    const q = currentQuestion();
    if (!q) return null;
    const showOptions = (optionsReady && phase === "question") || phase === "results" || phase === "finished";
    const ask = askTypeOf(q);
    const isNumber = ask === "number";
    const isOrdering = ask === "ordering";
    const isDate = ask === "date";
    const base = {
      id: q.id,
      index: questionIndex,
      type: q.type,
      ...(q.type === "memory" ? {
        askType: ask,
        showTime: Number(q.showTime) || 0,
        showText: q.showText || "",
        showMedia: Array.isArray(q.showMedia) ? JSON.parse(JSON.stringify(q.showMedia)) : [],
      } : {}),
      kind: isNumber ? "number" : isOrdering ? "ordering" : isDate ? "date" : ask === "multiple" ? "multiple" : "single",
      promptText: q.promptText,
      // Headline + following paragraphs, so host and phones style the first
      // prompt block as the headline and the rest as smaller body text.
      promptParts: (() => { const p = splitPromptBlocks(q.promptBlocks); return { lead: p.lead, rest: p.rest }; })(),
      media: Array.isArray(q.media) ? JSON.parse(JSON.stringify(q.media)) : [],
      backgroundImage: q.backgroundImage || "",
      timeLimit: q.timeLimit,
      answerDelay: q.answerDelay || 0,
      points: q.points,
      options: isNumber || isOrdering || isDate
        ? []
        : (showOptions
          ? q.options.map((o) => (includeCorrect ? { id: o.id, text: o.text, correct: !!o.correct } : { id: o.id, text: o.text }))
          : []),
      ...(isNumber ? { unit: q.unit || "", step: q.step || 1, min: q.min ?? null, max: q.max ?? null, thousands: q.thousands !== false, decimals: q.decimals ?? null, input: q.input === "slider" ? "slider" : "stepper", scoring: q.scoring || "closest" } : {}),
      // Ordering questions send the items in a shuffled display order (the
      // correct order is fixed by the item ids, never by the display order).
      ...(isOrdering ? { items: (displayItems(q)).map((it) => ({ id: it.id, text: it.text })), scoring: q.scoring === "partial" ? "partial" : "exact", points: q.points } : {}),
      ...(isDate ? { precision: q.datePrecision || "year", timeline: dateTimelineRange({ precision: q.datePrecision || "year", answer: questionDateTarget(q), min: q.min, max: q.max }), scoring: q.scoring === "closest" ? "closest" : "proximity", points: q.points } : {}),
    };
    // While a memory question is still showing its content, keep the number
    // target and other answers out of every payload (the host screen is public).
    const showing = showUntil != null;
    if (isNumber && (includeCorrect || phase !== "question") && !showing) base.answer = q.answer;
    if (isDate && phase === "results" || isDate && phase === "finished") {
      const t = questionDateTarget(q);
      base.answer = t ? formatDateAnswer(t.year, t.month, t.day, q.datePrecision || q.precision || "year") : "";
    }
    if (isOrdering && (phase === "results" || phase === "finished")) base.correctOrder = orderingItemIds(q);
    return base;
  }

  /** Milliseconds a memory question's show content stays on screen. */
  function memoryShowMs(q) {
    if (!q || q.type !== "memory") return 0;
    const s = Number(q.showTime);
    return Number.isFinite(s) && s > 0 ? Math.round(s * 1000) : 0;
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
      voteEnabled: roundVoteEnabled(),
      votes: roundVotes.size,
      playerCount: players.size,
      questionIndex,
    };
  }

  function finishRound(at = now()) {
    if (phase !== "round") return false;
    const idx = questionIndex;
    roundAutoResumeAt = null;
    pendingRoundQuestion = null;
    roundVotes.clear();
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
      showUntil = null;
      startedAt = null;
      deadlineAt = null;
      optionsAvailableAt = null;
      resultsAt = null;
      autoAdvanceAt = null;
      lockedAt = null;
      pendingRoundQuestion = index;
      roundVotes.clear();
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
    const showMs = memoryShowMs(q);
    waitingForVideo = hasYouTubeMedia(q);
    videoDone = !waitingForVideo;
    showUntil = null;
    // Intro cue first: the question is on screen, but the options are withheld
    // and the timer has not started. Everything else is measured from when the
    // intro finishes.
    if (introEnabled) {
      introUntil = at + introDuration;
      optionsReady = false;
      optionsAvailableAt = null;
      startedAt = null;
      deadlineAt = null;
    } else if (showMs > 0 && q.type === "memory") {
      // Memory question: show the content first (the question and answers are
      // withheld until the show countdown ends).
      introUntil = null;
      showUntil = at + showMs;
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
    const showMs = memoryShowMs(q);
    if (showMs > 0 && q.type === "memory") {
      showUntil = at + showMs;
      optionsReady = false;
      optionsAvailableAt = null;
      startedAt = null;
      deadlineAt = null;
      return;
    }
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

  /** A memory question's show countdown finished (or the host revealed the
   *  question early): hide the show content, then run the normal pre-options
   *  wait (video or answer delay) and the question timer. */
  function finishShow(at) {
    if (showUntil == null) return false;
    showUntil = null;
    const q = currentQuestion();
    if (waitingForVideo) {
      optionsReady = false;
      optionsAvailableAt = null;
      startedAt = null;
      deadlineAt = null;
      return true;
    }
    const delayMs = Math.max(0, Number(q && q.answerDelay) || 0) * 1000;
    optionsReady = delayMs <= 0;
    optionsAvailableAt = optionsReady ? at : at + delayMs;
    startedAt = optionsAvailableAt;
    deadlineAt = q && q.timeLimit > 0 ? optionsAvailableAt + q.timeLimit * 1000 : null;
    return true;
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

  /** Turn a joined player into a simulated player (used at room creation). */
  function markSimulated(id) {
    const p = players.get(String(id || ""));
    if (p) p.simulated = true;
    return p || null;
  }

  /** Add a simulated player for test mode (returns the player or null). */
  function addSimulatedPlayer(name) {
    if (!isTest) return null;
    const pid = `sim${++simSeq}`;
    const label = String(name || "").trim().slice(0, 64) || SIM_NAMES[(simSeq - 1) % SIM_NAMES.length];
    const color = SIM_COLORS[(simSeq - 1) % SIM_COLORS.length];
    const emoji = SIM_EMOJIS[(simSeq - 1) % SIM_EMOJIS.length];
    const player = addPlayer(pid, label, color, emoji);
    if (player) player.simulated = true;
    return player;
  }

  /** Let a simulated player answer the open question. With an explicit
   *  payload (option ids / item order / date) it is submitted as-is; without
   *  one a heuristic answer is generated (often right for single-answer, a
   *  spread for multiple, mostly-correct order, near the answer for dates). */
  function simulatedAnswer(playerId, at = now(), explicit = undefined) {
    const p = players.get(String(playerId || ""));
    if (!p || !p.simulated) return { ok: false, error: "unknown simulated player" };
    const q = currentQuestion();
    if (phase !== "question" || !q) return { ok: false, error: "no open question" };
    let payload = explicit;
    if (payload === undefined) {
      if (askTypeOf(q) === "number") payload = [Number.isFinite(Number(q.answer)) ? Number(q.answer) + (random() < 0.5 ? -1 : 1) * Math.max(1, Math.round(Math.abs(Number(q.answer) || 10) * 0.08 * (0.4 + random()))) : 0];
      else if (askTypeOf(q) === "ordering") {
        const ids = orderingItemIds(q);
        const n = ids.length;
        const out = ids.slice();
        if (random() > 0.35 && n > 1) { const i = Math.floor(random() * (n - 1)); [out[i], out[i + 1]] = [out[i + 1], out[i]]; }
        payload = out;
      } else if (askTypeOf(q) === "date") {
        const precision = q.datePrecision || q.precision || "year";
        const base = questionDateTarget(q);
        const offsetUnits = [0, 1, 2, 5, 10][Math.floor(random() * 5)] * (random() < 0.5 ? -1 : 1);
        const parsed = base ? { year: base.year + Math.round(offsetUnits * (precision === "year" || precision === "day" || precision === "month" ? 1 : precision === "decade" ? 10 : 100)) } : { year: 1900 };
        payload = [formatDateAnswer(parsed.year, 1, 1, precision === "month" ? "month" : precision === "day" ? "day" : "year")];
      } else {
        const options = q.options || [];
        const correct = options.filter((o) => o.correct);
        const wrong = options.filter((o) => !o.correct);
        let choose = [];
        if (askTypeOf(q) === "single") {
          choose = [random() < 0.6 || !wrong.length ? (correct[0] || options[0]) : wrong[Math.floor(random() * wrong.length)]];
        } else {
          for (const o of correct) if (random() < 0.7) choose.push(o);
          if (random() < 0.25 && wrong.length) choose.push(wrong[Math.floor(random() * wrong.length)]);
          if (!choose.length) choose = [options[Math.floor(random() * options.length)]];
        }
        payload = choose.filter(Boolean).map((o) => o.id);
      }
    }
    return submitAnswer(playerId, q.id, payload, at);
  }

  function verifyPasscode(input) {
    if (!joinPasscode) return true;
    return String(input || "").trim().toUpperCase() === joinPasscode;
  }

  function hasMediaPath(path) {
    const p = String(path || "");
    if (!p) return false;
    if (settings.backgroundImage && settings.backgroundImage === p) return true;
    return questions.some((q) => q.backgroundImage === p || (q.roundStart && q.roundStart.backgroundImage === p) || (q.roundStart && (q.roundStart.media || []).some((m) => m && m.path === p)) || (q.media || []).some((m) => m && m.path === p) || (q.showMedia || []).some((m) => m && m.path === p));
  }

  function removePlayer(id) {
    const pid = String(id || "");
    const ok = players.delete(pid);
    if (ok) {
      roundVotes.delete(pid);
      if (roundVotesComplete()) finishRound(now());
      else bump();
    }
    return ok;
  }

  function start(at = now(), opts = {}) {
    if (phase !== "lobby") return { ok: false, error: "quiz already started" };
    roundVotes.clear();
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
    scoreOpenOrderingQuestion(at);
    scoreOpenDateQuestion(at);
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
    if (!q || askTypeOf(q) !== "number") return;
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

  /** Ordering answers are scored when the question locks (placement scoring
   *  needs the final permutation and the speed bonus per player). */
  function scoreOpenOrderingQuestion(at) {
    const q = currentQuestion();
    if (!q || askTypeOf(q) !== "ordering") return;
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (!a || !Array.isArray(a.order)) continue;
      const ratio = deadlineAt != null && q.timeLimit > 0 && startedAt != null
        ? Math.max(0, Math.min(1, (deadlineAt - Number(a.at ?? at)) / (q.timeLimit * 1000)))
        : 1;
      const res = scoreOrderingAnswer(q, a.order, ratio, settings);
      a.points = res.points;
      a.correct = res.correct;
      a.matched = res.matched;
      a.hits = res.hits;
      p.score += res.points;
    }
  }

  /** Date guesses are ranked when the question locks: proximity or closest. */
  function scoreOpenDateQuestion(at) {
    const q = currentQuestion();
    if (!q || askTypeOf(q) !== "date") return;
    const guesses = [];
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (a && typeof a.value === "string") guesses.push({ id: p.id, name: p.name, value: a.value });
    }
    if (!guesses.length) return;
    const scored = dateScoreFor(q, guesses, (id) => {
      const p = players.get(String(id));
      const a = p ? p.answers.get(q.id) : null;
      return a ? { at: a.at, startedAt, deadlineAt } : null;
    });
    for (const r of scored.results) {
      const p = players.get(String(r.id));
      const a = p ? p.answers.get(q.id) : null;
      if (!p || !a) continue;
      a.points = r.points;
      a.correct = r.correct;
      a.winner = r.winner;
      a.distance = r.distance;
      a.distanceLabel = r.distanceLabel ?? null;
      p.score += r.points;
    }
  }

  /** If every player currently in the room has voted to continue the round,
   *  continue it. Only applies while the round card is open. */
  function roundVotesComplete() {
    if (phase !== "round" || !roundVoteEnabled()) return false;
    if (players.size === 0) return false;
    for (const p of players.values()) {
      if (!p.simulatedVote && !roundVotes.has(p.id)) return false;
    }
    return true;
  }

  /** A player votes to continue the open round card. Idempotent; once every
   *  player has voted the round continues automatically (same as host Start).
   *  Returns `{ok, duplicate?, continued?}`; disabled when quiz_round_vote is
   *  false. */
  function voteRound(playerId, at = now()) {
    if (phase !== "round") return { ok: false, error: "no round screen open" };
    if (!roundVoteEnabled()) return { ok: false, error: "round voting is disabled" };
    const p = players.get(String(playerId || ""));
    if (!p) return { ok: false, error: "unknown player" };
    if (roundVotes.has(p.id)) return { ok: true, duplicate: true, continued: false, state: playerState(p.id) };
    roundVotes.add(p.id);
    bump();
    if (roundVotesComplete()) {
      finishRound(at);
      return { ok: true, duplicate: false, continued: true, state: playerState(p.id) };
    }
    return { ok: true, duplicate: false, continued: false, state: playerState(p.id) };
  }

  /** Simulated players in test mode can also vote to continue a round. */
  function simulatedRoundVote(playerId, at = now()) {
    const p = players.get(String(playerId || ""));
    if (!p || !p.simulated) return { ok: false, error: "unknown simulated player" };
    return voteRound(p.id, at);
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
      if (ex && qq && askTypeOf(qq) === "number") {
        const raw = Array.isArray(optionIds) ? optionIds[0] : optionIds;
        const value = Number(raw);
        if (Number.isFinite(value) && ex.value === value) return { ok: true, accepted: true, duplicate: true };
        if (Number.isFinite(value)) return { ok: false, error: "already answered" };
      }
      if (ex && qq && askTypeOf(qq) === "ordering") {
        const ids = (Array.isArray(optionIds) ? optionIds : []).map(String);
        const same = ex.order.length === ids.length && ex.order.every((id, i) => id === ids[i]);
        return same ? { ok: true, accepted: true, duplicate: true } : { ok: false, error: "already answered" };
      }
      if (ex && qq && askTypeOf(qq) === "date") {
        const parsed = parseDateAnswer(Array.isArray(optionIds) ? optionIds[0] : optionIds);
        const value = parsed ? formatDateAnswer(parsed.year, parsed.month, parsed.day, qq.datePrecision || qq.precision || "year") : null;
        if (value && ex.value === value) return { ok: true, accepted: true, duplicate: true };
        if (value) return { ok: false, error: "already answered" };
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
    if (askTypeOf(q) === "ordering") {
      const ids = (Array.isArray(optionIds) ? optionIds : []).map(String);
      const validIds = new Set(displayItems(q).map((it) => it.id));
      if (!ids.length) return { ok: false, error: "answer is empty" };
      if (ids.length !== validIds.size || new Set(ids).size !== ids.length || ids.some((id) => !validIds.has(id))) {
        return { ok: false, error: "invalid order" };
      }
      const existing = p.answers.get(q.id);
      if (existing) {
        const same = existing.order.length === ids.length && existing.order.every((id, i) => id === ids[i]);
        return same ? { ok: true, accepted: true, duplicate: true } : { ok: false, error: "already answered" };
      }
      p.answers.set(q.id, { optionIds: [], order: ids, at, points: 0, correct: false, matched: 0 });
      const everyoneAnswered = players.size > 0 && [...players.values()].every((pl) => pl.answers.has(q.id));
      if (everyoneAnswered) {
        lock(at);
        return { ok: true, accepted: true, duplicate: false, locked: true };
      }
      bump();
      return { ok: true, accepted: true, duplicate: false };
    }
    if (askTypeOf(q) === "date") {
      const raw = Array.isArray(optionIds) ? optionIds[0] : optionIds;
      const parsed = parseDateAnswer(raw);
      if (!parsed) return { ok: false, error: "pick a date" };
      const precision = q.datePrecision || q.precision || "year";
      const value = formatDateAnswer(parsed.year, parsed.month, parsed.day, precision);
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
    if (askTypeOf(q) === "number") {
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
    if (askTypeOf(q) === "single" && ids.length !== 1) return { ok: false, error: "single-answer question takes one option" };
    const existing = p.answers.get(q.id);
    if (existing) {
      const same = existing.optionIds.length === ids.length && ids.every((id) => existing.optionIds.includes(id));
      return same ? { ok: true, accepted: true, duplicate: true } : { ok: false, error: "already answered" };
    }
    const ratio = deadlineAt != null && q.timeLimit > 0 ? Math.max(0, (deadlineAt - at) / (q.timeLimit * 1000)) : 1;
    const score = scoreQuizAnswer(q, ids, ratio, settings);
    p.answers.set(q.id, { optionIds: ids, at, points: score.points, correct: score.correct, matched: score.matched });
    p.score += score.points;
    // Single-answer questions auto-submit: picking an answer submits it and
    // reveals the result immediately; nobody waits for a submit press or for
    // the other players (multiple-answer still waits for everyone).
    const everyoneAnswered = players.size > 0 && [...players.values()].every((pl) => pl.answers.has(q.id));
    if (askTypeOf(q) === "single" && ![...players.values()].some((pl) => pl.simulated)) {
      lock(at);
      return { ok: true, accepted: true, duplicate: false, locked: true };
    }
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
      if (showUntil != null && at >= showUntil) {
        finishShow(showUntil);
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
    if (cmd === "skip-show" || cmd === "show-question" || cmd === "reveal-question") {
      if (phase !== "question") return { ok: false, error: "no open question" };
      if (!finishShow(at)) return { ok: false, error: "nothing to show" };
      bump();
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
    if (!q || askTypeOf(q) !== "number") return null;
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

  function orderingResults(q) {
    if (!q || askTypeOf(q) !== "ordering") return null;
    const correct = orderingItemIds(q);
    const textById = new Map(displayItems(q).map((it) => [String(it.id), it.text]));
    const rows = [];
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (!a || !Array.isArray(a.order)) continue;
      let res;
      if (Array.isArray(a.hits)) res = { points: a.points, correct: a.correct, matched: a.matched, hits: a.hits };
      else {
        const r = scoreOrderingAnswer(q, a.order, 1, { speedBonus: false });
        res = { points: r.points, correct: r.correct, matched: r.matched, hits: r.hits };
      }
      rows.push({
        id: p.id, name: p.name, color: p.color, emoji: p.emoji,
        order: a.order.slice(),
        texts: a.order.map((id) => textById.get(String(id)) || ""),
        hits: res.hits,
        matched: res.matched,
        correct: !!a.correct,
        points: a.points,
      });
    }
    rows.sort((x, y) => y.points - x.points || y.matched - x.matched || x.name.localeCompare(y.name));
    return {
      scoring: q.scoring === "partial" ? "partial" : "exact",
      correctOrder: correct,
      correctTexts: correct.map((id) => textById.get(String(id)) || ""),
      results: rows,
    };
  }

  /** Shared date-scoring call: the prepared `dateAnswer` instant must win over
   *  any flattened `answer` string on the question object. */
  function dateScoreFor(q, guesses, perGuess = null) {
    const qq = {
      ...q,
      precision: q.datePrecision || q.precision || "year",
      scoring: q.scoring === "closest" ? "closest" : "proximity",
      answer: questionDateTarget(q),
    };
    delete qq.dateAnswer;
    return scoreDateGuesses(qq, guesses, settings, 1, perGuess);
  }

  function dateResults(q) {
    if (!q || askTypeOf(q) !== "date") return null;
    const guesses = [];
    for (const p of players.values()) {
      const a = p.answers.get(q.id);
      if (a && typeof a.value === "string") guesses.push({ id: p.id, name: p.name, value: a.value });
    }
    const scored = dateScoreFor(q, guesses);
    return {
      target: scored.target,
      precision: scored.precision,
      tolerance: scored.tolerance,
      scoring: scored.scoring || (q.scoring === "closest" ? "closest" : "proximity"),
      winnerIds: scored.winnerIds,
      results: scored.results,
    };
  }

  /** Per-question summary shown on the results screen: the correct answer,
   *  how the answers were distributed and which player (colour/emoji) chose
   *  each option. Host and phones both read this. */
  function questionSummary(q) {
    if (!q) return null;
    if (askTypeOf(q) === "number") {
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
    if (askTypeOf(q) === "ordering") {
      const orr = orderingResults(q);
      return {
        kind: "ordering",
        scoring: orr.scoring,
        correctOrder: orr.correctOrder,
        correctTexts: orr.correctTexts,
        results: (orr.results || []).map((r) => {
          const p = players.get(String(r.id));
          return { ...r, color: p ? p.color : "", emoji: p ? p.emoji : "" };
        }),
        totalAnswered: (orr.results || []).length,
        playerCount: players.size,
      };
    }
    if (askTypeOf(q) === "date") {
      const dr = dateResults(q);
      return {
        kind: "date",
        target: dr.target,
        precision: dr.precision,
        tolerance: dr.tolerance,
        scoring: dr.scoring,
        winnerIds: dr.winnerIds,
        results: (dr.results || []).map((r) => {
          const p = players.get(String(r.id));
          return { ...r, color: p ? p.color : "", emoji: p ? p.emoji : "" };
        }),
        totalAnswered: (dr.results || []).length,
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
      showUntil,
      round: roundInfo(),
      roundAutoResumeAt,
      waitingForVideo,
      videoDone,
      deadlineAt,
      autoAdvanceAt,
      lockedAt,
      question: q ? publicQuestion(revealed || includeCorrect) : null,
      ...(revealed && q ? {
        correctIds: askTypeOf(q) === "number" || askTypeOf(q) === "ordering" || askTypeOf(q) === "date" ? undefined : q.options.filter((o) => o.correct).map((o) => o.id),
        results: askTypeOf(q) === "number" || askTypeOf(q) === "ordering" || askTypeOf(q) === "date" ? undefined : questionResults(q),
        numberResults: askTypeOf(q) === "number" ? numberResults(q) : undefined,
        orderingResults: askTypeOf(q) === "ordering" ? orderingResults(q) : undefined,
        dateResults: askTypeOf(q) === "date" ? dateResults(q) : undefined,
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
        ...(isTest ? { simulated: !!p.simulated } : {}),
        answered: !!a, pointsGained: a ? a.points : 0, correct: !!(a && a.correct),
        ...(phase === "round" ? { votedRound: roundVotes.has(p.id) } : {}),
        ...(q && askTypeOf(q) === "number" ? { guess: a && typeof a.value === "number" ? a.value : null, distance: a && typeof a.distance === "number" ? a.distance : null } : {}),
        ...(q && askTypeOf(q) === "ordering" ? { order: a && Array.isArray(a.order) ? a.order.slice() : null, matched: a && typeof a.matched === "number" ? a.matched : null } : {}),
        ...(q && askTypeOf(q) === "date" ? { date: a && typeof a.value === "string" ? a.value : null, distance: a && typeof a.distance === "number" ? a.distance : null, distanceLabel: a && a.distanceLabel != null ? a.distanceLabel : null } : {}),
      };
    });
    return { ...baseState(true), host: true, joinPasscode, players: playersOut, testMode: isTest };
  }

  function playerState(playerId) {
    const p = players.get(String(playerId || ""));
    if (!p) return null;
    const q = currentQuestion();
    const answer = q ? p.answers.get(q.id) : null;
    return {
      ...baseState(),
      you: {
        id: p.id, name: p.name, color: p.color, emoji: p.emoji, score: p.score, answered: !!answer,
        ...(phase === "round" ? { votedRound: roundVotes.has(p.id) } : {}),
        ...(q && askTypeOf(q) === "number" && answer && typeof answer.value === "number" ? { guess: answer.value } : {}),
        ...(q && askTypeOf(q) === "ordering" && answer && Array.isArray(answer.order) ? { order: answer.order.slice() } : {}),
        ...(q && askTypeOf(q) === "date" && answer && typeof answer.value === "string" ? { date: answer.value } : {}),
      },
    };
  }

  function dispose() {
    showUntil = null;
    players.clear();
    roundVotes.clear();
    phase = "finished";
    roundAutoResumeAt = null;
    pendingRoundQuestion = null;
    bump();
  }

  if (isTest) { addSimulatedPlayer("Ada"); addSimulatedPlayer("Grace"); }

  return {
    addPlayer, removePlayer, verifyPasscode, hasMediaPath, start, lock, advance, finish, submitAnswer, tick,
    voteRound, simulatedRoundVote,
    addSimulatedPlayer, markSimulated, simulatedAnswer,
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
    get testMode() { return isTest; },
    get deadlineAt() { return deadlineAt; },
    get autoAdvanceAt() { return autoAdvanceAt; },
  };
}
