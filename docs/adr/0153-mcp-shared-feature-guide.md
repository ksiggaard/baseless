# ADR-0153: Share the AI feature playbook (skills) with MCP via a generated guide

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0035 (MCP server), ADR-0095 (AI progressive feature guide), ADR-0117 (MCP read expansion + write tools)

## Context

The in-app AI assistant gets a progressive-disclosure feature playbook
(`electron/ai-feature-guide.js`) loaded through the read-only
`read_feature_guide` tool. Its `quizzes` topic was kept current through the
0.2.92 quiz work: question markdown, `???` delimiter, single/multiple
answers, closest-number (`type: "number"`), put-in-order (`type: "ordering"`),
pick-a-date (`type: "date"`), round separators (`round`, `roundTime`, icon,
background), test mode with simulated players, the settings dialogs, number
formats and page settings.

MCP clients (`baseless-core --mcp`) had no equivalent: no `read_feature_guide`
tool, no quiz guidance in its `initialize` instructions, and generic
`create_page`/`update_page` descriptions. MCP clients could open quiz pages
but had no way to learn how to author the new quiz features, so they would
have to guess the Markdown and `quiz` block JSON.

The playbook content lives in JavaScript (shared with the renderer), while
the MCP server is Rust; built-in guides must be available offline in the
packaged app (no files outside the binary).

## Decision

- Make `electron/ai-feature-guide.js` the single source of truth and generate
  `core/src/ai_feature_guide.json` from it with
  `scripts/build-ai-feature-guide.mjs` (`npm run build:ai-feature-guide`):
  the list of topics (`id`, `title`, `summary`, full `content`) plus the
  compact index string.
- Add `core/src/ai_feature_guide.rs` (embedded with `include_str!`) and a new
  read-only MCP tool `read_feature_guide` that mirrors the in-app tool: no
  topics returns the topic list, `topics: ["quizzes", ...]` returns the guide
  sections, unknown ids are reported alongside valid ones, and an unknown-only
  request is a clear error naming the available topics.
- Advertise the tool as read-only and available without the write gates. Update
  the MCP `initialize` instructions and the `create_page`/`update_page` write
  tool descriptions to mention `read_feature_guide` and quiz authoring (the
  `page_type: "quiz"` property, `---` separators, `???` answers, the new
  question types and round separators), matching the in-app tool descriptions.
- Update `docs/guide/docs/09-ai.md` (MCP read tools) and pin the quiz skill and
  the generated JSON with drift and behaviour tests:
  `test/ai-feature-guide.test.ts` (quiz topic covers the new features; the
  committed JSON equals the generator output) and `core/tests/mcp_server.rs`
  (`read_feature_guide` serves the quiz skill, topic list/errors, instructions
  and tool descriptions).

## Consequences

- Positive: MCP clients get the same up-to-date authoring skills as the
  assistant, including all new quiz features, offline and versioned with the
  app; one place to update guide content (the JS playbook) — a drift test fails
  the build if the generated JSON is stale.
- Negative / costs: `core/src/ai_feature_guide.json` is a generated file
  (~63 KB) tracked in the repo and must be regenerated when the AI guide
  changes; the Rust side has no quiz-specific validation tool (the in-app
  `check_quiz` uses the renderer quiz parser).
- Invariants: `read_feature_guide` is read-only, never mutates the workspace,
  and is independent of write gates; guide content contains no user data.

## Alternatives considered

- **Duplicate a shorter quiz guide in Rust:** drifts from the AI guide and
  breaks the "one skill source" rule; rejected.
- **Have the Rust MCP server read `electron/ai-feature-guide.js` at runtime:**
  unavailable in the packaged app and couples the core to the Electron app
  bundle layout; rejected.
- **Add MCP quiz validation (`check_quiz`):** requires porting the JS quiz
  parser into Rust; deferred until a core-side validator exists.
