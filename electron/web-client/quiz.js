(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let csrf = "";
  let state = null;
  let token = "";
  let events = null;
  let clockOffset = 0;
  let selected = new Set();
  let lastQuestionKey = "";
  let lastAnsweredId = "";
  let lastPhase = "";
  let lastQuestionId = "";
  let muted = false;
  let timerHandle = null;
  let connection = "Connecting…";
  let quizTitle = "Baseless quiz";
  const COLORS = ["#4f8cff", "#4fb286", "#e6a23c", "#e05d6f", "#c07be0", "#3fb7c8"];
  const OPTION_COLORS = ["#4f8cff", "#f08b45", "#a66bff", "#2fbf9a"];
  const EMOJIS = [
    "🙂", "😎", "🤓", "😄", "🥳", "😇", "🤠", "🤡",
    "🦊", "🐼", "🐸", "🐯", "🦁", "🐨", "🐵", "🐧",
    "🦄", "🐉", "🐙", "🦋", "🐝", "🦉", "🐢", "🐬",
    "🚀", "🌟", "⚡", "🔥", "🌈", "🍀", "🎯", "🏆",
    "🎉", "🎈", "🎸", "🎮", "🧩", "🧠", "💎", "🎵",
    "🍕", "🍎", "🍩", "☕", "🌮", "🍪", "🍿", "🍫",
    "☀️", "🌙", "⭐", "🌊", "🌵", "🌸", "❄️", "⚽",
    "🚗", "✈️", "🛸", "🔮", "📚", "💡", "🧪", "🎨",
  ];
  let playerColor = COLORS[0];
  let playerEmoji = EMOJIS[0];
  let lastViewKey = "";
  let numberValue = null; // current number-guess draft
  let orderValue = null; // current ordering draft (item id list)
  let dateValue = null; // current date draft (string at the question precision)

  function mediaUrl(path) { return `/api/quiz/media?path=${encodeURIComponent(path)}`; }

  function escapeRichHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderRichText(text) {
    const placeholders = [];
    const put = (html) => {
      const token = `\u0000${placeholders.length}\u0000`;
      placeholders.push(html);
      return token;
    };
    let s = String(text ?? "");
    s = s.replace(/(`+)([\s\S]*?)\1/g, (_, _ticks, code) => put(`<code>${escapeRichHtml(String(code).trim())}</code>`));
    s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)]*\))+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
      const raw = String(url || "").trim();
      if (!/^(https?:|mailto:)/i.test(raw)) return put(escapeRichHtml(label));
      return put(`<a href="${escapeRichHtml(raw)}" target="_blank" rel="noopener noreferrer">${escapeRichHtml(label)}</a>`);
    });
    s = escapeRichHtml(s);
    s = s.replace(/~~([\s\S]+?)~~/g, (_m, inner) => put(`<del>${inner}</del>`));
    s = s.replace(/\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__/g, (_m, a, b, c) => (
      put(a != null ? `<strong><em>${a}</em></strong>` : b != null ? `<strong>${b}</strong>` : `<strong>${c}</strong>`)
    ));
    s = s.replace(/(^|[^*])\*(?!\s)([\s\S]+?)(?<!\s)\*(?!\*)/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
    s = s.replace(/(^|[^_\w])_(?!\s)([\s\S]+?)(?<!\s)_(?![\w])/g, (_m, lead, inner) => `${lead}${put(`<em>${inner}</em>`)}`);
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)] ?? "");
    return s;
  }

  function setRichText(node, text) {
    node.innerHTML = renderRichText(text);
    return node;
  }

  function topScoreOf(rows) {
    return Math.max(0, ...(Array.isArray(rows) ? rows : []).map((r) => Number(r.score) || 0));
  }

  function isLeaderRow(row, rows) {
    const top = topScoreOf(rows);
    if (top > 0) return (Number(row && row.score) || 0) === top;
    return Number(row && row.rank) === 1;
  }

  function formatNames(names) {
    const list = (names || []).map((n) => String(n || "Player"));
    if (list.length <= 1) return list[0] || "";
    if (list.length === 2) return `${list[0]} and ${list[1]}`;
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  }

  function emojiWithCrown(emoji, isLeader) {
    const wrap = document.createElement("span"); wrap.className = "quiz-emoji-wrap";
    const em = document.createElement("span"); em.className = "quiz-emoji-lg"; em.textContent = emoji || "🙂";
    wrap.append(em);
    if (isLeader) {
      const crown = document.createElement("span"); crown.className = "quiz-crown"; crown.textContent = "👑"; crown.setAttribute("aria-hidden", "true");
      wrap.append(crown);
    }
    return wrap;
  }

  // Question-type intro transition: mirrors the host — announces Single answer
  // / Multiple answers / Closest number before the question starts. Rendered
  // while state.introUntil is in the future.
  function introActive(s) {
    return !!(s && s.phase === "question" && s.question && Number.isFinite(Number(s.introUntil)) && Number(s.introUntil) > nowMs());
  }

  /** Memory question: the show content is still on screen (question/answers hidden). */
  function memoryShowActive(s) {
    return !!(s && s.phase === "question" && s.question && s.question.type === "memory" && s.showUntil && Number(s.showUntil) > nowMs());
  }

  function questionAskType(q) {
    if (!q) return "";
    if (q.type === "memory") return ["single", "multiple", "number", "ordering", "date"].includes(q.askType) ? q.askType : "single";
    return q.type;
  }

  /** Phone rendering of a media descriptor (an image block, video audio or chart). */
  function memoryMediaNode(m) {
    const wrap = document.createElement("div"); wrap.className = "quiz-memory-media-item";
    if (!m) return wrap;
    if (m.type === "image" && m.path) {
      const img = document.createElement("img"); img.className = "quiz-memory-image"; img.src = mediaUrl(m.path); img.alt = m.alt || "Memory picture";
      wrap.append(img);
    } else if (m.type === "video" && m.path) {
      const v = document.createElement("video"); v.className = "quiz-memory-video"; v.src = mediaUrl(m.path); v.controls = true; v.playsInline = true;
      wrap.append(v);
    } else if (m.type === "audio" && m.path) {
      const a = document.createElement("audio"); a.className = "quiz-memory-audio"; a.src = mediaUrl(m.path); a.controls = true;
      wrap.append(a);
    } else if (m.type === "chart" && m.svg) {
      const holder = document.createElement("div"); holder.className = "quiz-memory-chart"; holder.innerHTML = m.svg;
      wrap.append(holder);
    } else if (m.type === "image" && m.url) {
      const img = document.createElement("img"); img.className = "quiz-memory-image"; img.src = m.url; img.alt = "";
      wrap.append(img);
    }
    return wrap;
  }
  function introMeta(q) {
    const ask = questionAskType(q);
    const kind = !q ? "" : ask === "number" ? "number" : ask === "ordering" ? "ordering" : ask === "date" ? "date" : ask === "multiple" ? "multiple" : "single";
    if (kind === "number") return { kind, icon: "🎯", title: "Closest number", hint: "How close can you get? The closest guess wins!" };
    if (kind === "ordering") return { kind, icon: "🔢", title: "Put in order", hint: "Arrange the items in the right order." };
    if (kind === "date") return { kind, icon: "📅", title: "Pick a date", hint: "Drag the timeline — how close can you get?" };
    if (kind === "multiple") return { kind, icon: "✅", title: "Multiple answers", hint: "Select every correct answer — more than one may apply." };
    return { kind: "single", icon: "☝️", title: "Single answer", hint: "Choose exactly one answer." };
  }
  let introShownFor = "";
  let introTimers = [];
  function clearIntro() {
    for (const t of introTimers) { clearTimeout(t); clearInterval(t); }
    introTimers = [];
    const layer = $("quiz-intro");
    if (layer) { layer.hidden = true; layer.replaceChildren(); layer.className = "quiz-intro"; }
    introShownFor = "";
  }
  function paintIntro(s) {
    const layer = $("quiz-intro");
    if (!layer) return;
    if (!introActive(s)) { clearIntro(); return; }
    const q = s.question;
    const key = `${s.questionIndex}:${q.id}`;
    if (key === introShownFor) return;
    clearIntro();
    introShownFor = key;
    const meta = introMeta(q);
    const remain = Math.max(0, Number(s.introUntil) - nowMs());
    const leaveMs = Math.min(420, Math.max(120, Math.round(remain * 0.35)));
    const outAt = Math.max(0, remain - leaveMs);
    const card = document.createElement("div");
    card.className = `quiz-intro-card quiz-intro-${meta.kind}`;
    card.setAttribute("role", "status");
    const kicker = document.createElement("div"); kicker.className = "quiz-intro-kicker"; kicker.textContent = `Question ${s.questionIndex + 1} of ${s.totalQuestions}`;
    const icon = document.createElement("div"); icon.className = "quiz-intro-icon"; icon.setAttribute("aria-hidden", "true"); icon.textContent = meta.icon;
    const title = document.createElement("div"); title.className = "quiz-intro-title"; title.textContent = meta.title;
    const hint = document.createElement("div"); hint.className = "quiz-intro-hint"; hint.textContent = meta.hint;
    card.append(kicker, icon, title, hint);
    layer.replaceChildren(card);
    layer.hidden = false;
    layer.style.setProperty("--quiz-intro-leave-ms", `${leaveMs}ms`);
    layer.classList.remove("quiz-intro-visible", "quiz-intro-leaving");
    void layer.offsetWidth;
    layer.classList.add("quiz-intro-visible");
    introTimers.push(setTimeout(() => {
      layer.classList.add("quiz-intro-leaving");
      introTimers.push(setTimeout(() => {
        layer.hidden = true; layer.className = "quiz-intro"; layer.replaceChildren(); introShownFor = "";
        if (state && state.phase === "question") { lastViewKey = ""; render(); }
      }, leaveMs));
    }, outAt));
  }

  // Finished screen podium: introduce the top 3 one by one (3rd, 2nd,
  // winner), then show the rest of the players with their points.
  function podiumPartsPhone(standings) {
    const list = Array.isArray(standings) ? standings : [];
    const steps = [
      list[2] ? { row: list[2], medal: "🥉", label: "3rd place" } : null,
      list[1] ? { row: list[1], medal: "🥈", label: "2nd place" } : null,
      list[0] ? { row: list[0], medal: "🏆", label: "Winner" } : null,
    ].filter(Boolean);
    return { steps, rest: list.slice(3) };
  }
  function renderPodiumPhone(standings, hostFrag) {
    const card = document.createElement("div"); card.className = "quiz-card-inner quiz-pop quiz-scoreboard-screen quiz-podium";
    const kicker = document.createElement("div"); kicker.className = "quiz-kicker"; kicker.textContent = "Finished";
    card.append(kicker);
    if (!standings.length) {
      const heading = document.createElement("h2"); heading.className = "quiz-prompt"; heading.textContent = "Final standings";
      const empty = document.createElement("p"); empty.className = "quiz-muted"; empty.textContent = "No players joined this room.";
      card.append(heading, empty);
      return card;
    }
    const top = topScoreOf(standings);
    const leaders = standings.filter((row) => isLeaderRow(row, standings));
    const names = formatNames(leaders.map((row) => row.name));
    const heading = document.createElement("h2"); heading.className = "quiz-prompt quiz-congrats";
    heading.textContent = `🎉 ${leaders.length > 1 ? `It's a tie — congratulations, ${names}!` : `Congratulations, ${names}!`}`;
    const youWon = leaders.some((row) => state.you && row.id === state.you.id);
    const line = document.createElement("p"); line.className = "quiz-muted quiz-winner-line";
    line.textContent = top > 0
      ? (leaders.length > 1 ? `They tied with ${top} point${top === 1 ? "" : "s"}.` : `${youWon ? "You won" : `${names} won`} with ${top} point${top === 1 ? "" : "s"}.`)
      : "No points scored — thanks for playing!";
    card.append(heading, line);
    const { steps, rest } = podiumPartsPhone(standings);
    const intro = document.createElement("div"); intro.className = "quiz-podium-intro";
    const stepEls = steps.map((step, i) => {
      const row = step.row;
      const isWinner = i === steps.length - 1;
      const el = document.createElement("div");
      el.className = `quiz-podium-step quiz-podium-place-${i + 1}${isWinner ? " quiz-podium-winner" : ""}`;
      el.dataset.playerId = row.id;
      el.innerHTML = `<div class="quiz-podium-medal" aria-hidden="true">${isWinner && row.emoji ? escapeRichHtml(row.emoji) : step.medal}</div>` +
        `<div class="quiz-podium-place">${escapeRichHtml(step.label)}</div>` +
        `<div class="quiz-podium-name">${escapeRichHtml(row.name || "Player")}</div>` +
        `<div class="quiz-podium-points">${Number(row.score) || 0} pt${Number(row.score) === 1 ? "" : "s"}</div>`;
      return el;
    });
    const restList = document.createElement("div"); restList.className = "quiz-podium-rest quiz-podium-hidden";
    const title = document.createElement("div"); title.className = "quiz-podium-rest-title"; title.textContent = rest.length ? "Everyone else" : "Final standings";
    restList.append(title);
    restList.append(renderLeaderboard(rest.length ? rest : standings));
    intro.append(...stepEls);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      stepEls.forEach((n) => n.classList.add("quiz-podium-shown"));
      restList.classList.remove("quiz-podium-hidden");
      restList.classList.add("quiz-podium-shown");
    } else {
      const stepMs = 1600;
      stepEls.forEach((n, i) => setTimeout(() => n.classList.add("quiz-podium-shown"), i * stepMs + 250));
      setTimeout(() => { restList.classList.remove("quiz-podium-hidden"); restList.classList.add("quiz-podium-shown"); }, stepEls.length * stepMs + 350);
      if (hostFrag) appendConfetti(hostFrag);
    }
    card.append(intro, restList);
    return card;
  }

  function appendConfetti(host) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#4f8cff", "#7fb8a0", "#f0c36d", "#ff8a8a", "#c07be0", "#3fb7c8"];
    const wrap = document.createElement("div"); wrap.className = "quiz-confetti"; wrap.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 64; i++) {
      const piece = document.createElement("span");
      piece.className = `quiz-confetti-piece${i % 3 === 0 ? " round" : ""}`;
      piece.style.left = `${(i * 37 + 11) % 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty("--drift", `${((i * 29) % 140) - 70}px`);
      piece.style.setProperty("--spin", `${((i * 47) % 900) - 450}deg`);
      piece.style.setProperty("--dur", `${2.6 + ((i * 7) % 17) / 10}s`);
      piece.style.setProperty("--delay", `${((i * 13) % 24) / 10}s`);
      wrap.append(piece);
    }
    host.append(wrap);
  }

  function renderProfile(pickerEl, values, selected, onPick, makeNode) {
    pickerEl.replaceChildren();
    for (const value of values) {
      const btn = makeNode(value);
      btn.type = "button";
      btn.className = pickerEl.id === "quiz-color" ? "quiz-swatch" : "quiz-emoji-btn";
      if (value === selected) btn.classList.add("selected");
      btn.setAttribute("aria-label", value);
      btn.addEventListener("click", () => { onPick(value); renderProfile(pickerEl, values, value, onPick, makeNode); });
      pickerEl.append(btn);
    }
  }

  const api = async (path, opts = {}) => {
    const headers = { "content-type": "application/json", ...(opts.headers || {}) };
    if (csrf && opts.method === "POST") headers["x-csrf-token"] = csrf;
    const r = await fetch(path, { ...opts, headers, credentials: "same-origin", body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await r.json().catch(() => ({ ok: false, error: "invalid response" }));
    data.status = r.status;
    if (typeof data.serverNow === "number") clockOffset = data.serverNow - Date.now();
    return data;
  };

  function setBanner(text, cls = "") {
    const el = $("quiz-banner");
    if (!text) { el.hidden = true; return; }
    el.hidden = false; el.className = `quiz-banner ${cls}`; el.textContent = text;
  }
  function setStatus(text, cls = "") { $("quiz-status").textContent = text; $("quiz-status").className = `quiz-status ${cls}`; }
  function setConnection(text) { connection = text; if (state) setStatus(text, text === "Connected" ? "ok" : ""); }

  function applyBackground(source = state) {
    const baseBg = source && source.settings && typeof source.settings.backgroundImage === "string" ? source.settings.backgroundImage.trim() : "";
    const perQuestion = source && source.phase === "round" && source.round && typeof source.round.backgroundImage === "string"
      ? source.round.backgroundImage.trim()
      : (source && source.phase !== "lobby" && source.phase !== "finished" && source.question && typeof source.question.backgroundImage === "string"
        ? source.question.backgroundImage.trim()
        : "");
    const bg = perQuestion || baseBg;
    const srcObj = source && source.phase === "round" ? source.round : (source && source.question);
    const dimVal = srcObj && typeof srcObj.backgroundDim === "number" ? Math.max(0, Math.min(100, srcObj.backgroundDim)) : null;
    if (bg) {
      document.documentElement.classList.add("quiz-has-background");
      document.body.classList.add("quiz-has-background");
      document.body.style.setProperty("--quiz-bg-image", `url("${mediaUrl(bg).replace(/"/g, "%22")}")`);
      document.documentElement.style.setProperty("--quiz-bg-dim", dimVal != null ? String(dimVal / 100) : "0.78");
    } else {
      document.documentElement.classList.remove("quiz-has-background");
      document.body.classList.remove("quiz-has-background");
      document.body.style.removeProperty("--quiz-bg-image");
      document.documentElement.style.removeProperty("--quiz-bg-dim");
    }
  }

  function updateAutoProgress() {
    const bar = $("quiz-auto-progress");
    const fill = bar && bar.querySelector(".quiz-auto-progress-fill");
    if (!bar || !fill) return;
    const show = !!(state && state.phase === "results" && state.autoAdvanceAt);
    bar.hidden = !show;
    if (!show) return;
    const total = Math.max(1, Number(state.settings && state.settings.autoAdvanceSeconds) || 5) * 1000;
    const remaining = Math.max(0, state.autoAdvanceAt - nowMs());
    fill.style.width = `${Math.max(0, Math.min(100, (remaining / total) * 100))}%`;
  }

  function playSound(name) {
    if (!state || !state.settings || state.settings.sounds === false || muted) return;
    try { const a = new Audio(`/sounds/${name}.wav`); a.volume = 0.7; a.play().catch(() => {}); } catch { /* ignore */ }
  }

  function nowMs() { return Date.now() + clockOffset; }
  function remainingMs() { return state && state.deadlineAt ? Math.max(0, state.deadlineAt - nowMs()) : null; }

  function markFor(i) { return "ABCDEFGH"[i] || String(i + 1); }

  function timersForPop(btn) {
    setTimeout(() => { try { btn.classList.remove("quiz-option-pop"); } catch { /* ignore */ } }, 320);
  }

  function playerViewKey(s) {
    if (!s) return "";
    const q = s.question;
    return JSON.stringify({
      phase: s.phase,
      q: q ? q.id : "",
      answered: s.you ? s.you.answered : false,
      score: (s.phase === "results" || s.phase === "finished") && s.you ? s.you.score : 0,
      correctIds: s.correctIds || null,
      results: s.results || null,
      questionSummary: s.questionSummary || null,
      numberResults: s.numberResults || null,
      orderingResults: s.orderingResults || null,
      dateResults: s.dateResults || null,
      qtype: q ? q.type : "",
      askType: questionAskType(q),
      show: s.phase === "question" ? (memoryShowActive(s) ? 1 : 0) : 0,
      leaderboard: s.leaderboard || null,
      playerCount: s.phase === "lobby" ? s.playerCount : 0,
      deadlineAt: s.phase === "question" ? s.deadlineAt : null,
      optionsReady: s.phase === "question" ? s.optionsReady !== false : true,
      intro: introActive(s) ? 1 : 0,
      waitingForVideo: s.phase === "question" ? !!s.waitingForVideo : false,
      optionsAvailableAt: s.phase === "question" ? s.optionsAvailableAt : null,
      options: q ? (q.options || []).map((o) => o.id) : null,
      round: s.phase === "round" ? s.round || null : null,
      roundAuto: s.phase === "round" ? s.roundAutoResumeAt || null : null,
      roundVoted: s.phase === "round" && s.you ? !!s.you.votedRound : false,
    });
  }

  function syncSelectionUi() {
    if (!state || !state.question) return;
    for (const btn of document.querySelectorAll(".quiz-option[data-option-id]")) {
      btn.classList.toggle("selected", selected.has(btn.dataset.optionId));
    }
    const submit = document.querySelector(".quiz-submit");
    const askNow = questionAskType(state.question);
    const isNumberQ = askNow === "number";
    const isOrderingQ = askNow === "ordering";
    const isDateQ = askNow === "date";
    const ready = isNumberQ ? true
      : isOrderingQ ? Array.isArray(orderValue) && orderValue.length === (state.question.items || []).length
      : isDateQ ? !!(dateValue && String(dateValue).trim())
      : selected.size > 0;
    if (submit) submit.disabled = !ready || remainingMs() === 0;
  }

  function markAnsweredUi() {
    for (const btn of document.querySelectorAll(".quiz-option[data-option-id]")) btn.disabled = true;
    for (const btn of document.querySelectorAll(".quiz-number-step, .quiz-number-input, .quiz-number-slider, .quiz-ordering-item, .quiz-date-step, .quiz-date-wheel-step")) btn.disabled = true;
    for (const wheel of document.querySelectorAll(".quiz-date-wheel")) wheel.classList.add("quiz-date-wheel-locked");
    document.querySelector(".quiz-submit")?.remove();
    const stage = $("quiz-stage");
    if (stage && !stage.querySelector(".quiz-answered-note")) {
      const sent = document.createElement("p");
      sent.className = "quiz-muted quiz-pop quiz-answered-note";
      sent.textContent = "Answer sent — waiting for the other players…";
      stage.append(sent);
    }
  }

  function updateDelayCountdown() {
    if (!state || state.phase !== "question" || state.optionsReady !== false) return;
    const el = $("quiz-delay-text");
    if (!el) return;
    if (state.optionsAvailableAt) {
      const left = Math.max(0, Math.ceil((state.optionsAvailableAt - nowMs()) / 1000));
      el.textContent = state.waitingForVideo
        ? (left > 0 ? `Options appear after the video (in ${left}s)…` : "Options appear after the video…")
        : (left > 0 ? `Options appear in ${left}s…` : "Options are opening…");
    } else if (state.waitingForVideo) {
      el.textContent = "Answer options unlock when the video ends…";
    }
  }

  function renderTimer(host) {
    if (state && memoryShowActive(state)) {
      const leftMs = Math.max(0, Number(state.showUntil) - nowMs());
      const total = Math.max(1, Number(state.question && state.question.showTime) || 1) * 1000;
      const text = host.querySelector(".quiz-memory-timer-text");
      const fill = host.querySelector(".quiz-memory-timer-fill");
      if (text) text.textContent = `${Math.ceil(leftMs / 1000)}s`;
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, (leftMs / total) * 100))}%`;
      return;
    }
    if (state && state.phase === "round" && state.round && state.round.autoResumeAt) {
      const leftMs = Math.max(0, state.round.autoResumeAt - nowMs());
      const total = Math.max(1, Number(state.round.timeLimit) || 1) * 1000;
      const text = host.querySelector(".quiz-round-timer-text");
      const fill = host.querySelector(".quiz-round-timer-fill");
      if (text) text.textContent = `${Math.ceil(leftMs / 1000)}s`;
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, (leftMs / total) * 100))}%`;
      return;
    }
    if (!state || !state.deadlineAt || state.phase !== "question") return;
    const remain = remainingMs();
    const total = Math.max(1, Number(state.question && state.question.timeLimit) || 1) * 1000;
    const pct = Math.max(0, Math.min(100, (remain / total) * 100));
    const fill = host.querySelector(".quiz-timer-fill");
    const text = host.querySelector(".quiz-timer-text");
    if (fill) { fill.style.width = `${pct}%`; fill.classList.toggle("urgent", remain <= 5000); }
    if (text) text.textContent = `${Math.ceil(remain / 1000)}s`;
  }

  function renderLeaderboard(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const ul = document.createElement("ol");
    ul.className = "quiz-leaderboard";
    for (const row of list) {
      const li = document.createElement("li");
      const leader = isLeaderRow(row, list);
      if (leader) li.classList.add("leader");
      if (state.you && row.id === state.you.id) li.classList.add("you");
      const name = document.createElement("span"); name.className = "quiz-leader-name";
      const dot = document.createElement("span"); dot.className = "quiz-dot"; dot.style.background = row.color || "#4f8cff";
      name.append(dot, emojiWithCrown(row.emoji, leader), document.createTextNode(` ${row.rank}. ${row.name}${state.you && row.id === state.you.id ? " (you)" : ""}`));
      const score = document.createElement("strong"); score.textContent = `${row.score} pts`;
      li.append(name, score); ul.append(li);
    }
    return ul;
  }

  // Date helpers mirror renderer/quiz-model.js (the phone client is a plain
  // script bundled as-is; date parsing/formatting stay pure and local).
  const DATE_MIN_YEAR = 1, DATE_MAX_YEAR = 2100, DAY_MS = 24 * 60 * 60 * 1000;
  function parseDateInput(value) {
    let year = null, month = 1, day = 1;
    if (typeof value === "number" && Number.isFinite(value)) year = Math.trunc(value);
    else if (typeof value === "string") {
      const s = value.trim();
      let m = /^(-?\d{1,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(s);
      if (m) { year = Number(m[1]); month = m[2] ? Number(m[2]) : 1; day = m[3] ? Number(m[3]) : 1; if (month < 1 || month > 12 || day < 1 || day > 31) return null; }
      else { m = /^(\d{3,4})s$/i.exec(s); if (!m) return null; year = Number(m[1]) - (Number(m[1]) % 10); }
    }
    if (year == null || !Number.isFinite(year) || year < DATE_MIN_YEAR || year > DATE_MAX_YEAR) return null;
    return { year, month, day };
  }
  function formatDateText(year, precision) {
    const y = Math.trunc(Number(year));
    if (precision === "century") return `${Math.floor(y / 100) * 100}s`;
    if (precision === "decade") return `${Math.floor(y / 10) * 10}s`;
    return String(y);
  }
  function dateValueFromText(text, precision) {
    const p = parseDateInput(text);
    if (!p) return null;
    if (precision === "century") return Math.floor(p.year / 100) * 100;
    if (precision === "decade") return Math.floor(p.year / 10) * 10;
    return p.year;
  }
  function dateInputHint(precision) {
    if (precision === "century") return "e.g. 1900s";
    if (precision === "decade") return "e.g. 1980s";
    if (precision === "month") return "e.g. 1969-07";
    if (precision === "day") return "e.g. 1969-07-20";
    return "e.g. 1989";
  }

  function formatGuessNumber(value, opts = {}) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    const thousands = opts.thousands !== false;
    const decimals = opts.decimals !== undefined && opts.decimals !== null && Number.isFinite(Number(opts.decimals)) ? Math.max(0, Math.min(6, Math.round(Number(opts.decimals)))) : null;
    let text;
    if (decimals !== null) {
      text = n.toFixed(decimals);
      if (thousands) {
        const [whole, frac] = text.split(".");
        const neg = whole.startsWith("-");
        const body = (neg ? whole.slice(1) : whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        text = (neg ? "-" : "") + body + (frac !== undefined ? "." + frac : "");
      }
    } else {
      const rounded = Math.round(n * 1000) / 1000;
      text = thousands ? rounded.toLocaleString("en-US") : String(rounded);
    }
    const unit = String(opts.unit || "").trim();
    return unit ? `${text} ${unit}` : text;
  }

  // Question summary on the phone results screen: correct answer + how the
  // answers were distributed (counts + who picked what).
  function renderQuestionSummaryPhone(sum) {
    const opts = Array.isArray(sum && sum.options) ? sum.options : [];
    const wrap = document.createElement("div"); wrap.className = "quiz-question-summary quiz-pop";
    const head = document.createElement("div"); head.className = "quiz-summary-head";
    head.textContent = `Answer summary · ${Number(sum.totalAnswered) || 0} of ${Number(sum.playerCount) || 0} answered`;
    const correct = document.createElement("div"); correct.className = "quiz-summary-correct";
    correct.innerHTML = `<span class="quiz-summary-correct-label">Correct answer</span><span class="quiz-summary-correct-text">${escapeRichHtml(opts.filter((o) => o.correct).map((o) => o.text).join(" · ") || "—")}</span>`;
    wrap.append(head, correct);
    const maxCount = Math.max(1, ...opts.map((o) => Number(o.count) || 0));
    const list = document.createElement("div"); list.className = "quiz-summary-options";
    for (const o of opts) {
      const row = document.createElement("div");
      row.className = `quiz-summary-option${o.correct ? " correct" : ""}`;
      row.setAttribute("data-correct", o.correct ? "true" : "false");
      const top = document.createElement("div"); top.className = "quiz-summary-row";
      const mark = document.createElement("span"); mark.className = "quiz-summary-mark"; mark.textContent = o.correct ? "✓" : "•";
      const text = document.createElement("span"); text.className = "quiz-summary-text"; setRichText(text, o.text);
      const n = document.createElement("span"); n.className = "quiz-summary-n"; n.textContent = String(o.count || 0);
      top.append(mark, text, n);
      const bar = document.createElement("div"); bar.className = "quiz-summary-bar";
      const fill = document.createElement("div"); fill.className = "quiz-summary-bar-fill";
      fill.style.width = `${Math.round(((Number(o.count) || 0) / maxCount) * 100)}%`;
      bar.append(fill);
      row.append(top, bar);
      if ((o.players || []).length) {
        const pickers = document.createElement("div"); pickers.className = "quiz-summary-pickers";
        for (const p of o.players) {
          const chip = document.createElement("span"); chip.className = "quiz-summary-picker";
          chip.innerHTML = `<span class="quiz-dot" style="background:${escapeRichHtml(p.color || "#4f8cff")}"></span><span class="quiz-summary-picker-emoji">${escapeRichHtml(p.emoji || "🙂")}</span><span class="quiz-summary-picker-name">${escapeRichHtml(p.name || "")}</span>`;
          pickers.append(chip);
        }
        row.append(pickers);
      }
      list.append(row);
    }
    wrap.append(list);
    return wrap;
  }

  function renderNumberResultsPhone(nr) {
    const wrap = document.createElement("div"); wrap.className = "quiz-number-results quiz-pop";
    const unit = String(nr.unit || "");
    const fmt = (v) => formatGuessNumber(v, { thousands: nr.thousands !== false, decimals: nr.decimals ?? null, unit });
    const target = document.createElement("div"); target.className = "quiz-number-target";
    target.innerHTML = `<span class="quiz-number-target-label">🎯 The answer was</span><strong>${escapeRichHtml(fmt(nr.target))}</strong>`;
    wrap.append(target);
    const rows = Array.isArray(nr.results) ? nr.results.slice().sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : [];
    const list = document.createElement("div"); list.className = "quiz-number-guesses";
    for (const r of rows) {
      const you = state.you && r.id === state.you.id;
      const row = document.createElement("div");
      row.className = `quiz-number-guess${r.winner ? " winner" : ""}${you ? " you" : ""}`;
      const who = document.createElement("span"); who.className = "quiz-number-guess-who";
      who.textContent = `${r.winner ? "🏆 " : ""}${r.name}${you ? " (you)" : ""}`;
      const val = document.createElement("strong"); val.textContent = Number.isFinite(Number(r.value)) ? fmt(r.value) : "—";
      const dist = document.createElement("span"); dist.className = "quiz-number-guess-dist";
      dist.textContent = r.distance == null ? "" : r.distance === 0 ? "Bullseye! 🎯" : `off by ${fmt(r.distance)}${r.points != null ? ` · +${Number(r.points).toLocaleString("en-US")} pts` : ""}`;
      row.append(who, val, dist);
      list.append(row);
    }
    wrap.append(list);
    return wrap;
  }

  function renderOrderingResultsPhone(orr) {
    const wrap = document.createElement("div"); wrap.className = "quiz-ordering-results quiz-pop";
    const title = document.createElement("div"); title.className = "quiz-ordering-results-title"; title.textContent = "🔢 Correct order";
    const correct = document.createElement("ol"); correct.className = "quiz-ordering-correct";
    for (const t of orr.correctTexts || []) { const li = document.createElement("li"); li.textContent = t; correct.append(li); }
    wrap.append(title, correct);
    for (const r of orr.results || []) {
      const you = state.you && r.id === state.you.id;
      const row = document.createElement("div"); row.className = `quiz-ordering-result${r.correct ? " winner" : ""}${you ? " you" : ""}`;
      const who = document.createElement("div"); who.className = "quiz-ordering-result-who";
      who.textContent = `${r.correct ? "🏆 " : ""}${r.name}${you ? " (you)" : ""} — ${r.correct ? "perfect order" : `${r.matched || 0} of ${(orr.correctTexts || []).length} in place`} · +${Number(r.points) || 0} pts`;
      const list = document.createElement("ol"); list.className = "quiz-ordering-result-list";
      (r.texts || []).forEach((t, i) => {
        const li = document.createElement("li"); li.textContent = t;
        li.className = Array.isArray(r.hits) && r.hits[i] ? "right" : "wrong";
        list.append(li);
      });
      row.append(who, list); wrap.append(row);
    }
    return wrap;
  }

  function renderDateResultsPhone(dr) {
    const wrap = document.createElement("div"); wrap.className = "quiz-date-results quiz-pop";
    const target = document.createElement("div"); target.className = "quiz-number-target";
    target.innerHTML = `<span class="quiz-number-target-label">📅 The date was</span><strong>${escapeRichHtml(dr.target || "—")}</strong><span class="quiz-date-target-summary">${escapeRichHtml(pickerSummary({ precision: dr.precision || "year" }, dr.target || ""))}</span>`;
    wrap.append(target);
    const rows = Array.isArray(dr.results) ? dr.results.slice().sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : [];
    const list = document.createElement("div"); list.className = "quiz-number-guesses";
    for (const r of rows) {
      const you = state.you && r.id === state.you.id;
      const isWinner = (dr.winnerIds || []).includes(r.id) || (dr.scoring !== "closest" && r.winner);
      const row = document.createElement("div");
      row.className = `quiz-number-guess${isWinner ? " winner" : ""}${you ? " you" : ""}`;
      const who = document.createElement("span"); who.className = "quiz-number-guess-who";
      who.textContent = `${isWinner ? "🏆 " : ""}${r.name}${you ? " (you)" : ""}`;
      const val = document.createElement("strong"); val.textContent = r.value || "—";
      const dist = document.createElement("span"); dist.className = "quiz-number-guess-dist";
      dist.textContent = r.distance === 0 ? "Exact! 🎯" : r.distanceLabel ? `${r.distanceLabel} off${r.points != null ? ` · +${Number(r.points)} pts` : ""}` : "";
      row.append(who, val, dist);
      list.append(row);
    }
    wrap.append(list);
    return wrap;
  }

  function renderOrderingQuestion(card, q, answered) {
    const items = Array.isArray(q.items) ? q.items : [];
    const key = q.id;
    if (!Array.isArray(orderValue) || orderValue.length !== items.length || orderValue.some((id) => !items.some((it) => it.id === id))) {
      orderValue = items.map((it) => it.id);
    }
    if (state.you && Array.isArray(state.you.order) && state.you.order.length === items.length) orderValue = state.you.order.slice();
    const hint = document.createElement("div"); hint.className = "quiz-ordering-hint";
    hint.textContent = "Reorder the items into the correct order";
    const list = document.createElement("div"); list.className = "quiz-ordering";
    let draggingId = null;
    // Touch drag: the handle (or a long press on the row) picks up the item and
    // dragging moves it live; the list re-open..order on release.
    let touchDrag = null;
    let touchHoldTimer = null;
    const moveItemTo = (from, targetId) => {
      if (!from || !targetId || from === targetId) return false;
      const rest = orderValue.filter((x) => x !== from);
      if (!rest.includes(targetId)) return false;
      rest.splice(rest.indexOf(targetId), 0, from);
      orderValue = rest;
      return true;
    };
    const paint = () => {
      list.replaceChildren();
      orderValue.forEach((id, pos) => {
        const it = items.find((x) => x.id === id) || { text: "" };
        const row = document.createElement("div"); row.className = "quiz-ordering-row"; row.dataset.itemId = id; row.draggable = !answered;
        const handle = document.createElement("span"); handle.className = "quiz-ordering-handle"; handle.setAttribute("aria-hidden", "true"); handle.textContent = "☰";
        const posEl = document.createElement("span"); posEl.className = "quiz-ordering-pos"; posEl.textContent = String(pos + 1);
        const text = document.createElement("span"); text.className = "quiz-ordering-text"; text.textContent = it.text;
        row.addEventListener("dragstart", (ev) => { draggingId = id; row.classList.add("dragging"); ev.dataTransfer?.setData("text/plain", id); if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move"; });
        row.addEventListener("dragend", () => { draggingId = null; row.classList.remove("dragging"); });
        row.addEventListener("dragover", (ev) => { ev.preventDefault(); if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move"; row.classList.add("drop-target"); });
        row.addEventListener("dragleave", () => row.classList.remove("drop-target"));
        row.addEventListener("drop", (ev) => {
          ev.preventDefault();
          row.classList.remove("drop-target");
          const from = draggingId || ev.dataTransfer?.getData("text/plain");
          draggingId = null;
          if (answered) return;
          if (moveItemTo(from, id)) { paint(); syncSelectionUi(); }
        });
        // Touch: drag from the handle (or press-and-hold the row) to reorder.
        const startTouch = (ev) => {
          if (answered || remainingMs() === 0) return;
          const t = ev.touches && ev.touches[0];
          if (!t) return;
          touchDrag = { id, startY: t.clientY, startX: t.clientX, moved: false };
        };
        handle.addEventListener("touchstart", startTouch, { passive: true });
        row.addEventListener("touchstart", (ev) => {
          if (ev.target === handle) return;
          clearTimeout(touchHoldTimer);
          const t0 = ev.touches && ev.touches[0];
          if (!t0) return;
          const x0 = t0.clientX, y0 = t0.clientY;
          touchHoldTimer = setTimeout(() => { if (touchDrag || answered) return; touchDrag = { id, startY: y0, startX: x0, moved: true }; row.classList.add("dragging"); }, 220);
          const cancel = () => { clearTimeout(touchHoldTimer); row.removeEventListener("touchend", cancel); row.removeEventListener("touchmove", cancel); };
          row.addEventListener("touchend", cancel);
          row.addEventListener("touchmove", (ev2) => { const t = ev2.touches && ev2.touches[0]; if (t && !touchDrag && Math.hypot(t.clientX - x0, t.clientY - y0) > 8) cancel(); }, { passive: true });
        }, { passive: true });
        if (answered) row.setAttribute("draggable", "false");
        row.append(handle, posEl, text);
        list.append(row);
      });
    };
    list.addEventListener("touchmove", (ev) => {
      if (!touchDrag || !ev.touches || !ev.touches[0]) return;
      const t = ev.touches[0];
      if (!touchDrag.moved && Math.abs(t.clientY - touchDrag.startY) < 8 && Math.abs(t.clientX - touchDrag.startX) < 8) return;
      touchDrag.moved = true;
      ev.preventDefault();
      const over = document.elementFromPoint(t.clientX, t.clientY)?.closest?.(".quiz-ordering-row");
      const targetId = over && over.dataset.itemId;
      if (targetId && targetId !== touchDrag.id) {
        if (moveItemTo(touchDrag.id, targetId)) { paint(); syncSelectionUi(); }
      }
    }, { passive: false });
    list.addEventListener("touchend", () => { touchDrag = null; });
    list.addEventListener("touchcancel", () => { touchDrag = null; });
    paint();
    card.append(hint, list);
    if (answered) {
      const sent = document.createElement("p"); sent.className = "quiz-muted quiz-pop"; sent.textContent = "Order sent — waiting for the other players…";
      card.append(sent);
    } else {
      const submit = document.createElement("button");
      submit.type = "button"; submit.className = "quiz-submit"; submit.textContent = "Submit order";
      submit.disabled = remainingMs() === 0;
      submit.addEventListener("click", () => void submitAnswer(key));
      card.append(submit);
    }
  }

  // Calendar picker helpers for the phone date question. They mirror the pure
  // `datePickerState` / `datePickerStep` in renderer/quiz-model.js (the phone
  // client is a plain script bundled as-is).
  function pickerDaysInMonth(year, month) {
    if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
    return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }
  function pickerRange(q) {
    const precision = q.precision || "year";
    const tl = q.timeline || (() => {
      const ans = parseDateInput(q.answer) || { year: 2000 };
      const span = { century: 200, decade: 60, year: 20, month: 10, day: 4 }[precision] || 20;
      return { min: Math.max(1, ans.year - span), max: Math.min(2100, ans.year + span) };
    })();
    let min = tl.min, max = tl.max;
    // Mirrors `datePickerYearRange`: bounds align down to the precision grid,
    // so a 1960–1969 range offers 1960s as its last decade (not 1970s).
    if (precision === "century") { min = Math.floor(min / 100) * 100; max = Math.floor(max / 100) * 100; }
    else if (precision === "decade") { min = Math.floor(min / 10) * 10; max = Math.floor(max / 10) * 10; }
    if (max < min) max = min;
    return { min, max, tl, precision };
  }
  function pickerNormalize(q, value) {
    const { min, max, precision } = pickerRange(q);
    const p = parseDateInput(value) || { year: Math.round((min + max) / 2), month: 1, day: 1 };
    let year = precision === "century" ? Math.floor(p.year / 100) * 100 : precision === "decade" ? Math.floor(p.year / 10) * 10 : p.year;
    if (year > max) year = precision === "century" ? Math.floor(max / 100) * 100 : precision === "decade" ? Math.floor(max / 10) * 10 : max;
    year = Math.max(min, Math.min(max, year));
    if (precision === "century" || precision === "decade" || precision === "year") return formatDateText(year, precision);
    if (precision === "month") return `${year}-${String(Math.max(1, Math.min(12, p.month))).padStart(2, "0")}`;
    const month = Math.max(1, Math.min(12, p.month));
    const day = Math.max(1, Math.min(pickerDaysInMonth(year, month), p.day));
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  function pickerStep(q, value, dir) {
    const { min, max, tl, precision } = pickerRange(q);
    const p = parseDateInput(value) || { year: Math.round((min + max) / 2), month: 1, day: 1 };
    if (precision === "day") {
      const d = new Date(0);
      d.setUTCFullYear(p.year, p.month - 1, p.day);
      d.setUTCHours(12, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() + dir);
      const ymd = `${String(d.getUTCFullYear()).padStart(4, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      const lo = `${String(tl.min).padStart(4, "0")}-01-01`, hi = `${String(tl.max).padStart(4, "0")}-12-31`;
      if (ymd < lo) return lo;
      if (ymd > hi) return hi;
      return ymd;
    }
    if (precision === "month") {
      let year = p.year, month = p.month + dir;
      if (month < 1) { month = 12; year -= 1; }
      if (month > 12) { month = 1; year += 1; }
      return pickerNormalize(q, `${year}-${String(month).padStart(2, "0")}`);
    }
    const step = precision === "century" ? 100 : precision === "decade" ? 10 : 1;
    const start = precision === "century" ? Math.floor(p.year / 100) * 100 : precision === "decade" ? Math.floor(p.year / 10) * 10 : p.year;
    return pickerNormalize(q, start + dir * step);
  }
  function pickerSummary(q, value) {
    const { precision } = pickerRange(q);
    const p = parseDateInput(value);
    if (!p) return "";
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if (precision === "century") return `${Math.floor(p.year / 100) * 100}s`;
    if (precision === "decade") return `${Math.floor(p.year / 10) * 10}s`;
    if (precision === "month") return `${months[p.month - 1]} ${p.year}`;
    if (precision === "day") return `${months[p.month - 1]} ${p.day}, ${p.year}`;
    return String(p.year);
  }
  function pickerColumns(q, value) {
    const { min, max, precision } = pickerRange(q);
    const p = parseDateInput(value) || { year: Math.round((min + max) / 2), month: 1, day: 1 };
    // One wheel per calendar part the question asks for: century/decade
    // questions pick just that unit; year/month/day get year (+ month) (+ day).
    const wanted = precision === "century" || precision === "decade"
      ? [precision]
      : ["year", "month", "day"].slice(0, ["year", "month", "day"].indexOf(precision) + 1);
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const col = (field, items, selectedValue) => {
      const sel = Math.max(0, items.findIndex((it) => it.value === selectedValue));
      return { field, items, selectedIndex: sel, selectedValue };
    };
    return wanted.map((field) => {
      if (field === "century") {
        const items = [];
        for (let v = Math.floor(min / 100) * 100; v <= Math.floor(max / 100) * 100; v += 100) items.push({ value: v, label: `${v}s` });
        return col(field, items, Math.floor(p.year / 100) * 100);
      }
      if (field === "decade") {
        const items = [];
        for (let v = Math.floor(min / 10) * 10; v <= Math.floor(max / 10) * 10; v += 10) items.push({ value: v, label: `${v}s` });
        return col(field, items, Math.floor(p.year / 10) * 10);
      }
      if (field === "year") {
        const items = [];
        for (let v = min; v <= max; v++) items.push({ value: v, label: String(v) });
        return col(field, items, p.year);
      }
      if (field === "month") {
        return col(field, months.map((label, i) => ({ value: i + 1, label })), p.month);
      }
      const items = [];
      for (let v = 1; v <= pickerDaysInMonth(p.year, p.month); v++) items.push({ value: v, label: String(v) });
      return col(field, items, Math.min(p.day, items.length));
    });
  }

  // The animated date picker: stacked scroll wheels (iOS-style) for each
  // precision column with a big animated readout, haptic/sound feedback and
  // swipe-to-pick. Much closer to a lively calendar than to the number pad.
  function renderDateQuestion(card, q, answered) {
    const { min, max, precision } = pickerRange(q);
    const isLocked = () => answered || remainingMs() === 0;
    if (dateValue == null) dateValue = state.you && typeof state.you.date === "string" ? state.you.date : pickerNormalize(q, Math.round((min + max) / 2));
    if (state.you && typeof state.you.date === "string") dateValue = state.you.date;
    dateValue = pickerNormalize(q, dateValue);
    const ITEM_H = 46;

    const wrap = document.createElement("div");
    wrap.className = `quiz-date quiz-pop quiz-date-precision-${precision}`;
    const hint = document.createElement("div"); hint.className = "quiz-date-hint";
    hint.textContent = precision === "day" ? "Scroll to the day it happened" : precision === "month" ? "Scroll to the month it happened" : precision === "decade" ? "Scroll to the decade" : precision === "century" ? "Scroll to the century" : "Scroll to the year";

    // Big live readout of the pick (what date am I choosing?).
    const readout = document.createElement("div"); readout.className = "quiz-date-readout"; readout.setAttribute("aria-live", "polite");
    const readoutSummary = document.createElement("strong"); readoutSummary.className = "quiz-date-readout-summary";
    const readoutMeta = document.createElement("span"); readoutMeta.className = "quiz-date-readout-meta";
    readout.append(readoutSummary, readoutMeta);

    // Scroll wheels, coarse → fine.
    const wheels = document.createElement("div");
    wheels.className = `quiz-date-wheels quiz-date-wheels-${precision}`;
    wheels.setAttribute("role", "group");
    wheels.setAttribute("aria-label", "Date picker wheels");
    const wheelRefs = {};
    let rebuildScheduled = false;

    const tickSound = (() => {
      let audio = null;
      let nextAt = 0;
      return () => {
        if (muted) return;
        const now = performance.now();
        if (now < nextAt) return;
        nextAt = now + 45;
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          if (!audio) audio = new AC();
          const osc = audio.createOscillator();
          const gain = audio.createGain();
          osc.type = "triangle";
          osc.frequency.value = 760;
          gain.gain.setValueAtTime(0.0001, audio.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.07, audio.currentTime + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.05);
          osc.connect(gain).connect(audio.destination);
          osc.start();
          osc.stop(audio.currentTime + 0.06);
        } catch { /* ignore */ }
      };
    })();
    const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* ignore */ } };
    const popReadout = () => {
      readout.classList.remove("quiz-date-readout-pop");
      void readout.offsetWidth;
      readout.classList.add("quiz-date-readout-pop");
    };
    const weekdayName = (year, month, day) => {
      try {
        const d = new Date(0);
        d.setUTCFullYear(year, month - 1, day);
        d.setUTCHours(12, 0, 0, 0);
        return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()];
      } catch { return ""; }
    };
    const paintReadout = () => {
      const p = parseDateInput(dateValue);
      const summary = pickerSummary(q, dateValue);
      readoutSummary.textContent = summary;
      readoutMeta.textContent = p && precision === "day" ? `${weekdayName(p.year, p.month, p.day)} · picked` : "Your pick";
      for (const field of Object.keys(wheelRefs)) wheelRefs[field].el.classList.toggle("quiz-date-wheel-locked", isLocked());
      syncSelectionUi();
    };
    const feedback = () => { buzz(8); tickSound(); popReadout(); };

    const paramValue = (field, value) => {
      // Mirror of `datePickerPick` in renderer/quiz-model.js: pick one column
      // and keep every other part of the current pick (changing the year keeps
      // the month and day, changing the month keeps the year/day; the day
      // clamps to the month length).
      const cur = parseDateInput(dateValue) || { year: Math.round((min + max) / 2), month: 1, day: 1 };
      const y = field === "century" ? Math.floor(value / 100) * 100 : field === "decade" ? Math.floor(value / 10) * 10 : field === "year" ? Math.trunc(value) : cur.year;
      const m = field === "month" ? Math.max(1, Math.min(12, Math.trunc(value))) : cur.month;
      const d = Math.min(field === "day" ? Math.max(1, Math.trunc(value)) : cur.day, pickerDaysInMonth(y, m));
      if (precision === "century" || precision === "decade" || precision === "year") return formatDateText(y, precision);
      if (precision === "month") return `${y}-${String(m).padStart(2, "0")}`;
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    };

    const makeWheel = (col) => {
      const field = col.field;
      const elWheel = document.createElement("div");
      elWheel.className = `quiz-date-wheel quiz-date-wheel-${field}`;
      elWheel.dataset.field = field;
      elWheel.tabIndex = 0;
      elWheel.setAttribute("role", "listbox");
      elWheel.setAttribute("aria-label", field === "year" ? "Year" : field[0].toUpperCase() + field.slice(1));
      const selBar = document.createElement("div"); selBar.className = "quiz-date-wheel-select"; selBar.setAttribute("aria-hidden", "true");
      const viewport = document.createElement("div"); viewport.className = "quiz-date-wheel-viewport";
      const strip = document.createElement("div"); strip.className = "quiz-date-wheel-strip";
      viewport.append(strip);
      elWheel.append(selBar, viewport);

      let items = col.items.slice();
      let index = col.selectedIndex;
      let pointerId = null, dragging = false, moved = 0, startY = 0, startX = 0, currentDy = 0, velocity = 0, lastMoveT = 0, lastMoveDy = 0, lastSeen = index;

      const paintItems = () => {
        strip.replaceChildren();
        items.forEach((it, i) => {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "quiz-date-wheel-item";
          row.tabIndex = -1;
          row.dataset.value = String(it.value);
          row.setAttribute("role", "option");
          row.setAttribute("aria-selected", i === index ? "true" : "false");
          row.textContent = it.label;
          row.dataset.offset = String(i - index);
          row.addEventListener("click", () => {
            if (isLocked() || dragging) return;
            snapTo(i);
          });
          strip.append(row);
        });
        paintOffset();
      };
      const paintOffset = () => {
        const children = strip.children;
        // While a finger is mid-drag, the row nearest the centre line is
        // "live"; otherwise the settled row is the selection.
        const live = dragging ? Math.max(0, Math.min(items.length - 1, indexAtDrag())) : index;
        for (let i = 0; i < children.length; i++) {
          const off = i - live;
          const row = children[i];
          row.classList.toggle("selected", off === 0);
          row.setAttribute("aria-selected", i === index ? "true" : "false");
          if (off >= -2 && off <= 2) row.dataset.offset = String(off);
          else delete row.dataset.offset;
        }
        strip.style.transform = `translateY(${-index * ITEM_H + currentDy}px)`;
      };
      const commit = (nextIdx, user) => {
        const next = Math.max(0, Math.min(items.length - 1, nextIdx));
        const changed = next !== index;
        index = next;
        currentDy = 0;
        strip.style.transition = "";
        paintOffset();
        if (!changed) return;
        const it = items[index];
        if (!it) return;
        dateValue = pickerNormalize(q, paramValue(field, it.value));
        if (user) feedback();
        paintReadout();
        // Changing the year/decade/century changes the calendar for finer wheels.
        if (field === "century" || field === "decade" || field === "year") scheduleRebuild();
      };
      const snapTo = (target) => {
        strip.style.transition = "transform .3s cubic-bezier(.2,.9,.25,1)";
        commit(target, true);
      };
      const indexAtDrag = () => Math.round(index - (currentDy / ITEM_H));

      viewport.addEventListener("pointerdown", (ev) => {
        if (isLocked()) return;
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        pointerId = ev.pointerId;
        dragging = true; moved = 0; startY = ev.clientY; startX = ev.clientX;
        currentDy = 0; velocity = 0; lastMoveT = ev.timeStamp || performance.now(); lastMoveDy = 0; lastSeen = index;
        strip.style.transition = "none";
        try { viewport.setPointerCapture(pointerId); } catch { /* ignore */ }
      });
      viewport.addEventListener("pointermove", (ev) => {
        if (!dragging || ev.pointerId !== pointerId) return;
        const dy = ev.clientY - startY;
        const dx = ev.clientX - startX;
        if (!moved) {
          if (Math.abs(dy) < 5 && Math.abs(dx) > Math.abs(dy)) { dragging = false; return; }
          if (Math.abs(dy) < 5) return;
          moved = 1;
        }
        const now = ev.timeStamp || performance.now();
        const dt = Math.max(1, now - lastMoveT);
        velocity = (dy - lastMoveDy) / dt;
        lastMoveDy = dy; lastMoveT = now;
        // Rubber-band a little past the first/last row.
        const minDy = -(items.length - 1) * ITEM_H;
        const pull = dy > 0 ? dy * 0.3 : dy < minDy ? minDy + (dy - minDy) * 0.3 : dy;
        currentDy = pull;
        paintOffset();
        const live = Math.max(0, Math.min(items.length - 1, indexAtDrag()));
        if (live !== lastSeen) { lastSeen = live; buzz(6); tickSound(); }
      });
      const endDrag = (ev) => {
        if (!dragging || (ev && ev.pointerId !== pointerId)) return;
        const wasMoved = moved;
        dragging = false;
        try { viewport.releasePointerCapture(pointerId); } catch { /* ignore */ }
        if (!wasMoved) return;
        const fling = velocity * 110;
        const target = Math.max(0, Math.min(items.length - 1, Math.round(index - (currentDy + fling) / ITEM_H)));
        snapTo(target);
      };
      viewport.addEventListener("pointerup", endDrag);
      viewport.addEventListener("pointercancel", endDrag);
      viewport.addEventListener("wheel", (ev) => {
        if (isLocked()) return;
        ev.preventDefault();
        const now = performance.now();
        if (now - (viewport._wheelAt || 0) < 70) return;
        viewport._wheelAt = now;
        snapTo(index + (ev.deltaY > 0 ? 1 : -1));
      }, { passive: false });
      elWheel.addEventListener("keydown", (ev) => {
        if (isLocked() || ev.key === "Enter") return;
        if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); snapTo(index + (ev.key === "ArrowDown" ? 1 : -1)); }
        else if (ev.key === "Home") { ev.preventDefault(); snapTo(0); }
        else if (ev.key === "End") { ev.preventDefault(); snapTo(items.length - 1); }
      });
      paintItems();
      const ref = {
        el: elWheel,
        setItems(nextItems, selectedIndex) {
          items = nextItems.slice();
          index = Math.max(0, Math.min(items.length - 1, selectedIndex));
          currentDy = 0;
          paintItems();
        },
        snapToIndex(i) { snapTo(i); },
      };
      wheelRefs[field] = ref;
      return elWheel;
    };

    const rebuildWheels = () => {
      const cols = pickerColumns(q, dateValue);
      for (const c of cols) {
        const w = wheelRefs[c.field];
        if (w) w.setItems(c.items, c.selectedIndex);
      }
      const focusField = document.activeElement && wheels.contains(document.activeElement) ? document.activeElement.dataset.field : "";
      if (focusField && wheelRefs[focusField]) wheelRefs[focusField].el.focus({ preventScroll: true });
    };
    const scheduleRebuild = () => {
      if (rebuildScheduled) return;
      rebuildScheduled = true;
      requestAnimationFrame(() => {
        rebuildScheduled = false;
        rebuildWheels();
        paintReadout();
      });
    };

    for (const c of pickerColumns(q, dateValue)) wheels.append(makeWheel(c));

    const stepUnit = precision === "day" ? "day" : precision === "month" ? "month" : precision === "decade" ? "decade" : precision === "century" ? "century" : "year";
    const nudge = (dir) => {
      if (isLocked()) return;
      dateValue = pickerStep(q, dateValue, dir);
      feedback();
      rebuildWheels();
      paintReadout();
    };
    const minus = document.createElement("button"); minus.type = "button"; minus.className = "quiz-date-step quiz-date-minus"; minus.textContent = `− 1 ${stepUnit}`;
    minus.setAttribute("aria-label", `Previous ${stepUnit}`);
    const plus = document.createElement("button"); plus.type = "button"; plus.className = "quiz-date-step quiz-date-plus"; plus.textContent = `+ 1 ${stepUnit}`;
    plus.setAttribute("aria-label", `Next ${stepUnit}`);
    minus.addEventListener("click", () => nudge(-1));
    plus.addEventListener("click", () => nudge(1));
    minus.disabled = answered || remainingMs() === 0;
    plus.disabled = answered || remainingMs() === 0;
    const row = document.createElement("div"); row.className = "quiz-date-row"; row.append(minus, plus);

    wrap.append(hint, readout, wheels, row);
    card.append(wrap);
    paintReadout();
    if (answered) {
      wrap.classList.add("quiz-date-locked");
      const sent = document.createElement("p"); sent.className = "quiz-muted quiz-pop quiz-date-sent"; sent.textContent = "Date locked in — waiting for the other players…";
      card.append(sent);
    } else {
      const submit = document.createElement("button");
      submit.type = "button"; submit.className = "quiz-submit quiz-date-submit"; submit.textContent = "Lock in my date";
      submit.disabled = remainingMs() === 0;
      submit.addEventListener("click", () => { if (!isLocked()) void submitAnswer(q.id); });
      card.append(submit);
    }
  }

  function renderNumberQuestion(card, q, answered) {
    document.body.classList.toggle("quiz-slider-view", q.input === "slider");
    const unit = String(q.unit || "");
    const step = Number(q.step) > 0 ? Number(q.step) : 1;
    const min = q.min != null ? Number(q.min) : null;
    const max = q.max != null ? Number(q.max) : null;
    const wrap = document.createElement("div");
    wrap.className = "quiz-number quiz-pop";
    if (numberValue == null) {
      if (state.you && typeof state.you.guess === "number") numberValue = state.you.guess;
      else if (min != null || max != null) {
        // start at a friendly middle if possible
        numberValue = min != null && max != null ? Math.round((min + max) / 2 / step) * step : (min != null ? min : max);
      } else numberValue = 0;
    }
    const clamp = (v) => {
      if (!Number.isFinite(v)) return numberValue;
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      return Math.round(v * 1000) / 1000;
    };
    const fmt = (v) => formatGuessNumber(v, { thousands: q.thousands !== false, decimals: q.decimals ?? null, unit });
    const isSlider = q.input === "slider";
    const minus = document.createElement("button"); minus.type = "button"; minus.className = "quiz-number-step quiz-number-minus";
    minus.textContent = `− ${step}${unit ? " " + unit : ""}`; minus.setAttribute("aria-label", `Decrease by ${step}${unit ? " " + unit : ""}`);
    const plus = document.createElement("button"); plus.type = "button"; plus.className = "quiz-number-step quiz-number-plus";
    plus.textContent = `+ ${step}${unit ? " " + unit : ""}`; plus.setAttribute("aria-label", `Increase by ${step}${unit ? " " + unit : ""}`);
    const range = (() => {
      if (min != null && max != null) return { min, max };
      const span = Math.max(step * 20, Math.abs(Number(numberValue) || 0) * 0.5 || step * 20);
      const lo = min != null ? min : Math.floor(((Number(numberValue) || 0) - span) / step) * step;
      const hi = max != null ? max : Math.ceil(((Number(numberValue) || 0) + span) / step) * step;
      return { min: lo, max: hi > lo ? hi : lo + step };
    })();
    // Slider mode uses one large editable value field (for precision) and the
    // slider; the ± stepper buttons are only for stepper mode.
    let display;
    if (isSlider) {
      if (numberValue == null) numberValue = Math.round(((range.min + range.max) / 2) / step) * step;
      display = document.createElement("input");
      display.type = "number"; display.inputMode = "decimal"; display.className = "quiz-number-value quiz-number-input";
      display.step = String(step); display.value = String(numberValue);
      if (min != null) display.min = String(min);
      if (max != null) display.max = String(max);
      display.setAttribute("aria-label", `Your guess${unit ? " in " + unit : ""}`);
    } else {
      display = document.createElement("div"); display.className = "quiz-number-value";
      display.setAttribute("aria-live", "polite");
    }
    // Write the current guess to the big value display: inputs hold a value
    // property, the stepper display is a div so it needs textContent.
    const renderValue = () => {
      if (isSlider) { if (document.activeElement !== display) display.value = String(numberValue); }
      else display.textContent = String(numberValue);
    };
    let slider = null;
    if (isSlider) {
      slider = document.createElement("input"); slider.type = "range"; slider.className = "quiz-number-slider";
      slider.min = String(range.min); slider.max = String(range.max); slider.step = String(Math.max(step, (range.max - range.min) / 200));
      slider.value = String(Math.max(range.min, Math.min(range.max, Number(numberValue)))); slider.disabled = answered || remainingMs() === 0;
      slider.setAttribute("aria-label", `Your guess${unit ? " in " + unit : ""}`);
    }
    const syncSubmit = () => { const submit = document.querySelector(".quiz-submit"); if (submit) submit.disabled = answered || remainingMs() === 0 || !Number.isFinite(Number(numberValue)); };
    const sync = () => {
      renderValue();
      if (slider) slider.value = String(Math.max(Number(slider.min), Math.min(Number(slider.max), Number(numberValue))));
      syncSubmit();
    };
    renderValue();
    if (slider) {
      slider.addEventListener("input", () => {
        numberValue = clamp(Number(slider.value));
        renderValue();
        syncSubmit();
        popNumber(display);
      });
    }
    minus.addEventListener("click", () => { if (minus.disabled) return; numberValue = clamp(Number(numberValue) - step); sync(); popNumber(display); });
    plus.addEventListener("click", () => { if (plus.disabled) return; numberValue = clamp(Number(numberValue) + step); sync(); popNumber(display); });
    display.addEventListener("input", () => { const v = Number(display.value); if (display.value === "" || !Number.isFinite(v)) return; numberValue = clamp(v); if (slider) slider.value = String(numberValue); syncSubmit(); });
    display.addEventListener("change", () => { numberValue = clamp(Number(display.value)); sync(); });
    if (isSlider) display.disabled = answered || remainingMs() === 0;
    minus.disabled = answered || remainingMs() === 0;
    plus.disabled = answered || remainingMs() === 0;
    const ends = isSlider
      ? (() => { const row = document.createElement("div"); row.className = "quiz-number-slider-ends"; row.innerHTML = `<span>${escapeRichHtml(fmt(range.min))}</span><span>${escapeRichHtml(fmt(range.max))}</span>`; return row; })()
      : null;
    wrap.className = `quiz-number quiz-pop${isSlider ? " quiz-number-slider-mode" : ""}${q.scoring === "proximity" ? " quiz-number-proximity" : ""}`;
    wrap.append(
      document.createElement("div"),
      ...(slider ? [slider, ends] : []),
      display,
      ...(isSlider ? [] : [minus, plus]),
    );
    wrap.firstChild.className = "quiz-number-hint";
    wrap.firstChild.textContent = q.scoring === "proximity" ? "Guess the number — closer earns more points!" : "Guess the number!";
    card.append(wrap);
    if (answered) {
      const sent = document.createElement("p"); sent.className = "quiz-muted quiz-pop"; sent.textContent = "Guess locked in — waiting for the other players…";
      card.append(sent);
    } else {
      const submit = document.createElement("button");
      submit.type = "button"; submit.className = "quiz-submit"; submit.textContent = "Lock in my guess";
      submit.addEventListener("click", () => void submitAnswer(q.id));
      card.append(submit);
    }
  }

  function popNumber(node) {
    try { node.classList.remove("quiz-number-pop"); void node.offsetWidth; node.classList.add("quiz-number-pop"); } catch { /* ignore */ }
  }

  function clearNumberView() {
    document.body.classList.remove("quiz-slider-view");
  }

  function render() {
    if (!state) return;
    const phase = state.phase;
    if (phase !== "question" || !introActive(state)) clearIntro();
    if (phase !== "question" || !state.question || state.question.type !== "number" || state.question.input !== "slider") clearNumberView();
    $("quiz-progress").textContent = phase === "question" ? `Question ${state.questionIndex + 1} / ${state.totalQuestions}` : phase === "lobby" ? "Lobby" : phase === "finished" ? "Finished" : "Results";
    const stage = $("quiz-stage");
    const frag = document.createDocumentFragment();
    if (phase === "round") {
      const r = state.round || {};
      const card = document.createElement("div"); card.className = "quiz-card-inner quiz-pop quiz-round-card";
      const kicker = document.createElement("div"); kicker.className = "quiz-kicker"; kicker.textContent = r.manual ? "Round break" : "Next round is coming up";
      const emoji = document.createElement("div"); emoji.className = "quiz-round-emoji"; emoji.setAttribute("aria-hidden", "true");
      const iconRaw = String(r.icon || "").trim();
      if (iconRaw.startsWith("material:")) {
        emoji.classList.add("quiz-round-icon-material");
        const ic = document.createElement("span"); ic.className = "mi"; ic.setAttribute("aria-hidden", "true"); ic.textContent = iconRaw.slice(9) || "flag";
        emoji.append(ic);
      } else {
        emoji.textContent = iconRaw || "🎬";
      }
      const title = document.createElement("h2"); title.className = "quiz-prompt quiz-round-title"; title.textContent = r.title || "Round";
      const sub = document.createElement("p"); sub.className = "quiz-muted quiz-round-subtitle"; setRichText(sub, r.subtitle || "");
      card.append(kicker, emoji, title);
      if (r.subtitle) card.append(sub);
      if (r.autoResumeAt) {
        const timer = document.createElement("div"); timer.className = "quiz-timer quiz-round-timer";
        timer.innerHTML = '<div class="quiz-timer-track"><div class="quiz-timer-fill quiz-round-timer-fill"></div></div><span class="quiz-timer-text quiz-round-timer-text" data-role="round-countdown"></span>';
        card.append(timer);
        card.append(Object.assign(document.createElement("p"), { className: "quiz-muted", textContent: r.voteEnabled ? "Next question starts automatically — or everyone can vote to continue." : "Next question starts automatically — or when the host starts the round." }));
      } else {
        card.append(Object.assign(document.createElement("p"), { className: "quiz-muted", textContent: r.voteEnabled ? "Grab a drink 🥤 — press Ready to continue when you are; the round moves on when everyone is ready (or the host starts it)." : "Grab a drink 🥤 — the host will start the next round." }));
      }
      if (r.voteEnabled) {
        const voted = !!(state.you && state.you.votedRound);
        const votes = Number(r.votes) || 0;
        const total = Number(r.playerCount) || state.playerCount || 0;
        const voteBtn = document.createElement("button");
        voteBtn.type = "button";
        voteBtn.className = `quiz-submit quiz-vote-continue${voted ? " voted" : ""}`;
        voteBtn.disabled = voted;
        voteBtn.textContent = voted ? "✓ Ready — waiting for the others" : "Ready to continue";
        voteBtn.addEventListener("click", () => void voteRound());
        card.append(voteBtn);
        card.append(Object.assign(document.createElement("p"), { className: "quiz-muted quiz-round-votes", "data-role": "round-votes", textContent: `${votes} of ${total} player${total === 1 ? "" : "s"} ready to continue` }));
      }
      frag.append(card);
      applyBackground();
    } else if (phase === "lobby") {
      const card = document.createElement("div"); card.className = "quiz-card-inner quiz-pop";
      const kicker = document.createElement("div"); kicker.className = "quiz-kicker"; kicker.textContent = "You're in";
      const prompt = document.createElement("h2"); prompt.className = "quiz-prompt"; prompt.textContent = "Waiting for the host to start…";
      const me = document.createElement("p"); me.className = "quiz-muted"; me.textContent = `${state.you.emoji || "🙂"} ${state.you.name} · ready`;
      const mutedEl = document.createElement("p"); mutedEl.className = "quiz-muted"; mutedEl.textContent = `${state.playerCount} player${state.playerCount === 1 ? "" : "s"} joined. Keep this page open — questions will appear here automatically.`;
      card.append(kicker, prompt, me, mutedEl); frag.append(card);
    } else if (phase === "question" && state.question) {
      const q = state.question;
      if (lastQuestionKey !== q.id || lastAnsweredId !== q.id) {
        if (lastQuestionKey !== q.id) { lastQuestionKey = q.id; selected = new Set(); numberValue = null; orderValue = null; dateValue = null; }
      }
      const ask = questionAskType(q);
      document.body.classList.toggle("quiz-slider-view", ask === "number" && q.input === "slider");
      // Memory question: show the content (and countdown) first — the question
      // and answers stay hidden until the show countdown ends.
      if (memoryShowActive(state)) {
        const totalMs = Math.max(1, Number(q.showTime) || 1) * 1000;
        const leftMs = Math.max(0, Number(state.showUntil) - nowMs());
        const showCard = document.createElement("div"); showCard.className = "quiz-card-inner quiz-pop quiz-memory-card";
        const memKicker = document.createElement("div"); memKicker.className = "quiz-kicker"; memKicker.textContent = "Remember this 👀";
        showCard.append(memKicker);
        if (q.showText) {
          const st = document.createElement("div"); st.className = "quiz-prompt quiz-memory-text";
          setRichText(st, q.showText); showCard.append(st);
        }
        for (const m of (q.showMedia || [])) showCard.append(memoryMediaNode(m));
        const mt = document.createElement("div"); mt.className = "quiz-timer quiz-memory-timer";
        mt.innerHTML = '<div class="quiz-timer-track"><div class="quiz-timer-fill quiz-memory-timer-fill"></div></div><span class="quiz-timer-text quiz-memory-timer-text"></span>';
        showCard.append(mt);
        frag.append(showCard);
        stage.replaceChildren(frag);
        renderTimer(stage);
        updateAutoProgress();
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      const card = document.createElement("div"); card.className = "quiz-card-inner quiz-pop";
      const kicker = document.createElement("div"); kicker.className = "quiz-kicker quiz-question-kicker";
      const isNumberQ = ask === "number";
      const isOrderingQ = ask === "ordering";
      const isDateQ = ask === "date";
      kicker.textContent = isNumberQ ? "Guess the number 🎯" : isOrderingQ ? "Put in the right order 🔢" : isDateQ ? "Pick a date 📅" : ask === "multiple" ? "Multiple answers expected" : "One answer expected";
      const prompt = document.createElement("h2"); prompt.className = "quiz-prompt quiz-question-prompt";
      const parts = q.promptParts && Array.isArray(q.promptParts.lead) && q.promptParts.lead.length
        ? q.promptParts
        : { lead: String(q.promptText || "Question").split("\n").slice(0, 1), rest: String(q.promptText || "").split("\n").slice(1).filter(Boolean) };
      setRichText(prompt, parts.lead.join("\n") || "Question");
      const expectation = document.createElement("div");
      expectation.className = `quiz-expectation ${isNumberQ ? "number" : isDateQ ? "date" : ask === "multiple" ? "multiple" : "single"}`;
      expectation.textContent = isNumberQ ? "How close can you get? The closest guess takes the prize!" : isOrderingQ ? (q.scoring === "partial" ? "Each item in the right place earns points." : "Only the exact order gets points.") : isDateQ ? (q.scoring === "closest" ? "The closest date wins!" : "Closer to the date earns more points!") : ask === "multiple" ? "Select all correct answers — more than one may apply." : "Choose exactly one answer.";
      card.append(kicker, prompt);
      for (const para of parts.rest || []) {
        const pEl = document.createElement("p"); pEl.className = "quiz-prompt-paragraph";
        setRichText(pEl, para); card.append(pEl);
      }
      const intro = introActive(state);
      paintIntro(state);
      if (intro) {
        // The transition card is the focus; show the prompt only behind it and
        // return — the view key flips when introUntil passes so the options
        // build normally (or the delay countdown shows).
        card.append(expectation);
        frag.append(card);
        stage.replaceChildren(frag);
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      card.append(expectation);
      const delayPending = state.optionsReady === false;
      if (delayPending) {
        const waitingVideo = !!state.waitingForVideo;
        const warm = document.createElement("div"); warm.className = "quiz-warmup quiz-pop";
        const wk = document.createElement("div"); wk.className = "quiz-kicker"; wk.textContent = waitingVideo ? "Watch the video" : "Get ready";
        const wt = document.createElement("div"); wt.className = "quiz-warmup-text"; wt.id = "quiz-delay-text"; wt.textContent = waitingVideo && !state.optionsAvailableAt ? "Answer options unlock when the video ends…" : "Options appear in…";
        const wm = document.createElement("p"); wm.className = "quiz-muted"; wm.textContent = waitingVideo
          ? "Look at the host screen. Answer options become available after the video finishes."
          : "Read the question. The timer starts when the options become available.";
        warm.append(wk, wt, wm); card.append(warm); frag.append(card);
        stage.replaceChildren(frag);
        updateDelayCountdown();
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      if (state.deadlineAt) {
        const timer = document.createElement("div"); timer.className = "quiz-timer";
        timer.innerHTML = '<div class="quiz-timer-track"><div class="quiz-timer-fill"></div></div><span class="quiz-timer-text"></span>';
        card.append(timer);
      }
      const answered = !!state.you.answered;
      if (isNumberQ) {
        renderNumberQuestion(card, q, answered);
        frag.append(card);
        stage.replaceChildren(frag);
        renderTimer(stage);
        updateAutoProgress();
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      if (isOrderingQ) {
        renderOrderingQuestion(card, q, answered);
        frag.append(card);
        stage.replaceChildren(frag);
        renderTimer(stage);
        updateAutoProgress();
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      if (isDateQ) {
        renderDateQuestion(card, q, answered);
        frag.append(card);
        stage.replaceChildren(frag);
        renderTimer(stage);
        updateAutoProgress();
        if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
        return;
      }
      const options = document.createElement("div"); options.className = "quiz-options";
      q.options.forEach((opt, i) => {
        const colorIdx = i % OPTION_COLORS.length;
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = `quiz-option quiz-option-color-${colorIdx}`; btn.dataset.optionId = opt.id;
        btn.style.setProperty("--option-color", OPTION_COLORS[colorIdx]);
        btn.style.animationDelay = `${Math.min(i * 70, 420)}ms`;
        if (selected.has(opt.id)) btn.classList.add("selected");
        btn.disabled = answered || remainingMs() === 0;
        const mark = document.createElement("span"); mark.className = "quiz-option-mark"; mark.textContent = markFor(i);
        const label = document.createElement("span"); label.className = "quiz-option-label"; setRichText(label, opt.text);
        btn.append(mark, label);
        btn.addEventListener("click", () => {
          if (answered || remainingMs() === 0) return;
          if (ask === "single") {
            // Single answer: picking an answer submits it right away.
            selected = new Set([opt.id]);
            for (const other of options.querySelectorAll(".quiz-option")) other.classList.toggle("selected", other === btn);
            btn.classList.remove("quiz-option-pop");
            void btn.offsetWidth;
            btn.classList.add("quiz-option-pop");
            timersForPop(btn);
            syncSelectionUi();
            btn.disabled = true;
            void submitAnswer(q.id);
            return;
          }
          if (selected.has(opt.id)) selected.delete(opt.id);
          else selected.add(opt.id);
          const wasSelected = btn.classList.contains("selected");
          if (wasSelected && !selected.has(opt.id)) btn.classList.remove("selected");
          syncSelectionUi();
          if (selected.has(opt.id)) {
            btn.classList.remove("quiz-option-pop");
            void btn.offsetWidth;
            btn.classList.add("quiz-option-pop");
            timersForPop(btn);
          }
        });
        options.append(btn);
      });
      card.append(options); frag.append(card);
      if (answered) {
        const sent = document.createElement("p"); sent.className = "quiz-muted quiz-pop"; sent.textContent = "Answer sent — waiting for the other players…";
        frag.append(sent);
      } else if (ask === "single") {
        // Single-answer questions auto-submit on pick; no submit button needed.
        const note = document.createElement("p"); note.className = "quiz-muted quiz-single-hint"; note.textContent = "Tap an answer to lock it in.";
        frag.append(note);
      } else {
        const submit = document.createElement("button");
        submit.type = "button"; submit.className = "quiz-submit"; submit.textContent = "Submit answers";
        submit.disabled = selected.size === 0 || remainingMs() === 0;
        submit.addEventListener("click", () => void submitAnswer(q.id));
        frag.append(submit);
      }
    } else if (phase === "results") {
      const card = document.createElement("div"); card.className = "quiz-card-inner quiz-pop quiz-scoreboard-screen";
      const kicker = document.createElement("div"); kicker.className = "quiz-kicker";
      kicker.textContent = `Question ${state.questionIndex + 1} / ${state.totalQuestions} · Scoreboard`;
      const heading = document.createElement("h2"); heading.className = "quiz-prompt"; heading.textContent = "Scoreboard";
      card.append(kicker, heading);
      if (state.questionSummary && state.questionSummary.kind === "options") card.append(renderQuestionSummaryPhone(state.questionSummary));
      if (state.numberResults) card.append(renderNumberResultsPhone(state.numberResults));
      if (state.orderingResults) card.append(renderOrderingResultsPhone(state.orderingResults));
      if (state.dateResults) card.append(renderDateResultsPhone(state.dateResults));
      const scoreRow = document.createElement("div"); scoreRow.className = "quiz-score-row";
      const s1 = document.createElement("div"); s1.className = "quiz-stat"; s1.innerHTML = `<strong>${state.you.score}</strong><span>Your score</span>`;
      const rank = (state.leaderboard || []).find((r) => r.id === state.you.id);
      const s2 = document.createElement("div"); s2.className = "quiz-stat"; s2.innerHTML = `<strong>${rank ? `#${rank.rank}` : "—"}</strong><span>Your rank</span>`;
      scoreRow.append(s1, s2); card.append(scoreRow);
      card.append(renderLeaderboard(state.leaderboard || []));
      frag.append(card);
    } else if (phase === "finished") {
      const standings = Array.isArray(state.leaderboard) ? state.leaderboard : [];
      const card = renderPodiumPhone(standings, frag);
      frag.append(card);
      appendConfetti(frag);
    }
    stage.replaceChildren(frag);
    renderTimer(stage);
    updateAutoProgress();
    if (connection) setStatus(connection, connection === "Connected" ? "ok" : "");
  }

  function onStateChange(next) {
    const prevPhase = lastPhase;
    const prevQid = lastQuestionId;
    state = next;
    if (state.themeVars && typeof state.themeVars === "object") {
      for (const [key, value] of Object.entries(state.themeVars)) {
        if (typeof value === "string") document.documentElement.style.setProperty(key, value);
      }
    }
    applyBackground();
    const viewKey = playerViewKey(state);
    lastPhase = state.phase;
    lastQuestionId = state.question ? state.question.id : "";
    if (viewKey === lastViewKey) return;
    lastViewKey = viewKey;
    if (state.phase === "question" && lastQuestionId && lastQuestionId !== prevQid) {
      selected = new Set(); numberValue = null; orderValue = null; dateValue = null; lastAnsweredId = lastQuestionId; playSound("start");
    }
    if (state.phase === "results" && lastQuestionId && prevPhase === "question") {
      const answered = !!state.you.answered;
      if (!answered) playSound("timeup");
      else {
        const correct = new Set(state.correctIds || []);
        const allRight = selected.size > 0 && selected.size === correct.size && [...selected].every((id) => correct.has(id));
        playSound(allRight ? "correct" : "wrong");
      }
    }
    if (state.phase === "finished" && prevPhase !== "finished") playSound("results");
    if (state.phase !== "question" || state.you.answered) selected = state.phase === "results" ? selected : new Set();
    render();
  }

  async function refresh() {
    const r = await api("/api/quiz/state");
    if (!r.ok) { showJoin(r.error || "Sign in to continue"); return; }
    csrf = r.csrf || csrf;
    onStateChange(r.quiz);
    setConnection("Connected");
  }

  function connectEvents() {
    if (events) return;
    events = new EventSource("/api/events");
    events.addEventListener("changed", (ev) => {
      let data = {};
      try { data = JSON.parse(ev.data || "{}"); } catch { /* ignore */ }
      if (data.type === "server-stopping") { setBanner("Sharing has stopped. This room is no longer connected.", "readonly"); setStatus("Disconnected"); return; }
      setConnection("Connected");
      void refresh();
    });
    events.addEventListener("server-stopping", () => { setBanner("Sharing has stopped. This room is no longer connected.", "readonly"); setStatus("Disconnected"); });
    events.onerror = () => { setConnection("Reconnecting…"); };
  }

  async function voteRound() {
    if (!state || state.phase !== "round") return;
    if (state.you && state.you.votedRound) return;
    setStatus("Sending…");
    const r = await api("/api/quiz/vote-round", { method: "POST", body: {} });
    if (r.ok) {
      if (state && state.you) state.you.votedRound = true;
      setStatus("Ready to continue", "ok");
      void refresh();
    } else {
      setStatus(r.error || "Could not vote", "error");
      void refresh();
    }
  }

  async function submitAnswer(questionId) {
    const q = state && state.question;
    const askNow = questionAskType(q);
    const isNumberQ = askNow === "number";
    const isOrderingQ = askNow === "ordering";
    const isDateQ = askNow === "date";
    if (state && state.you && state.you.answered) return;
    if (!isNumberQ && !isOrderingQ && !isDateQ && !selected.size) return;
    if (isNumberQ && !Number.isFinite(Number(numberValue))) return;
    if (isOrderingQ && (!Array.isArray(orderValue) || orderValue.length !== (q.items || []).length)) return;
    if (isDateQ && !(dateValue && String(dateValue).trim())) return;
    const ids = [...selected];
    setStatus("Sending…");
    const body = isNumberQ ? { questionId, value: numberValue }
      : isOrderingQ ? { questionId, optionIds: orderValue }
      : isDateQ ? { questionId, value: String(dateValue).trim() }
      : { questionId, optionIds: ids };
    const r = await api("/api/quiz/answer", { method: "POST", body });
    if (r.ok) {
      playSound("submit");
      if (state) state.you.answered = true;
      lastViewKey = playerViewKey(state);
      markAnsweredUi();
      setStatus("Answer sent", "ok");
      void refresh();
    } else {
      setStatus(r.error || "Could not send answer", "error");
      void refresh();
    }
  }

  async function join(ev) {
    ev.preventDefault();
    const name = $("quiz-name").value.trim();
    const passcode = $("quiz-passcode").value.trim();
    $("quiz-join-error").textContent = "";
    const r = await api("/api/join", { method: "POST", body: { token, name, passcode, color: playerColor, emoji: playerEmoji } });
    if (!r.ok) { $("quiz-join-error").textContent = r.error || "Could not join"; return; }
    csrf = r.csrf; $("quiz-join").hidden = true; $("quiz-play").hidden = false;
    connectEvents();
    onStateChange(r.quiz);
    setConnection("Connected");
  }

  async function leave() {
    await api("/api/logout", { method: "POST", body: {} });
    csrf = ""; state = null; clearIntro();
    if (events) { events.close(); events = null; }
    $("quiz-play").hidden = true; $("quiz-join").hidden = false;
    $("quiz-join-error").textContent = "You left the quiz.";
  }

  function showJoin(error = "") {
    $("quiz-join").hidden = false; $("quiz-play").hidden = true;
    $("quiz-join-error").textContent = error;
  }

  renderProfile($("quiz-color"), COLORS, playerColor, (v) => { playerColor = v; }, (c) => {
    const b = document.createElement("button"); b.style.background = c; b.title = c; return b;
  });
  // Emoji picker: the curated list shows first; searching filters every emoji
  // (same keyword data as the desktop page-icon picker, served as JSON).
  let allEmojiKeywords = null;
  let emojiList = EMOJIS.slice();
  const emojiGrid = $("quiz-emoji");
  const emojiSearch = $("quiz-emoji-search");
  const emojiBtn = $("quiz-emoji-btn");
  const emojiCurrent = $("quiz-emoji-current");
  const emojiPicker = $("quiz-emoji-picker");
  function paintEmojiButton() { if (emojiCurrent) emojiCurrent.textContent = playerEmoji || "🙂"; }
  function openEmojiPicker() {
    if (!emojiPicker) return;
    emojiPicker.hidden = false;
    emojiBtn?.setAttribute("aria-expanded", "true");
    paintEmojiGrid();
    setTimeout(() => { try { emojiSearch?.focus({ preventScroll: true }); } catch { /* ignore */ } }, 30);
  }
  function closeEmojiPicker() {
    if (!emojiPicker || emojiPicker.hidden) return;
    emojiPicker.hidden = true;
    emojiBtn?.setAttribute("aria-expanded", "false");
  }
  emojiBtn?.addEventListener("click", () => { if (emojiPicker?.hidden === false) closeEmojiPicker(); else openEmojiPicker(); });
  $("quiz-emoji-close")?.addEventListener("click", closeEmojiPicker);
  emojiPicker?.addEventListener("click", (ev) => { if (ev.target === emojiPicker) closeEmojiPicker(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && emojiPicker && !emojiPicker.hidden) { ev.stopPropagation(); closeEmojiPicker(); } });
  function paintEmojiGrid() {
    renderProfile(emojiGrid, emojiList, playerEmoji, (v) => { playerEmoji = v; paintEmojiButton(); closeEmojiPicker(); }, (e) => {
      const b = document.createElement("button"); b.textContent = e;
      const kws = allEmojiKeywords && allEmojiKeywords[e];
      if (kws) b.title = kws.slice(0, 4).join(", ");
      return b;
    });
  }
  paintEmojiGrid();
  paintEmojiButton();
  const loadAllEmojis = async () => {
    if (allEmojiKeywords) return allEmojiKeywords;
    try {
      const r = await fetch("/quiz-emojis.json", { credentials: "same-origin" });
      allEmojiKeywords = await r.json();
    } catch { allEmojiKeywords = {}; }
    return allEmojiKeywords;
  };
  let emojiSearchSeq = 0;
  emojiSearch?.addEventListener("input", async () => {
    const q = emojiSearch.value.trim();
    const seq = ++emojiSearchSeq;
    if (!q) { emojiList = EMOJIS.slice(); paintEmojiGrid(); return; }
    const kws = await loadAllEmojis();
    if (seq !== emojiSearchSeq) return;
    const query = q.toLowerCase();
    const scored = [];
    for (const [e, words] of Object.entries(kws)) {
      let score = -1;
      if (e === q) score = 100;
      for (const kw of words || []) {
        const k = String(kw).toLowerCase();
        if (k === query) score = Math.max(score, 90);
        else if (k.startsWith(query)) score = Math.max(score, 70);
        else if (k.includes(query)) score = Math.max(score, 50);
      }
      if (score < 0 && e.includes(q)) score = 40;
      if (score >= 0) scored.push([score, e]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    emojiList = scored.map(([, e]) => e);
    paintEmojiGrid();
  });
  const m = /^\/join\/([A-Za-z0-9_-]+)$/.exec(location.pathname);
  token = m ? m[1] : "";
  const queryPasscode = new URLSearchParams(location.search).get("passcode");
  if (queryPasscode) {
    $("quiz-passcode").value = queryPasscode;
    $("quiz-passcode-row").hidden = true;
  }
  $("quiz-join-form").addEventListener("submit", join);
  $("quiz-leave-btn").addEventListener("click", () => void leave());
  $("quiz-sound-btn").addEventListener("click", () => { muted = !muted; $("quiz-sound-btn").textContent = muted ? "Sound off" : "Sound on"; if (!muted) playSound("submit"); });
  timerHandle = setInterval(() => {
    if (!state) return;
    updateAutoProgress();
    if (state.phase !== "question") return;
    if (introActive(state)) return;
    if (lastViewKey && lastViewKey.includes('"intro":1')) { lastViewKey = ""; render(); return; }
    if (state.optionsReady === false) updateDelayCountdown();
    else renderTimer($("quiz-stage"));
  }, 100);
  if (!token) showJoin("This link is missing its room code.");
  else {
    const info = await api(`/api/quiz/join-info?token=${encodeURIComponent(token)}`);
    if (info.ok && info.title) {
      quizTitle = String(info.title);
      const joinTitle = $("quiz-join-title"); if (joinTitle) joinTitle.textContent = quizTitle;
      const topTitle = $("quiz-top-title"); if (topTitle) topTitle.textContent = quizTitle;
      document.title = `${quizTitle} · Baseless quiz`;
    }
    if (info.ok && typeof info.backgroundImage === "string") {
      applyBackground({
        settings: { backgroundImage: info.backgroundImage },
        phase: "lobby",
        question: null,
      });
    }
    const session = await api("/api/session");
    if (session.ok) {
      csrf = session.csrf; $("quiz-join").hidden = true; $("quiz-play").hidden = false;
      connectEvents(); onStateChange(session.quiz); setConnection("Connected");
    } else showJoin("");
  }
})();
