// Workspace-level S3-compatible file storage (ADR-0083).
//
// Non-secret settings and the uploaded-file manifest live in workspace.json
// under `storage` (so they travel with the workspace through Git); access
// credentials live per workspace in `.baseless/storage-auth.json` (never
// committed) and are optionally protected by the caller's codec (Electron
// safeStorage in the main process).
//
// Modes:
//   backup    — local files stay in the workspace; S3 holds a backup copy.
//   on_demand — upload selected files and remove the local copy afterwards;
//               files are downloaded from S3 when accessed (and cached).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { deleteObject, getObject, putObject, testConnection } from "./s3-client.js";

export const STORAGE_MODES = [
  { id: "backup", label: "Local first + S3 backup", description: "Keep files in the workspace and upload copies to S3 as backup." },
  { id: "on_demand", label: "S3 — load on demand", description: "Upload selected files to S3, remove local copies, and download them from S3 when accessed." },
];

export const STORAGE_PROVIDERS = [
  { id: "custom", label: "Custom S3-compatible", endpointPlaceholder: "https://s3.example.com", regionPlaceholder: "eu-central-1" },
  { id: "hetzner", label: "Hetzner Object Storage", endpointPlaceholder: "https://<location>.your-objectstorage.com", regionPlaceholder: "eu-central" },
  { id: "scaleway", label: "Scaleway Object Storage", endpointPlaceholder: "https://s3.<region>.scw.cloud", regionPlaceholder: "fr-par" },
  { id: "ovhcloud", label: "OVHcloud Object Storage", endpointPlaceholder: "https://s3.<region>.io.cloud.ovh.net", regionPlaceholder: "gra" },
  { id: "ionos", label: "IONOS Object Storage", endpointPlaceholder: "https://s3.<region>.ionoscloud.com", regionPlaceholder: "eu-central-2" },
  { id: "infomaniak", label: "Infomaniak Public Cloud", endpointPlaceholder: "https://s3.<region>.infomaniak.com", regionPlaceholder: "dc3-a" },
  { id: "r2", label: "Cloudflare R2", endpointPlaceholder: "https://<account-id>.r2.cloudflarestorage.com", regionPlaceholder: "auto" },
  { id: "b2", label: "Backblaze B2", endpointPlaceholder: "https://s3.<region>.backblazeb2.com", regionPlaceholder: "eu-central-003" },
  { id: "wasabi", label: "Wasabi", endpointPlaceholder: "https://s3.<region>.wasabisys.com", regionPlaceholder: "eu-central-1" },
  { id: "minio", label: "MinIO / Garage / self-hosted", endpointPlaceholder: "https://storage.example.org:9000", regionPlaceholder: "eu-central-1" },
];

const AUTH_REL = ".baseless/storage-auth.json";
const EXCLUDED_DIRS = new Set([".git", ".baseless", "local", "docs", "log", "ai", "node_modules"]);
const EXCLUDED_FILES = new Set(["workspace.json", ".gitignore", ".gitattributes", ".DS_Store", "Thumbs.db"]);
const MIME = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".avif": "image/avif", ".svg": "image/svg+xml", ".bmp": "image/bmp", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".m4a": "audio/mp4",
  ".aac": "audio/aac", ".flac": "audio/flac", ".opus": "audio/opus", ".weba": "audio/webm", ".webm": "video/webm",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".pdf": "application/pdf",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
};

export function mimeTypeForPath(path) {
  const ext = extname(String(path || "")).toLowerCase();
  return MIME[ext] || "application/octet-stream";
}

function slugify(value) {
  const s = String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s || "workspace";
}

export function defaultStoragePrefix(root) {
  return `baseless/${slugify(String(root || "").replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "workspace")}`;
}

export function normalizeStoragePrefix(prefix) {
  const raw = String(prefix ?? "").replace(/\\/g, "/");
  const parts = raw.split("/").map((s) => s.trim()).filter((s) => s && s !== "." && s !== "..");
  return parts.join("/");
}

export function joinStorageKey(prefix, relPath) {
  const p = normalizeStoragePrefix(prefix);
  const rel = normalizeStoragePath(relPath);
  return p ? `${p}/${rel}` : rel;
}

/** Normalize and validate a workspace-relative path. Returns "" if unsafe. */
export function normalizeStoragePath(rel) {
  let p = String(rel ?? "").replace(/\\/g, "/").trim();
  if (!p) return "";
  while (p.startsWith("./")) p = p.slice(2);
  if (p.startsWith("/") || p === ".." || p.startsWith("../") || /^[A-Za-z]:/.test(p)) return "";
  const parts = p.split("/").filter(Boolean);
  if (!parts.length || parts.some((s) => s === "." || s === "..")) return "";
  return parts.join("/");
}

export function isEligibleStoragePath(rel) {
  const p = normalizeStoragePath(rel);
  if (!p) return false;
  const parts = p.split("/");
  if (parts.some((seg) => EXCLUDED_DIRS.has(seg))) return false;
  if (parts.length === 1 && EXCLUDED_FILES.has(parts[0])) return false;
  return true;
}

export function storageAuthPath(root) {
  return join(root, AUTH_REL);
}

function readonlyWorkspace(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    return v && v.readonly === true;
  } catch { return false; }
}

function readWorkspaceDoc(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

function writeWorkspaceDoc(root, doc) {
  if (!existsSync(root)) mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "workspace.json"), JSON.stringify(doc, null, 2) + "\n");
}

function sanitizeSelected(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  const out = [];
  for (const item of arr) {
    const p = normalizeStoragePath(item);
    if (!p || !isEligibleStoragePath(p) || out.includes(p)) continue;
    out.push(p);
  }
  return out;
}

function sanitizeFiles(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [relRaw, metaRaw] of Object.entries(raw)) {
    const rel = normalizeStoragePath(relRaw);
    if (!rel || !isEligibleStoragePath(rel) || !metaRaw || typeof metaRaw !== "object") continue;
    const key = typeof metaRaw.key === "string" && metaRaw.key.trim() ? metaRaw.key.trim() : "";
    if (!key) continue;
    const size = Number(metaRaw.size);
    out[rel] = {
      key,
      size: Number.isFinite(size) && size >= 0 ? Math.round(size) : 0,
      sha256: typeof metaRaw.sha256 === "string" ? metaRaw.sha256 : "",
      uploadedAt: typeof metaRaw.uploadedAt === "string" ? metaRaw.uploadedAt : "",
      contentType: typeof metaRaw.contentType === "string" ? metaRaw.contentType : "",
    };
  }
  return out;
}

export function normalizeStorageConfig(raw, root) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const mode = r.mode === "on_demand" ? "on_demand" : "backup";
  const providerIds = new Set(STORAGE_PROVIDERS.map((p) => p.id));
  return {
    v: 1,
    enabled: r.enabled === true,
    mode,
    provider: typeof r.provider === "string" && providerIds.has(r.provider) ? r.provider : "custom",
    endpoint: typeof r.endpoint === "string" ? r.endpoint.trim() : "",
    region: typeof r.region === "string" ? r.region.trim() : "",
    bucket: typeof r.bucket === "string" ? r.bucket.trim() : "",
    prefix: r.prefix !== undefined ? normalizeStoragePrefix(r.prefix) : defaultStoragePrefix(root),
    pathStyle: r.pathStyle !== false,
    selected: sanitizeSelected(r.selected),
    files: sanitizeFiles(r.files),
  };
}

function sanitizeAuth(raw, { unprotect = (s) => s } = {}) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const dec = (v) => {
    if (typeof v !== "string" || !v) return "";
    try { return String(unprotect(v) || ""); } catch { return ""; }
  };
  return {
    accessKeyId: typeof r.accessKeyId === "string" ? r.accessKeyId.trim() : "",
    secretAccessKey: dec(r.secretAccessKey),
    sessionToken: dec(r.sessionToken),
  };
}

function readAuthRaw(root) {
  try {
    const v = JSON.parse(readFileSync(storageAuthPath(root), "utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

function writeAuth(root, auth, { protect = (s) => s } = {}) {
  mkdirSync(join(root, ".baseless"), { recursive: true });
  const out = {
    accessKeyId: auth.accessKeyId || "",
    secretAccessKey: auth.secretAccessKey ? protect(auth.secretAccessKey) : "",
    sessionToken: auth.sessionToken ? protect(auth.sessionToken) : "",
  };
  writeFileSync(storageAuthPath(root), JSON.stringify(out, null, 2) + "\n");
}

function serializeStorageConfig(config) {
  return {
    v: 1,
    enabled: config.enabled === true,
    mode: config.mode,
    provider: config.provider,
    endpoint: config.endpoint,
    region: config.region,
    bucket: config.bucket,
    prefix: config.prefix,
    pathStyle: config.pathStyle !== false,
    selected: config.selected,
    files: config.files,
  };
}

export function loadStorage(root, { unprotect = (s) => s } = {}) {
  const ws = readWorkspaceDoc(root);
  const config = normalizeStorageConfig(ws.storage, root);
  const auth = sanitizeAuth(readAuthRaw(root), { unprotect });
  return { config, auth };
}

function saveConfig(root, config) {
  const ws = readWorkspaceDoc(root);
  ws.storage = serializeStorageConfig(config);
  writeWorkspaceDoc(root, ws);
}

function clientConfig(config, auth) {
  return {
    endpoint: config.endpoint,
    region: config.region || "us-east-1",
    bucket: config.bucket,
    pathStyle: config.pathStyle !== false,
    accessKeyId: auth.accessKeyId,
    secretAccessKey: auth.secretAccessKey,
    sessionToken: auth.sessionToken || "",
  };
}

export function validateStorageConnection(config, auth) {
  const endpoint = String(config.endpoint || "").trim();
  if (!endpoint) return "S3 endpoint is required";
  if (!/^https?:\/\//i.test(endpoint)) return "S3 endpoint must start with http:// or https://";
  if (!String(config.bucket || "").trim()) return "S3 bucket is required";
  if (!auth || !String(auth.accessKeyId || "").trim()) return "S3 access key ID is required";
  if (!auth || !String(auth.secretAccessKey || "").trim()) return "S3 secret access key is required";
  return "";
}

export function saveStorageSettings(root, patch = {}, { protect = (s) => s, unprotect = (s) => s } = {}) {
  if (readonlyWorkspace(root)) throw new Error("workspace is read-only: storage settings cannot be changed");
  const state = loadStorage(root, { unprotect });
  const config = { ...state.config };
  const auth = { ...state.auth };
  const p = patch && typeof patch === "object" ? patch : {};
  if ("enabled" in p) config.enabled = p.enabled === true;
  if ("mode" in p) {
    if (p.mode !== "backup" && p.mode !== "on_demand") throw new Error("invalid storage mode (expected backup or on_demand)");
    config.mode = p.mode;
  }
  if ("provider" in p) {
    config.provider = STORAGE_PROVIDERS.some((x) => x.id === p.provider) ? p.provider : "custom";
  }
  if ("endpoint" in p) config.endpoint = typeof p.endpoint === "string" ? p.endpoint.trim() : "";
  if ("region" in p) config.region = typeof p.region === "string" ? p.region.trim() : "";
  if ("bucket" in p) config.bucket = typeof p.bucket === "string" ? p.bucket.trim() : "";
  if ("prefix" in p) config.prefix = normalizeStoragePrefix(p.prefix);
  if ("pathStyle" in p) config.pathStyle = p.pathStyle !== false;
  if ("accessKeyId" in p) auth.accessKeyId = typeof p.accessKeyId === "string" ? p.accessKeyId.trim() : "";
  if (p.clearSecret === true) auth.secretAccessKey = "";
  else if (typeof p.secretAccessKey === "string" && p.secretAccessKey !== "") auth.secretAccessKey = p.secretAccessKey.trim();
  if (p.clearSessionToken === true) auth.sessionToken = "";
  else if (typeof p.sessionToken === "string" && p.sessionToken !== "") auth.sessionToken = p.sessionToken.trim();
  const normalized = normalizeStorageConfig({ ...config, selected: state.config.selected, files: state.config.files }, root);
  if (normalized.endpoint && !/^https?:\/\//i.test(normalized.endpoint)) throw new Error("S3 endpoint must start with http:// or https://");
  if (normalized.enabled) {
    const err = validateStorageConnection(normalized, auth);
    if (err) throw new Error(err);
  }
  saveConfig(root, normalized);
  writeAuth(root, auth, { protect });
  return getStorageInfo(root, { unprotect });
}

function walkLocalFiles(root) {
  const out = [];
  const stack = [""];
  while (stack.length) {
    const relDir = stack.pop();
    const absDir = relDir ? join(root, ...relDir.split("/")) : root;
    let names = [];
    try { names = readdirSync(absDir); } catch { continue; }
    for (const name of names) {
      const rel = relDir ? `${relDir}/${name}` : name;
      if (EXCLUDED_DIRS.has(name)) continue;
      const abs = join(absDir, name);
      let st;
      try { st = statSync(abs); } catch { continue; }
      if (st.isDirectory()) { stack.push(rel); continue; }
      if (!st.isFile()) continue;
      if (!isEligibleStoragePath(rel)) continue;
      out.push({ path: rel, size: st.size, mtimeMs: st.mtimeMs });
    }
  }
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

function localStat(root, rel) {
  try {
    const st = statSync(join(root, ...rel.split("/")));
    if (!st.isFile()) return null;
    return { size: st.size, mtimeMs: st.mtimeMs };
  } catch { return null; }
}

export function getStorageInfo(root, { unprotect = (s) => s } = {}) {
  const { config, auth } = loadStorage(root, { unprotect });
  const localFiles = walkLocalFiles(root);
  const localMap = new Map(localFiles.map((f) => [f.path, f]));
  const paths = new Set([...localMap.keys(), ...config.selected, ...Object.keys(config.files)]);
  const selectedSet = new Set(config.selected);
  const rows = [];
  for (const rel of [...paths].sort()) {
    if (!isEligibleStoragePath(rel)) continue;
    const local = localMap.get(rel) || null;
    const remote = config.files[rel] || null;
    const selected = selectedSet.has(rel);
    const localSize = local ? local.size : null;
    const remoteSize = remote ? remote.size : null;
    let status = "local";
    if (selected) {
      if (remote && local) {
        if (remote.size !== local.size) status = "changed";
        else status = config.mode === "on_demand" ? "cached" : "backed_up";
      } else if (remote && !local) status = "remote_only";
      else if (!remote && local) status = "pending";
      else status = "missing";
    } else if (remote && local) status = "stored";
    else if (remote && !local) status = "remote_only_unselected";
    rows.push({
      path: rel,
      selected,
      local: !!local,
      remote: !!remote,
      localSize,
      remoteSize,
      size: localSize != null ? localSize : (remoteSize != null ? remoteSize : 0),
      status,
      key: remote ? remote.key : joinStorageKey(config.prefix, rel),
      uploadedAt: remote ? remote.uploadedAt : "",
      contentType: remote ? remote.contentType : "",
    });
  }
  const sum = (list, key = "size") => list.reduce((n, r) => n + (Number(r[key]) || 0), 0);
  const localRows = rows.filter((r) => r.local);
  const selectedRows = rows.filter((r) => r.selected);
  const storedRows = rows.filter((r) => r.remote);
  const localSelectedRows = selectedRows.filter((r) => r.local);
  const remoteOnlyRows = selectedRows.filter((r) => r.remote && !r.local);
  const pendingRows = selectedRows.filter((r) => r.status === "pending" || r.status === "changed");
  const usage = {
    workspaceCount: rows.length,
    workspaceBytes: sum(rows),
    localCount: localRows.length,
    localBytes: sum(localRows),
    selectedCount: selectedRows.length,
    selectedBytes: sum(selectedRows),
    storedCount: storedRows.length,
    storedBytes: sum(storedRows, "remoteSize"),
    localSelectedCount: localSelectedRows.length,
    localSelectedBytes: sum(localSelectedRows),
    remoteOnlyCount: remoteOnlyRows.length,
    remoteOnlyBytes: sum(remoteOnlyRows, "remoteSize"),
    pendingCount: pendingRows.length,
    pendingBytes: sum(pendingRows),
  };
  const credentials = {
    configured: !validateStorageConnection(config, auth),
    accessKeyId: auth.accessKeyId || "",
    hasSecretAccessKey: !!auth.secretAccessKey,
    hasSessionToken: !!auth.sessionToken,
  };
  const publicConfig = {
    enabled: config.enabled,
    mode: config.mode,
    provider: config.provider,
    endpoint: config.endpoint,
    region: config.region,
    bucket: config.bucket,
    prefix: config.prefix,
    pathStyle: config.pathStyle,
    selected: config.selected.slice(),
  };
  return {
    config: publicConfig,
    credentials,
    providers: STORAGE_PROVIDERS,
    modes: STORAGE_MODES,
    rows,
    usage,
    readonly: readonlyWorkspace(root),
  };
}

export function setStorageSelection(root, paths = [], { protect = (s) => s, unprotect = (s) => s } = {}) {
  if (readonlyWorkspace(root)) throw new Error("workspace is read-only: storage selection cannot be changed");
  const state = loadStorage(root, { unprotect });
  const selected = sanitizeSelected(paths);
  const config = normalizeStorageConfig({ ...state.config, selected }, root);
  saveConfig(root, config);
  void protect;
  return getStorageInfo(root, { unprotect });
}

function sha256Buffer(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function safeWriteLocal(root, rel, buffer) {
  const abs = resolve(root, ...rel.split("/"));
  const rootAbs = resolve(root);
  if (!abs.startsWith(rootAbs + sep)) throw new Error("path outside workspace");
  mkdirSync(dirname(abs), { recursive: true });
  const tmp = `${abs}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, buffer);
  renameSync(tmp, abs);
  return abs;
}

export async function syncStorage(root, { protect = (s) => s, unprotect = (s) => s, fetchImpl = fetch, now = new Date() } = {}) {
  if (readonlyWorkspace(root)) throw new Error("workspace is read-only: storage cannot be synced");
  const state = loadStorage(root, { unprotect });
  const config = { ...state.config, selected: state.config.selected.slice(), files: { ...state.config.files } };
  const auth = state.auth;
  if (!config.enabled) throw new Error("Enable S3 storage for this workspace first");
  const err = validateStorageConnection(config, auth);
  if (err) throw new Error(err);
  const client = clientConfig(config, auth);
  const uploaded = [];
  const skipped = [];
  const removedLocal = [];
  const errors = [];
  const when = now instanceof Date ? now : new Date(now);
  for (const rel of config.selected) {
    const abs = join(root, ...rel.split("/"));
    let localExists = false;
    try { localExists = existsSync(abs) && statSync(abs).isFile(); } catch { localExists = false; }
    if (!localExists) {
      if (config.files[rel]) skipped.push(rel);
      else errors.push({ path: rel, error: "File not found" });
      continue;
    }
    let buf;
    try { buf = readFileSync(abs); } catch (e) { errors.push({ path: rel, error: String((e && e.message) || e) }); continue; }
    const sha = sha256Buffer(buf);
    const key = joinStorageKey(config.prefix, rel);
    const remote = config.files[rel];
    if (remote && remote.sha256 === sha && remote.size === buf.length && remote.key === key) {
      skipped.push(rel);
      if (config.mode === "on_demand") {
        try { unlinkSync(abs); removedLocal.push(rel); } catch (e) { errors.push({ path: rel, error: `Uploaded, but could not remove local copy: ${(e && e.message) || e}` }); }
      }
      continue;
    }
    const put = await putObject(client, key, buf, { contentType: mimeTypeForPath(rel), fetchImpl, now: when });
    if (!put.ok) { errors.push({ path: rel, error: put.error || "Upload failed" }); continue; }
    config.files[rel] = {
      key,
      size: buf.length,
      sha256: sha,
      uploadedAt: when.toISOString(),
      contentType: mimeTypeForPath(rel),
    };
    uploaded.push(rel);
    if (config.mode === "on_demand") {
      try { unlinkSync(abs); removedLocal.push(rel); } catch (e) { errors.push({ path: rel, error: `Uploaded, but could not remove local copy: ${(e && e.message) || e}` }); }
    }
  }
  saveConfig(root, config);
  void protect;
  return { uploaded, skipped, removedLocal, errors, info: getStorageInfo(root, { unprotect }) };
}

const inFlightDownloads = new Map();

export async function ensureLocalFile(root, rel, { unprotect = (s) => s, fetchImpl = fetch, now = new Date() } = {}) {
  const path = normalizeStoragePath(rel);
  if (!path) return { ok: false, error: "invalid workspace path" };
  const abs = resolve(root, ...path.split("/"));
  try {
    if (existsSync(abs) && statSync(abs).isFile()) return { ok: true, path: abs, downloaded: false, alreadyLocal: true };
  } catch { /* continue to remote */ }
  const key = `${resolve(root)}::${path}`;
  if (inFlightDownloads.has(key)) return inFlightDownloads.get(key);
  const job = (async () => {
    const state = loadStorage(root, { unprotect });
    const config = state.config;
    const auth = state.auth;
    const remote = config.files[path];
    if (!remote) return { ok: false, error: `File “${path}” is not stored in S3` };
    const err = validateStorageConnection(config, auth);
    if (err) return { ok: false, error: err };
    const got = await getObject(clientConfig(config, auth), remote.key, { fetchImpl, now: now instanceof Date ? now : new Date(now) });
    if (!got.ok) return { ok: false, error: got.error || "Download failed" };
    const buf = got.body || Buffer.alloc(0);
    if (remote.sha256 && sha256Buffer(buf) !== remote.sha256) return { ok: false, error: "Downloaded file failed checksum verification" };
    if (remote.size != null && remote.size !== buf.length) return { ok: false, error: "Downloaded file size did not match" };
    try {
      safeWriteLocal(root, path, buf);
      return { ok: true, path: abs, downloaded: true };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })();
  inFlightDownloads.set(key, job);
  try { return await job; } finally { inFlightDownloads.delete(key); }
}

export async function downloadStorageFile(root, rel, opts = {}) {
  return ensureLocalFile(root, rel, opts);
}

export function removeLocalCopy(root, rel, { unprotect = (s) => s } = {}) {
  if (readonlyWorkspace(root)) throw new Error("workspace is read-only: local files cannot be removed");
  const path = normalizeStoragePath(rel);
  if (!path) throw new Error("invalid workspace path");
  const state = loadStorage(root, { unprotect });
  if (!state.config.files[path]) throw new Error(`File “${path}” is not stored in S3`);
  const abs = resolve(root, ...path.split("/"));
  try { if (existsSync(abs)) unlinkSync(abs); } catch (e) { throw new Error(`Could not remove local copy: ${(e && e.message) || e}`); }
  return getStorageInfo(root, { unprotect });
}

export async function deleteRemoteFile(root, rel, { unprotect = (s) => s, fetchImpl = fetch, now = new Date() } = {}) {
  if (readonlyWorkspace(root)) throw new Error("workspace is read-only: remote files cannot be deleted");
  const path = normalizeStoragePath(rel);
  if (!path) throw new Error("invalid workspace path");
  const state = loadStorage(root, { unprotect });
  const config = { ...state.config, selected: state.config.selected.slice(), files: { ...state.config.files } };
  const remote = config.files[path];
  if (!remote) throw new Error(`File “${path}” is not stored in S3`);
  const err = validateStorageConnection(config, state.auth);
  if (err) throw new Error(err);
  const del = await deleteObject(clientConfig(config, state.auth), remote.key, { fetchImpl, now: now instanceof Date ? now : new Date(now) });
  if (!del.ok) throw new Error(del.error || "Could not delete remote file");
  delete config.files[path];
  config.selected = config.selected.filter((p) => p !== path);
  saveConfig(root, normalizeStorageConfig(config, root));
  return getStorageInfo(root, { unprotect });
}

export async function testStorageConnection(root, { unprotect = (s) => s, fetchImpl = fetch, now = new Date(), patch = null } = {}) {
  const state = loadStorage(root, { unprotect });
  let config = { ...state.config };
  let auth = { ...state.auth };
  if (patch && typeof patch === "object") {
    for (const k of ["endpoint", "region", "bucket"]) if (k in patch) config[k] = typeof patch[k] === "string" ? patch[k].trim() : "";
    if ("prefix" in patch) config.prefix = normalizeStoragePrefix(patch.prefix);
    if ("pathStyle" in patch) config.pathStyle = patch.pathStyle !== false;
    if ("accessKeyId" in patch) auth.accessKeyId = typeof patch.accessKeyId === "string" ? patch.accessKeyId.trim() : "";
    if (typeof patch.secretAccessKey === "string" && patch.secretAccessKey !== "") auth.secretAccessKey = patch.secretAccessKey.trim();
    if (typeof patch.sessionToken === "string" && patch.sessionToken !== "") auth.sessionToken = patch.sessionToken.trim();
  }
  const err = validateStorageConnection(config, auth);
  if (err) return { ok: false, error: err };
  return testConnection(clientConfig(config, auth), { fetchImpl, now: now instanceof Date ? now : new Date(now) });
}
