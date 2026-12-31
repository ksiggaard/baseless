---
id: DOC-GUIDE-WEB
title: LAN web sharing
order: 10
icon: "material:language"
section: SEC-DOCS
---
# LAN web sharing

Baseless can optionally serve a few explicitly shared pages or databases to
other devices on your local network while the desktop app is running. It is
off by default, session-scoped, and never exposes the whole workspace.

## Safety warning

Traffic uses **plain HTTP**, so passwords, share links and page content are
visible to devices on the same local network. Use this only on a network you
trust. Do not expose the port to the internet; there is no TLS, port
forwarding or cloud relay.

## Enabling and starting

1. Turn on **Settings → Application → Web sharing (LAN)** for this
   installation. This is off by default.
2. Open **Workspace → This workspace**, enable **Allow LAN web sharing for
   this workspace** (`allow_web` in `workspace.json`), and optionally
   **Allow shared web pages and databases to be edited** (`allow_web_writes`).
   Workspace web writes require a password.
3. Switch to the **Share on LAN** workspace tab (it has its own tab next to
   *This workspace*), choose one explicit LAN interface address and a port
   (default 47860), set a sharing password if you want write shares, and click
   **Start sharing**. No listener starts automatically when the app opens.
   **Stop sharing** stops the listener and invalidates all links.
4. In the **Workspace share** card choose between **Share the entire workspace**
   (all pages and databases, read-only or — with workspace web writes enabled
   and a sharing password set — **Allow editing the entire workspace**) or
   detailed control: expand the page
   tree under **What is accessible** and set each page or database to
   **Can view**, **Can edit**, **No access**, or **Inherit**. Permissions are
   inherited from the parent page or database: sharing a database gives access
   to every page inside it (row pages and extension databases inherit too), and
   sharing a parent page shares its child pages with the same permission.
5. The workspace share link and QR code appear in the **Workspace share**
   card. The web client shows a **sidebar tree** of the pages and databases
   the visitor can access; clicking an item opens the full page rendered like
   the desktop app (headings, lists, todos, quotes, code, tables, images,
   audio, video, link cards and YouTube embeds, page links, drawings, inline
   databases, columns, spoilers and buttons). Database row pages open as
   normal pages.
6. The same permission can be set from the **⋯ page menu** of every page and
   database: **Share on LAN…** sets that item's permission on the workspace
   share (starting sharing and creating the share if needed) and shows the
   link/QR code. Quiz pages keep their dedicated live room via **Present**.
7. If the host firewall (UFW on Linux, Windows Firewall) is blocking the port,
   the dialog shows an **Allow through firewall** button that asks for
   permission (for example a system `pkexec` prompt) and adds the TCP allow
   rule for the test port. If a phone still cannot connect, check that the
   interface address shown in the dialog matches the phone's network and that
   the firewall allows TCP port 47860 on that interface.

Sharing also stops, and all links/sessions become invalid, when you switch or
close the workspace, turn off the workspace gate, disable the installation
gate, or quit Baseless. An idle server stops after 15 minutes without requests.

## Joining from another device

Open a share link in a browser on the same local network. Enter your name
(required, shown as your session identity) and the sharing password if one is
set. Read-only links cannot change content. Write shares require a password;
page saves use the page content hash to detect stale edits and show a conflict
banner instead of overwriting desktop edits. Database shares allow editing
existing cells only — no schema changes, deletes, raw SQL, uploads, settings,
Git, AI or MCP.

## Access rules

- **Workspace share**: a share link can either expose the entire workspace or
  an explicit set of pages/databases with inherited permissions. Private items
  and locked pages stay hidden/read-only.
- **Inheritance**: an item with no explicit rule inherits its nearest parent's
  permission; an explicit **No access** hides the item and its subtree. When
  the whole workspace is shared, unspecified items default to read-only.
- **Editing**: write permission is only honoured when the workspace allows web
  writes and a password is set; page saves use the content hash to detect
  stale edits and cell edits only touch known writable columns/rows. When the
  whole workspace is shared with **Allow editing the entire workspace**, every
  page/database defaults to can-edit and an explicit per-item **Can view**
  override still takes precedence; child pages inherit either way.
- **Legacy page/database shares**: old single-item share links still work.

## What the web client can see

- Pages: title, body, blocks and content hash.
- Databases: safe column definitions and rows (bounded), with scalar/select/
  set cell edits on existing rows when write permission is granted. Formula,
  rollup, button, ID and relation columns stay read-only in the browser.
- Quiz rooms: a shared quiz page's live room state (players, current question,
  timer, own score, results and leaderboard), with all room state kept in memory
  only for the current game. See **Quiz pages and phone play**.
- Private pages/items are refused when creating shares and excluded from
  responses. Locked pages/databases remain read-only.
- Share tokens, user names, sessions and events stay in memory for the server
  run. Server-local audit entries are written to
  `.baseless/web-audit.ndjson` (never synced to Git; no passwords or tokens).

## Live updates

Authenticated browsers receive small Server-Sent Events (`/api/events`)
change notifications for their shared item, so open pages/tables refresh after
another client saves. Quiz rooms use the same live channel to push room state
to phone players; see **Quiz pages and phone play**.
