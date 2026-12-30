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
2. Open **Workspace → This workspace → Share on LAN**, enable
   **Allow LAN web sharing for this workspace** (`allow_web` in
   `workspace.json`), and optionally **Allow shared web pages and databases to
   be edited** (`allow_web_writes`). Workspace web writes require a password.
3. Click **Manage sharing…**, choose one explicit LAN interface address and a
   port (default 47860), set a sharing password if you want write shares, and
   click **Start sharing**. No listener starts automatically when the app
   opens.
4. Add page or database shares with **Read only** or **Can edit** permission
   and copy the generated link. Closing the dialog does not stop sharing;
   **Stop sharing** does.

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

## What the web client can see

- Pages: title, body, blocks and content hash.
- Databases: safe column definitions and rows (bounded), with scalar/select/
  set cell edits on existing rows when write permission is granted.
- Private pages/items are refused when creating shares and excluded from
  responses. Locked pages/databases remain read-only.
- Share tokens, user names, sessions and events stay in memory for the server
  run. Server-local audit entries are written to
  `.baseless/web-audit.ndjson` (never synced to Git; no passwords or tokens).

## Live updates

Authenticated browsers receive small Server-Sent Events (`/api/events`)
change notifications for their shared item, so open pages/tables refresh after
another client saves. This live-session foundation is also intended for a
future local quiz host; no quiz features are included yet.
