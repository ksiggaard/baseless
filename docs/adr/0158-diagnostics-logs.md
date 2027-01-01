# ADR-0158: Warning/error diagnostics logs with 30-day retention and GitHub issue drafting

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0015 (update check / GitHub repo), ADR-0031 (AI assistant), ADR-0153 (AI feature guide)

## Context

When something goes wrong in Baseless (a crash, failed provider call, renderer
exception, core warning), there is no record to look at afterwards — the
error is only shown once and lost. Users want a lightweight log that captures
only problems (warnings and errors), keeps them for 30 days, can be viewed
from a tucked-away Settings area, and can be turned into a GitHub issue; and
it should be easy for the AI assistant (or another coding agent) to pick up
the log files and start fixing the issue.

## Decision

- **Storage** — `<userData>/baseless/logs/YYYY-MM-DD.ndjson` (UTC day files),
  one JSON object per line: `{ ts, level: "warn"|"error", source, message,
  stack?, context?, appVersion, platform, workspace? }`. Only warnings and
  errors are ever recorded (no info/debug). Text is clipped (message 2000,
  stack 6000, context 2000 chars). Identical `source|level|message` entries
  within a minute are folded (not repeated). Files are flushed within ~4 s and
  on quit.
- **Retention** — files older than 30 days (by filename day) are deleted on
  write (once per day) and on read. Unrecognised files in the folder are
  never touched. `electron/log-model.js` (pure, shared with the renderer)
  holds the retention/format/issue helpers; `electron/logs.js` holds the
  file writer (`createLogWriter`: `write`, `read`, `clear`, `prune`,
  `dirInfo`, `onChange`).
- **Sources**:
  - main: `uncaughtException`, `unhandledRejection`, `render-process-gone`,
    `unresponsive` / `did-fail-load`, AI provider errors (`ai:chat`,
    `ai:generate`, `ai:test`), and Rust core stderr lines that mention
    warn/error/panic/fatal (`CoreClient({ onLog })`).
  - renderer (`electron/renderer/features/diagnostics.ts`): `error` events,
    `unhandledrejection`, and `console.warn`/`console.error` calls, forwarded
    via `logs:write` (app-renderer URLs only, rate limited 120/min, deduped
    in the renderer for 2 s).
- **IPC/preload** — `logs:write`, `logs:read` (filter by level/days/query/
  limit, returns entries newest-first, total, dir, app version, platform),
  `logs:clear`, `logs:reveal` (opens the folder), `logs:open-issue` (opens a
  prefilled GitHub new-issue URL via `planGithubIssue`; when the body is too
  long for a URL it copies the body to the clipboard and opens the
  title-only URL). No credentials are stored; issue creation is a prefilled
  browser link the user submits themselves.
- **UI** — hidden at the bottom of **Settings → Application** as a
  *Diagnostics & logs* section with a **View logs** button (no new Settings
  tab). It opens a modal listing entries (newest first), with All/Errors/
  Warnings filters, text filter, details (stack/context), **Copy logs**,
  **Reveal folder**, **Clear logs**, and **Create GitHub issue…** (editable
  title/body, **Copy body**, **Open GitHub issue** on
  `ksiggaard/baseless`).
- **AI pickup** — new read-only tool `read_logs` (all modes via
  `READ_ONLY_TOOLS`) calls `logs:read` and returns entries plus the log
  folder path; the tool description tells the assistant to use it when the
  user reports a crash/error/bug. The files are plain NDJSON at a stable path
  for any other agent too.
- **Docs** — `docs/guide/docs/06-workspace.md` (Settings → Application) and
  `docs/guide/docs/09-ai.md` (Diagnostics logs section).

## Consequences

- Positive: problems leave a durable, plain-text trail; nothing sensitive
  beyond local workspace paths is recorded; the AI assistant can diagnose
  from the logs directly; GitHub issues are one click away with no token
  setup; logs stay hidden for users who never need them.
- Negative / costs: all `console.warn`/`console.error` output in the renderer
  (including third-party library warnings) is captured, rate-limited but
  potentially noisy; logs are per-installation (not per workspace), with the
  workspace path recorded per entry.
- Invariants: only warn/error levels; files older than 30 days removed;
  unrecognised files untouched; nothing is sent to GitHub until the user
  submits the opened issue page.

## Alternatives considered

- **GitHub API token or `gh` CLI to file issues directly:** rejected in
  favour of a prefilled GitHub URL plus clipboard fallback — no stored
  credentials, works for everyone with a GitHub account.
- **Logs in the workspace `.baseless/logs/`:** rejected — misses startup and
  cross-workspace errors; the global app data folder plus `read_logs` and
  the shown path cover AI access.
- **A dedicated "Logs" Settings tab:** rejected — most users never need it;
  a bottom-of-Application section opening a modal keeps it out of the way.
- **Logging every core request error:** rejected — expected validation errors
  from user actions would drown real warnings/errors.
