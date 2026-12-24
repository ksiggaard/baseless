# ADR-0031: Optional AI assistant with local chats, synced workspace AI files and confirmations for destructive tools

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Baseless should offer an optional AI assistant that knows the current app
context and can operate across the whole workspace, including multi-step
flows (creating pages/databases and filling them in, navigating views, etc.).
It must never run destructive actions without explicit confirmation. The
assistant must stay optional and off by default, work with an API key or with
an installed Claude Code CLI, keep chat transcripts out of Git, and separate
workspace-level AI instructions/memory/skills (which can be shared through
Git) from private client memory about the user.

The app has no AI dependencies, the renderer is vanilla JS with no filesystem
access, and Electron main already owns per-install preferences, workspace
metadata and the core protocol bridge.

## Decision

- **Opt-in, off by default:** Settings gets an **AI** tab backed by
  `electron/ai-prefs.js` and `<userData>/baseless/ai-prefs.json`. Preferences
  are `{enabled, provider, model, baseUrl, apiKey}`. Enabling validates the
  selected provider. Supported providers: Anthropic Messages API, OpenAI Chat
  Completions, DeepSeek (OpenAI-compatible at `https://api.deepseek.com`,
  default model `deepseek-chat`), an OpenAI-compatible base URL, and Claude CLI
  (`claude -p --output-format json --tools "" ...`).
- **API key handling:** the API key never reaches the renderer. Main encrypts
  it with Electron `safeStorage` when available (falling back to a local
  encoding in environments without OS keychain support), writes the prefs
  file with mode `0600`, and exposes only `hasApiKey` in `publicAiPrefs`.
- **Provider adapters:** `electron/ai-providers.js` maps the internal message
  shape (text, assistant tool calls, tool results) to Anthropic/OpenAI
  requests and parses responses/tool calls. The Claude CLI path disables its
  built-in tools (`--tools ""`, `--safe-mode`, `--strict-mcp-config`,
  `--no-session-persistence`, `--permission-mode plan`) and asks for the same
  JSON tool-call protocol so every action still goes through Baseless.
- **Local chats only:** transcripts are stored in
  `<workspace>/.baseless/ai/chats.json` (`readAiChats`/`writeAiChats`).
  `.baseless/` is already excluded from Git by the Git workspace manager, so
  chats are never committed or synced. The chat panel lets the user switch
  between local chats, start a new one, or delete one after confirmation.
- **Workspace AI files (syncable):** `ai/instructions.md`, `ai/memory.md` and
  `ai/skills/<slug>.md` live at the workspace root under `ai/` (not
  `.baseless/`), so Git sync can share them. `electron/ai-workspace.js`
  validates skill slugs, writes atomically, and refuses workspace AI writes
  when `workspace.json` is `readonly`. The Library view has an **AI
  workspace** card with editors for instructions, workspace memory, skills
  and personal memory.
- **Client memory (private):** personal memory about the user lives in
  `<userData>/baseless/ai-client-memory.md`, outside the workspace, and is
  never synced. The assistant can update workspace memory and client memory
  through tools.
- **Modes:** `electron/ai-modes.js` defines four modes: **Chat** (read-only
  comment and lookups), **Lookup** (read-only research with Markdown tables of
  links, including internal `baseless://page|database/<id>` links), **Edit**
  (only minor edits inside the current context; explains changes first and asks
  confirmation for each edit), and **Build** (broad workspace authoring).
  Main filters the tools sent to the provider by mode; the renderer enforces
  the same allowlist against tool calls, including a context check for Edit
  mode, and prompts the model with the mode rules.
- **Rich replies:** the assistant is instructed to reply in Markdown. Assistant
  messages are rendered to safe HTML by `electron/renderer/ai-markdown.js`
  (headings, lists, task lists, tables, blockquotes, links, inline and fenced
  code) with raw HTML escaped and only `http(s)`/`mailto` links allowed; user
  messages stay plain text.
- **Always-current context:** the renderer builds a context snapshot on every
  assistant turn (`electron/renderer/ai-context.js`) containing the workspace
  overview/sidebar, open tabs, current page markdown/properties or database
  columns/views with a capped row preview, git status and revision mode.
  `electron/ai-prompt.js` embeds it in the system prompt together with
  workspace instructions, workspace memory, skills and client memory.
- **Agent loop & tools:** `electron/ai-tools.js` defines the shared tool
  catalogue and schemas. The main process only talks to the provider; the
  renderer executes tools through the existing core protocol (`api.request`),
  reloads the workspace after mutations, and loops up to 12 steps per user
  message so the model can complete entire flows. Read tools cover workspace
  info, pages, databases, search and SQL; write tools cover pages, databases,
  columns/options, rows/cells, views, elements, sidebar sections, workspace
  settings and AI files.
- **Destructive confirmation:** `toolRequiresConfirmation(name, args)` marks
  deletions (element/row/column/view/option/section/skill), asset cleanup and
  `update_page` with `mode: "replace"` as destructive. Before executing such
  a call the renderer pauses the loop and shows an **Allow once / Deny** card
  with the tool description and arguments. Denial is returned to the model as
  a failed tool result; the tool never runs. Closing the panel also resolves
  a pending confirmation as denied. Read-only workspaces and locks remain
  enforced by the core.
- **No core protocol or workspace format changes:** no Rust protocol commands
  or migrations are added; the assistant is a shell feature over existing
  commands and workspace files. The bundled guide gets an **AI assistant** page
  (`docs/guide/docs/09-ai.md`).

## Consequences

- Positive: no AI code or network calls happen unless enabled; API keys stay
  in main; chats cannot leak into Git; workspace instructions/memory/skills
  travel with the workspace while personal memory stays local; Claude CLI is
  usable without an API key; every destructive action is explicitly gated.
- Negative / costs: main-side provider calls are not streamed (the panel shows
  a thinking indicator); skills/instructions are injected into the prompt
  (clipped) so very large collections consume tokens; `ai/` is an extra
  top-level folder in workspaces; the renderer must rebuild context each turn.
- Invariants/tests: `test/ai-prefs.test.ts`, `test/ai-workspace.test.ts`,
  `test/ai-tools.test.ts`, `test/ai-context.test.ts`,
  `test/ai-providers.test.ts`, `test/ai-prompt.test.ts` and
  `test/ai-ui.test.ts` pin defaults, key secrecy, git/local separation,
  destructive classification, provider mapping, context clipping and UI/IPC
  wiring; `core/tests/guide_docs.rs` pins the new guide page.

## Alternatives considered

- **Run the agent loop in main:** rejected for now because app navigation,
  current selection and confirmations live in the renderer; keeping tool
  execution there avoids duplicating UI state and lets the same core bridge
  enforce read-only/locks.
- **Store all AI files under `.baseless/`:** rejected because `.baseless/` is
  never synced; workspace instructions/memory/skills must be shareable.
- **Let Claude CLI use its own tools:** rejected because it could edit files
  or run commands without Baseless confirmations; its built-in tools are
  disabled.
- **Store chats in the workspace root or in userData only:** rejected; local
  per-workspace `.baseless/ai/` keeps chats close to the workspace while still
  excluded from Git; client memory uses userData for cross-workspace context.
- **Require confirmation for every write:** rejected as too noisy; only
  destructive actions and page-content replacement pause for confirmation.
