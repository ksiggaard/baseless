import assert from "node:assert/strict";
import { test } from "node:test";
import { mcpConfigInfo } from "../electron/mcp-config.js";

test("MCP config is generated from the device's actual server binary path", () => {
  const info = mcpConfigInfo({ command: "/Applications/Baseless.app/Contents/Resources/baseless-core", platform: "darwin" });
  assert.equal(info.command, "/Applications/Baseless.app/Contents/Resources/baseless-core");
  assert.equal(info.platform, "darwin");
  assert.deepEqual(info.args, ["--mcp"]);
  assert.deepEqual(JSON.parse(info.json), {
    mcpServers: {
      baseless: {
        command: "/Applications/Baseless.app/Contents/Resources/baseless-core",
        args: ["--mcp"],
      },
    },
  });
  const win = mcpConfigInfo({ command: "C:\\Users\\Kasper\\AppData\\Local\\Programs\\Baseless\\resources\\baseless-core.exe", platform: "win32" });
  assert.deepEqual(JSON.parse(win.json).mcpServers.baseless.command, "C:\\Users\\Kasper\\AppData\\Local\\Programs\\Baseless\\resources\\baseless-core.exe");
  assert.throws(() => mcpConfigInfo({ command: "" }), /server path/i);
});
