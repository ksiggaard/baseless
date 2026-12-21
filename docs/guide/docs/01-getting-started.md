---
id: DOC-GUIDE-GETTING-STARTED
title: Getting started
order: 1
icon: "material:rocket_launch"
---
# Getting started

## Open the app

Start Baseless normally. On first launch it opens a default workspace folder;
you can also point it at any folder with `BASELESS_ROOT=/path/to/folder`.

## The window in one glance

- **Sidebar (left)** — your pages and databases as a tree, plus favorites.
  At the bottom is the **workspace button** with the workspace's pretty name.
- **Tabs (top)** — every page or database you open becomes a tab.
- **Main area** — the page editor or database table.
- **Command menu** — click the workspace button for Settings, Switch
  workspace, New workspace and this Documentation workspace.

Baseless follows the desktop's display scaling (on Wayland sessions it runs
natively on Wayland; KDE Wayland with NVIDIA stays on X11 for reliability). Set
`BASELESS_OZONE_PLATFORM=x11` or `=wayland` before launching to override the
backend. In-app zoom from the View menu is applied on top of the desktop scale.

## Your first page

1. Press `Ctrl/Cmd + N` or click **+ New page**.
2. Type a title, click into the page and start writing.
3. Press `/` to insert a block: heading, bullet, todo, quote, code, image,
   link, page reference, columns.
4. Pages are saved automatically as markdown files in `docs/`.

## Your first database

1. `Ctrl/Cmd + N` → **Database** (or the **+ New database** action).
2. **+ Add column** (header `+`), name it `Title`, add a `Tags` column of
   type `set` and a `Points` column.
3. **+ New row**, click a cell and type. Press Enter to save the cell.
4. For a `set` column type a tag and press Enter; for a `relation` column
   click `+` and pick a target row or page.

## Find anything

Press `Ctrl/Cmd + P` and type; matching pages and databases appear with a
snippet and preview. Enter opens, `Ctrl/Cmd + Enter` opens in a new tab.

## Keys worth knowing

| Key | Action |
| --- | --- |
| `Ctrl/Cmd + N` | New page or database |
| `Ctrl/Cmd + P` | Fuzzy finder |
| `Ctrl/Cmd + W` | Close tab |
| `Ctrl/Cmd + Shift + B` | Cycle sidebar: expanded → compact icon rail → hidden (`Ctrl/Cmd + \` also works where available) |
| `Ctrl/Cmd + Shift + M` | Show/hide the application menu bar (Linux/Windows) |
| `Ctrl/Cmd + Plus / - / 0` | Zoom in / zoom out / reset zoom (View menu) |
| `/` | Insert a block |
| `Ctrl/Cmd + B / I / U` | Bold / italic / underline |
| `Escape` | Close menus, pickers, dialogs |
