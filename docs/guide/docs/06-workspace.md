---
id: DOC-GUIDE-WORKSPACE
title: Workspaces, settings & updates
order: 6
icon: "material:folder_open"
section: SEC-DOCS
---
# Workspaces, settings & updates

## What is a workspace?

A workspace is one folder on your computer holding one collection of pages
and databases. You can keep separate workspaces for work, home, a side
project or different clients, and switch between them whenever you like.
Opening a non-empty workspace takes you to Home when it is enabled, otherwise
straight to its first page in the sidebar list; an empty workspace shows the
welcome screen with setup tips.

Baseless remembers the last workspace you had open and opens it again the
next time you start the app, including after installing an update.

Inside the folder Baseless keeps:

- `workspace.json` — the workspace name, icon, read-only flag and a few
  settings;
- `docs/` — your pages, each saved as a readable file;
- `log/` — your databases;
- `assets/` — the central media library: images, videos, audio, uploaded
  files and image icons (`attachments/` is kept for legacy files);
- `ai/` — optional workspace AI instructions, memory and skills (see **AI assistant**);
- `local/` — a temporary search cache that can always be rebuilt.

Because everything lives in one folder, copying the folder is a complete
backup. You can also move the folder to another computer or sync it with
your own backup tool.

## The workspace menu and Workspace view

Click the workspace button (icon + name) at the bottom of the sidebar to
open the workspace menu:

- **Workspace** — opens the Workspace view in its own tab (reusing the
  existing Workspace tab if already open) with the current workspace's name,
  icon, read-only switch, folder path and the other workspaces you have opened
  recently.
- **Settings** — opens application and workspace preferences in their own
  Settings tab (reusing the existing Settings tab if already open).
- **Documentation** — opens this bundled read-only guide.

The Workspace view is divided into tabs:

- **Workspaces** — switch to another recently opened workspace, remove one
  from the list or reveal its folder; **Choose folder…** to open another
  workspace; **New workspace…** to create a fresh workspace in an empty or new
  folder; or open **Documentation**.
- **This workspace** — rename the workspace and choose an emoji, Tabler icon
  or uploaded image icon with an optional colour; toggle **Read-only** to block
  all edits in this workspace; set **Content settings** for what this workspace
  allows (see below); allow or disallow MCP access; and see the workspace
  folder path.
- **Remote hosting** — optional Git hosting and S3 file storage. Remote hosting
  is a way to share a workspace with other people or your own devices, and to
  have more control over where its files live and who can access them. Git
  hosting syncs pages and databases with a repository; S3 file storage keeps
  large files such as images and attachments in object storage. Both are
  optional — this workspace works normally without them.

The bundled Documentation workspace has no remote hosting tab.

### Content settings

The **Content settings** card in the **This workspace** tab controls what can
be added to this workspace (saved in `workspace.json` and synced with Git):

- **Allow emojis** — emoji icons for pages, databases and the workspace icon.
- **Allow images** — inserting images into pages (paste, drop, `/image` and
  link embeds).
- **Allow cover images** — covers and gradients on pages and databases.
- **Allow icon images** — uploading images as page, database and workspace
  icons.
- **Allow colored icons** — otherwise icons stay in the theme default colour.
- **Allowed file formats** — each uploaded file is classified as
  **Images**, **Audio**, **Video**, **Documents** or **Other files** and blocked
  when its category is off.

Icons are always supported: Tabler icons remain available even when emojis,
image icons and colours are disabled. Turning an option off stops new content
of that kind and renders existing coloured icons in the theme default; existing
pages, covers and images are not deleted.

New Git-enabled workspaces start with all file formats off to save space.
Turn on only the categories you need in **Content settings**; cloning a Git
workspace keeps its committed policy.

Missing workspace folders are hidden from the recent list. A workspace last
opened by a newer version of Baseless is flagged as needing a newer app.

## Organising the sidebar

Create custom sections from **Customize sidebar** and drag pages or
databases into them. You can reorder sections, rename them or delete them;
deleting a section moves its items back to **Pages**. This bundled guide uses
the sections **Welcome**, **Documentation** and **Demos** to keep its start
page, guide pages and demo databases clearly separated.

- **Home** (when enabled), **Library**, **Media** and **Calendar** are pinned
  as icon-only buttons in a small dock at the top of the sidebar, separate
  from your pages and databases. Hover an icon to see its name.
- Right-click a page or database in the sidebar for its context menu; every
  action (rename, duplicate, pin to Home, copy link, favourite, open in a new
  window or tab, delete) includes an icon.
- Drag pages in the tree to nest or reorder them.
- Drag a block handle from an open page onto a page in the sidebar to move
  that block to the end of the sidebar page's document.
- Use **Favourites** for the handful of pages you open every day.
- Choose the sidebar mode that fits your screen: full sidebar, compact icon
  rail or hidden (`Ctrl/Cmd + Shift + B`).
- In the compact icon rail a separator sits between the tools and the most
  recently opened pages and databases. The first item has no shortcut; the
  second through fifth items show shortcut numbers 1–4, and
  `Ctrl/Cmd + Shift + 1–4` jumps straight to them. With two recent pages,
  `Ctrl/Cmd + Shift + 1` toggles between them.
- Use the **reload workspace** button if files were changed outside the app.

## Locking and read-only mode

There are three ways to protect content:

- **Whole workspace** — turn on **Read-only** in the **This workspace** tab. Reads,
  search, export and index maintenance still work, but every edit is refused.
- **One page** — page `⋯` menu → **Lock page**.
- **One database** — database `⋯` menu → **Lock database**.

Locks are per item: child pages of a locked page are not automatically
locked. A locked item can still be unlocked from its own menu. The bundled
Documentation workspace is read-only so it stays the same for everyone.

## Settings

Open **Settings** from the workspace menu. The settings tabs are:

### Regional

Choose how numbers and dates look in this workspace:

- decimal separator (`.` or `,`) and thousands separator;
- default date format (ISO, European, US or human readable);
- first day of the week (Monday or Sunday);
- 12-hour or 24-hour time.

Number columns can still have their own number format on top of these
regional defaults.

### Themes

Make Baseless comfortable to look at:

- **General color scheme** — the main theme selector groups themes into **Dark**
  and **Light** sections. At the top it offers **Random theme**, **Random light
  theme** and **Random dark theme**: these pick a theme within the chosen
  grouping on every app start. Choose from favourites such as Baseless, One
  Dark, Dracula, Nord, Tokyo Night, Catppuccin, Gruvbox, Solarized, Monokai,
  GitHub, Rosé Pine, Everforest, Ayu, Night Owl and **Bleink**, plus Kanagawa
  Wave, One Light, Rosé Pine Dawn, Everforest Light, Ayu Light, SynthWave '84,
  Poimandres, Cobalt2, Moonfly, Andromeda, Palenightfall, Vitesse Dark, Light
  Owl, Melange Light, PaperColor Light, Nord Light, **Retro 82** and
  **Duskberth**.
- **Retro 82** is a built-in dark navy/amber theme ported from the Omarchy
  `retro-82` palette (with matching code syntax colours), so it remains
  selectable even when Omarchy is not detected.
- **Duskberth** is a built-in dark slate/amber/coastal-blue theme ported from
  the Omarchy `duskberth` palette (with matching code syntax colours), so it
  stays selectable even without Omarchy.
- **System (Omarchy)** — shown only when Baseless detects an Omarchy desktop
  theme (`~/.local/state/omarchy/current/theme/colors.toml`). It follows the
  active Omarchy palette and updates automatically when you change Omarchy
  themes; choose any other theme to use your own look again. The option is
  hidden on systems without Omarchy.
- **Bleink** is designed for monochrome and color e-ink tablets: bright white
  paper-like surfaces, crisp dark ink lines, high-contrast text, flat cards and
  no shadows, blur or animations (reducing ghosting and flicker). Colors remain
  available through the restrained accent, highlight colors, drawing palette
  and code syntax, so color-capable e-ink devices keep useful color cues.
- **Code color scheme** — defaults to **Same as main theme** (using the matching
  code palette for the main theme), or choose a separate palette for code
  blocks.
- **Drawings color scheme** — defaults to **Same as main theme**; choose another
  theme to style drawing canvases, ink and drawing highlight colors separately.
- **Graphs layout color scheme** — defaults to **Same as main theme**; choose
  another theme to style Mermaid graph layout, nodes and series colors
  separately.
- **Contrast** slider — adjust text, borders and accents from 70% to 140%.
- All themes — including light themes such as GitHub Light, Catppuccin Latte,
  Solarized Light and Bleink — style tabs, tables, row/column hover highlights,
  icon tiles and status badges to match the theme, with accessible contrast for
  status and body text on both page and panel surfaces.
- **Default highlight color** — the colour applied by the highlight button;
  the arrow opens all ten colours.
- **Highlight palette** — choose **Default**, **Theme-based** (ten colours
  derived from the active theme's accent hue with a contrast-safe luminance in
  OKLCH), or a **Color-blind friendly** palette with the same colour names.
- **Typography** — choose installed fonts and sizes for code, serif and sans
  text.
- **Save current theme** — store your current look under a name; load or
  delete saved themes later.
- **Return to default** — restore Baseless defaults without deleting your
  saved themes.

When nothing is open, the welcome page shows a few theme preview cards
(including at least one light theme); click one to switch instantly.

### Application

- **Images** — choose **Image quality** from 40% to 100%. New images are
  resized to fit within 4K (3840 px on the longest side) and saved as WebP
  files to keep workspaces small and syncing fast; higher values keep more
  detail while lower values make smaller files. SVG and animated GIF images
  keep their original format, and existing images are left unchanged.
- **Author** — set the name shown as the creator of pages you make and as
  the last editor for edits made on this computer. Leave it blank to use your
  computer username; in a Git workspace you can click **Use Git username** to
  copy your Git name. This is stored for this installation only. Page
  creation details travel with the page, while changing edit details stay on
  your computer so editing the same page on two machines does not create
  needless merge conflicts.
- **Hide the application menu bar** on Linux and Windows. Press
  `Ctrl + Shift + M` to show or hide it at any time. On macOS the menu
  lives in the system menu bar.
- **Window top bar** — enable **Use custom top bar** to replace the operating
  system title bar with a themed draggable Baseless top bar. With the custom
  top bar active, the page tabs, search, workspace refresh/reload button,
  navigation controls and the AI assistant button (when AI is enabled) move
  into it, and the duplicate logo/search row is removed from the sidebar. The
  bar also shows the window controls. It is optional and
  off by default. On macOS the native traffic-light buttons remain in place.
  Switching between the native and custom window frame takes effect after
  restarting Baseless; when a restart is needed, the card offers a **Restart
  Baseless** button. On Linux, **Window controls** lets you put the minimize,
  maximize and close buttons on the **Left** or **Right** side of the custom
  top bar (right by default; some distributions place them on the left). With
  controls on the left the Baseless brand moves to the far right of the bar.
  **Window controls look** chooses the button style: **Baseless** (flat, the
  default), **Windows**, **GNOME**, **KDE** or **macOS** (traffic-light dots);
  GNOME, KDE and macOS put the close button at the outer edge when the
  controls are on the left, matching those desktops. Both choices apply
  immediately without restarting.
- Use the **View** menu or shortcuts for zoom in (`Ctrl/Cmd + =`), zoom out
  (`Ctrl/Cmd + -`) and reset zoom (`Ctrl/Cmd + 0`). Zoom runs from 50% to
  300% and is remembered for this installation.
- Baseless follows your system's display scaling. On Linux Wayland desktops
  it uses the native Wayland backend so fractional scaling works; KDE
  Wayland with NVIDIA stays on X11 for reliability.
- **Diagnostics & logs** — at the bottom of the Application tab, **View logs**
  opens a window of recent warnings and errors (Baseless records only
  warnings and errors, never normal activity; entries older than 30 days are
  removed automatically). The log files are plain text (one line per entry,
  one file per day) in the app's data folder (`Baseless/baseless/logs`), so the in-app assistant (via
  its `read_logs` tool) or another AI agent can read them to diagnose and fix
  a problem. From the window you can filter, **Copy logs**, **Reveal folder**,
  **Clear logs**, or **Create GitHub issue…**: it drafts a title and Markdown
  body with the entries and environment details for a new issue on
  `github.com/ksiggaard/baseless`, which you can edit and open in your
  browser — nothing is sent until you submit the issue. Most people never
  need this.

### Workspace Home

**Workspace settings** (Workspace view → This workspace) can enable a dynamic
**Home** space for the workspace. Home is an overview, not an editable page:

- **Recent** shows the pages, databases, drawings and slides you opened or
  edited most recently.
- **Upcoming dates** lists database entries with date properties today,
  recently or in the near future (including recurring dates).
- **Insights** summarise the size of the workspace: pages, databases, database
  pages, columns, drawings, slides and stored media.
- **Pinned** shows pages and database pages you pinned. Right-click a page or
  database in the sidebar, or a database page in a table/list/board, and choose
  **Pin to Home** (choose **Unpin from Home** to remove it).

You can turn individual Home sections on or off and enable/disable Home in
Workspace settings → This workspace. When Home is enabled it appears in the
sidebar, opens first when you enter the workspace, and is available from the
Super tool menu. Home content is generated live from your workspace; it is
not directly editable.

### Maintenance

- **Database health** shows a score gauge and a checklist for the local
  search cache: optimized, needs a tune-up or messy, the last time it was
  optimized, cache size and suggestions.
- **Optimize database** tidies the local search cache so searching stays
  fast. It only touches the temporary cache, never your pages or database
  files. You can also run it from the **Super tool menu**.
- **Rebuild search index** re-reads every page and database into the search
  cache if search ever seems out of date. It also happens automatically when
  you reload the workspace, and is available from the **Super tool menu**.
- **Stats** show counts of pages, databases, database pages, columns, assets and log
  files.

### About

Shows the Baseless version, an update check and a link to **Credits** (the
open-source libraries and services that make Baseless possible).

## Git hosting and sync (optional)

A workspace can stay a plain local folder, or it can be hosted in Git. Open
**Workspace** from the workspace menu to find the **Git hosting** card.

- **Enable Git hosting…** turns the current folder into a Git repository on
  branch **main**, adds ignore files for the disposable `local/` cache and
  private data, makes an initial commit and optionally connects to a remote
  URL. Leave the remote URL empty to use a **local-only Git repository for
  version history**: it has no origin remote and shows no Sync/Pull/Push
  actions, and its changes are committed locally for **Revision history**.
  If the workspace has no explicit content policy yet, all file formats are
  disabled by default to keep Git history small; enable the categories you
  need in the Workspace view's **Content settings**.
- **Clone from Git…** clones an existing workspace into an empty or new
  folder and opens it.
- **Remote URL** accepts HTTPS (`https://…`) or SSH
  (`git@host:user/repo.git` or `ssh://…`) addresses.
- **HTTPS** uses your system Git credential helper; **SSH** can use ssh-agent
  or a referenced private key file (RSA, ed25519 or ECDSA OpenSSH keys). Only
  the key path is stored locally in `.baseless/git.json`, never the key
  contents or passphrase. Passphrase-protected keys should be loaded in
  ssh-agent. Use **Test connection** to check the remote.
- **Sync** commits pending workspace changes, pulls/merges the remote branch
  and pushes; **Pull** and **Push** are available separately. The default
  branch is **main**. Shortcuts are shown next to the Git actions in the
  reload menu and in the Git card: `Ctrl/Cmd + Shift + S` sync,
  `Ctrl/Cmd + Shift + L` pull and `Ctrl/Cmd + Shift + U` push. While any Git
  action runs, a small progress bar slides up at the bottom of the content
  area (never covering the sidebar), the Git card shows a spinner and
  disables its action buttons, and the sidebar reload glyph spins. When the
  action finishes, the bar slides away again. Git work runs in the background
  so the rest of the app stays responsive, even during a slow network sync.
- **Dirty / needs sync indicator** — when a Git workspace has uncommitted
  changes, commits waiting to push or pull, or unresolved conflicts, the
  sidebar reload button shows a small count badge and an explanatory tooltip.
  Opening its dropdown shows the same status at the top, with the keyboard
  shortcuts beside Sync, Pull and Push.
- **Online check** — in a Git workspace with a remote, Baseless fetches the
  remote in the background every 5 minutes by default so the sidebar indicator
  knows when your branch is behind or ahead. Change the **Online check**
  interval under **Workspace → Git hosting → Remote & auth…** to anywhere from
  1–60 minutes, or choose **Manual only** to skip periodic checks. Local-only
  repositories do not run online checks.
- **Auto-sync** — sync in the background on a fixed interval:
  **1, 2, 5, 10, 30, 60 minutes** (default **2 minutes**). Choose the interval in
  **Workspace → Git hosting → Remote & auth…**. For a workspace with a remote,
  each run fetches the remote and syncs only when something actually changed —
  local uncommitted changes, commits ahead, or remote commits behind;
  unchanged workspaces are skipped with no commit or push. Local changes are
  committed and pushed, remote changes are pulled/merged first, and conflicts
  pause for the normal resolver. For a local-only repository the same interval
  commits changes locally as versions without any remote sync.
- **Sync on local change** — tick this option in **Workspace → Git hosting →
  Remote & auth…** to run auto-sync shortly after synced workspace files
  change. The file watcher ignores `.git`, the `local/` cache and
  `.baseless/`, debounces bursts of edits, and still skips unchanged syncs.
  It works independently of the interval auto-sync (which can stay Off).
- **Switch branch…**, **New branch…**, **Merge branch…** and **Close branch…**
  manage branches. **Close branch…** commits pending changes on the current
  branch, switches to **main**, merges the branch into main and deletes the
  branch. The active branch is shown in the sidebar footer, at the top of the
  reload menu and in the Git card. Branch actions are also available in the
  **Super tool menu** (`Ctrl/Cmd + Shift + P`). The app uses merge commits and
  never force-pushes.
- **Revision history** — in a Git workspace (including a local-only
  repository), **Revision history** is available from the **⋯** menu in the
  top-right corner of every page and database. Page history lists the commits
  that changed the page, with author, date and message. For the selected
  commit, **Changes** is shown first as the colour-coded diff; switch to
  **Document** to see the complete page rendered read-only as it looks in the
  app, with blocks changed in that commit softly highlighted and any old
  conflict markers hidden. For a database page, history also includes
  the database property changes: **Changes** lists old → new
  property values (and page edits), and **Document** shows that page's
  properties alongside its page note at that revision. **Restore this version**
  replaces the current page with that commit's version (the page
  stays changed until you review it and Sync); on a database page it restores the
  note/header, not database property values. Database history shows commits
  that changed that database's change files, with a **Changes** diff view. It
  is read-only: database changes are kept as a continuing history rather than
  saved snapshots, so a whole database cannot be restored from an old commit.
  Open the page to see and restore its notes instead.
- If a pull or merge has conflicts, the merge pauses and a **Resolve merge
  conflicts** dialog appears. For each file choose **Use local**, **Use
  remote**, **Keep both** (a new conflict-copy page or database change) or
  open the **Merge editor…** for text files (pages, workspace settings and
  other text). The first conflict list previews only the parts that conflict
  (Base / Local / Remote) rather than whole files, and the merge editor shows
  each conflicting section with **Base**, **Local** and **Remote** text and
  lets you pick **Use local**, **Use remote** or **Use both** per section;
  changes that do not overlap are merged automatically. The merged result is
  editable before saving and must not contain conflict markers. Pages must
  keep a valid page header with one id and no duplicate fields. **Abort
  merge** restores the pre-merge state, and after all conflicts are resolved
  the workspace reloads automatically. While a merge is paused, other Git
  actions (Pull, Push, Sync and branch changes) are blocked and reopen the
  resolver — Baseless never saves a file that still contains conflict
  markers. Manual edits containing `<<<<<<<` / `>>>>>>>` markers are rejected
  too.
- **Database conflicts:** databases save small change files, so edits made
  on different machines usually combine automatically without a Git conflict.
  If the same change file does conflict, **Use local** or **Use remote** keeps
  that side, **Keep both** keeps both sets of changes, and **Edit manually…**
  lets you repair the file (Baseless checks the file before accepting it).
- Workspaces that never enabled Git have no Git dependency and no `.git`
  folder. A local-only Git workspace has `.git` for local version history but
  no remote origin; it has no Sync/Pull/Push actions and offers **Save
  version** to commit a snapshot manually. Git settings are per-machine and
  never committed.
- The **reload** button in the sidebar header becomes a small dropdown. For a
  Git workspace it shows a tiny Git logo, the active branch and offers
  **Reload workspace (this folder)** alongside **Sync**, **Pull**, **Push**,
  **Resolve Git conflicts** (when a merge is paused) and **Git hosting…**.
  Local-only Git repositories show the branch and **Git hosting…** but no
  remote sync actions. Non-Git local workspaces get **Reload workspace**,
  **Enable Git hosting…** and **Clone from Git…**. The button shows an active
  state while its dropdown is open.

**Private repositories and authentication:** GitHub reports
`Repository not found` for a private repository when Git is not authenticated —
it hides private repositories instead of revealing that they exist. Over
HTTPS, configure a Git credential helper first (for GitHub CLI run
`gh auth setup-git`); Baseless disables interactive terminal prompts, so
HTTPS cannot ask for a password itself. Over SSH, make sure your key is
registered on the hosting account; if you have several keys, set the SSH
private key path in the Git dialog to force a specific key.

**Before hosting in Git:** a Git repository is **not necessarily private** —
it may be public, visible to a whole organisation, or shared with collaborators
depending on how the remote is configured. Check repository visibility and
access permissions before syncing personal or sensitive notes.

**Large files are a bad fit for Git.** Images, attachments, PDFs and other big
binaries are stored in every revision of Git history, so repository size grows
quickly and clones become slow. Use the workspace **S3 file storage** card to
keep selected large files in S3-compatible object storage (or another local
backup), and use **Media → Keep media out of Git** to add `assets/` and
`attachments/` to `.gitignore` and untrack them while keeping the local files
(existing Git history is not rewritten).

## S3 file storage (optional)

Large files do not have to live in Git. Each workspace has its own **S3 file
storage** card in the **Workspace** view for any S3-compatible object storage
provider (AWS S3, Hetzner Object Storage, Scaleway, OVHcloud, IONOS,
Infomaniak, Cloudflare R2, Backblaze B2, Wasabi, MinIO, Garage and others).

S3 is a flat key/value store, not a folder filesystem. In this card,
**Root folder (prefix)** is an optional key prefix inside the bucket that acts
like the workspace's root folder. It defaults to `baseless/<workspace-folder>`
so several workspaces can share one bucket, and can be cleared to use the
bucket root. A shared bucket key is `<prefix>/<workspace-relative-path>`, so
the prefix keeps workspace files separate.

- **Connect** — choose a provider preset or **Custom S3-compatible**, then enter
  the endpoint, bucket, region, root folder prefix, access key ID and secret
  access key. **Path-style URLs** puts the bucket in the request path (needed
  by many self-hosted/compatible services); turn it off for virtual-hosted
  bucket URLs. **Test connection** checks the endpoint and bucket without
  changing settings, and **Save settings** stores them for this workspace.
- **What syncs** — non-secret settings and the small uploaded-file manifest
  live in `workspace.json` under `storage`, so they travel with the workspace
  through Git. Access keys stay only on this computer in
  `.baseless/storage-auth.json` (protected with the system secret store when
  available) and are never synced or shown back in the UI. All new media lives
  in the central `assets/` media folder, so you can manage it from the
  **Media** view as well; remote-only files still appear there with S3 badges
  and download/remove actions.
- **Choose files** — the card lists eligible workspace files (images, audio,
  attachments and other non-internal files; `docs/`, `log/`, `.git/`,
  `.baseless/` and `local/` are excluded). Tick the files that should go to
  S3, or use **Select all** / **Clear**. The selection is workspace-level.
- **Local first + S3 backup** — the default mode. **Sync selected** uploads
  new or changed selected files, keeps the local copies in the workspace, and
  updates the manifest. If a file is missing locally later (for example on
  another machine after pulling the workspace), visiting/opening it fetches
  it from S3 automatically.
- **S3 — load on demand** — uploads selected files and, after each successful
  upload, removes the local copy from the workspace. Opening an image, audio
  file or attachment downloads it from S3 on demand (hash-verified) into the
  local workspace cache; use **Remove local** to drop a cached copy again.
  **Download** restores a missing local copy explicitly.
- **Overview** — the card shows how many files and how much data are stored in
  S3, how many are selected, how many local copies remain, how many are
  pending upload, the total eligible workspace data and a percentage bar of
  workspace files stored in S3. Each file row shows its status (**Pending
  upload**, **Backed up**, **Cached from S3**, **In S3 — load on demand**,
  **Stored in S3** and so on) and actions for download, removing a local copy
  or removing the remote copy (with confirmation). Removing a remote copy
  unselects the file and keeps any local copy.
- **Read-only workspaces** cannot change storage settings or files; the card
  still displays the current overview. The bundled Documentation workspace
  has no storage card.

## Updates and first launch warnings

Baseless checks GitHub Releases for a newer version quietly at startup, every
two hours while the app is open, and from **Settings → About → Check for
updates**. The workspace
menu items (Workspace, Settings and Documentation) each have an icon, and
when an update is ready a tiny dot appears beside the workspace button in
the sidebar. Click the dot to jump straight to **Settings → About**.

When an update is available, a card at the top of Settings also offers the
update directly without leaving the current settings tab. Baseless downloads
the build for your platform, shows a progress bar with the downloaded size
(or an indeterminate bar while the size is unknown) and checks that the
download is complete and genuine before using it.

- On Linux AppImage and macOS, the verified update is installed in place:
  click **Restart & update** to relaunch into the new version. On macOS the
  update also clears the download quarantine flag automatically.
- On Windows, click **Restart & update**: the verified installer runs
  silently, Baseless closes, and the updated app reopens automatically. The
  installer stays in `Downloads/baseless-update/` as a manual fallback (for
  example if Windows asks for permission to install and you cancel it).

macOS builds are for Apple silicon (arm64) only; Intel Macs are no longer
supported. macOS builds are **ad-hoc signed** (no Apple Developer certificate
or notarization) and Windows builds are unsigned, because this project does
not have a paid developer licence or code-signing certificate. If macOS blocks
the first manual launch, right-click `Baseless.app` → **Open** (or open
Terminal and run `xattr -dr com.apple.quarantine /Applications/Baseless.app`).
On Windows, SmartScreen may warn on the first manual install; click
**More info** → **Run anyway**. Once you are on a version with in-app
updates, macOS updates do not require the Terminal command again, and
Windows updates install from inside the app with **Restart & update**.

## Database migrations: stale workspaces

Occasionally a new version of Baseless changes how workspace data is stored.
When that happens, the new build includes a database migration. Because a
migration can change or remove data, Baseless never runs it silently.

If you open a **stale workspace** — one last used by an older version of
Baseless — that needs a migration, a blocking dialog appears before the
workspace loads. It explains which older version last used the workspace,
asks whether you want to upgrade the workspace, lists the pending
migrations and warns about possible data loss.

You can then:

- **Back up workspace** — copies the workspace folder next to itself as
  `<name>-backup-YYYYMMDD-HHMMSS` (the disposable `local/` cache is skipped).
- **Dry run** — runs the pending migrations on a temporary copy and reports
  whether they will succeed, without changing your workspace.
- **Upgrade workspace** — applies the migrations and opens the workspace.
- **Quit Baseless** — stops without changing the workspace.

If a migration fails, the workspace stays at the last successfully
completed step and can be retried. A workspace from a newer version than the
running app is blocked until you open it with a newer Baseless. Releases
that do not change the workspace format show no migration warning.

Backups and restores are just folder copies: copy the whole workspace folder
to a safe place, and copy it back to restore it. You can also run the same
dry-run and apply flow from a terminal with
`npm run migrate:workspace -- --root /path/to/workspace` (see the advanced
reference page).

[[DOC-GUIDE-COMMANDS]]

[[DOC-GUIDE-ARCHITECTURE]]

## Workspace MCP policy

The **Workspace** view has **Allow MCP access to this workspace**. Unchecking it
writes `"allow_mcp": false` to `workspace.json` (synced with Git), disallowing
MCP clients from reading this workspace even when MCP is enabled globally in
Settings → Application. The global switch is off by default; MCP access needs
both switches on.

The Workspace view also has **Allow MCP write tools to this workspace**, stored
as `allow_mcp_writes` in `workspace.json` (default false). Write tools are
available only when the global MCP access and MCP write switches are also on,
the workspace allows MCP writes, and the workspace is not read-only.


## Share on LAN

The **This workspace** tab also has a **Share on LAN** card. Enable
**Allow LAN web sharing for this workspace** (`allow_web`) and optionally
**Allow shared web pages and databases to be edited** (`allow_web_writes`).
**Manage sharing…** chooses an explicit LAN interface and port, sets a
sharing password, starts/stops the local web server, and adds per-page or
per-database read/write links. The installation-wide switch is in Settings →
Application; see the LAN web sharing guide for the plain-HTTP warning and
session lifecycle.
