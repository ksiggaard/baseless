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
