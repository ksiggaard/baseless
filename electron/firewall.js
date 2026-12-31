// Host firewall helpers for LAN web sharing. Pure detection/command builders
// (readFile is injectable so node:test stays file-system independent).
import { readFileSync } from "node:fs";

const UFW_CONF = "/etc/ufw/ufw.conf";
const UFW_RULES = "/etc/ufw/user.rules";

function defaultRead(file) {
  try { return readFileSync(file, "utf8"); } catch { return null; }
}

/** True when UFW user rules contain an ACCEPT rule for TCP `port` on `iface`
 *  (or an unrestricted interface rule). */
export function parseUfwAllowsPort(rulesText, port, interfaceName = "") {
  const portStr = String(port);
  const iface = String(interfaceName || "");
  for (const raw of String(rulesText || "").split("\n")) {
    const line = raw.trim();
    if (!line.startsWith("-A ufw-user-input")) continue;
    if (!/\s-j\s+ACCEPT\b/.test(line)) continue;
    if (!/\s-p\s+tcp\b/.test(line)) continue;
    let portMatches = false;
    const dport = /\s--dport\s+(\d+)\b/.exec(line);
    if (dport && dport[1] === portStr) portMatches = true;
    const dports = /\s--dports\s+([0-9,:]+)\b/.exec(line);
    if (!portMatches && dports) {
      for (const part of dports[1].split(",")) {
        const [lo, hi] = part.split(":");
        if (lo === portStr) portMatches = true;
        else if (lo && hi && Number(lo) <= Number(portStr) && Number(portStr) <= Number(hi)) portMatches = true;
      }
    }
    if (!portMatches) continue;
    const ifMatch = /\s-i\s+(\S+)/.exec(line);
    if (!ifMatch) return true;
    const ruleIface = ifMatch[1].replace(/\+$/, "");
    if (iface && (ifMatch[1] === iface || ifMatch[1] === `${iface}+` || ruleIface === iface)) return true;
  }
  return false;
}

export function detectFirewallStatus({ platform = process.platform, port, interfaceName = "", readFile = defaultRead } = {}) {
  const p = Number(port) || 47860;
  const iface = String(interfaceName || "");
  if (platform === "linux") {
    const conf = readFile(UFW_CONF);
    if (conf && /^ENABLED=yes\s*$/m.test(conf)) {
      const rules = readFile(UFW_RULES) || "";
      const allowed = parseUfwAllowsPort(rules, p, iface);
      return { tool: "ufw", enabled: true, port: p, interfaceName: iface, needsAllow: !allowed, canAllow: true };
    }
    return { tool: "ufw", enabled: false, port: p, interfaceName: iface, needsAllow: false, canAllow: false };
  }
  if (platform === "win32") {
    return { tool: "windows-firewall", enabled: true, port: p, interfaceName: iface, needsAllow: false, canAllow: true };
  }
  if (platform === "darwin") {
    return { tool: "macos-firewall", enabled: true, port: p, interfaceName: iface, needsAllow: false, canAllow: false };
  }
  return { tool: "none", enabled: false, port: p, interfaceName: iface, needsAllow: false, canAllow: false };
}

/** OS-native elevated command to allow the quiz TCP port. Returns null when
 *  the platform relies on its own first-listen prompt (macOS). */
export function firewallAllowCommand({ platform = process.platform, port, interfaceName = "", ufwPath = "/usr/sbin/ufw" } = {}) {
  const p = Number(port) || 47860;
  const iface = String(interfaceName || "");
  if (platform === "linux") {
    const args = iface
      ? [ufwPath, "allow", "in", "on", iface, "to", "any", "port", String(p), "proto", "tcp"]
      : [ufwPath, "allow", `${p}/tcp`];
    return { command: "pkexec", args };
  }
  if (platform === "win32") {
    const ps = `New-NetFirewallRule -DisplayName 'Baseless quiz TCP ${p}' -Direction Inbound -Protocol TCP -LocalPort ${p} -Action Allow -Profile Private`;
    return {
      command: "powershell",
      args: ["-NoProfile", "-Command", `Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile','-Command',"${ps}"`],
    };
  }
  return null;
}
