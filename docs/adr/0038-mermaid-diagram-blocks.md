# ADR-0038: Mermaid diagram previews in Mermaid code blocks

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Pages need a way to write and render diagrams (flowcharts, sequence diagrams,
gantt charts, etc.) from plain text inside markdown. Code blocks already store
a language tag and render syntax highlighting, but Mermaid needs a full
layout/render engine. The app is a local-first Electron renderer with
`contextIsolation` and no runtime network dependency, so loading Mermaid from
a CDN would break offline use and add a network/privacy surface.

## Decision

- **Language tag, no new block type:** Mermaid diagrams are ordinary `code`
  blocks with `lang: "mermaid"` (fenced ```` ```mermaid ```` in page markdown).
  Existing parsing, saving, search and revision history work unchanged. The
  language picker lists **Mermaid** and the `/mermaid` slash command inserts a
  starter `graph TD` block.
- **Bundled dependency:** add `mermaid` (MIT) as an npm dependency and commit a
  local ESM bundle at `electron/renderer/mermaid.bundle.js`, built from
  `electron/renderer/mermaid-entry.js` with
  `npm run build:mermaid` (esbuild, like `highlight.js`). The renderer
  lazy-loads the bundle with dynamic `import()` only when a Mermaid block is
  rendered, so workspaces without diagrams pay no startup cost. Credits list
  Mermaid in `CREDITS.md` and `electron/renderer/credits-data.js`.
- **Safe rendering:** initialise Mermaid with `securityLevel: "strict"`,
  `suppressErrorRendering: true` and `theme: "base"` with theme variables
  generated from the active app theme (background, surfaces, text, borders,
  accent and contrast) plus the configured highlight palette/default highlight
  color; visible previews redraw when the theme changes (strict mode encodes
  HTML in labels and disables click handlers).
  Validate with `mermaid.parse`
  before `mermaid.render`, ignore stale async renders, and show parse/render
  errors as plain text in the block instead of injecting Mermaid's error
  bomb. The generated SVG is sanitized by Mermaid's strict mode.
- **Live preview:** Mermaid code blocks show a scrollable preview below the
  editor that updates with a short debounce while typing and when the language
  changes. Revision-history document view renders Mermaid blocks too.
- **Pure helpers:** `electron/renderer/mermaid-block.js` holds language
  detection, theme selection, error formatting and the starter template so
  `node:test` can cover them without a DOM.

## Consequences

- Positive: diagrams work offline, stay plain-text/Git-friendly, need no new
  block schema or migration, and are sanitized against untrusted diagram
  source. Lazy loading keeps startup cost flat for pages without Mermaid.
- Negative / costs: the committed renderer bundle is ~2.5 MB and the npm
  dependency tree grows; Mermaid updates require rebuilding and committing the
  bundle (`npm run build:mermaid`); rendering large diagrams is asynchronous
  and can briefly show a loading state.
- Invariants/tests: `test/mermaid.test.ts` pins the helper behaviour, bundled
  dependency/script, language picker, `/mermaid` command, strict security
  configuration, error UI, revision support, guide/credits/ADR mentions.

## Alternatives considered

- **Load Mermaid from a CDN:** rejected because the app must work offline and
  avoid silently fetching executable script from a third party.
- **New `diagram` block type:** rejected; a language-tagged code block keeps
  markdown readable and needs no core parser/serializer change.
- **Server-side SVG rendering in Rust:** rejected as heavy and unnecessary for
  a live in-page preview; the renderer already owns code-block editing.
