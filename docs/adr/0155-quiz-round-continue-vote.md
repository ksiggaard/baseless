# ADR-0155: Players can vote to continue a quiz round card

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0145 (round separators), ADR-016? (via 0148/0150 quiz presentation polish)

## Context

Round separator cards pause a quiz between rounds until the host presses
**Start** (or auto-resume after `roundTime`). During a break players waiting on
their phones had no way to move on without the host; often everyone is ready
before the presenter notices.

## Decision

- **Vote to continue**: on a round card, players can press **Ready to
  continue** on their phone. Anyone can vote; the vote is per player and
  idempotent. When every player currently in the room has voted, the room
  continues the round automatically (same path as host Start →
  `finishRound`). Removing a player re-checks the votes (if everyone left has
  voted, the round continues).
- **Room** (`quiz-room.js`): `roundVotes` set reset when a round opens, ends,
  starts or is disposed; `voteRound(playerId, at)` returns `{ok, duplicate?,
  continued?}`; `removePlayer` re-evaluates; `roundInfo` gains `voteEnabled`,
  `votes`, `playerCount`; `hostState` players gain `votedRound` during a
  round; `playerState.you.votedRound` tells the phone whether it voted. The
  host's Start command is unchanged.
- **Setting**: page property `quiz_round_vote` (default **true**), normalized
  as `settings.roundVote`. When false, `voteRound` is rejected and no vote UI
  is shown — rounds wait for the host only (or `roundTime`). A **Players can
  vote to continue rounds** toggle lives in **⚙ Quiz settings → Experience**.
- **Server** (`web-server/server.js`): `POST /api/quiz/vote-round` (session
  player, CSRF/origin-guarded like `/api/quiz/answer`) calls `room.voteRound`
  and notifies the room; state flows through the existing state endpoints.
- **Host UI**: the round card shows a vote progress line ("N of M players
  ready to continue") and a roster chip with a ✓ beside each ready player;
  hint text mentions voting. **Phone UI**: a **Ready to continue** button
  (disabled after voting, "✓ Ready — waiting for the others") and a vote
  count line; the round card copy mentions voting when enabled.
- Docs: `docs/guide/docs/11-quiz.md` (round separators + quiz settings),
  `docs/guide/docs/09-ai.md`, AI feature guide + shared MCP guide JSON.

## Consequences

- Positive: rounds move on as soon as everyone is ready, without host
  intervention, while the host can still start early; opt-out restores the old
  behaviour per quiz. No new storage; state is ephemeral like the rest of the
  room.
- Negative / costs: one more small player route + state fields; players can
  no longer linger on a break once everyone has voted (expected).
- Invariants: a vote never advances past the first question of the round;
  disabled voting leaves the host Start behaviour untouched; a duplicate vote
  does not change state or revision.

## Alternatives considered

- **Host-only Start:** the status quo; rejected because players cannot signal
  readiness.
- **Majority vote / single button by the host only:** rejected in favour of
  "everyone ready" (all players) matching the request and avoiding majority
  disputes.
- **Voting on every phase (questions, results):** out of scope; only round
  cards.
