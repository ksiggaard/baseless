---
title: S3 file storage
order: 6
summary: Keep big images and attachments in object storage so your notes stay small and syncing stays fast.
---
# S3 file storage

Large files do not have to live in Git. Baseless can store images, audio, attachments and other big files in any **S3-compatible object storage** provider — AWS S3, Hetzner Object Storage, Cloudflare R2, Backblaze B2, Wasabi, MinIO, Garage and others — while your pages and databases stay local.

This is optional. A local-only workspace works perfectly without it.

## Connecting a bucket

Open **Workspace → S3 file storage** and click **Connect**:

1. Choose a provider preset or **Custom S3-compatible**.
2. Enter the **endpoint**, **bucket**, **region** and **root folder (prefix)**. The prefix defaults to `baseless/<workspace-folder>` so several workspaces can share one bucket; clear it to use the bucket root.
3. Turn on **Path-style URLs** if your provider needs the bucket in the request path (many self-hosted services do).
4. Enter the **access key ID** and **secret access key**.
5. Use **Test connection** to check the endpoint and bucket without saving, then **Save settings**.

Non-secret settings and a small file manifest travel with the workspace through Git. **Access keys stay on this computer** in `.baseless/storage-auth.json` (protected with your system secret store where available) and are never synced or shown back.

## Choosing files and syncing

- The card lists eligible workspace files (images, audio, attachments and other non-internal files). Tick the files that should go to S3, or use **Select all** / **Clear**.
- **Local first + S3 backup** (the default) uploads selected files, keeps the local copies, and updates the manifest. If a file is missing locally later — for example on another computer after pulling — opening it fetches it from S3 automatically.
- **S3 — load on demand** uploads the selected files and then removes the local copies. Opening a file downloads it (verified against its hash) into a local cache; use **Remove local** to drop the cached copy again.

The card shows an overview: how many files and how much data are in S3, how many are selected, how many local copies remain and how many await upload. Each file row shows its status — *Pending upload*, *Backed up*, *Cached from S3*, *In S3 — load on demand* and so on — with actions to download, remove a local copy or remove the remote copy (with confirmation).

All new media lives in one central `assets/` folder, so you can manage it from the **Media** view as well; remote-only files still appear there with S3 badges. Read-only workspaces show the overview but cannot change settings.
