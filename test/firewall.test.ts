import assert from "node:assert/strict";
import { test } from "node:test";
import { detectFirewallStatus, firewallAllowCommand, parseUfwAllowsPort } from "../electron/firewall.js";

const ufwEnabled = "ENABLED=yes\n";
const ufwDisabled = "ENABLED=no\n";

test("UFW rule parsing recognizes allow rules for the right port and interface", () => {
  const rules = [
    "*filter",
    "### tuple ### allow tcp 53317 0.0.0.0/0 any 0.0.0.0/0 in",
    "-A ufw-user-input -p tcp --dport 53317 -j ACCEPT",
    "### tuple ### allow tcp 47860 192.168.8.0/24 any 0.0.0.0/0 in_wlp3s0",
    "-A ufw-user-input -i wlp3s0 -p tcp --dport 47860 -j ACCEPT",
  ].join("\n");
  assert.equal(parseUfwAllowsPort(rules, 53317, "wlp3s0"), true);
  assert.equal(parseUfwAllowsPort(rules, 47860, "wlp3s0"), true);
  assert.equal(parseUfwAllowsPort(rules, 47860, "eth0"), false);
  assert.equal(parseUfwAllowsPort(rules, 47861, "wlp3s0"), false);
  assert.equal(parseUfwAllowsPort("-A ufw-user-input -i wlp3s0 -p tcp -m multiport --dports 47860,47861 -j ACCEPT", 47861, "wlp3s0"), true);
});

test("detectFirewallStatus reports UFW blocking when enabled without an allow rule", () => {
  const read = (files: Record<string, string>) => (file: string) => files[file] ?? null;
  const blocked = detectFirewallStatus({
    platform: "linux", port: 47860, interfaceName: "wlp3s0",
    readFile: read({ "/etc/ufw/ufw.conf": ufwEnabled, "/etc/ufw/user.rules": "-A ufw-user-input -p tcp --dport 53317 -j ACCEPT" }),
  });
  assert.equal(blocked.needsAllow, true);
  assert.equal(blocked.tool, "ufw");
  assert.equal(blocked.canAllow, true);
  const allowed = detectFirewallStatus({
    platform: "linux", port: 47860, interfaceName: "wlp3s0",
    readFile: read({ "/etc/ufw/ufw.conf": ufwEnabled, "/etc/ufw/user.rules": "-A ufw-user-input -i wlp3s0 -p tcp --dport 47860 -j ACCEPT" }),
  });
  assert.equal(allowed.needsAllow, false);
  const disabled = detectFirewallStatus({
    platform: "linux", port: 47860, interfaceName: "wlp3s0",
    readFile: read({ "/etc/ufw/ufw.conf": ufwDisabled }),
  });
  assert.equal(disabled.needsAllow, false);
  const other = detectFirewallStatus({ platform: "darwin", port: 47860, interfaceName: "en0", readFile: read({}) });
  assert.equal(other.needsAllow, false);
  assert.equal(other.tool, "macos-firewall");
});

test("firewallAllowCommand builds OS-native elevated allow commands without shell strings", () => {
  const linux = firewallAllowCommand({ platform: "linux", port: 47860, interfaceName: "wlp3s0", ufwPath: "/usr/sbin/ufw" });
  assert.ok(linux);
  assert.equal(linux.command, "pkexec");
  assert.deepEqual(linux.args, ["/usr/sbin/ufw", "allow", "in", "on", "wlp3s0", "to", "any", "port", "47860", "proto", "tcp"]);
  const linuxAny = firewallAllowCommand({ platform: "linux", port: 47861, interfaceName: "", ufwPath: "/usr/sbin/ufw" });
  assert.deepEqual(linuxAny?.args, ["/usr/sbin/ufw", "allow", "47861/tcp"]);
  const win = firewallAllowCommand({ platform: "win32", port: 47860, interfaceName: "" });
  assert.equal(win?.command, "powershell");
  assert.match(win?.args.join(" ") || "", /New-NetFirewallRule/);
  assert.equal(firewallAllowCommand({ platform: "darwin", port: 47860, interfaceName: "en0" }), null);
});

test("Share on LAN dialog shows QR codes and an allow-through-firewall button", async () => {
  const { readFileSync } = await import("node:fs");
  const ws = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
  const server = readFileSync(new URL("../electron/web-server/server.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles/views.css", import.meta.url), "utf8");
  assert.match(ws, /web-allow-firewall-btn/);
  assert.match(ws, /webAllowFirewall\?\.\(\)/);
  assert.match(ws, /drawFirewall\(info\.firewall\)/);
  assert.match(ws, /web-share-qr/);
  assert.match(ws, /sh\.qrSvg/);
  assert.match(server, /export function qrSvgFor\(/);
  assert.match(server, /qrSvg = url \? qrSvgFor\(url\) : ""/);
  assert.match(css, /\.web-share-qr-img/);
  const { qrSvgFor } = await import("../electron/web-server/server.js");
  const svg = qrSvgFor("http://192.168.8.123:47860/join/ABC123?passcode=XYZ");
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.match(svg, /<path/);
});
