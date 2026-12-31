# ADR-0135: Quiz page type with markdown authoring, live LAN play, sounds and phone-first players

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent
- **Extends:** ADR-0094 (Slides page type), ADR-0099 (slide settings block),
  ADR-0123 (slides locked theme and motion), ADR-0133 (LAN web sharing and
  live-event foundation)

## Context

Slides prove that a page type authored as ordinary markdown blocks, split by
`---` dividers and configured through hidden fenced settings blocks, is fast to
write and fits the local-first workspace format. We want a similar **Quiz**
page type: teachers/hosts author questions as markdown, present them like
slides from the desktop app, and let players answer from phones on the local
network with Kahoot-style pacing, immediate feedback, scores and playful motion.

The existing LAN web server already provides the opt-in interface binding,
password/name sessions, CSRF/Origin/Host checks, fixed route policy and an SSE
event hub, and explicitly reserved a future room kind for quizzes. Quiz runtime
state must not become workspace data: it is per-game only, lives in memory,
and must disappear on stop/quit/workspace switch.

## Decision

### Page type and markdown format

- Add `page_type: quiz` (constant `QUIZ_PAGE_TYPE = "quiz"` in
  `electron/renderer/quiz-model.js`), alongside `slides`.
- Add **Quiz** to the New page menu and Page type submenu (Document / Slides /
  Quiz), using the same page-creation and `save_page` property mechanism as
  Slides. Page-level quiz defaults are hidden system frontmatter properties
  (`quiz_default_time`, `quiz_speed_bonus`, `quiz_auto_advance`,
  `quiz_auto_advance_seconds`, `quiz_scoring`, `quiz_sounds`,
  `quiz_shuffle_questions`, `quiz_shuffle_answers`, `quiz_theme`), added to the
  locked/hidden system-property lists like `slide_transition`/`slide_theme`.
- Questions are ordinary markdown blocks separated by standalone `---`
  dividers. The prompt is normal blocks (headings, text, images, drawings,
  etc.). A standalone `???` line separates the prompt/media from the answer
  list; quizzes without it fall back to treating todo blocks anywhere as
  answers. Quiz pages open with a raw markdown source editor (serialized from
  page blocks and parsed back through `parseMarkdownBlocks`) plus live preview.
  Answer choices are consecutive markdown todo-list blocks (canonical `[x]` /
  `[]` lines, task-list prefix accepted):
  - `- [x] <answer>` marks a correct answer.
  - `- [ ] <answer>` marks a wrong answer.
  - One correct answer means a single-answer question; more than one means a
    multiple-answer question. An explicit `type` override is allowed.
  - Answer text is plain text with symbols/emoji (no markdown/HTML rendering
    inside a choice), length-limited; choices need stable generated IDs for
    submissions.
- Question prompts may contain multiple media blocks: local image/video/audio
  assets (`![alt](assets/…)`, `[video](assets/…)`, `[audio](assets/…)`),
  remote video/image URLs or YouTube link embeds, and database `chart` blocks.
  `parseQuizPage` resolves descriptors; chart media is enriched into inline SVG
  from core table data before the room snapshot; referenced local assets are
  served through an authenticated quiz-scoped route (`/api/quiz/media`).
- Pure quiz help uses the normal block editor plus quiz presets and pattern
  checks; `blocksToQuizMarkdown`/`quizMarkdownToBlocks` remain pure
  serialization helpers for markdown import/export and tests.
- Per-question configuration lives in an optional hidden fenced `quiz` JSON
  block (language `quiz`, mirroring ```slide blocks): `type`, `timeLimit`,
  `scoring`, `points`, optional `explanation`. It is hidden from the quiz
  editor and edited through a visual question-settings panel; unknown/invalid
  values normalize to page defaults or safe constants.
- Example:

````markdown
---
title: Geography quiz
page_type: quiz
quiz_default_time: 20
quiz_speed_bonus: true
quiz_auto_advance: true
quiz_sounds: true
---

## Which planet is closest to the Sun?

???
[x] Mercury
[] Venus
[] Earth

```quiz
{"timeLimit": 15, "points": 1000}
```

---

## Which of these are prime numbers?

???
[x] 2
[x] 3
[] 4
[] 9

```quiz
{"timeLimit": 0, "scoring": "all_or_nothing"}
```
````

### Editor, presentation and theme

- The quiz editor reuses the normal Baseless block editor (slash commands,
  media blocks and pickers, column/block editing) in a collapsible/reorderable
  question accordion, with hidden `quiz` settings blocks, a live quiz preview
  panel with per-question settings; **+ New question** / **+ Answers to last**
  page presets (inserting `---`, `???` and starter answers); per-question
  **+ Prompt block**, **+ Answer** and **+ ???** helpers; prompt blocks and
  styled answer cards separated by an Answers divider (raw `???`/settings blocks
  hidden); and preview **pattern checks** (missing delimiter, answer count,
  correct-answer count) with a **Present** action. Entering an existing quiz
  page starts in a safe view with the editor and answers hidden until **Edit
  quiz**; **Done editing** hides it again. The preview shows only the question
  currently in focus (focused block, section header, or preview arrows).
- The desktop host presentation is a fullscreen player overlay like Slides:
  lobby → question open (countdown) → locked/revealed results → leaderboard →
  finished. It is animated and playful (entrance/pop transitions, countdown
  pulse, answer-reveal and score-count animations, confetti-style final
  celebration) but stays within the Baseless visual language and respects
  `prefers-reduced-motion`.
- By default the presentation follows the active Baseless theme. A page-level
  locked color theme (`quiz_theme`) uses the same theme-resolution approach as
  `slide_theme`: if set and valid it overrides the active theme for the host
  overlay and is sent to players so screens match; if absent/invalid it falls
  back to the active app theme.
- No second-screen presenter view is required in v1; desktop host screen is
  the shared audience display and contains host controls.

### Quiz config, scoring and timers

- Page defaults: `defaultTimeLimit` (seconds, default 20; `0`/`null` = no
  timer), `speedBonus` (default `true`), `autoAdvance` (default `true`),
  `autoAdvanceSeconds` (default 5), `scoring` (`"partial"` default;
  `"all_or_nothing"` override), `shuffleQuestions`, `shuffleAnswers`.
- Per-question overrides: `timeLimit` (including `0` for off), `scoring`,
  `points`. Automatic questions inherit the page defaults.
- Scoring:
  - Single-answer: full points only for the correct answer.
  - Multiple-answer `partial` (default): each selected correct answer earns an
    equal share of the question points; wrong selections earn zero and do not
    subtract; the total never exceeds the question's points.
  - Multiple-answer `all_or_nothing`: full points only when the selected set
    exactly equals the correct set.
  - When `speedBonus` is on, earned points are multiplied by a linear
    remaining-time factor (maximum at question start, minimum at deadline);
    with it off, points are flat.
- Timer authority: when a timed question opens, the room server records
  `startedAt`/`deadlineAt`; answers are accepted only while the question is
  open and server time is before the deadline. Clients render a smooth
  countdown from the server deadline; expiry locks the question and reveals
  results. When the timer is off the question stays open until the host
  locks/reveals or skips. `autoAdvance` only advances after results are shown;
  the host can always advance early, skip or stop.

### Ephemeral room state and LAN sharing

- Quiz runtime state is **strictly in-memory and per game** in Electron main
  (`QuizRoom` maps): room code, host token, quiz-definition snapshot, phase,
  current question index, startedAt/deadlineAt, players Map, answers Map,
  scores Map and SSE subscribers. Nothing is written to the workspace, SQLite,
  `.baseless/web/`, audit files, Git or logs; no player names, answers or
  results are persisted. All state is cleared on finish, host stop, idle stop,
  workspace switch/close, sharing gate off, or app quit.
- At room start the parsed quiz definition is snapshotted in memory so edits
  to the page during a live game do not change questions underneath players.
  Private items are refused for room sharing under the existing privacy rules.
- The host runs in the desktop app; host controls use narrow IPC channels
  (`quiz:start-room`, `quiz:host-command`, `quiz:stop-room`, state updates to
  the renderer). The host token is generated in the app and never appears in
  player links.
- Add a **quiz room** share kind to the existing web-server registry/policy.
  Player join URL is `/join/<code>` on the LAN interface; joining follows the
  existing name/password session + cookie + CSRF/Origin/Host rules. Player
  routes are fixed and narrow: join, fetch current room snapshot/question,
  submit answer (idempotent; only valid option IDs for the current open
  question; late/duplicate/unknown rejected), leave/SSE events. No core
  protocol proxy, raw SQL, schema/settings or file access beyond referenced
  quiz media.
- **Present starts sharing automatically:** clicking Present on a quiz page
  (an explicit host action) enables the app/workspace web gates if needed,
  starts the LAN listener on the first LAN interface/default port when stopped,
  and creates/reuses a quiz room for that page (a finished room is replaced
  with a fresh one). Each room has a short six-character join passcode shown
  on the lobby; `/api/join` requires it for quiz rooms. The lobby shows a QR
  code generated with the MIT `qrcode-generator` dependency from
  `/join/<code>?passcode=<passcode>` plus the plain URL and passcode text, so
  scanning embeds the passcode while typed URLs require entering it. The lobby
  announces the Wi‑Fi network/interface and, if the host firewall blocks the
  port, offers an in-app **Allow phone connections…** action that invokes the
  OS-native elevation prompt (pkexec/UFW on Linux, UAC/Windows Firewall on
  Windows) instead of asking end users to edit firewall settings manually.
- Player state updates use the existing SSE foundation, extended with
  room-scoped events carrying a monotonically increasing room revision
  (`lobby`, `question-open`, `question-locked`, `results`, `leaderboard`,
  `finished`, `server-stopping`, etc.). A reconnecting client fetches the
  full current snapshot and resumes in the correct phase; stale events are
  ignored by revision. Player answers are idempotent per question/player.
- Reconnect and results work only while the same app/server process is
  running; after restart players join a fresh room.

### Phone-first player interface

- Dedicated mobile web player (`/join/<code>`, separate from the shared-page
  client) rendered with safe-area padding, portrait-first responsive layout,
  large full-width answer cards (~48–56px+ touch targets), clear question
  number/total, timer bar/ring with seconds, and connection state.
- Join asks for name plus a player colour swatch and emoji choice; the server
  validates/defaults them and includes colour/emoji in leaderboard rows.
  Question prompts render their media list (image, local/remote video, audio,
  chart SVG) on both the host overlay and the phone player.
- Single-answer uses tap-to-select/submit or immediate tap according to room
  state; multiple-answer uses toggleable cards plus a sticky bottom **Submit**
  button. Locked answers are clearly marked; results show correct/wrong,
  points earned, rank and the correct answer; lobby/finished states fit small
  phone screens without horizontal scrolling or hover-only controls.
- Live state drives the entire player view; no local-only question advance or
  client-trusted score/timer.

### Sound effects

- Add a quiz-settings toggle for simple sound effects (page-level
  `quiz_sounds`, default on) affecting host presentation and player events;
  turning it off disables all quiz sounds. Local player mute remains a simple
  UI affordance.
- Bundle a small set of short, simple royalty-free/CC0 UI sounds (for example
  Kenney Interface Sounds/UI Audio, licence verified before download, or
  equivalent CC0 packs) for question start, answer submitted/locked, correct,
  wrong, time-up and results/leaderboard. No external network/CDN playback.
- Sounds must respect browser autoplay restrictions (unlock on first
  user gesture and fail silently if blocked) and must be credited with source,
  licence and links in `CREDITS.md` and the in-app credits data, with licence
  files kept beside the assets.

## Consequences

- Positive: quizzes are authored in plain markdown and sync/review like any
  page; no new core format or persistence; reuses the opt-in LAN server,
  session/CSRF policy and SSE hub; playful host presentation with consistent
  theme control; phone-first live play.
- Negative / costs: adds renderer quiz model/editor/host-player code, room
  state machine and phone web player; bundled sound assets need licence
  tracking; quiz results are intentionally lost when the game/process ends;
  rich answer media and second-screen presenter mode are out of scope for v1.
- Invariants: no quiz room/player/answer/score data is ever persisted; late or
  duplicate answers cannot score; only the room server's timer/deadline and
  scoring decide results; player links never contain the host token; all
  room state is cleared on stop/quit/workspace change; quiz pages with
  private items cannot be shared; sound effects are fully disabled by the
  setting and CC0/royalty-free attribution is present.

## Alternatives considered

- **JSON-only quiz definitions or a database-backed quiz**: rejected because
  markdown `---` questions and hidden settings blocks match Slides authoring
  and remain editable/reviewable in Git.
- **Persisting player state/results to the workspace or local storage**:
  rejected; quiz play is per-game and transient, and syncing runtime state
  would add secrets/noise to Git.
- **Browser-hosted quiz presenter**: rejected for v1; the desktop app already
  owns core access, themes, media and host controls over IPC, and the web
  server remains player-facing only.
- **WebSockets or a third-party realtime service**: rejected; the existing
  Node HTTP + SSE + POST room foundation is sufficient and has no new runtime
  dependency.
- **Client-side timers/scoring**: rejected; server-authoritative deadlines and
  scoring prevent clock skew and tampering.
- **Rich markdown/HTML or image choices**: rejected for v1 to keep phone
  rendering fast and safe; plain text with symbols/emoji covers the common
  case.
- **CDN or unlicensed sound effects**: rejected; sounds are bundled locally
  with explicit CC0/royalty-free provenance and credits.
