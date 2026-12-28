# ADR-0083: Workspace-level S3-compatible large-file storage

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Git histories grow quickly when workspaces contain large images, audio,
attachments and PDFs. Users want large files hosted in cheap object storage
while pages/databases stay in Git, with the option to either keep local files
and use S3 as a backup or keep files only in S3 and load them on demand. The
feature must work with any S3-compatible provider, not one vendor.

## Decision

- **Protocol:** one provider-neutral S3-compatible client (`s3-client.js`)
  implementing AWS Signature Version 4, path-style and virtual-hosted URLs,
  and Put/Get/Delete/List requests. No provider SDK; provider presets in the UI
  only provide endpoint/region hints. Any S3-compatible endpoint (including
  MinIO/Garage) works.
- **Workspace-level configuration:** non-secret settings and the uploaded
  manifest are stored in `workspace.json` under `storage`
  (`enabled`, `mode`, `provider`, `endpoint`, `region`, `bucket`, `prefix`,
  `pathStyle`, `selected`, `files`). This keeps configuration and the manifest
  with the workspace; `prefix` is an optional key prefix acting as a root
  folder inside the bucket (S3 itself has no folders), defaulting to
  `baseless/<workspace-folder>`. Credentials are stored only locally in
  `.baseless/storage-auth.json` and optionally protected by the caller's
  codec (Electron `safeStorage` in main); public storage info never returns the
  secret.
- **Selection and modes:** the Workspace view lists eligible workspace files
  (excluding `.git`, `.baseless`, `local`, `docs`, `log`, `ai`, internals),
  with checkboxes persisted as `selected`. Two modes:
  - `backup` — local files stay; `Sync selected` uploads new/changed selected
    files and records key/size/sha256/uploadedAt.
  - `on_demand` — after a successful upload the local copy is removed; opening
    an asset fetches it from S3 on demand, verifies its sha256/size and caches
    it locally. A row can be downloaded explicitly, its local copy removed,
    or its remote object deleted after confirmation.
- **Overview:** `storageInfo` returns rows with local/remote/selected state and
  status plus usage totals (stored count/bytes, selected count/bytes, local
  copies, pending upload, workspace eligible files/bytes) shown as cards and a
  percentage bar in the Workspace view.
- **Asset delivery:** the main process registers a privileged
  `baseless-asset://` scheme and serves workspace-relative paths from the
  current workspace. When a file is missing locally, it calls
  `ensureLocalFile` to download it from S3 first. `attachmentUrl` in the
  renderer emits this scheme; canvas/annotator images request CORS
  (`crossorigin="anonymous"`) and the protocol returns permissive CORS headers.
  `workspace:open-path` also materializes remote files before opening them.
- **IPC:** `storage:info`, `storage:save`, `storage:test`, `storage:select`,
  `storage:sync`, `storage:download`, `storage:remove-local`,
  `storage:delete-remote` in main with renderer-safe preload wrappers. No new
  core protocol commands; workspace.json unknown fields are preserved by core
  workspace commands.

## Consequences

- Positive: large files can live in any cheap S3-compatible provider; users
  choose exactly which files go to S3; both local-first backup and S3-only
  on-demand workflows are supported; usage is visible per workspace; secrets
  never enter Git.
- Negative / costs: S3 is reachable only when online for on-demand files;
  uploads currently read a file into memory for a single PutObject (multipart
  upload for very large files is future work); `workspace.json` carries the
  manifest and can grow with many files; selected files are not automatically
  removed from Git history or `.gitignore`, so Git continues to track any
  selected file that is present locally unless the user manages ignore/tracking
  separately.
- Invariants/tests: `test/s3-client.test.ts`, `test/workspace-storage.test.ts`
  (settings/credentials, selection, backup/on-demand sync, on-demand download,
  usage/status, validation/read-only) and `test/storage-ui.test.ts`
  (IPC/protocol/UI/guide wiring) cover the feature.

## Alternatives considered

- **Per-provider SDK integrations.** Rejected: S3-compatible API is the de
  facto standard and one signing client plus presets covers many providers.
- **Git LFS.** Rejected: cheap S3 providers do not speak the LFS protocol and
  it adds a second remote dependency; a workspace manifest + S3 blobs is
  simpler and provider-neutral.
- **Always keeping a local copy.** Rejected: users explicitly want S3-only
  load-on-demand storage when disk space is limited.
- **Storing credentials in workspace.json.** Rejected: workspace.json is
  synced through Git; credentials stay in local `.baseless/` with optional
  safeStorage protection.
