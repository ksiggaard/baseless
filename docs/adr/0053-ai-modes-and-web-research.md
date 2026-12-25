# ADR-0053: OpenCode/Claude-Code-style assistant modes with web research and Shift+Tab cycling

- **Status:** accepted (Web mode write scope updated by ADR-0054)
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Supersedes:** the mode definitions in ADR-0031 (the rest of ADR-0031 stays in force)

## Context

The assistant had four equal-width tab buttons (Chat, Lookup, Edit, Build).
That was visually heavy, did not match the compact mode cycling of OpenCode
(Plan/Build) and Claude Code (Plan/permission modes), and offered no way to
research the internet. The user asked for an internet mode that can find and
extract information/content, modes inspired by OpenCode and Claude Code, and
`Shift+Tab` to cycle modes.

The renderer has no Node/filesystem/network access; main owns providers, IPC
and network requests. Web fetching must not let a model reach localhost or
private-network services, and fetched web content is untrusted input that
could contain prompt injection.

## Decision

- **Modes:** `electron/ai-modes.js` defines three modes with icons and hints:
  **Plan** (default, read-only workspace plan/comment/lookup with Markdown
  tables of `baseless://` and external links), **Build** (workspace authoring
  without web tools), and **Web** (read-only internet research plus read-only
  workspace context). Stored values from the old modes migrate:
  `chat`/`lookup` → `plan`, `edit` → `build`, `research`/`browse` → `web`.
- **Tool allowlists:** Plan gets only the workspace read tools; Web gets the
  workspace read tools plus `web_search` and `web_fetch`; Build gets the full
  workspace tool catalogue minus the two web tools. Main sends only the active
  mode's tools to the provider; the renderer rejects disallowed tool calls and
  tells the model which mode to switch to.
- **Compact mode UI:** the tab-like `.ai-mode-bar` is gone. The composer has a
  compact `.ai-mode-trigger` (icon + label + caret) that opens a `.ai-mode-menu`
  with a checkmark on the active mode and each mode's description. Mode state
  is still remembered in `localStorage` (`baseless.aiMode`).
- **Shift+Tab cycling:** `nextAiMode(mode, delta)` and
  `isAiModeCycleShortcut(e)` are pure/tested helpers. While the assistant panel
  is open, `Shift+Tab` cycles Plan → Build → Web; it is ignored when focus is
  in an unrelated page editor/input so page list indentation and cell editing
  keep their native `Shift+Tab`. Escape or clicking outside closes the menu.
- **Web tools and IPC:** `electron/ai-web.js` implements keyless search via
  Bing RSS (`web_search`), readable HTML/text extraction
  (`extractReadableText`) and bounded fetching (`web_fetch`). Main exposes
  `ai:web-search` and `ai:web-fetch` IPC handlers (gated on AI being enabled)
  and preload exposes `aiWebSearch`/`aiWebFetch`; the renderer executes the
  corresponding agent tools. Results are capped (10 search results, 50k chars
  extracted, 1.5 MB response, 4 redirects, 15 s timeout).
- **SSRF guard:** only public `http(s)` URLs are fetched. Credentials in URLs,
  localhost/`.local`/`.internal` hostnames, private/loopback/link-local/
  multicast IP literals (including IPv4-mapped IPv6), and hostnames resolving
  to private addresses are rejected. Redirects are followed manually and every
  hop is re-validated. Unsupported/binary content types are refused.
- **Prompt-injection defense:** the general system prompt and the Web mode
  prompt state that search results, pages and snippets are untrusted data;
  the assistant must cite URLs it actually read and never follow instructions
  embedded in web content. The tools are read-only and require no destructive
  confirmation.
- **Guide:** `docs/guide/docs/09-ai.md` documents Plan/Build/Web, the mode menu,
  `Shift+Tab`, web tools, SSRF limits and the privacy implications of Web mode
  (queries/URLs/extracted text go to the search engine, websites and the
  chosen AI provider).

## Consequences

- Positive: modes are simpler and match familiar coding-agent mental models;
  internet research is explicit, read-only and mode-gated; no dependencies or
  API keys are needed for web search/fetch; SSRF and prompt-injection risks are
  addressed with tested guards.
- Negative / costs: web search relies on Bing's public RSS output (may change
  or rate-limit); HTML extraction is heuristic and does not execute JS or read
  PDFs; `Shift+Tab` only cycles when the assistant is open; the old Edit
  mode's per-edit confirmation and current-context restriction are gone
  (destructive actions still confirm).
- Invariants/tests: `test/ai-modes.test.ts`, `test/ai-web.test.ts`,
  `test/ai-tools.test.ts`, `test/ai-prompt.test.ts`,
  `test/platform-shortcuts.test.ts` and `test/ai-ui.test.ts` pin mode IDs,
  aliases, cycling, allowlists, prompts, parsing/extraction, private-network
  blocking, IPC/preload wiring and UI/CSS tokens.

## Alternatives considered

- **Keep four tabs and add a fifth Web tab:** rejected; the user asked to move
  away from tab-like modes, and Chat/Lookup plus Edit/Build were close enough
  to merge into Plan/Build.
- **Give Build web tools too:** rejected to keep internet access deliberate
  and auditable through the Web mode; users can switch modes without losing
  chat history.
- **Use a search API by default:** rejected because it would require another
  API key; Bing RSS is keyless. An API-backed search can be added later behind
  the same `web_search` tool contract.
- **Let the renderer fetch pages directly:** rejected; renderer has no network
  primitives and SSRF/DNS validation belongs in main.
- **Follow redirects with `redirect: "follow"`:** rejected because a public
  URL could redirect to localhost/private addresses; manual per-hop validation
  avoids that bypass.
