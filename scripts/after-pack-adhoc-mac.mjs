// electron-builder afterPack hook: ad-hoc sign the packaged macOS app bundle
// with codesign before electron-builder wraps it into .dmg/.zip artifacts.
// This requires no Apple Developer certificate.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function findAppBundle(context) {
  const product = context?.packager?.appInfo?.productFilename || "Baseless";
  const outDir = context?.appOutDir || "";
  for (const name of [`${product}.app`, "Baseless.app"]) {
    const direct = path.join(outDir, name);
    if (existsSync(direct) && statSync(direct).isDirectory()) return direct;
  }
  const stack = outDir && existsSync(outDir) ? [outDir] : [];
  while (stack.length) {
    const dir = stack.shift();
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { entries = []; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (!entry.isDirectory()) continue;
      if (entry.name.endsWith(".app")) return full;
      stack.push(full);
    }
  }
  throw new Error(`ad-hoc sign: Baseless.app not found under ${outDir || "dist"}`);
}

export default async function afterPack(context) {
  if (!context || context.electronPlatformName !== "darwin") return;
  const appPath = findAppBundle(context);
  console.log(`[afterPack] ad-hoc signing ${appPath}`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", "--verbose=2", appPath], { stdio: "inherit" });
  console.log("[afterPack] ad-hoc signature verified");
}
