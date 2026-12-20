# Attribution and credits design

Status: approved by the human partner ("just go ahead and have it in there…
it should not be front and centre as most users will probably not care").

## Intent

Give credit honestly to the libraries and external services Baseless borrows,
both for people who read the repo and for users of the app, without making
attribution a prominent part of the UI.

## Goals

- A repo-level `CREDITS.md` listing every third-party dependency and external
  service actually used by Baseless, with licence, project link, and copyright
  line where the licence requires it (MIT / BSD-3 / Apache-2.0 attribution),
  plus a short section in `README.md` linking to it.
- A quiet in-app entry point: a `Credits` button in the Settings → About
  card; it opens a full in-app Credits view (`state.selection = { kind:
  "credits" }`) with a Back button to Settings.
- The Credits page renders the same catalog the repo file documents, grouped:
  libraries (JS and Rust), services (OpenStreetMap / Nominatim, YouTube
  no-cookie embed), and a "thank you" note. Links open in the system browser
  via `api.openExternal` (existing IPC `links:open`, https only).
- Pure catalog data lives in `electron/renderer/credits-data.js` (exported
  `CREDITS_SECTIONS` and `creditItems()`) with a colocated `.d.ts`, testable
  in `test/credits.test.ts` without DOM, like the other renderer `*-model.js`
  helpers. The DOM rendering stays a small function in `app.js` following the
  `renderSettingsView` / `renderLibraryView` pattern.

## Non-goals

- No modal dialog, no sidebar item, no welcome-page teardown, no license
  text viewer inside the app.
- No new IPC channels (reuse `links:open`) and no new dependencies.
- No protocol, on-disk format, or bundled-guide changes beyond the workspace
  guide page mentioning the Credits button (user-visible feature). Guide
  version + `package.json` version bumped per `docs/how-we-work.md` §6.

## Approaches considered

1. **Modal dialog from Settings** — quick, but cramped for ~10 entries with
   links and licence lines; no room to breathe.
2. **Full in-app view reached from Settings** (chosen) — mirrors Settings
   and Library (`selection.kind`), leaves the Settings page calm and
   discoverable via its About card, easy to test the data as pure JS.
3. **Only repo-level file** — meets the repo obligation but fails the "in the
   app" part of the request.

## Components

- `CREDITS.md` at repo root, linked from `README.md`.
- `electron/renderer/credits-data.js` (+ `.d.ts`): catalog of entries
  `{ name, license, version?, url, note?, copyright? }` grouped into sections
  `{ id, title, items }`. Include highlight.js (BSD-3-Clause), material-symbols
  (Apache-2.0), emojilib (MIT), rusqlite/sqlite (MIT + SQLite public domain),
  yaml-rust2 (MIT OR Apache-2.0), serde/serde_json (MIT OR Apache-2.0), sha2
  (MIT OR Apache-2.0), base64 (MIT OR Apache-2.0), tempfile (dev,
  MIT OR Apache-2.0), and services OpenStreetMap tiles + Nominatim (ODbL /
  OSM data © OpenStreetMap contributors, Nominatim usage policy), YouTube
  no-cookie embed. Versions tracked as displayed in package.json / Cargo.lock.
- `app.js`: `renderSettingsView()` About card gains a quiet "Credits" button;
  `renderMain()` dispatches `kind === "credits"` to `renderCreditsView()`;
  `renderCreditsView()` shows a back-to-Settings button, grouped entries with
  name, licence, version/note, external link button.
- `styles.css`: small `.credits-*` section.
- Docs: `docs/guide/docs/06-workspace.md` Settings bullet mentions the
  Credits button in About; bump `docs/guide/workspace.json` + `package.json`
  version (0.1.54).

## Tests

- `test/credits.test.ts`: catalog has the expected sections, every item has
  `name`, `license`, `https:` `url`, highlights the licence obligations
  (highlight.js BSD, material-symbols Apache, emojilib MIT) and services
  (OpenStreetMap, YouTube).
- Rust/TS suites, typecheck, `node --check electron/renderer/app.js`, and a
  release core build + launch check of the app per working agreement §5.
