import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { withSystemPath, applySystemPath } from "../electron/system-path.js";
import { claudeCliAvailable, callProvider } from "../electron/ai-providers.js";

const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");

test("BASELESS_SYSTEM_PATH prepends shell tool dirs to PATH without duplicates", () => {
  const env = { PATH: "/usr/bin:/bin", BASELESS_SYSTEM_PATH: "/Users/me/.local/bin:/opt/homebrew/bin:/usr/bin" };
  assert.equal(withSystemPath(env).PATH, "/Users/me/.local/bin:/opt/homebrew/bin:/usr/bin:/bin");
  assert.equal(env.PATH, "/usr/bin:/bin", "input env is not mutated by withSystemPath");
  const target = { PATH: "/usr/bin", BASELESS_SYSTEM_PATH: "/opt/homebrew/bin" };
  applySystemPath(target);
  assert.equal(target.PATH, "/opt/homebrew/bin:/usr/bin");
  assert.equal(withSystemPath({ PATH: "/usr/bin" }).PATH, "/usr/bin", "unset variable leaves PATH unchanged");
});

test("Claude CLI detection and calls use BASELESS_SYSTEM_PATH for child processes", async () => {
  const old = process.env.BASELESS_SYSTEM_PATH;
  process.env.BASELESS_SYSTEM_PATH = "/Users/me/.local/bin:/opt/homebrew/bin";
  try {
    let seenEnv: any = null;
    const available = claudeCliAvailable("claude", (_bin: string, _args: string[], opts: any) => {
      seenEnv = opts.env;
      return { status: 0 };
    });
    assert.equal(available, true);
    assert.equal(seenEnv.PATH, withSystemPath(process.env).PATH);
    assert.ok(seenEnv.PATH.startsWith("/Users/me/.local/bin:/opt/homebrew/bin"));

    let spawnedEnv: any = null;
    const spawnImpl = (_bin: string, _args: string[], opts: any) => {
      spawnedEnv = opts.env;
      const child: any = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.stdin = { end: () => {} };
      child.kill = () => {};
      setTimeout(() => {
        child.stdout.emit("data", Buffer.from(JSON.stringify({ type: "result", result: JSON.stringify({ message: "Hi", tool_calls: [] }) })));
        child.emit("close", 0);
      }, 0);
      return child;
    };
    const res = await callProvider(
      { provider: "claude-cli" },
      { systemPrompt: "Rules", messages: [{ role: "user", content: "Hi" }], tools: [] },
      { spawnImpl: spawnImpl as any, claudeCliAvailable: true, env: { PATH: "/usr/bin:/bin", BASELESS_SYSTEM_PATH: "/Users/me/.local/bin:/opt/homebrew/bin" } } as any,
    );
    assert.equal(res.content, "Hi");
    assert.equal(spawnedEnv.PATH, "/Users/me/.local/bin:/opt/homebrew/bin:/usr/bin:/bin");
  } finally {
    if (old === undefined) delete process.env.BASELESS_SYSTEM_PATH; else process.env.BASELESS_SYSTEM_PATH = old;
  }
});

test("main applies BASELESS_SYSTEM_PATH at startup and the guide documents it", () => {
  assert.match(main, /import \{ applySystemPath \} from "\.\/system-path\.js"/);
  assert.match(main, /applySystemPath\(process\.env\)/);
  assert.match(guide, /BASELESS_SYSTEM_PATH/);
});
