// Build the MCP client configuration snippet shown in Settings → Application.
// The server path is resolved on the current device, so the snippet differs
// between macOS, Windows and Linux installs and must not be hard-coded in docs.
export function mcpConfigInfo({ command, platform = process.platform } = {}) {
  const cmd = typeof command === "string" ? command.trim() : "";
  if (!cmd) throw new Error("MCP server path is unavailable.");
  const args = ["--mcp"];
  const config = { mcpServers: { baseless: { command: cmd, args } } };
  return {
    platform,
    command: cmd,
    args,
    config,
    json: JSON.stringify(config, null, 2),
  };
}
