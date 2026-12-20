import assert from "node:assert/strict";
import { test } from "node:test";
import { checkGithubRelease, pickUpdate, parseReleaseTag, platformAssetName, checksumForAsset } from "../electron/update-check.js";
import { coreBinCandidates } from "../electron/core-client.js";

test("checkGithubRelease picks the newest valid release from the GitHub payload", async () => {
  const seen: string[] = [];
  const fetchImpl = async (url: any, opts: any) => {
    seen.push(String(url));
    assert.match(String(opts.headers["user-agent"]), /^Baseless\/0\.1\.54 /);
    return {
      ok: true, status: 200,
      json: async () => ([
        { tag_name: "release-0.1.50", html_url: "u1", assets: [] },
        { tag_name: "not-a-release", html_url: "u0", assets: [] },
        { tag_name: "release-0.2.0", html_url: "u2", body: "notes", assets: [{ name: "Baseless-0.2.0.AppImage", browser_download_url: "d2" }] },
      ]),
    };
  };
  const r = await checkGithubRelease({ fetchImpl: fetchImpl as any, current: "0.1.54" });
  assert.equal(r.ok, true);
  assert.equal(r.latest, "0.2.0");
  assert.equal(r.newer, true);
  assert.equal(r.url, "u2");
  assert.equal(r.notes, "notes");
  assert.equal(seen.length, 1);
  assert.match(seen[0]!, /api\.github\.com\/repos\/ksiggaard\/baseless\/releases/);
});

test("checkGithubRelease is quiet about HTTP errors, network failures, timeouts and bad JSON", async () => {
  const http502 = await checkGithubRelease({ fetchImpl: (async () => ({ ok: false, status: 502 })) as any, current: "0.1.54" });
  assert.equal(http502.ok, false);
  const thrown = await checkGithubRelease({ fetchImpl: (async () => { throw new Error("offline"); }) as any, current: "0.1.54" });
  assert.equal(thrown.ok, false);
  const abort = await checkGithubRelease({ fetchImpl: (async () => { const e: any = new Error("aborted"); e.name = "AbortError"; throw e; }) as any, current: "0.1.54" });
  assert.equal(abort.ok, false);
  assert.equal(abort.error, "timeout");
  const notArray = await checkGithubRelease({ fetchImpl: (async () => ({ ok: true, status: 200, json: async () => ({ message: "rate limited" }) })) as any, current: "0.1.54" });
  assert.equal(notArray.ok, false);
  const timeout = await checkGithubRelease({ fetchImpl: ((_u: any, o: any) => new Promise((_res, rej) => o.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))))) as any, current: "0.1.54", timeoutMs: 20 });
  assert.equal(timeout.ok, false);
});

test("coreBinCandidates prefers the packaged resources binary on each platform, then dev paths", () => {
  const dev = coreBinCandidates({ appDir: "/repo", env: {}, platform: "linux", resourcesPath: "/app/resources", packaged: false });
  assert.deepEqual(dev.slice(0, 2), ["/repo/core/target/release/baseless-core", "/repo/core/target/debug/baseless-core"]);
  const packagedLinux = coreBinCandidates({ appDir: "/app/resources/app.asar", env: {}, platform: "linux", resourcesPath: "/app/resources", packaged: true });
  assert.equal(packagedLinux[0], "/app/resources/baseless-core");
  // Packaged without asar: appDir is a plain folder, still uses resources/.
  const packagedNoAsar = coreBinCandidates({ appDir: "/app/resources/app", env: {}, platform: "linux", resourcesPath: "/app/resources", packaged: true });
  assert.equal(packagedNoAsar[0], "/app/resources/baseless-core");
  const packagedWin = coreBinCandidates({ appDir: "C:/app/resources/app.asar", env: {}, platform: "win32", resourcesPath: "C:/app/resources", packaged: true });
  assert.equal(packagedWin[0], "C:/app/resources/baseless-core.exe");
  const envOverride = coreBinCandidates({ appDir: "/repo", env: { BASELESS_CORE: "/custom/core" }, platform: "linux", resourcesPath: "/r", packaged: true });
  assert.equal(envOverride[0], "/custom/core");
  const devWin = coreBinCandidates({ appDir: "C:/repo", env: {}, platform: "win32", resourcesPath: "C:/r", packaged: false });
  assert.equal(devWin[0], "C:/repo/core/target/release/baseless-core.exe");
  // No duplicate candidates, ever.
  assert.equal(new Set(envOverride).size, envOverride.length);
});

test("checksum helpers still agree for release SHA256SUMS.txt", () => {
  const sums = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  Baseless-0.2.0.AppImage\n";
  const winSums = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  Baseless.Setup.0.2.0.exe\n";
  assert.equal(checksumForAsset(sums, platformAssetName("linux", "0.2.0")!), "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
  assert.equal(checksumForAsset(winSums, platformAssetName("win32", "0.2.0")!), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(parseReleaseTag("release-0.2.0"), "0.2.0");
  assert.equal(pickUpdate({ current: "0.1.54", releases: [{ tag_name: "release-0.2.0", assets: [], html_url: "u" }] }).newer, true);
});
