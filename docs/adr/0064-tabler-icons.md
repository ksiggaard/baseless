# ADR-0064: Replace Material Symbols with Tabler Icons

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

The interface used Material Symbols Rounded (Google, Apache-2.0) as a ligature
font for every `.mi` icon span, button icons included. The owner wants Tabler
Icons instead. Workspaces and pages already store icon values with the
`material:<name>` prefix (plus emojis/image icons), so replacing the icon set
must not break existing workspaces or UI buttons when legacy names differ.

## Decision

- **Icon font/library:** depend on `@tabler/icons-webfont` (MIT, 3.62.0),
  loaded by `electron/renderer/index.html` and rendered via Tabler's `.ti
  ti-<name>` classes. Remove the `material-symbols` dependency/font and update
  Credits/CREDITS.md.
- **Central rendering:** `.mi` remains the shared layout/size/color class.
  `el()` decorates every `.mi` element containing an icon token through
  `decorateTablerIcon`, adding `ti ti-<tabler>` and clearing the text node.
  Dynamic icon changes use `setTablerIcon(node, name)` (audio play/pause,
  Mermaid code toggle, window maximize/restore). This covers all icons in
  buttons, toolbars, menus, pickers and lists without changing call sites.
- **Legacy compatibility:** `electron/renderer/tabler-icons.js` ships the full
  Tabler base-icon catalog and `MATERIAL_TO_TABLER` mapping legacy Material
  names used by the app and common stored icons to Tabler equivalents.
  `tablerIconName()` resolves explicit mappings, direct Tabler names,
  snake_case → kebab-case matches, and falls back to `help-circle` for unknown
  legacy names. Stored `material:<name>` icon values remain valid (no
  workspace migration); existing page/database/view/workspace icons render as
  mapped Tabler icons or a safe fallback.
- **Pickers:** property, view, and page/workspace icon pickers list/search
  `TABLER_ICONS`; picked icons are stored under the existing `material:<name>`
  prefix using Tabler names so the existing `material:` checks/protocol remain
  intact.
- **Docs:** guide wording, app settings copy, credits and tests updated from
  Material Symbols to Tabler icons.

## Consequences

- Positive: every app/button icon uses the Tabler outline icon set; existing
  workspaces keep loading and show mapped icons; no core or on-disk migration.
- Negative / costs: legacy Material names not in the map fall back to a
  generic help icon (no broken/blank glyph); the Tabler webfont adds its font
  assets/CSS via the npm dependency.
- Invariants/tests: `test/tabler-icons.test.ts` pins the catalog/mapping,
  index/CSS wiring, `el()`/`setTablerIcon` rendering, pickers, credits and
  guide wording; existing UI tests stay green.

## Alternatives considered

- **Rename all stored icons to Tabler names / migrate files:** rejected;
  unnecessary churn and breaks existing icon values across workspaces and Git
  history. Keeping the `material:` prefix as an opaque icon key with a
  compatibility map is safer.
- **Individual inline SVGs for every icon:** rejected; the webfont + central
  mapper preserves the existing class-based sizing/colour layout across
  hundreds of call sites with far less code.
- **Break/leave dead Material names unstyled:** rejected; unknown names safely
  fall back to `help-circle` so no button or icon can break.
