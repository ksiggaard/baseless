import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  STORAGE_MODES,
  STORAGE_PROVIDERS,
  defaultStoragePrefix,
  loadStorage,
  saveStorageSettings,
  getStorageInfo,
  setStorageSelection,
  syncStorage,
  ensureLocalFile,
  removeLocalCopy,
  deleteRemoteFile,
  testStorageConnection,
} from "../electron/workspace-storage.js";

const protect = (s: string) => "enc:" + Buffer.from(s, "utf8").toString("base64");
const unprotect = (s: string) => s.startsWith("enc:") ? Buffer.from(s.slice(4), "base64").toString("utf8") : s;

function makeWorkspace() {
  const root = mkdtempSync(join(tmpdir(), "baseless-storage-test-"));
  writeFileSync(join(root, "workspace.json"), JSON.stringify({
    name: "Acme", readonly: false, allow_mcp: false, content: { allow_images: true }, custom: { keep: true },
  }, null, 2) + "\n");
  mkdirSync(join(root, "assets", "aa"), { recursive: true });
  mkdirSync(join(root, "attachments"), { recursive: true });
  mkdirSync(join(root, "docs"), { recursive: true });
  mkdirSync(join(root, ".git"), { recursive: true });
  writeFileSync(join(root, "assets", "aa", "one.txt"), "hello one");
  writeFileSync(join(root, "assets", "aa", "two.bin"), Buffer.from([0, 1, 2, 3, 4, 5]));
  writeFileSync(join(root, "attachments", "doc.pdf"), "%PDF-1.4 demo");
  writeFileSync(join(root, "docs", "page.md"), "---\nid: DOC-1\n---\nhello");
  writeFileSync(join(root, ".git", "ignored.bin"), "ignore");
  return root;
}

function fakeS3() {
  const objects = new Map<string, Buffer>();
  const calls: Array<{ method: string; url: string; key: string }> = [];
  const fetchImpl = async (url: string | URL, init: any = {}) => {
    const method = String(init.method || "GET").toUpperCase();
    const u = new URL(String(url));
    const prefix = "/bucket/";
    if (method === "GET" && u.pathname === "/bucket") return new Response("<ListBucketResult/>", { status: 200 });
    if (!u.pathname.startsWith(prefix)) return new Response("missing", { status: 404 });
    const key = decodeURIComponent(u.pathname.slice(prefix.length));
    calls.push({ method, url: String(url), key });
    if (method === "PUT") {
      const b = init.body == null ? Buffer.alloc(0) : Buffer.isBuffer(init.body) ? init.body : Buffer.from(init.body);
      objects.set(key, b);
      return new Response("", { status: 200 });
    }
    if (method === "GET") {
      const b = objects.get(key);
      return b ? new Response(new Uint8Array(b), { status: 200, headers: { "content-type": "application/octet-stream" } }) : new Response("NoSuchKey", { status: 404 });
    }
    if (method === "DELETE") { objects.delete(key); return new Response(null, { status: 204 }); }
    return new Response("", { status: 405 });
  };
  return { objects, calls, fetchImpl };
}

const baseSettings = {
  enabled: true,
  mode: "backup",
  provider: "hetzner",
  endpoint: "http://localhost:9000",
  region: "eu-central-1",
  bucket: "bucket",
  prefix: "baseless/acme",
  pathStyle: true,
  accessKeyId: "AKIA-TEST",
  secretAccessKey: "super-secret",
};

test("storage settings are workspace-level, preserve workspace.json fields and hide credentials", () => {
  const root = makeWorkspace();
  assert.equal(defaultStoragePrefix(root).startsWith("baseless/baseless-storage-test-"), true);
  assert.equal(STORAGE_MODES.some((m: any) => m.id === "backup"), true);
  assert.equal(STORAGE_MODES.some((m: any) => m.id === "on_demand"), true);
  assert.ok(STORAGE_PROVIDERS.some((p: any) => p.id === "hetzner"));
  const custom = STORAGE_PROVIDERS.find((p: any) => p.id === "custom");
  assert.ok(custom);
  assert.equal(custom.regionPlaceholder, "eu-central-1");
  const minio = STORAGE_PROVIDERS.find((p: any) => p.id === "minio");
  assert.ok(minio);
  assert.equal(minio.regionPlaceholder, "eu-central-1");
  const initial = getStorageInfo(root, { unprotect });
  assert.equal(initial.config.enabled, false);
  assert.equal(initial.config.mode, "backup");
  assert.ok(initial.config.prefix.length > 0);
  assert.equal(initial.credentials.configured, false);

  const saved = saveStorageSettings(root, baseSettings, { protect, unprotect });
  assert.equal(saved.config.enabled, true);
  assert.equal(saved.config.bucket, "bucket");
  assert.equal(saved.config.prefix, "baseless/acme");
  assert.equal(saved.credentials.configured, true);
  assert.equal(saved.credentials.hasSecretAccessKey, true);
  assert.equal("secretAccessKey" in saved.credentials, false, "secret is never returned to the UI");
  const ws = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
  assert.equal(ws.name, "Acme");
  assert.equal(ws.allow_mcp, false);
  assert.deepEqual(ws.custom, { keep: true });
  assert.equal(ws.storage.bucket, "bucket");
  assert.equal(ws.storage.secretAccessKey, undefined, "secrets are not stored in workspace.json");
  const auth = JSON.parse(readFileSync(join(root, ".baseless", "storage-auth.json"), "utf8"));
  assert.equal(auth.secretAccessKey.startsWith("enc:"), true);
  assert.equal(auth.secretAccessKey.includes("super-secret"), false);
  assert.equal(unprotect(auth.secretAccessKey), "super-secret");
  // Omitted secret preserves the stored secret; prefix is normalized as a root folder.
  const updated = saveStorageSettings(root, { prefix: "/some/root/", secretAccessKey: "" }, { protect, unprotect });
  assert.equal(updated.config.prefix, "some/root");
  assert.equal(updated.credentials.hasSecretAccessKey, true);
  assert.deepEqual(loadStorage(root, { unprotect }).auth.secretAccessKey, "super-secret");
});

test("file selection lists eligible workspace files, ignores internals and reports pending status", () => {
  const root = makeWorkspace();
  saveStorageSettings(root, baseSettings, { protect, unprotect });
  const before = getStorageInfo(root, { unprotect });
  const localPaths = before.rows.filter((r: any) => r.local).map((r: any) => r.path);
  assert.ok(localPaths.includes("assets/aa/one.txt"));
  assert.ok(localPaths.includes("assets/aa/two.bin"));
  assert.ok(localPaths.includes("attachments/doc.pdf"));
  assert.equal(localPaths.some((p: string) => p.startsWith("docs/")), false);
  assert.equal(localPaths.some((p: string) => p.startsWith(".git/")), false);
  const info = setStorageSelection(root, ["assets/aa/one.txt", "attachments/doc.pdf"], { protect, unprotect });
  assert.equal(info.usage.selectedCount, 2);
  assert.equal(info.usage.selectedBytes, 9 + 13);
  assert.equal(info.usage.storedCount, 0);
  assert.equal(info.usage.pendingCount, 2);
  const one = info.rows.find((r: any) => r.path === "assets/aa/one.txt");
  assert.equal(one.selected, true);
  assert.equal(one.status, "pending");
  const two = info.rows.find((r: any) => r.path === "assets/aa/two.bin");
  assert.equal(two.selected, false);
  assert.equal(two.status, "local");
});

test("backup mode uploads selected files, keeps local copies, tracks usage and is idempotent", async () => {
  const root = makeWorkspace();
  saveStorageSettings(root, baseSettings, { protect, unprotect });
  setStorageSelection(root, ["assets/aa/one.txt", "attachments/doc.pdf"], { protect, unprotect });
  const s3 = fakeS3();
  const res = await syncStorage(root, { protect, unprotect, fetchImpl: s3.fetchImpl, now: new Date("2026-12-27T00:00:00Z") });
  assert.equal(res.errors.length, 0);
  assert.equal(res.uploaded.length, 2);
  assert.equal(res.removedLocal.length, 0);
  assert.equal(existsSync(join(root, "assets", "aa", "one.txt")), true);
  assert.equal(s3.objects.get("baseless/acme/assets/aa/one.txt")?.toString(), "hello one");
  assert.equal(s3.objects.get("baseless/acme/attachments/doc.pdf")?.toString(), "%PDF-1.4 demo");
  const info = getStorageInfo(root, { unprotect });
  assert.equal(info.usage.storedCount, 2);
  assert.equal(info.usage.storedBytes, 22);
  assert.equal(info.usage.selectedCount, 2);
  assert.equal(info.usage.localSelectedCount, 2);
  assert.equal(info.usage.pendingCount, 0);
  assert.equal(info.rows.find((r: any) => r.path === "assets/aa/one.txt").status, "backed_up");
  assert.equal(info.rows.find((r: any) => r.path === "assets/aa/one.txt").key, "baseless/acme/assets/aa/one.txt");
  const again = await syncStorage(root, { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(again.uploaded.length, 0);
  assert.equal(again.skipped.length, 2);
  assert.equal(s3.calls.filter((c) => c.method === "PUT").length, 2);
  // Changing a selected file marks it changed and sync uploads the new content.
  writeFileSync(join(root, "assets", "aa", "one.txt"), "hello one updated");
  const changed = getStorageInfo(root, { unprotect });
  assert.equal(changed.rows.find((r: any) => r.path === "assets/aa/one.txt").status, "changed");
  const res2 = await syncStorage(root, { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(res2.uploaded.length, 1);
  assert.equal(s3.objects.get("baseless/acme/assets/aa/one.txt")?.toString(), "hello one updated");
});

test("on-demand mode removes local copies after upload and ensureLocalFile downloads by hash on demand", async () => {
  const root = makeWorkspace();
  saveStorageSettings(root, { ...baseSettings, mode: "on_demand" }, { protect, unprotect });
  setStorageSelection(root, ["assets/aa/one.txt", "attachments/doc.pdf"], { protect, unprotect });
  const s3 = fakeS3();
  const res = await syncStorage(root, { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(res.errors.length, 0);
  assert.deepEqual(res.removedLocal.sort(), ["assets/aa/one.txt", "attachments/doc.pdf"]);
  assert.equal(existsSync(join(root, "assets", "aa", "one.txt")), false);
  let info = getStorageInfo(root, { unprotect });
  assert.equal(info.usage.storedCount, 2);
  assert.equal(info.usage.localSelectedCount, 0);
  assert.equal(info.rows.find((r: any) => r.path === "assets/aa/one.txt").status, "remote_only");
  const ensured = await ensureLocalFile(root, "assets/aa/one.txt", { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(ensured.ok, true, ensured.error);
  assert.equal(ensured.downloaded, true);
  assert.equal(readFileSync(join(root, "assets", "aa", "one.txt"), "utf8"), "hello one");
  info = getStorageInfo(root, { unprotect });
  assert.equal(info.rows.find((r: any) => r.path === "assets/aa/one.txt").status, "cached");
  const localOnly = await ensureLocalFile(root, "assets/aa/two.bin", { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(localOnly.ok, true);
  assert.equal(localOnly.downloaded, false);
  const removed = removeLocalCopy(root, "assets/aa/one.txt", { unprotect });
  assert.equal(existsSync(join(root, "assets", "aa", "one.txt")), false);
  assert.equal(removed.rows.find((r: any) => r.path === "assets/aa/one.txt").status, "remote_only");
  const del = await deleteRemoteFile(root, "attachments/doc.pdf", { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(s3.objects.has("baseless/acme/attachments/doc.pdf"), false);
  assert.equal(del.rows.find((r: any) => r.path === "attachments/doc.pdf")?.selected || false, false);
  const missing = await ensureLocalFile(root, "attachments/doc.pdf", { protect, unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(missing.ok, false);
});

test("validation catches incomplete settings, readonly workspaces and connection failures", async () => {
  const root = makeWorkspace();
  assert.throws(() => saveStorageSettings(root, { ...baseSettings, endpoint: "" }, { protect, unprotect }), /endpoint/i);
  assert.throws(() => saveStorageSettings(root, { ...baseSettings, secretAccessKey: "" }, { protect, unprotect }), /secret|credential|key/i);
  saveStorageSettings(root, baseSettings, { protect, unprotect });
  const s3 = fakeS3();
  const ok = await testStorageConnection(root, { unprotect, fetchImpl: s3.fetchImpl });
  assert.equal(ok.ok, true);
  const wsBefore = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
  writeFileSync(join(root, "workspace.json"), JSON.stringify({ ...wsBefore, readonly: true }, null, 2));
  assert.throws(() => saveStorageSettings(root, { mode: "on_demand" }, { protect, unprotect }), /read-only/i);
  await assert.rejects(() => syncStorage(root, { protect, unprotect, fetchImpl: s3.fetchImpl }), /read-only/i);
  const bad = await testStorageConnection(root, { unprotect, fetchImpl: async () => new Response("denied", { status: 403 }) });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /403|denied/i);
});
