# ADR-0132: Dependency-free Electron E2E harness over CDP

- **Status:** accepted (sample-workspace source superseded by ADR-0152: E2E copies `dev-workspace/`)
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner), implementation agent

## Context

The repository had extensive unit/model tests and source/wiring checks, plus a
manual smoke script, but no repeatable end-to-end coverage of the Electron app.
Adding a browser automation dependency (Playwright/Spectron) would add a large
native dependency and packaging surface just for tests.

## Decision

- Add a small Node test harness in `test/e2e/harness.ts` that launches the
  actual Electron app with an isolated temp workspace/config, connects to the
  renderer through Electron's `--remote-debugging-port` using Node's built-in
  WebSocket/CDP support, and drives real DOM/keyboard interactions.
- Keep E2E tests as `test/e2e/*.e2e.ts`, excluded from `npm run test:ts` and
  run sequentially with `npm run test:e2e`; add a CI job using `xvfb-run`.
- Each flow test asserts renderer-visible results and fails on uncaught
  renderer errors; temp workspaces are copied from `samples/acme` or created
  fresh and deleted after the run.
- Document the coverage map and known live-integration gaps in
  `docs/e2e-testing.md`.

## Consequences

- Positive: real app-level coverage without new runtime/test dependencies;
  tests run against the same renderer/main/preload/core path as users.
- Negative / costs: DOM/selector maintenance and slower sequential runs; CDP
  cannot easily exercise native OS dialogs or second-screen windows, so those
  remain integration-test/manual candidates until stubbed.

## Alternatives considered

- **Playwright Electron support:** richer API, but a heavy dependency and
  external browser install; not justified for this local-first app.
- **Keep source-only tests + manual smoke:** fast but doesn't catch DOM/event
  wiring regressions; motivated this harness.
