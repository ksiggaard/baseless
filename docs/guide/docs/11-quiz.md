---
id: DOC-GUIDE-QUIZ
title: Quiz pages and phone play
order: 11
icon: "material:quiz"
section: SEC-DOCS
---
# Quiz pages and phone play

Quiz is a page type like Slides: you write questions in markdown, present them
on the desktop screen and let players answer from phones on the local network.

## Creating a quiz

Create a **Quiz** from **New page → Quiz**, or change an existing page with
**Page menu → Page type → Quiz**. New quiz pages get the **Users question**
(`users-question`) icon by default. On disk quiz pages use `page_type: quiz` in
the page frontmatter. Questions are normal blocks separated by standalone
`---` divider lines:

````markdown
# Which planet is closest to the Sun?

???
[x] Mercury
[] Venus
[] Earth

```quiz
{"timeLimit": 15, "points": 1000}
```

---

# Which are prime numbers?

???
[x] 2
[x] 3
[] 4
````

- **`???`** on its own line marks where the answer list starts. Everything
  before it is the question prompt (markdown blocks, images, video, audio,
  charts, links); everything after it is answers. Older quizzes without the
  delimiter still work when answers are to-do blocks.
- `[x]` marks a correct answer and `[]` a wrong one (the `- [ ]`/`- [x]`
  markdown task-list forms are accepted too).
- One correct answer creates a single-answer question; several `[x]` answers
  create a multiple-answer question. The editor shows **No correct answer
  marked** when none are ticked, and the answers hint and preview badge clearly
  distinguish single-answer (choose one), multiple-answer (select all), and
  no-correct-answer states. Host and phone question screens state **One answer
  expected** or **Multiple answers expected** with a matching instruction.
  **Single-answer questions auto-submit**: picking an answer (clicking it on
  the host in single-player mode, pressing its letter key A–H, or tapping it
  on a phone) sends it immediately and reveals the results — there is no
  separate submit button. Multiple-answer questions still collect the
  selection and wait for **Submit answers** (or Enter on the host).
- **Closest-number questions (🎯)** — pick **Question type → Closest number**
  in the question preview (or set `"type": "number"` in the hidden `quiz`
  block). Instead of answer options there is one numeric target: a year, price,
  percentage, count… Players type or step a guess on their phone (or in
  single-player mode); the guess closest to the target wins full points, ties
  share the win, everyone else gets 0. For example:
  `## In what year did the first iPhone launch?` then
  ```` ```quiz {"type": "number", "answer": 2007, "step": 1, "min": 1990, "max": 2020} ``` ````
  The editor sets `answer` (target), `unit` (optional suffix like `%`, `$`,
  `km`), `step` (increment for the +/− buttons, e.g. `1`, `0.5`, `5`), and
  optional `min`/`max`. **Number format**: `thousands` (default `true`; turn off
  to show `1234` instead of `1,234` — handy for years) and `decimals` (auto by
  default, or 0–3 fixed places). **Input style**: `stepper` (how we have it
  today: ± buttons and a typed field) or `slider` (a big graphical slider using
  `min`/`max`; without bounds a friendly range is derived around the target).
  **Scoring**: **Closest wins all** (`closest`, default: closest guess(es) get
  full points, ties share, everyone else 0) or **Proximity points**
  (`proximity`: the closest guess gets full points and everyone else earns
  `points × closestDistance / distance` — half as far, half the points; an
  exact match by the winner leaves others at 0). The host shows a short
  "Guess the number." prompt with the number input; phones show a big playful
  number with ± increment buttons, or in slider mode the slider plus an
  editable value field that follows it (no ± buttons, and a compact layout that
  fits small phones like the Galaxy S20 without scrolling); the host screen builds
  suspense with "Closest guess wins!", then reveals the target with a distance
  meter and "off by N" for every guess. Number questions do not use `???` or
  answer options.
- **Put in order (🔢)** — pick **Question type → Put in order** (or set
  `"type": "ordering"` in the hidden `quiz` block). The question asks players
  to rearrange items into the right order, for example:

  ````markdown
  ## Put these events in the right order (past to present)

  ```quiz
  {"type": "ordering", "items": [
    "The moon landing",
    "Berlin wall fell",
    "First Harry Potter books hit the stores",
    "USA got their first black president"
  ]}
  ```
  ````

  `items` lists the items **in the correct order**. In the editor the items
  are shown in the clean order in the preview and can be edited as one item
  per line in **⚙ Question settings** (or in the focused preview's inline
  list). When a question opens, the items are presented shuffled; players
  drag the ☰ handle of a row (or the row itself; on a phone drag the handle
  or press and hold the row) and drop it where it belongs, then **Submit
  order**. **Scoring** is
  **Only correct order gets points** (`"scoring": "exact"`, default) or
  **Points by correct order items** (`"scoring": "partial"`: points × the
  share of items sitting in their correct position). Ordering questions do
  not use `???` or answer options.
- **Pick a date (📅)** — pick **Question type → Pick a date** (or set
  `"type": "date"` in the hidden `quiz` block). Players pick a date on a
  timeline at the precision you choose:

  ````markdown
  ## When did the Berlin Wall fall?

  ```quiz
  {"type": "date", "precision": "year", "answer": 1989, "min": 1900, "max": 2000}
  ```
  ````

  `precision` is `century`, `decade`, `year`, `month` or `day`; `answer` is
  the correct date (`1989`, `"1969-07"`, `"1969-07-20"`, `"1960s"`, or the
  decade for a century), and optional `min`/`max` set the timeline range
  (a friendly range is derived around the answer when omitted). Players pick
  with a playful animated **calendar scroll-wheel picker** — one wheel per
  part the question asks for (a century question has one century wheel, a
  decade question one decade wheel, a year question one year wheel, a month
  question year + month, a day question year + month + day) that you swipe,
  scroll, or tap to roll, with a big live readout showing the exact date you
  are picking (e.g. *July 20, 1969*), plus − / + step buttons. Picking a
  value in one wheel keeps the rest of the pick (changing the year keeps the
  month and day; a day past the end of a newly chosen month is clamped to the
  last day). On a phone the
  wheels snap row to row with a tick sound and a light haptic buzz; the host
  shows the same wheel picker for the local player (offline presenter shows
  ◀ / ▶ column buttons). The host and phone reveal the correct date and each
  player's distance. **Scoring** is
  **Proximity points** (`"scoring": "proximity"`, default: the closest date
  gets full points and everyone else earns `points × ½ / (1 + distance /
  tolerance)`, where tolerance is half a unit of the chosen precision) or
  **Closest date wins all points** (`"closest"`: the closest guess(es) take
  all points, ties share). Date questions do not use `???` or answers.
- **Memory (👀)** — pick **Question type → Memory (show, then ask)** (or set
  `"type": "memory"` and `"askType"` in the hidden `quiz` block). The
  question first shows some content for a few seconds — an image, a group
  photo, text, video, audio or a chart — and then hides it and asks a question
  about it. Typical use: show a group photo, then ask *How many people wore
  blue shirts?* or *How many people were smiling?*. Write the show content
  before a first `???`, the question between the first `???` and a second
  `???`, and the answer options after the second `???` (for choice
  follow-ups):

  ````markdown
  ![Group photo](assets/group.png)

  ???

  ## How many people wore blue shirts?

  ???

  [ ] 4
  [x] 6
  [ ] 8

  ```quiz
  {"type": "memory", "askType": "single", "showTime": 10, "timeLimit": 20}
  ```
  ````

  - `showTime` (seconds, default 10): how long the show content stays on
    screen. A countdown runs on the host screen and phones; the question and
    answers only appear when it ends. The host can press **Show the question**
    to reveal it early.
  - `askType` chooses what is asked after the show: `single` (default), `multiple`,
    `number` (closest guess), `ordering` (put in order) or `date` (pick a
    date). Everything about the follow-up works exactly like that question
    type — options after the second `???` for `single`/`multiple`, or the
    `answer`/`items`/`precision` settings for `number`/`ordering`/`date` (in
    which case only one `???` is needed and the question follows it).
  - The show content is shown on **both the host screen and phones**; the
    question prompt and answers appear everywhere when the show ends.
  - In the editor, **Question type → Memory** adds **Show time (s)** and
    **Then ask** controls under the type selector, and **⚙ Question
    settings…** has a **Memory** section plus the follow-up's own settings
    (target number, ordering items, date precision/answer, scoring).
- Prompt text supports inline Markdown: `**bold**`, `*italic*`, `~~strike~~`,
  `` `code` `` and links render properly on the host screen, phone and preview
  instead of showing raw stars.
- Answer text is plain text with symbols and emoji.
- The optional hidden `quiz` settings block supports per-question `timeLimit`
  (`0` disables the timer), `answerDelay` (seconds to show the question before
  options become available; `0` is immediate), `scoring` (`partial` or
  `all_or_nothing`), `points`, an optional question `id`, `explanation` and a
  per-question `backgroundImage` asset path override.
- Text-only questions with no `answerDelay` set and no video get an automatic
  reading-time delay: a base 4 seconds, plus a quarter-second per word beyond
  the first five and a quarter-second per 20 characters beyond 40, capped at
  40 seconds. Longer prompts therefore give slower
  readers more time before the answer choices and timer appear. Set
  `answerDelay` explicitly (including `0`) to override it per question, or set
  a page-wide `quiz_default_delay` to override it for the whole quiz.
- Quiz pages use the normal **Baseless block editor** on the left (slash
  commands, media blocks, image/video/audio/chart pickers, drag/reorder) with
  the live quiz preview on the right. Question sections are collapsible and
  reorderable; each section separates prompt/media blocks from a styled
  **Answers** card list (the raw `???` delimiter and settings block are hidden).
  **+ New question** adds a `---` question preset, **+ Answers to last** appends
  the delimiter/answers to the last question, and each section has
  **+ Prompt block**, **+ Answer** and **+ ???** when a delimiter is missing.
  Delete a whole question with the trash button in its question header or the
  **Delete** button in the focused preview.
- Entering a quiz page opens a safe view with the editor and answers hidden.
  Click **Edit quiz** to enter edit mode; **Done editing** hides it again. A newly
  created quiz opens in edit mode directly.
- The preview shows **only the focused question**, just like the Slides preview.
  Focus a question in the editor, click its section header, or use the preview
  **← / →** buttons to switch questions.
- The preview shows **pattern checks**: it warns when a question lacks the
  `???` delimiter, has fewer than two answers or has invalid correct-answer
  counts, and shows **Pattern OK** when every question follows the format.
- **AI assistant:** ask it to create or edit a quiz in Build mode. It loads its
  built-in quiz guide, writes the quiz page (`page_type: quiz`), and runs the
  read-only **Check quiz** (`check_quiz`) tool against the same parser used by
  the editor to confirm the question structure, answer counts, delimiters and
  settings before reporting success.

## Pictures, video, audio and charts in questions

A question prompt can use normal Baseless blocks as well as answer choices:

- An image block (`![Caption](assets/picture.png)`) shows the image on the
  host screen and phones.
- A video block (`[video](assets/clip.webm)`) plays a local video; a link block
  or standalone paragraph URL can play a remote video (YouTube links use the
  privacy-enhanced embed). For YouTube questions you can set the clip start and
  end in the link block’s **✂** popover, in the URL (`t`/`start` and `end`), or
  in the focused question’s **Video starts (s)** / **Video ends (s)** fields
  (question fields override the URL/link range). Quiz YouTube players autoplay
  with minimal chrome (no title/branding, controls/related videos hidden); once
  the video finishes, the player is hidden and answer options appear with the
  timer starting then. While waiting, the host has a **Show answer options**
  button if the player cannot finish.
- An audio block (`[audio](assets/sound.ogg)`) gives players an audio player.
- A `chart` block renders the database chart on the host screen and phones.
- Multiple media blocks can appear in the same question.

## Editing: preview panel and settings dialogs

The right-hand panel is a **preview** of the focused question or round, not a
settings form. The settings that are set once and left alone live in spacious
dialogs:

- **⚙ Quiz settings** (in the preview header) opens the quiz-wide options:
  sound effects, question intro animation, speed bonus, auto-advance,
  auto-advance seconds, default timer, default options delay, default scoring,
  shuffle questions, shuffle answers and the background image. The collapsed
  summary next to the button shows the current state (🔊/🔇, timer, scoring,
  auto-advance).
- **⚙ Question settings…** (on the focused question preview, next to
  **Question type**) opens this question's options: timer, options delay,
  points, scoring, video start/end, ordering items, date precision/answer/
  range and the per-question background image.
- **⚙ Round settings…** (on a round separator's preview) opens the round
  title, auto-resume time, round icon and background.

The preview itself stays compact: the prompt, answers/items/date, pattern
checks, **← / →** to switch items, **Delete**, **Shuffle answers**,
**Done editing**, **Test from here**, **Test quiz**, **Single player** and
**Present**. Use the browser-style **Done** button or **Escape** to close a
dialog.

## Testing a quiz and simulating players

- **Test from here** (preview header) opens **test mode** starting at the
  focused question (or the first question after the focused round separator)
  — no need to start the quiz from the beginning or join from a phone.
  **Test quiz** runs the whole quiz in test mode.
- Test mode is a local host presentation (no LAN sharing, no QR code) that
  starts with simulated players (Ada, Grace…) already in the lobby. The
  **🧪 Test mode** bar at the bottom lets you **Simulate all answers** (each
  simulated player answers the open question), **Wrong answers** (they answer
  wrongly), **+ Simulated player** (add another bot) and **Test this question
  again** (restart the test at the question you started from). You can also
  click an answer / drag the items / pick a date on the host screen yourself
  to play one question, then press **Reveal answers** to see the results and
  scoreboard exactly as players would. Simulated players use the same room
  logic as phones, so scoring, speed bonus, proximity points and the final
  podium all behave as in a real game.

## Round separators

Break a quiz into rounds with a **round separator**: a title card (like a
slide title with a break) shown before the first question of a round.

````markdown
---

## Round 1 — Warm-up

Easy questions to get going.

```quiz
{"round": "Round 1 — Warm-up", "roundTime": 0}
```

---

## First question of the round?

???
[x] Yes
[ ] No
````

- The separator is its own section between `---` lines: heading/subtitle blocks
  plus a hidden `quiz` block with `round` (the round title) and `roundTime`.
- **Manual by default** (`roundTime` 0 or omitted): play pauses on the round
  title card until the host presses **Start** on the host screen.
- **Vote to continue** — on a manual round card, players on their phones can
  press **Ready to continue**. Anyone can trigger it; when every player in
  the room is ready the quiz moves on to the first question of the round
  (before the host presses Start). The host and phones show how many players
  are ready, and the host screen shows a ✓ beside each ready player. This is
  on by default (`quiz_round_vote: true`); turn it off in **⚙ Quiz settings →
  Players can vote to continue rounds** to make the round wait for the host
  only (the page property is `quiz_round_vote`).
- Set `roundTime` to a number of seconds (for example `10`) to **auto-resume**
  after that time; the host can still start the round early. A countdown shows
  on the host and phones.
- In the quiz editor, use **+ Round separator** in the block-add row (it is
  appended to the end of the quiz). Round sections show a 🎬 badge and can be
  reordered or deleted like questions; selecting one shows its own preview
  panel (separate from question configuration) with a **⚙ Round settings…**
  button for the **Round title**, **Resume after (0 = manual)**, **Round
  icon** and **Background image**.
- **Icon and background**: the round settings block also accepts `icon` (an
  emoji such as `🎉`, or a Tabler icon name like `material:flag`; defaults to
  🎬) and `backgroundImage` (a workspace image asset path, for example
  `assets/party.jpg`) plus `backgroundDim` (0–100, how dark to dim the image,
  default 35). The **Round icon** button opens the same icon picker as page
  icons (emoji, Tabler icon or image); **Background image** chooses from the
  Media library with a **Darken background** slider. The image and dim apply
  only to the round title card on the host and phones.
- **⚙ Round settings…** on the round preview edits the title, resume time,
  icon and background; **⚙ Quiz settings** in the preview header edits the
  quiz-wide options (sound, intro animation, speed bonus, auto-advance,
  default timer, delay, scoring, shuffling, background). **Test from here**
  opens test mode at the focused question (or the first question after the
  focused round separator) with simulated players, without replaying the
  earlier questions.

## Delay and video examples

### Think-then-answer delay

Use the per-question `answerDelay` setting to show the prompt first and reveal
the answer choices a few seconds later. The timer starts only when the options
appear:

```markdown
## Which planet is closest to the Sun?

???
[x] Mercury
[ ] Venus
[ ] Earth

```quiz
{"timeLimit": 20, "answerDelay": 5, "points": 1000}
```
```

You can also set a page-wide default with **Default options delay (s)** in the
quiz preview, or `quiz_default_delay: 3` in the page properties. A question's
own `answerDelay` overrides that default; when neither is set, text questions
use the automatic reading-time delay described above.

### Local video question

Upload a video to the workspace and put the `[video](assets/...)` line before
the `???` delimiter. On the host screen the video plays while the question is
shown; phones only show the answer buttons and a “Look at the host screen”
message. A short `answerDelay` works well here when you want players to watch
before answering:

```markdown
## Which dance is this?

[video](assets/clip.webm)

???
[x] The floss
[ ] The robot
[ ] The worm

```quiz
{"timeLimit": 20, "answerDelay": 8, "points": 1000}
```
```

### YouTube or remote video question

Put a YouTube link or a direct `.mp4`/`.webm` URL on its own line before `???`.
The host embeds a privacy-enhanced YouTube player (or plays the remote video).
Use `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30&end=75` in the URL, or
set **Video starts (s)** / **Video ends (s)** in the question preview to clip
the video and reveal the answer options once the clip finishes:

```markdown
## Which film is this scene from?

https://www.youtube.com/watch?v=dQw4w9WgXcQ

???
[x] The right film
[ ] Another film
[ ] A third film

```quiz
{"timeLimit": 0, "answerDelay": 4, "points": 800}
```
```

For a multi-answer video question, mark two or more answers with `[x]` and add
a short `answerDelay` if players should watch the clip before choosing.

## Quiz settings

Open **⚙ Quiz settings** in the preview header (the settings are set once
and edited in one dialog; the preview header keeps a short summary):

- **Sound effects** toggles the bundled short effects (start, submit, correct,
  wrong, time up, results).
- **Question intro animation** (page property `quiz_intro_animate`, on by
  default) plays a transition card in the middle of the host screen and on
  phones when a question opens, announcing what type of question is coming:
  **Single answer**, **Multiple answers**, **Closest number**, **Put in order**
  or **Pick a date**. The card pops
  in, holds and animates out for about 2.2 seconds; while it plays the answer
  options are withheld and the question timer has not started yet — the
  timer (and any answer delay/video wait) only begins once the card is done, so
  a full timer runs after it. Set `quiz_intro_animate: false` (or toggle it
  off) to go straight to the question.
- **Players can vote to continue rounds** (`quiz_round_vote`, on by default)
  lets players press **Ready to continue** on a round title card; when
  everyone is ready the quiz moves on without waiting for the host. Turn it
  off to make rounds wait for the host's **Start** button only.
- **Speed bonus** scales earned points by remaining time (on by default).
- **Auto-advance** moves to the next question after results (on by default).
- **Shuffle questions** (`quiz_shuffle_questions`) shuffles the question order
  when a room starts.
- **Default timer** sets the page default in seconds; `0` means no timer.
- **Default options delay** sets how many seconds a question is shown before
  answer options appear (the timer starts when options open). Each question can
  override it with **Options delay (s)** in the preview.
- **Default scoring** is `partial` credit (each correct answer earns a share
  of the points; wrong choices do not subtract) or `all_or_nothing` (only the
  exact correct set earns points).
- **Shuffle answers** (page property `quiz_shuffle_answers`) randomizes answer
  option order when a room starts; the AI assistant sets this automatically on
  quizzes it creates. `quiz_shuffle_questions` likewise shuffles question order.
  While editing, the **Shuffle answers** button in the preview header shuffles
  the answer options of every question right away and saves the new order into
  the page Markdown; correct answers stay correct.
- **Answer colors** are shared across the host and phone screens: each option
  keeps the same color (blue, orange, purple, teal) and letter on every screen,
  so players can match their phone buttons to the host's choices. The prompt is
  shown on phones too, and answer buttons animate when selected or revealed.
- **Background image** — choose an image from the Media library (or upload a
  new one) to use as a dimmed background for the host presentation and phone
  screens. **Remove** returns to the plain theme background. Stored in the
  page property `quiz_background`.
- **Per-question background** — each question's **⚙ Question settings…**
  dialog has its own **Background image** control (**Choose** / **Change** /
  **Clear**). A question image overrides the quiz background while that
  question and its scoreboard are shown, then later questions fall back to
  the quiz background. Stored in the question’s hidden `quiz` settings as
  `backgroundImage`.

A question prompt is a headline followed by regular paragraphs: the first
prompt block is styled as the big question headline and any following
paragraphs appear as smaller body text. The host presentation card is a CSS
container: its content (headline, paragraphs, media, timer, answer options)
scales from the card's own size using container query units, so it always fits
the available screen space without scrolling — media takes the leftover height,
and the options grid picks its column count from the card width. The **Skip
wait** button (during the pre-options answer delay) and **Show answer options**
(during a video wait) reveal the options and start the timer immediately.

Timer, speed bonus, auto-advance, sounds and colour theme follow the active
Baseless theme by default; a page property `quiz_theme` can lock the quiz to one
of the built-in colour themes like slides.

On the join screen players pick a colour and an emoji: a short curated list is
shown first and the search field filters every emoji (same keyword data as the
desktop page-icon picker). The host lobby also has a **Join as a player** button
that opens the same page icon emoji picker (every emoji with keyword search) so
the presenter can play along from the big screen with a name and emoji. Round
separators choose their icon from the same emoji/icon picker used for page icons.

## Hosting from the desktop

Click **Present** in the quiz preview panel. Present automatically turns on
LAN sharing for the quiz and creates a fresh quiz room, then the fullscreen
host lobby shows the quiz **name in big**, the join **URL and passcode**, the
players already in, and the **QR code** in a right-hand column.
When a question opens, an intro transition card appears in the middle of the
screen (and on phones) announcing the question type — **Single answer**,
**Multiple answers**, **Closest number**, **Put in order** or **Pick a date**.
It animates in and out over ~2.2 seconds; the options and
the question timer only start once it is done.
Use **Single player** (in the quiz preview or locked quiz view) to run the quiz
locally without LAN sharing or phones: answer options are clickable (or press
their letter keys **A–H**), a single-answer pick submits right away (there is
no submit button — **Enter** submits a multiple-answer selection), the timer
and scoring work as usual, each question shows its scoreboard, and the final
screen shows your total score and congratulates you. The host
lobby lists every joined player. During a question the host and phones show
what the question asks, then (when an options delay is set) a get-ready
countdown before choices appear, plus the countdown timer once choices open.
The host question screen shows who has answered and how many players remain;
when every joined player has answered the question advances to results
automatically. Phones show only the answer buttons and expectation for the
open question — the question prompt and media stay on the host screen. After
each question the results screen shows a **question summary** next to the
scoreboard: the correct answer, how many picked each option (a bar and count
per answer) and which players (colour dot + emoji + name) chose each one.
Closest-number questions show the target and everyone's guess with the
distance; ordering questions show the correct order and each player's
arrangement with the items in the right place highlighted; date questions
show the correct date and each player's pick with how far off they were. The scoreboard counts up points for each player, rows reorder into
leader order, and players in the lead wear a crown above their larger emoji.
When auto-advance is enabled, a countdown progress bar runs along the bottom
of the screen until the next question opens. The final screen celebrates the
top three like a sports podium — third place, then second, then the winner
with confetti — and then shows the rest of the players and their points. The
host can start, reveal/lock early, advance or finish at any time;
Space/Right/Enter advance and Escape closes.

## Playing on phones over LAN

1. Make sure the phone is connected to the **same Wi‑Fi/LAN network** shown on
   the host lobby (the lobby announces the Wi‑Fi name / network interface and
   address). If the host firewall blocks the port, the lobby shows **Allow
   phone connections…** — click it and confirm the system permission prompt.
   Then scan the QR code with the phone camera (the QR embeds the passcode) or
   type the shown URL and passcode into the browser.
2. The join screen shows the **name of the quiz** clearly at the top. Players
   enter their name, pick a player colour and tap the single **emoji button**
   to open the emoji picker (search + the full scrollable emoji grid), then
   join the lobby.
3. **Room passcode** is the six-character code shown on the host screen/QR (when
   joining from the QR link it is embedded and the field is hidden). The room
   passcode is the only secret a quiz asks for — even when a LAN sharing
   password is configured in Workspace settings, joining a quiz never asks for
   the workspace sharing password (that password only gates shared workspace
   pages and languages).
4. The host starts the quiz; phones update automatically through live server
   events. The question prompt and media are shown on the host screen; phones
   show the answer cards only (with clear one-answer / multiple-answer
   guidance — tapping a single answer submits it immediately; date questions
   open the animated calendar scroll wheels; number questions the number
   pad/slider), the countdown, a results screen with the question summary (the
   correct answer, the answer distribution and who chose what) and the
   scoreboard with crowns for leaders and larger emojis, the auto-advance
   progress bar, their score and the final podium celebration (third, second,
   winner one by one, then the rest) with confetti.

Quiz room state — players, answers, timers, scores and live connections — lives
only in memory for that game. It is cleared when the host finishes/stops,
removes the share, stops sharing, switches workspace or quits Baseless. Nothing
about players or results is saved to the workspace.
