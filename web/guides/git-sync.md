---
title: Sync with Git
order: 5
summary: Optionally keep your workspace in a Git repository to sync across devices, track every change, and undo mistakes.
---
# Sync with Git

Your workspace is a folder, so you can back it up or sync it however you like. If you want real version history and multi-device syncing built in, Baseless can use **Git** — the same tool programmers rely on — without you having to touch a terminal.

Git is entirely optional. A local-only workspace never needs it and has no `.git` folder. The settings are per computer and never shared.

## Turning it on

- **New workspace:** when creating a workspace you can choose to keep it in a repository, or clone an existing one from a remote (for example GitHub or a private server) via **Clone from Git…**.
- **Existing workspace:** open **Workspace → Git hosting** (or `Ctrl/Cmd + Shift + P` and type *Git*) to connect a remote. You can use HTTPS or SSH.

> **Before you host in Git:** a repository is not automatically private. Check who can see it before syncing personal or sensitive notes. Git also keeps every revision of every file, so large images and videos make repositories grow quickly — use **S3 storage** for big files (see the next guide) or **Media → Keep media out of Git**.

## Day-to-day sync

For a Git workspace, the sidebar's reload button becomes a small dropdown showing the active branch, with **Sync**, **Pull**, **Push**, **Resolve Git conflicts** and **Git hosting…**. Keyboard shortcuts are `Ctrl/Cmd + Shift + U` (push), `L` (pull) and `S` (sync). With no remote set up you still get local version history and a **Save version** action.

## Branches and history

- Create a branch, switch between branches, merge one into another or close a branch from the Git actions in the Super tool menu.
- Open the **revision history** of any page to see every version, preview an older one exactly as it looked, compare **diffs**, and **restore** an older version.

## When two devices edit the same thing

Pages are stored as readable files and databases as small change files, so most edits from different computers combine automatically.

If a pull or merge hits a conflict, the merge pauses and a **Resolve merge conflicts** dialog appears:

- For each file choose **Use local**, **Use remote**, **Keep both** (a new conflict-copy page or database change), or open the **Merge editor…** for text files.
- The merge editor shows each conflicting section with **Base**, **Local** and **Remote** and lets you pick one or take both per section. Non-overlapping changes merge on their own, and the result is editable before saving.
- Databases usually merge without conflicts because they save small change files; if the same change file conflicts you can pick a side, keep both, or edit it manually.

While a merge is paused, other Git actions are blocked until you resolve it. **Abort merge** restores the pre-merge state.

## Private repositories and sign-in

GitHub reports `Repository not found` for a private repository when Git is not authenticated, because it hides private repositories rather than reveal they exist.

- **Over HTTPS:** configure a credential helper first — for example run `gh auth setup-git` (GitHub CLI). Baseless disables interactive password prompts, so HTTPS cannot ask for a password itself.
- **Over SSH:** make sure your key is registered on the hosting account. If you use several keys, set the SSH private key path in the Git dialog.
