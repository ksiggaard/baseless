# Quiz walkthrough (step-by-step review)

A repeatable way to walk through the quiz experience one stage at a time and
review both the desktop host and the external phone player, collecting
feedback as you go.

## Run

```bash
# One command: launches the app with remote debugging on dev-workspace (CDP 9333)
# and walks the first quiz in the dev workspace, pausing after each stage.
node scripts/quiz-walkthrough.mjs

# Pick a quiz, two simulated phones (headless Chromium), and also show the
# phone browser windows on screen so you can click them yourself:
node scripts/quiz-walkthrough.mjs --quiz "Musikquiz 2022–2026" --players 2 --phone-browser
```

At every stage the script prints what the host is showing and waits for you to
press **Enter** to continue. Anything you type before Enter is recorded as
feedback for that stage and written to `/tmp/opencode/quiz-walkthrough-notes.md`
at the end.

Stages:

1. **Open the quiz page** — opens the quiz in a new tab through the fuzzy finder.
2. **Quiz page (view / edit)** — the locked view (answers hidden) and the editor
   + live preview with the quiz options.
3. **Presenting: host lobby + QR** — Present starts LAN sharing, the room and
   the QR code; the join URL and passcode are printed for a real phone on the
   same Wi-Fi.
4. **Players joined** — external phone clients (`--players`, default 1) join
   the lobby with the QR URL so the roster fills in.
5. **Per question** — the intro card (question type), then the question with
   options/timer (phones answer; the question auto-locks once everyone has),
   then the results scoreboard. Round separators and final results are included.
6. **Final results** and **Done**.

## Ways to watch the external player

- **Real phone / another computer**: open the printed join URL (with passcode)
  from any device on the same Wi-Fi network while the walkthrough is paused at
  the lobby or any later stage.
- **Simulated phone (default)**: a headless Chromium joins the room, answers
  each question when the options open, and the script reports what it sees
  (`progress` + visible stage text). `--players 2` joins several.
- **Visible phone browser**: add `--phone-browser` to launch Chromium windows
  for the simulated players instead of headless, so you can tap through them.
  Use `--answer hold` to have them join but not answer automatically (you
  answer on the phone window).
- **Host as a player**: use **Join as a player** in the host lobby to play on
  the big screen without a phone.

## Options

| Flag | Meaning |
|---|---|
| `--quiz "<title>"` | Which quiz page to open (default: first quiz in the workspace) |
| `--workspace <dir>` | Workspace to launch (default `dev-workspace`) |
| `--port <n>` | CDP port (default `9333`) |
| `--attach` | Attach to an app already started with `--remote-debugging-port=<n>` instead of launching one |
| `--players <n>` | External phone clients to spawn (default 1; 0 = none) |
| `--phone-browser` | Show the simulated phone windows instead of headless |
| `--answer auto\|hold` | Phone clients answer automatically (default) or only join |
| `--delay-ms <n>` | Settle delay after host actions (default 700) |
| `--no-pause` | Run through without waiting for Enter (closes the app afterwards) |

To drive your own running app instead of launching one: start it with
`BASELESS_ROOT=$(pwd)/dev-workspace npm start -- --prod --remote-debugging-port=9333`
and run `node scripts/quiz-walkthrough.mjs --attach`.

## What it is not

The walkthrough does not assert pass/fail — it is a review aid (the
assertion-based coverage lives in `test/quiz-*.test.ts` and the E2E suite, see
`docs/e2e-testing.md`). Your typed notes plus the run log are the output.
