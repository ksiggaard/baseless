# Baseless

**A calm, private home for your notes and databases.**

Baseless helps you write, organise and connect your work — from quick notes
and checklists to projects, clients, tasks and whatever else you can put in
a table. Everything is saved in a folder you choose. There is no account and
no cloud service required.

[**Download the latest release**](https://github.com/ksiggaard/baseless/releases/latest)

## What you can do

- **Write freely** — pages with headings, lists, checkboxes, tables, code
  blocks, images, links and annotations.
- **Structure your data** — databases with typed columns for dates, numbers,
  tags, places, files, people and more.
- **See things your way** — table, list and board views with filters, sorting,
  grouping and saved views.
- **Connect and calculate** — link rows between databases, then show totals,
  counts and calculated values automatically with relations, rollups and
  formulas.
- **Find anything fast** — search across pages, database rows and their
  contents from one place.
- **Make it yours** — lock pages or databases, keep workspaces read-only,
  switch themes, choose your fonts and tune the layout.
- **Keep pictures light** — new images are resized to 4K and saved in the
  compact WebP format, with image quality adjustable in Settings.
- **Keep it portable** — every workspace is just a folder. Copying that folder
  is a complete backup, and you can move it to another computer whenever you
  like.
- **Sync when you want to** — optional Git hosting lets you pull, push, sync,
  use branches, resolve conflicts in the app, review revision history and
  diffs, preview any earlier page read-only as it looked in the app, and
  restore an older version. Local-only workspaces stay local.
- **Optional AI assistant** — off by default. Enable it in Settings with your
  own API key (Anthropic, OpenAI, DeepSeek or an OpenAI-compatible endpoint)
  or an installed Claude CLI, and it can work across the whole workspace
  while asking for confirmation before any destructive action. Chats are saved
  locally and never synced to Git; messages go to the provider you choose.
  Workspace instructions, memory and skills can be shared through Git, while
  personal memory stays local.

## Your data stays yours

Baseless is local-first by design. Your pages and databases are saved as
plain files in a folder you control, with no account and nothing locked in a
cloud service. A temporary search cache makes everything fast and can be
rebuilt from your files at any time. The AI assistant is optional and off by
default; when enabled, only the provider you choose receives the context it
needs, and chats never go into Git.

## Download and install

Download the latest build for your platform from the
[releases page](https://github.com/ksiggaard/baseless/releases/latest):

- **Linux** — download the AppImage, make it executable and run it:

  ```bash
  chmod +x Baseless-*.AppImage
  ./Baseless-*.AppImage
  ```

- **macOS** — open the `.dmg` and drag **Baseless** to Applications. The first
  time, right-click the app and choose **Open** if macOS asks for
  confirmation. Later updates install themselves from inside the app.
- **Windows** — run the installer. If Windows shows a SmartScreen warning,
  click **More info** and then **Run anyway**. Later updates download and
  install from inside the app.

Baseless checks for updates automatically and can install them for you on
Linux and macOS (and download the installer on Windows).

## Hosting in Git?

Workspaces can optionally be hosted in a Git repository, including private
ones over HTTPS or SSH. A few friendly cautions:

- A Git repository might not be private — it may be public or visible to
  people outside your team. Check who can see it before syncing personal or
  sensitive notes.
- Git is not a great place for large images, videos or other big files:
  every version is kept in history, so the repository grows quickly. Keep
  large files out of the repository to keep syncing fast and small.
- Local-only workspaces do not need Git at all.

## Learn more

Baseless includes a built-in searchable guide under **Documentation** in the
workspace menu. It covers notes, databases, views, formulas, settings,
backups, Git hosting and updates.

Using Claude Code with Baseless on macOS? See
[docs/macos-claude-cli.md](docs/macos-claude-cli.md) if the app cannot find
your `claude` binary.

Baseless builds on the work of others — see [CREDITS.md](CREDITS.md) for the
libraries and services it uses and their licences.

## Licence and community

Baseless is open source under the [Apache License 2.0](LICENSE). You can use,
modify and distribute it, including commercially. Redistributed copies and
forks must keep the copyright, licence and [NOTICE](NOTICE) attribution. The
[Baseless name and brand policy](TRADEMARK.md) explains how forks can credit
the project without confusing anyone about which version is official.

- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) ·
  [Security policy](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) ·
  [How we work](docs/how-we-work.md)

## For developers

Looking to build from source, run the tests or understand how Baseless works
under the hood? See [DEVELOPMENT.md](DEVELOPMENT.md).
