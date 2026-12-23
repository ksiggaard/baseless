# ADR-0039: Workspace-level content settings and Git file-format default

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Workspaces need to control what content and file types may be added. Users
may want a text-only workspace (no emoji/image icons, covers or page images)
or a Git-synced workspace that avoids large binaries. At the same time, every
page, database and workspace must always keep a usable icon; restricting
emoji/image/colour options must not remove icons altogether. New Git-enabled
workspaces should not accidentally commit large uploaded files.

## Decision

- **Schema:** optional `workspace.json` field `content`:
  ```json
  {
    "allow_emojis": true,
    "allow_images": true,
    "allow_cover_images": true,
    "allow_icon_images": true,
    "allow_icon_colors": true,
    "allowed_file_formats": ["images", "audio", "video", "documents", "other"]
  }
  ```
  Missing fields default to `true` for switches and all five formats for
  `allowed_file_formats`; an explicit empty array disables every upload
  category. Existing workspaces need no rewrite/migration (optional fields,
  defaults preserve behaviour). The core exposes the normalized policy in
  `workspace_info.content` and updates it through `workspace_set_content`
  (partial updates, allowed in read-only workspaces like other workspace meta
  settings, preserving unknown fields in `workspace.json`).
- **File categories:** filenames (and image/asset extensions) classify into
  **Images**, **Audio**, **Video**, **Documents** and **Other files**; the same
  extension tables live in `core/src/workspace.rs` and
  `electron/renderer/content-settings.js`. `store_asset` and attachment
  storage reject disallowed categories in the core with a clear `workspace
  content settings do not allow <category> files` error. The renderer also
  hides image insertion paths and blocks them with a toast.
- **Icons:** icons are always supported — Material symbols are never blocked.
  `set_icon` rejects emoji icons when `allow_emojis` is false (including page,
  database and workspace icons), image icons when `allow_icon_images` is false
  (also requiring the Images file format), and non-null colours when
  `allow_icon_colors` is false. Clearing icons and clearing colours remain
  allowed. The icon picker hides disallowed tabs/colour row; when coloured
  icons are disabled, stored colours render in the theme default instead.
- **Covers and page images:** `allow_cover_images` gates new/changed covers
  (including gradients) and cover controls; clearing a cover remains allowed.
  `allow_images` (plus the Images upload category) gates inserting images into
  pages via `/image`, paste, drop and link embeds.
- **Git default:** when Git hosting is enabled on a workspace
  (`initGitWorkspace`), if `workspace.json` has no explicit
  `content.allowed_file_formats`, the core writes an empty array so all file
  formats start disabled to keep repository history small. Explicit existing
  content settings are preserved, and cloned workspaces keep their committed
  policy. The Workspace view gains a **Content settings** card with toggles
  for all switches and file categories.

## Consequences

- Positive: workspace owners can enforce text-only/icon-only policies; large
  uploads are blocked at the core boundary, not just hidden in the UI; icons
  always remain available; new Git workspaces avoid binary bloat by default;
  existing workspaces behave exactly as before.
- Negative / costs: file-format checks are extension-based (not content
  sniffing); disabling a feature does not delete or hide existing content
  (covers/images remain visible; existing icons keep stored data, with colours
  rendered default when disallowed); users must re-enable formats in a new
  Git workspace before uploading files.
- Invariants/tests: `core/tests/content_settings.rs` pins defaults, partial
  updates, validation, icon/cover/file enforcement and category
  classification; `test/content-settings.test.ts` pins normalization and
  renderer UI wiring; `test/git-workspace.test.ts` pins the Git default and
  preservation of explicit settings.

## Alternatives considered

- **A separate policy file:** rejected; `workspace.json` already travels with
  Git and holds workspace-level settings.
- **Hard-delete or hide existing restricted content:** rejected as
  destructive/surprising; restrictions govern adding/changing content and
  rendering of icon colours.
- **Only UI enforcement:** rejected because the core protocol is also reachable
  by scripts and the AI/MCP layer; core enforcement is the reliable boundary.
- **Default Git workspaces to allow text documents only:** rejected in favour
  of the requested simple default: all file formats off, toggled on per
  workspace when needed.
