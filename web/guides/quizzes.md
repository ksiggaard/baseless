---
title: Quizzes
order: 12
summary: Build quiz pages in markdown, pick from six question types, test with simulated players, and host live rooms that phones join with a QR code.
---
# Quizzes

A **Quiz** page is presented on the desktop screen while players answer from their phones on the same local network. You author questions as ordinary blocks with a little markdown; the app handles timers, scoring, the scoreboard and the podium.

## Creating a quiz

Create a **Quiz** from **New page → Quiz**, or switch a page with **Page type → Quiz**. Questions are separated by standalone `---` lines. Write the question prompt, then a `???` line, then the answers as to-do lines — `[x]` marks a correct answer and `[]` a wrong one:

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

One `[x]` creates a **single-answer** question (answering submits immediately); several create a **multiple-answer** question with a **Submit answers** step. Prompts can contain any blocks — images, video, audio, charts, links. An existing quiz page opens safely with answers hidden; click **Edit quiz** to edit and **Done editing** to hide them again.

## Question types

Pick the type in the question preview under **Question type**, or set `"type"` in the hidden `quiz` block.

### Single answer and multiple answers

The default types described above. Each question has a **timer** (0 = off), an optional **options delay** before answers appear, **points** (default 1000) and **scoring**: **Partial credit** (matched correct answers earn a share of the points) or **All or nothing**.

### 🎯 Closest number

A numeric target instead of options. Players type or step a guess; the closest wins. Set `answer`, optional `unit` (like `%`), `step`, `min`/`max`, number formatting (thousands separator, decimals) and the input style (**Stepper** or **Slider**). Scoring is **Closest wins all** (ties share) or **Proximity points** (half as far, half the points).

```quiz
{"type": "number", "answer": 2007, "step": 1, "min": 1990, "max": 2020}
```

### 🔢 Put in order

Players rearrange shuffled items into the correct order. List the items in the correct order:

```quiz
{"type": "ordering", "items": ["The moon landing", "The Berlin wall fell", "The first smartphone"]}
```

Scoring is **Only correct order gets points** or **Points by correct order items** (a share for each item in its right place).

### 📅 Pick a date

Players pick a date on a scroll-wheel timeline at a chosen precision — `century`, `decade`, `year`, `month` or `day`. Set the `answer` and optional `min`/`max` range. Scoring is proximity or closest.

```quiz
{"type": "date", "precision": "year", "answer": 1989, "min": 1900, "max": 2000}
```

### 👀 Memory

Shows some content on the host **and phones** for a few seconds, hides it, then asks a question of any of the other types. Set the **show time** (`showTime`), the content before the first `???`, the question between the two `???` lines, and the answers after the second.

## Quiz, question and round settings

- **Quiz settings** (gear in the preview): sound effects, question intro animation, speed bonus, auto-advance and its delay, shuffle questions, shuffle answers, default timer, default options delay, default scoring and a background image.
- **Question settings**: timer, options delay, points, scoring, video start/end, background image, and the type-specific fields.
- **Round separators**: a section between `---` lines becomes a round title card (with an optional icon and background). A round is manual by default — the host clicks **Start** — or **Players can vote to continue**: when all players press **Ready to continue**, the next round begins. A round can also auto-resume after a set time.

## Testing and presenting

**Test quiz** or **Test from here** runs a local host presentation with simulated players (Ada, Grace…) so you can try scoring, speed bonuses and the podium without phones. A test bar lets you simulate all answers, wrong answers or add another simulated player.

**Present** creates a live room: LAN sharing starts automatically and the host screen shows the quiz name, join URL, passcode and QR code. Players scan it, pick a name, colour and emoji, and play. Each question shows a short intro card before the timer starts; after the timer a results screen shows the right answer, who chose what and the scoreboard, then advances automatically. Number, ordering and date questions show everyone's guesses with how far off they were. At the end the top three stand on a podium.

Prefer no phones? **Single player** runs the quiz locally with keyboard answers (A–H). Room state is held in memory only and is never saved into the workspace.

## Quiz authoring reference

The hidden ```` ```quiz ```` block accepts these fields: `type` (`single`, `multiple`, `number`, `ordering`, `date`, `memory`), `askType` (the follow-up question type for memory), `showTime`, `items`, `precision`, `answer`, `unit`, `step`, `min`, `max`, `thousands`, `decimals`, `input` (`stepper`/`slider`), `timeLimit`, `answerDelay`, `scoring`, `points`, `round`, `roundTime`, `icon`, `backgroundImage`, `backgroundDim`, `videoStart`, `videoEnd` and `id`. You can also edit most of them visually; the block stays hidden in the editor.
