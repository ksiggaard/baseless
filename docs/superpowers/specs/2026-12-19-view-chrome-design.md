# Unified Page/Database View Chrome — Design

**Date:** 2026-12-19
**Scope:** Renderer layout for page and database views + small backend additions for database cover/favorite persistence; breadcrumbs; collapsible properties; cover image.

## Intent

Every page and database view shares one chrome, top to bottom:

1. **Top bar** (full-width, sticky at top of the main area): left = breadcrumbs; right = favorite star + `⋯` context menu.
2. **Cover image** (optional, full-width banner).
3. **Icon** (optional, large; overlaps cover bottom if cover present).
4. **Properties** area — collapsible (toggle).
5. **Content** (blocks for pages, table for databases).

## Goals

- Width: top bar and cover span the full main width; body content respects the existing narrow/full width setting for pages (cover and top bar full-bleed optional — keep it within the page container's horizontal padding for narrow and full-bleed in "full width" mode).
- **Breadcrumbs**: ancestor chain built from `parent_id` links among `state.elements` (page or database parents); each crumb clickable (`openElement`), separator "›", current item rendered as the editable title (input for pages, h1 for databases).
- **Favorite**: star button in top bar right (existing `favoriteStarButton`), works for pages and databases.
- **Context menu**: existing page menu (`renderPageMenu`) for pages; add an equivalent database menu (Full width if applicable, Show/Hide properties, Clean unused assets) anchored to the `⋯` button.
- **Cover**: stored in page frontmatter as `cover: assets/...` (string) and for databases in the `tables` row (new `cover` column added via migration, plus `set_cover` protocol command or reuse `save_page`/table update). Empty/absent = no cover. UI: if no cover, a subtle "Add cover" appears on hover/focus in the cover slot (or via `⋯` menu); clicking opens file picker (reuse `assets:pick-image` or a generic picker) → `store_asset` → save `cover` path. Cover renders as a full-width block (height ~ 180px, `object-fit: cover`). A small "Change cover / Remove cover" affordance appears on hover (buttons over the banner).
- **Icon**: existing icon button + `openIconPicker`; rendered larger and pulled up over the cover edge when cover exists (negative margin), stays in flow otherwise.
- **Properties**: user-defined properties (existing `renderProperties`) shown in a collapsible section under the icon: header row with a chevron + "Properties" label, toggled open/closed (state persisted per app session in `state.propsExpanded`); when no user-defined properties, section is hidden. Right-hand locked-properties panel (`propsPanelOpen`) stays as is (opened from `⋯`).
- **Title**: editable `<input class="page-title">` for pages, `<h1>` for databases, living in the top bar's breadcrumb end (so title no longer sits below the icon; remove the old `.topbar` block).

## Non-goals

- No changes to block editor internals, sidebar, tabs, or database table rendering besides which container they live in.
- No new image cropping for covers (rounded/fixed-height crop is CSS only).
- No migration of existing data beyond adding the cover column.

## Approaches

- **Backend cover for databases**: add a `cover TEXT` column to `tables` (db.rs migration like `icon_image`), include in `sidebar`/`table` responses, add `set_page_cover { kind, id, cover }` protocol command that writes frontmatter for pages and `UPDATE tables SET cover` for databases (and a local op? follow existing `set_favorite` persistence path for both kinds — check how favorite persists for databases: `set_favorite` writes a segment op for tables and frontmatter for pages; mirror that for cover).
- **Renderer**: extract a shared `renderViewChrome({ kind, id, title, icon, favorite, menuHandler })` returning the top bar + cover + icon + properties + content wrapper; both `renderPageEditor` and the database branch of `renderMainContent` use it.
- **Breadcrumbs**: pure helper `breadcrumbChain(elements, kind, id)` (walk parents by id, cycle-safe, returns ordered list root→current); unit-testable in node if placed in a small module (`view-chrome.js`).

## Left to the builder

- Exact sticky behaviour and z-index (top strip already at z-index 5; make view topbar sticky under it within `.main` scrolling).
- Cover default height and hover affordance styling.
- Whether "Add cover" button also appears in the `⋯` menu (yes, include "Add/Change/Remove cover" item).
- Database menu items (Full width not applicable → show properties toggle + clean unused assets).
- Persistence of properties-expanded state (in-memory state field `propsExpandedOpen`, default collapsed or expanded? Default expanded when properties exist, toggleable).
