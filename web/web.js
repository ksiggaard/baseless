// One-pager behaviour: live download section + documentation tabs.
//
// The download section is always refreshed: a snapshot baked at build time
// (`downloads.json`) paints the page instantly, then the browser fetches the
// latest GitHub Release from the public API. If that fails (offline, rate
// limit) the snapshot and the plain `releases/latest` links stay usable.

const REPO = "ksiggaard/baseless";
export const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

const fmtSize = (n) => {
  if (!n || n < 1024) return n ? `${n} B` : "";
  const mb = n / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
};

/** Pick the newest non-draft, non-prerelease release. */
export function pickRelease(releases) {
  if (!Array.isArray(releases)) return null;
  return releases.find((r) => r && !r.draft && !r.prerelease) || releases.find((r) => r && !r.draft) || null;
}

/** Map release assets then the asset URLs onto the three download cards. */
export function findAsset(assets, platform) {
  const list = Array.isArray(assets) ? assets : [];
  const nameOf = (a) => String(a.name || "");
  if (platform === "linux") return list.find((a) => /\.AppImage$/i.test(nameOf(a))) || null;
  if (platform === "mac") return list.find((a) => /\.dmg$/i.test(nameOf(a))) || null;
  if (platform === "win") return list.find((a) => /Setup.*\.exe$/i.test(nameOf(a))) || null;
  return null;
}

function applyRelease(release, extra) {
  const versionEl = document.getElementById("hero-version");
  const label = document.getElementById("release-label");
  const notes = document.getElementById("release-notes-link");
  const checks = document.getElementById("checksums-link");
  if (!release) {
    if (label) label.textContent = "Latest downloads are on the releases page";
    return;
  }
  const version = String(release.tag_name || release.version || "").replace(/^release-v?/, "");
  const url = release.html_url || release.url || RELEASES_PAGE;
  const assets = release.assets || [];
  if (versionEl) versionEl.textContent = version ? `Version ${version}` : "Latest release";
  if (label) {
    const date = release.published_at || release.publishedAt;
    const when = date ? new Date(date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
    label.textContent = version ? `Latest release: ${version}${when ? ` (${when})` : ""}` : "Latest release";
  }
  if (notes) notes.href = url;
  if (checks) {
    const sum = assets.find((a) => /^SHA256SUMS\.txt$/i.test(a.name || ""));
    checks.href = sum ? sum.browser_download_url || sum.url : url;
  }
  for (const [platform, id, nameId, fallback] of [
    ["linux", "dl-linux", "dl-linux-name", "Download AppImage"],
    ["mac", "dl-mac", "dl-mac-name", "Download .dmg"],
    ["win", "dl-win", "dl-win-name", "Download .exe"],
  ]) {
    const asset = findAsset(assets, platform);
    const link = document.getElementById(id);
    const name = document.getElementById(nameId);
    if (link) {
      link.href = asset ? asset.browser_download_url || asset.url : url;
      link.textContent = asset ? `Download ${asset.name}` : fallback;
    }
    if (name) {
      const size = asset ? fmtSize(asset.size) : "";
      const fileName = asset ? asset.name : "";
      const dl = asset && typeof asset.download_count === "number" ? `${asset.download_count.toLocaleString()} downloads` : "";
      name.textContent = [fileName, size, dl].filter(Boolean).join(" · ") || (platform === "mac" ? "Apple Silicon" : platform === "win" ? "Installer" : "AppImage");
    }
  }
}

async function refreshDownloads() {
  // 1. Build-time snapshot so the section is right even before/without fetch.
  try {
    const res = await fetch("downloads.json", { cache: "no-store" });
    if (res.ok) {
      const snap = await res.json();
      if (snap && snap.tag) applyRelease({ ...snap, html_url: snap.url, published_at: snap.publishedAt, assets: snap.assets }, true);
    }
  } catch { /* ignore */ }
  // 2. Live, always-fresh from the GitHub Releases API.
  try {
    const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (res.ok) {
      const latest = await res.json();
      applyRelease(latest, false);
      return;
    }
  } catch { /* offline or blocked — keep snapshot / fallback links */ }
  const label = document.getElementById("release-label");
  if (label && /Checking/.test(label.textContent || "")) label.textContent = "Could not reach GitHub — the download buttons open the releases page.";
}

function wireDocTabs() {
  const links = [...document.querySelectorAll(".doc-nav [data-doc]")];
  const panels = [...document.querySelectorAll(".doc-panel[data-doc]")];
  if (!links.length || !panels.length) return;
  const show = (slug, scroll) => {
    for (const l of links) l.classList.toggle("active", l.dataset.doc === slug);
    for (const p of panels) p.classList.toggle("active", p.dataset.doc === slug);
    if (scroll) history.replaceState(null, "", `#doc-${slug}`);
  };
  for (const l of links) {
    l.addEventListener("click", (e) => {
      e.preventDefault();
      show(l.dataset.doc, true);
    });
  }
  const fromHash = () => {
    const h = location.hash.replace(/^#doc-/, "");
    if (h && panels.some((p) => p.dataset.doc === h)) show(h, false);
  };
  window.addEventListener("hashchange", fromHash);
  fromHash();
}

if (typeof document !== "undefined") {
  wireDocTabs();
  refreshDownloads();
}
