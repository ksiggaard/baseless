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

test("macOS release build uses electron-builder ad-hoc signing and verifies packaged artifacts", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.build.mac.identity, "-", "electron-builder uses its built-in ad-hoc signing identity");
  assert.equal(pkg.build.afterPack, undefined, "no custom afterPack signing hook duplicates electron-builder signing");
  assert.equal(pkg.build.mac.hardenedRuntime, false);
  assert.match(workflow, /CSC_IDENTITY_AUTO_DISCOVERY:\s*"false"/, "electron-builder does not discover signing identities");
  assert.match(workflow, /name: Verify macOS ad-hoc signature/, "workflow has a macOS signature verification step");
  const buildIdx = workflow.indexOf("name: Build installers (electron-builder)");
  const verifyIdx = workflow.indexOf("name: Verify macOS ad-hoc signature");
  const sumsIdx = workflow.indexOf("name: Write SHA256SUMS.txt");
  assert.ok(buildIdx >= 0 && verifyIdx > buildIdx && sumsIdx > verifyIdx, "verification sits between electron-builder and SHA256SUMS");
  const verifyBlock = workflow.slice(verifyIdx, sumsIdx);
  assert.match(verifyBlock, /if:\s*matrix\.platform == 'mac'/);
  assert.doesNotMatch(verifyBlock, /codesign --force --deep --sign -/, "workflow does not re-sign after packaging");
  assert.match(verifyBlock, /find dist .*Baseless\.app/);
  assert.match(verifyBlock, /codesign --verify --deep --strict --verbose=2 "\$APP_PATH"/);
  assert.match(verifyBlock, /hdiutil attach/);
  assert.match(verifyBlock, /codesign --verify --deep --strict --verbose=2 "\$MOUNT_DIR\/Baseless\.app"/);
  assert.match(verifyBlock, /ditto -x -k/);
  assert.match(verifyBlock, /ZIP_APP=.*Baseless\.app|find "\$UNZIP_DIR" .*Baseless\.app/);
  assert.match(verifyBlock, /codesign --verify --deep --strict --verbose=2 "\$ZIP_APP"/);
});
