# ADR-0148: Quiz join is passcode-only and the host can join as a player with the page emoji picker

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** Casper / Baseless maintainers

## Context

Quiz rooms are gated by their own per-room six-character passcode
(ADR-0135). The phone join screen nevertheless revealed a **Sharing password**
field whenever the workspace LAN server had a sharing password configured
(ADR-0133), and `/api/join` verified that password before the passcode. The
sharing password is a *workspace page* gate; requiring it for a quiz meant
players had to enter two secrets, one of which the host never shows on the
lobby screen. The user asked for presenting a quiz to ask only for the room
passcode.

Separately, the host lobby only allowed the presenter to start the quiz; to
play along, the presenter had to open a second device. The user asked for the
join emoji picker used by page icons to be available when presenting.

## Decision

- **Passcode only:** `/api/join` skips the workspace sharing password check for
  quiz shares (`share.kind === "quiz"`); the room passcode remains mandatory.
  Quiz responses (`/api/join`, `/api/session`, `/api/quiz/join-info`) no longer
  include `passwordSet`, and the phone join screen no longer has a password
  field. Non-quiz shares keep the existing password policy unchanged.
- **Host joins as a player:** the host lobby (LAN presenter mode, and local
  presenter mode) shows **Join as a player**. It opens the shared page-icon
  picker in emoji mode (`openEmojiPicker` in `electron/renderer/features/icon-picker.js`,
  same `ALL_EMOJIS` list and keyword search), asks for a name, and adds the
  presenter as a normal player (`host-local`) in the room. During questions
  the host screen shows clickable answer options (or the number/slider input),
  a **Submit answer / Lock in my guess** button and A–H / Enter keyboard
  shortcuts, exactly like single-player mode, while the host controls
  (Reveal answers, Next, Finish) stay visible. The host-local player is listed
  on rosters, included in answers, scoring, leaderboards and final results.
  LAN players keep answering on their phones as before.

## Consequences

- Positive: one secret per audience — phones need only the room passcode; the
  host can play along without another device; the emoji choices come from the
  same picker/keywords as page icons.
- Negative / costs: the host-local player is an in-memory room player, so it
  disappears when the room is closed like any LAN player; the host screen shows
  the selected answer highlight for the host player only.
- Invariants: `test/quiz-web.test.ts` pins that quiz join ignores a configured
  sharing password and never exposes `passwordSet`; `test/quiz-ui.test.ts`
  pins the passcode-only join HTML/client and the `openEmojiPicker` wiring.

## Alternatives considered

- Keep asking for the sharing password but pre-fill it: rejected — still a
  second secret on every phone and it is not the quiz's secret.
- Let the host join through the phone URL in an in-app browser window:
  rejected — splits the presentation over two windows and the host would need
  to type the passcode; an in-room local player is simpler and uses the same
  room model.
