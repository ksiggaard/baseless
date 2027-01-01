// Site behaviour shared by the one-pager and the guide subpages:
// - live download section (refreshed from the GitHub Releases API)
// - mobile main menu toggle
// - guide tabs on the one-pager
// - in-page table of contents scroll spy on long pages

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

/** Map a platform to its release asset (AppImage / .dmg / NSIS setup .exe). */
export function findAsset(assets, platform) {
  const list = Array.isArray(assets) ? assets : [];
  const nameOf = (a) => String(a.name || "");
  if (platform === "linux") return list.find((a) => /\.AppImage$/i.test(nameOf(a))) || null;
  if (platform === "mac") return list.find((a) => /\.dmg$/i.test(nameOf(a))) || null;
  if (platform === "win") return list.find((a) => /Setup.*\.exe$/i.test(nameOf(a))) || null;
  return null;
}

function applyRelease(release) {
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
  if (!document.getElementById("downloads")) return;
  // 1. Build-time snapshot so the section is right even before/without fetch.
  try {
    const res = await fetch("downloads.json", { cache: "no-store" });
    if (res.ok) {
      const snap = await res.json();
      if (snap && snap.tag) applyRelease({ ...snap, html_url: snap.url, published_at: snap.publishedAt, assets: snap.assets });
    }
  } catch { /* ignore */ }
  // 2. Live, always-fresh from the GitHub Releases API.
  try {
    const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (res.ok) {
      applyRelease(await res.json());
      return;
    }
  } catch { /* offline or blocked — keep snapshot / fallback links */ }
  const label = document.getElementById("release-label");
  if (label && /Checking/.test(label.textContent || "")) label.textContent = "Could not reach GitHub — the download buttons open the releases page.";
}

/** Mobile menu: the toggle shows/hides the shared main navigation and keeps aria-expanded in sync. */
export function initMobileMenu() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("site-nav");
  if (!toggle || !nav) return;
  const setOpen = (open) => {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") { setOpen(false); toggle.focus(); } });
}

/** Guide tabs on the one-pager (ARIA tablist: click, arrow keys, Home/End). */
export function initDocTabs() {
  const tabs = [...document.querySelectorAll('.doc-nav [role="tab"]')];
  const panels = [...document.querySelectorAll(".doc-panel[data-doc]")];
  if (!tabs.length || !panels.length) return;
  const show = (slug, updateHash = true) => {
    for (const t of tabs) {
      const on = t.dataset.doc === slug;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    }
    for (const p of panels) {
      const on = p.dataset.doc === slug;
      p.classList.toggle("active", on);
      p.hidden = !on;
    }
    if (updateHash) history.replaceState(null, "", `#doc-${slug}`);
  };
  tabs.forEach((t, idx) => {
    t.addEventListener("click", (e) => { e.preventDefault(); show(t.dataset.doc); });
    t.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
      if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
      if (e.key === "Home") next = 0;
      if (e.key === "End") next = tabs.length - 1;
      if (next === null) return;
      e.preventDefault();
      tabs[next].focus();
      show(tabs[next].dataset.doc);
    });
  });
  const fromHash = () => {
    const h = location.hash.replace(/^#doc-/, "");
    if (h && panels.some((p) => p.dataset.doc === h)) show(h, false);
  };
  window.addEventListener("hashchange", fromHash);
  fromHash();
}

/**
 * Scroll spy: highlights the table-of-contents link for the heading currently
 * at the top of the viewport. Uses getBoundingClientRect on scroll (rAF
 * throttled) so it is exact on short and very long pages alike.
 */
export function initScrollSpy() {
  const links = [...document.querySelectorAll(".toc-link[data-toc]")];
  const targets = links.map((l) => document.getElementById(l.dataset.toc)).filter(Boolean);
  if (!links.length || !targets.length) return () => {};
  let active = null;
  // At the very bottom of the page the last heading may never reach the top
  // (the page is too short); treat "scrolled to the end" as the last section.
  const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const update = () => {
    const offset = 96; // below the sticky header
    let current = targets[0];
    let best = -Infinity;
    for (const t of targets) {
      const top = t.getBoundingClientRect().top;
      if (top <= offset && top > best) { best = top; current = t; }
    }
    if (location.hash && targets.some((t) => `#${t.id}` === location.hash)) {
      const hashed = targets.find((t) => `#${t.id}` === location.hash);
      if (hashed.getBoundingClientRect().top > offset) current = hashed;
    }
    if (atBottom() && window.scrollY > offset) current = targets[targets.length - 1];
    if (current === active) return;
    active = current;
    for (const l of links) {
      const on = l.dataset.toc === current.id;
      l.classList.toggle("active", on);
      if (on) l.setAttribute("aria-current", "true");
      else l.removeAttribute("aria-current");
    }
  };
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("hashchange", update);
  window.addEventListener("resize", onScroll);
  update();
  return update;
}

if (typeof document !== "undefined") {
  initMobileMenu();
  initDocTabs();
  initScrollSpy();
  refreshDownloads();
}
