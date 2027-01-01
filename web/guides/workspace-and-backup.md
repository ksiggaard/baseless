---
title: Workspace & backup
order: 8
summary: Choose where your data lives, protect it, make it yours with themes, and move it between computers.
image: app-tasks
---
# Workspace & backup

## One folder is your whole workspace

A workspace is an ordinary folder. Inside it:

```text
workspace.json     name, icon, read-only flag, layout and storage settings
docs/*.md          your pages as readable text files
log/               changes to your databases
assets/            images, audio, video, files and icons
local/             temporary search cache (safe to delete, rebuilt automatically)
.baseless/         private settings and AI chats for this computer only
```

Because everything is plain files in a folder **you** control, copying the folder is a complete backup, and moving it to another computer is just copying it there and opening it in Baseless. You can also use **Back up workspace…** and **Restore workspace from backup…** from the Super tool menu.

## Tabs, sidebar and the Home space

- Open anything in a tab so you can switch back quickly; reopen closed tabs from the menu.
- Reorganise the sidebar: create your own sections, drag pages into a tree, and drag favourites to the top.
- Choose a full sidebar, a compact icon rail (with `Ctrl/Cmd + Shift + 1–4` to jump to recent pages), or hide it entirely with `Ctrl/Cmd + Shift + B`.
- Turn on the optional **Home** view for a dashboard of recent pages, pinned items and dates.

## Protecting your work

There are three levels of protection:

- **Whole workspace** — turn on **Read-only** in the **This workspace** tab. Reading, searching and exporting still work; every edit is refused. Perfect for a bundled guide or a shared reference folder.
- **One page** — **Lock page** from its `⋯` menu.
- **One database** — **Lock database** from its `⋯` menu.

Locks are per item; a locked page's children are not locked automatically. The app's own **Documentation** workspace is read-only so it stays the same for everyone.

## Making it yours

- **Themes** — choose from dozens of light and dark colour schemes (One Dark, Nord, Tokyo Night, Catppuccin, Solarized, Gruvbox and more), or follow your system's dark/light setting.
- **Fonts and density** — pick the reading font and how compact pages look.
- **Regional settings** — number and date formats, the first day of the week, and 12/24-hour time.
- **Content settings** — decide which kinds of files may be added to this workspace (images, audio, video, documents), so a shared workspace stays tidy.
- **Zoom** — `Ctrl/Cmd + = / - / 0`, remembered per computer.

## Workspace media

The **Media** view on the sidebar lists every image and file in your workspace, shows which pages and databases use it, and lets you delete orphans or keep media out of Git. New images are resized to 4K and saved as compact WebP files, with quality adjustable in Settings.

## Updates

Baseless quietly checks for a newer version at startup and every two hours, and from **Settings → About → Check for updates**. When one is available, a card at the top of Settings offers it directly. On Linux and macOS the verified update installs in place with a **Restart & update** button; on Windows it downloads the installer for you.

## When something goes wrong

- The app's **Documentation** workspace (workspace menu) is searchable and bundled with the exact version you have.
- On diagnostics, the log viewer under **Settings → Application** keeps the last 30 days of warnings and errors and can prepare a GitHub issue for you.
- For technical reference — file layout, automation and migration scripts — open the in-app guide's **Advanced reference** page.
