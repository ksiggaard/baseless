# ADR-0082: Inline AI assistance for Button and Formula editors

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

The Button editor and Formula editor are code-like configuration surfaces.
Users asked that, when the optional AI assistant is active, they can describe
a flow or calculation in plain language and have the AI configure the editor
— with the same AI options available in both the Button editor and the
Formula editor.

## Decision

- **Dedicated one-shot IPC** `ai:generate` (preload `aiGenerate`) in the main
  process. It is gated on `currentRoot`, `prefs.enabled` and
  `validateAiConfig` just like `ai:chat`, reads the workspace AI files
  (instructions, memory, skills, personal memory), calls the configured
  provider with `tools: []`, and returns `{ok, content}`. No tools are
  exposed to the inline generator and any provider error is returned as-is.
- **Pure prompt/parsing module** `ai-assist.js` (with `.d.ts`):
  - `buildAiAssistRequest({kind, description, current, context}, workspace)`
    builds the kind-specific system prompt and a single user message carrying
    the description, current config/expression and clipped JSON context plus
    workspace instructions/memory/skills. Button prompts include the complete
    action/filter/field schema, formula rules and ID guidance; Formula prompts
    include the Baseless formula syntax summary.
  - `parseButtonAssistResponse` extracts the first balanced JSON object
    (fenced or bare), accepts a raw config or `{button}` / `{config.button}`
    wrapper, merges omitted appearance/action fields from the current config
    (preserving unknown keys), normalizes through `normalizeButtonConfig`
    (assigning action ids), and maps `current`/`self`/empty table and page IDs
    to the provided current table/page IDs.
  - `parseFormulaAssistResponse` extracts a fenced or bare formula, accepts a
    JSON `{formula|expr|expression}` wrapper, strips a leading `Formula:` /
    `Expression:` label and surrounding backticks, and rejects empty output.
- **Shared renderer UI** `renderAiAssistBox` / `aiInlineAssistEnabled`:
  - Rendered only when `state.ai.prefs.enabled` is true and the current item
    is not Private; hidden entirely when AI is off or on private items.
  - Same box in both editors: an **AI assist** description textarea,
    `Configure with AI` (Button editor) or `Write with AI` (Formula editor)
    button, Ctrl/Cmd+Enter shortcut, loading state, status/error line, and a
    disabled state when the provider is not fully configured.
  - Context builders send available non-private databases/columns/pages and
    current page/row metadata to the Button editor, and the current table's
    columns/types/options, sample values and existing expression to the
    Formula editor.
  - Applying a response only fills the open editor: Button appearance/actions
    replace the draft and redraw the action list/preview; Formula expression
    replaces the text area, re-highlights, re-runs preview and focuses the
    caret at the end. Nothing is persisted until the editor's Save button.
- **Docs**: guide AI page plus Button/Formula sections describe the inline
  assist boxes and review-before-save behavior.

## Consequences

- Positive: natural-language configuration is available where the user is
  already editing; one shared box and IPC path keep behavior consistent across
  both editors; AI output is validated/normalized and never auto-saved; no new
  AI dependencies and keys stay in the main process.
- Negative / costs: AI output quality depends on the provider/model; Button
  JSON parsing fails safely with an error message if malformed; context is
  clipped to keep prompts bounded (very large workspaces may omit some
  databases/pages beyond the first 80 databases / 250 pages).
- Invariants/tests: `test/ai-assist.test.ts` covers prompts, workspace
  instructions, button/formula parsing, current-ID mapping, error cases and
  editor/docs wiring; `test/ai-ui.test.ts` covers the new IPC/preload surface.

## Alternatives considered

- **Only expose Button/Formula configuration through the assistant chat
  panel's tools.** Rejected: the user wants to describe while editing the
  button/formula, with the result placed in the existing editor for review.
- **Auto-save the AI result.** Rejected: AI changes should be reviewed and
  saved explicitly, matching the rest of the editors and destructive-action
  safeguards.
- **Let the renderer call providers directly.** Rejected: API keys and provider
  setup stay in the main process behind gated IPC, consistent with ADR-0031.
