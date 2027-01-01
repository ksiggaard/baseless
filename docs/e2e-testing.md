# Electron E2E tests

The browser app flows are exercised by a dependency-free Electron + Chrome
DevTools Protocol harness in `test/e2e/`.

## Run

```bash
# builds renderer feature modules first; uses the release/debug core binary
npm run test:e2e
```

On a headless Linux machine wrap it in a virtual display:

```bash
xvfb-run -a npm run test:e2e
```

The harness in `test/e2e/harness.ts`:

- launches Electron on a random remote-debugging port with an isolated
  `XDG_CONFIG_HOME`;
- copies `dev-workspace/` (or creates a fresh workspace) in a temp directory so
  tests never mutate the repository;
- opens a page target over CDP, fails on uncaught renderer exceptions/console
  errors, and exposes DOM clicks, keyboard shortcuts, input edits and waits;
- removes the temp workspace/user-data on teardown.

Tests are named `*.e2e.ts` so `npm run test:ts` stays fast and deterministic;
`npm run test:e2e` runs them with `--test-concurrency=1` (one Electron instance
at a time).

## Coverage map

| Area | E2E file / test |
|---|---|
| Boot / empty workspace / sidebar | `boot.e2e.ts` |
| Page CRUD: create, title/body edit, navigate away/back, persistence, sidebar delete | `crud.e2e.ts` |
| Database CRUD: create, rename, add row, add-column type list, delete | `crud.e2e.ts` |
| Slides and Drawing page creation via New page menu | `crud.e2e.ts` |
| Page blocks: all slash commands listed; headings/lists/todo/quote/spoiler/code/divider/step/math/graph/mermaid inserted; table chooser and chart config dialog | `crud.e2e.ts` |
| Home, Library, Media library, overall Calendar | `sample-flows.e2e.ts` |
| Sidebar navigation, multiple tabs, tab close, fuzzy search | `sample-flows.e2e.ts` |
| Power tools: Super menu search, keyboard shortcuts overlay | `sample-flows.e2e.ts` |
| Settings tabs (Regional/Themes/Application/AI/Maintenance/About), AI enable/settings, AI panel, Workspace view/content/Home settings | `sample-flows.e2e.ts` |
| Database layouts: List/Board/Calendar/Dashboard/Timeline/Table; all 17 property types present across sample databases, Files/Text columns added and rendered, ID property in Ideas Board | `sample-flows.e2e.ts` |
| Slides: editor preview, all layout choices, fullscreen player navigation/close | `sample-flows.e2e.ts` |
| Drawings: all 11 tools selectable, actual rectangle draw, canvas color/grid/snap toggles, zoom controls, focus mode | `sample-flows.e2e.ts` |
| Charts: sample Chart Examples page renders chart previews | `sample-flows.e2e.ts` |
| Quiz page authoring, desktop host overlay, LAN phone player, live timer/answers/results | manual CDP script + unit/integration tests (quiz-model/quiz-room/quiz-web/quiz-ui) |
| Git UI: branch/status reload menu and Git actions reachable | `sample-flows.e2e.ts` |

## Not yet covered by live E2E

These need a fake provider/stub or OS-level fixture to be meaningful and are
candidates for the next E2E expansion:

- live AI model request/tool execution (the suite enables the assistant with a
  dummy key and verifies panel/settings UI, not a network response);
- presenter/second-screen window and speaker-notes editing;
- native file pickers, media upload/recording (microphone/camera), image crop
  and annotation apply;
- remote Git push/pull/conflict resolution and S3 storage against a fake remote;
- actual workspace switching to bundled documentation and migration flows.
