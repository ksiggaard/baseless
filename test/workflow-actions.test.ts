import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");

test("release workflow uses Node 24 action majors (no Node 20 deprecation annotations)", () => {
  // Keep these aligned with the latest action majors that declare `using: node24`.
  const expected = [
    "actions/checkout@v7",
    "actions/setup-node@v7",
    "actions/upload-artifact@v7",
    "actions/download-artifact@v8",
    "softprops/action-gh-release@v3",
  ];
  const used = [...workflow.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1]!).filter(Boolean);
  for (const ref of expected) {
    assert.ok(used.includes(ref), `workflow should use ${ref}; found: ${[...new Set(used)].join(", ")}`);
  }
  for (const ref of used) {
    assert.doesNotMatch(ref, /^(actions\/checkout@v[1-4]|actions\/setup-node@v[1-4]|actions\/upload-artifact@v[1-5]|actions\/download-artifact@v[1-6]|softprops\/action-gh-release@v[12])\b/, `Node 20 action major still present: ${ref}`);
  }
});

test("release workflow builds macOS arm64 only", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.deepEqual(pkg.build.mac.target, [
    { target: "dmg", arch: ["arm64"] },
    { target: "zip", arch: ["arm64"] },
  ], "macOS packaging is limited to Apple silicon (arm64)");
  assert.match(workflow, /- os: macos-15-intel\n\s+platform: mac\n\s+arch: arm64/, "macOS arm64 cross-build uses the available Intel runner");
  assert.match(workflow, /cargo build --release --manifest-path core\/Cargo\.toml --target aarch64-apple-darwin/, "Rust core is cross-compiled for Apple silicon");
  assert.match(workflow, /npx electron-builder --\$\{\{ matrix\.platform \}\} --\$\{\{ matrix\.arch \}\} --publish never/, "electron-builder builds the matrix architecture");
  assert.doesNotMatch(workflow, /macos-13/, "no retired Intel macOS runner");
});

test("macOS release build ad-hoc signs and verifies Baseless.app before packaging artifacts", async () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.build.mac.identity, null, "electron-builder macOS identity is explicitly null");
  assert.equal(pkg.build.afterPack, "scripts/after-pack-adhoc-mac.mjs", "afterPack hook runs before dmg/zip packaging");
  assert.match(workflow, /CSC_IDENTITY_AUTO_DISCOVERY:\s*"false"/, "electron-builder does not discover signing identities");
  assert.match(workflow, /name: Ad-hoc sign macOS app/, "workflow has macOS ad-hoc signing step");
  const buildIdx = workflow.indexOf("name: Build installers (electron-builder)");
  const signIdx = workflow.indexOf("name: Ad-hoc sign macOS app");
  const sumsIdx = workflow.indexOf("name: Write SHA256SUMS.txt");
  assert.ok(buildIdx >= 0 && signIdx > buildIdx && sumsIdx > signIdx, "sign step sits between electron-builder and SHA256SUMS");
  const signBlock = workflow.slice(signIdx, sumsIdx);
  assert.match(signBlock, /if:\s*matrix\.platform == 'mac'/);
  assert.match(signBlock, /find dist .*Baseless\.app/);
  assert.match(signBlock, /codesign --force --deep --sign - "\$APP_PATH"/);
  assert.match(signBlock, /codesign --verify --deep --strict --verbose=2 "\$APP_PATH"/);

  // The afterPack hook itself signs + verifies the app before dmg/zip creation.
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync: read, chmodSync, existsSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const mod = await import("../scripts/after-pack-adhoc-mac.mjs");
  const hook = mod.default;
  assert.equal(typeof hook, "function");
  const root = mkdtempSync(join(tmpdir(), "baseless-afterpack-"));
  const appOutDir = join(root, "mac-arm64");
  mkdirSync(join(appOutDir, "Baseless.app"), { recursive: true });
  const binDir = join(root, "bin");
  mkdirSync(binDir);
  const logFile = join(root, "codesign.log");
  const fakeCodesign = join(binDir, "codesign");
  writeFileSync(fakeCodesign, `#!/bin/sh\necho "$@" >> ${JSON.stringify(logFile)}\nexit 0\n`);
  chmodSync(fakeCodesign, 0o755);
  const oldPath = process.env.PATH || "";
  process.env.PATH = `${binDir}:${oldPath}`;
  try {
    await hook({
      electronPlatformName: "darwin",
      appOutDir,
      packager: { appInfo: { productFilename: "Baseless" } },
    });
    assert.equal(existsSync(join(appOutDir, "Baseless.app")), true);
    const lines = read(logFile, "utf8").trim().split("\n");
    assert.equal(lines.length, 2);
    const appPath = join(appOutDir, "Baseless.app");
    assert.deepEqual(lines[0]!.split(" "), ["--force", "--deep", "--sign", "-", appPath]);
    assert.deepEqual(lines[1]!.split(" "), ["--verify", "--deep", "--strict", "--verbose=2", appPath]);
    // Non-mac contexts are ignored without invoking codesign.
    writeFileSync(logFile, "");
    await hook({ electronPlatformName: "linux", appOutDir, packager: { appInfo: { productFilename: "Baseless" } } });
    assert.equal(read(logFile, "utf8").trim(), "");
  } finally {
    process.env.PATH = oldPath;
  }
});
