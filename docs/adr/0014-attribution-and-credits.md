# ADR-0014: Attribution — repo `CREDITS.md` plus a quiet in-app Credits view

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner)

## Context

Baseless is now public on GitHub and distributes/uses third-party work that
carries attribution obligations: `highlight.js` (BSD-3-Clause),
`material-symbols` (Apache-2.0), `emojilib` (MIT), Rust crates, and external
services (OpenStreetMap tiles, Nominatim, YouTube no-cookie embed). There was
no `LICENSE`/`NOTICE`/credits file and nowhere in the app to see the credits.
Users should be able to find them, but attribution is not a primary feature
and should stay out of the main navigation.

## Decision

Two surfaces, one catalog:

1. **`CREDITS.md`** at the repo root — the authoritative human-readable
   attribution (libraries with version/licence/copyright/use, services with
   terms, a thank-you note). Linked from `README.md`.
2. **In-app Credits view** reached from **Settings → About → Credits**
   (`state.selection = { kind: "credits" }`, rendered by `renderCreditsView()`
   in `electron/renderer/app.js`, with a **← Back to Settings** button).

The catalog lives in pure JS at `electron/renderer/credits-data.js`
(`CREDITS_SECTIONS`, `creditItems()`, `CREDITS_ENTRY`, `creditsSelection()`,
`creditsBackSelection()`) with a `.d.ts`; `test/credits.test.ts` pins that
every item has a name, licence and https URL and that the obligation-carrying
libraries/services are present. Links open in the system browser through the
existing `api.openExternal` (`links:open`) IPC; no new IPC, no new deps.
Keep `CREDITS.md` and `credits-data.js` in sync (noted in both files).

The bundled guide (`docs/guide/docs/06-workspace.md`, Settings bullet) mentions
the Credits button; guide/app version bumped to 0.1.54 per ADR-0009. The icon
font credit originally listed here (`material-symbols`, Apache-2.0) was
replaced by `@tabler/icons-webfont` (MIT) in ADR-0064.

## Consequences

- Positive: repository readers and app users both see honest attribution;
  Settings stays calm (one small button in the About card); the catalog is
  tested without DOM.
- Negative: two copies of the list (`CREDITS.md` and `credits-data.js`) must be
  updated together when a dependency changes; a stale entry is only caught by
  review (the test checks shape/coverage, not the dependency manifest).
- Invariants: `test/credits.test.ts` requires `libraries` + `services`
  sections, non-empty licence/name/https URL per item, and the presence of the
  BSD/Apache/MIT libraries and the OSM/Nominatim/YouTube services.
- Non-goals: no modal dialog, no sidebar entry, no welcome-page banner, no
  in-app full licence-text viewer.

## Alternatives considered

- **Modal dialog from Settings** — cramped for ~12 entries with links, licence
  chips and copyright lines; no room for the "thank you" framing.
- **Repo-only `CREDITS.md`** — meets the repo obligation but gives app users no
  path to the credits.
- **Top-level sidebar entry** — too prominent for something most users will
  never open; rejected as front-and-centre.
