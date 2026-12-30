import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { windowsInstallerArgs, installWindowsUpdate } from "../electron/windows-update.js";
import { readRendererSource } from "./renderer-source.ts";

test("Windows updater runs the NSIS installer silently, marks it updated and asks it to reopen the app", () => {
  assert.deepEqual(windowsInstallerArgs(), ["/S", "--updated", "--force-run"]);
  const dir = mkdtempSync(join(tmpdir(), "baseless-win-update-"));
  const installer = join(dir, "Baseless.Setup.0.2.66.exe");
  writeFileSync(installer, "installer");
  const calls: any[] = [];
  let unreffed = false;
  const run = (cmd: string, args: string[], opts: any) => {
    calls.push({ cmd, args, opts });
    return { unref: () => { unreffed = true; } };
  };
  const r = installWindowsUpdate({ installerPath: installer, platform: "win32", run: run as any });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.path, installer);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmd, installer);
  assert.deepEqual(calls[0].args, ["/S", "--updated", "--force-run"]);
  assert.equal(calls[0].opts.detached, true);
  assert.equal(calls[0].opts.stdio, "ignore");
  assert.equal(unreffed, true);
});

test("Windows updater rejects non-Windows platforms, missing installers and spawn failures", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-win-update-"));
  const installer = join(dir, "Baseless.Setup.0.2.66.exe");
  writeFileSync(installer, "installer");
  assert.equal(installWindowsUpdate({ installerPath: installer, platform: "linux" }).ok, false);
  assert.equal(installWindowsUpdate({ installerPath: join(dir, "missing.exe"), platform: "win32" }).ok, false);
  const bad = installWindowsUpdate({ installerPath: installer, platform: "win32", run: (() => { throw new Error("blocked by policy"); }) as any });
  assert.equal(bad.ok, false);
  assert.match(String(bad.error), /blocked by policy/);
});

test("main downloads Windows updates ready to install and exits into the silent installer on apply", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const app = readRendererSource();
  const settingsUpdates = readFileSync(new URL("../electron/renderer/features/settings-updates.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(main, /installWindowsUpdate/);
  assert.match(main, /process\.platform === "win32"[\s\S]{0,160}canApply:\s*true/);
  assert.match(main, /installWindowsUpdate\(\{\s*installerPath/);
  assert.match(main, /updates:apply[\s\S]{0,2200}app\.exit\(0\)/);
  assert.match(settingsUpdates, /Restart & update installs the downloaded update and reopens Baseless/);
  assert.match(guide, /On Windows, click \*\*Restart & update\*\*/);
  assert.doesNotMatch(guide, /On Windows, the verified installer is saved to/);
});
