import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { CoreClient } from "../electron/core-client.js";

test("Windows core builds with the static C runtime so clean Windows 11 can launch it", () => {
  const config = readFileSync(new URL("../.cargo/config.toml", import.meta.url), "utf8");
  assert.match(config, /\[target\.x86_64-pc-windows-msvc\]/);
  assert.match(config, /target-feature=\+crt-static/);
});

test("CoreClient handles a failed spawn without crashing the main process and hides the Windows console", async () => {
  const src = readFileSync(new URL("../electron/core-client.js", import.meta.url), "utf8");
  assert.match(src, /windowsHide:\s*true/);
  assert.match(src, /\.on\("error"/);
  const missing = join(tmpdir(), `baseless-no-such-core-${process.pid}-${Date.now()}`);
  assert.equal(existsSync(missing), false);
  const client = new CoreClient({ root: tmpdir(), index: join(tmpdir(), "index.sqlite"), bin: missing }).start();
  try {
    await assert.rejects(client.request("ping", {}), /core failed to start|ENOENT|spawn/i);
  } finally {
    client.stop();
  }
});

test("main reports startup failures instead of exiting silently", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  assert.match(main, /Baseless could not start/);
  assert.match(main, /showErrorBox\(/);
});
