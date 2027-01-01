#!/usr/bin/env node
// Guided quiz walkthrough for iterative review.
//
// Drives the desktop app over Chrome DevTools Protocol (CDP) stage by stage,
// printing what the host is showing and pausing after each stage so you can
// look, try things yourself and type feedback. It also opens the phone player
// in a headless Chromium ("external client") that joins the LAN room and
// answers, so the full host + phone loop can be reviewed.
//
// Quick start (one command, launches the app on the sample workspace):
//   node scripts/quiz-walkthrough.mjs
//   node scripts/quiz-walkthrough.mjs --quiz "Musikquiz 2022–2026" --players 2
//   node scripts/quiz-walkthrough.mjs --port 9333          # attach to your own CDP app
//   node scripts/quiz-walkthrough.mjs --no-pause            # run through unattended
//
// Options:
//   --port <n>            CDP port (default 9333). Without --attach the script
//                         launches the app itself with --remote-debugging-port.
//   --attach              Do not launch the app; attach to the given --port.
//   --workspace <dir>     Workspace to launch (default samples/acme).
//   --quiz <title>        Quiz page title (default: first quiz found).
//   --players <n>         External phone clients to spawn (default 1; 0 = none).
//   --answer <auto|hold>  Phone clients answer automatically (auto, default)
//                         or only join (hold).
//   --phone-browser       Launch visible (non-headless) Chromium for the phone
//                         client instead of headless.
//   --delay-ms <n>        Settle delay after host actions (default 700).
//   --no-pause            Don't wait for Enter between stages.
//
// Your typed notes are collected and saved to /tmp/opencode/quiz-walkthrough-notes.md
// at the end (with the stage each note belongs to).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output, argv } from "node:process";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");
const args = argv.slice(2);
function opt(name, dflt) {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = args[i + 1];
  return v && !v.startsWith("--") ? v : true;
}
const flag = (name) => args.includes(`--${name}`);
const port = Number(opt("port", 9333));
const attach = flag("attach");
const workspace = String(opt("workspace", join(repoRoot, "samples", "acme")));
const quizTitle = String(opt("quiz", ""));
const playerCount = Math.max(0, Number(opt("players", 1)));
const answerMode = String(opt("answer", "auto"));
const settleMs = Math.max(0, Number(opt("delay-ms", 700)));
const noPause = flag("no-pause");
const visiblePhone = flag("phone-browser");
const chromium = ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"].find((p) => existsSync(p)) || "";
const notesFile = "/tmp/opencode/quiz-walkthrough-notes.md";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rl = noPause ? null : createInterface({ input, output });
const notes = [];
const livePhones = [];
function cleanupChildren() {
  for (const p of livePhones.splice(0)) { try { p.close(); } catch { /* ignore */ } }
  killAppTree();
}
process.on("exit", () => { for (const p of livePhones) { try { p.close(); } catch { /* ignore */ } } });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { cleanupChildren(); process.exit(130); });
function say(line = "") { console.log(line); }
async function stage(title, summary) {
  say(`\n━━ ${title} ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  if (summary) say(summary);
  if (!rl) { await sleep(settleMs); return; }
  const note = await rl.question("   [Enter] next   ·   or type feedback for this step › ");
  if (note && note.trim()) { notes.push({ title, note: note.trim() }); say(`   💬 noted: ${note.trim()}`); }
}

// ---- Minimal CDP client (Electron + Chromium) ------------------------------
class Cdp {
  constructor(wsUrl, label) {
    this.label = label;
    this.ws = new WebSocket(wsUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.errors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", () => reject(new Error(`CDP error (${label})`)), { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const r = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        r(msg);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        this.errors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
      }
    });
  }
  send(method, params = {}) {
    return new Promise((resolve) => {
      const id = ++this.nextId;
      this.pending.set(id, resolve);
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async call(method, params = {}) {
    const r = await this.send(method, params);
    if (r.error) throw new Error(`${this.label}: ${r.error.message || JSON.stringify(r.error)}`);
    return r.result;
  }
  async init() {
    await this.ready;
    await this.call("Runtime.enable");
    await this.call("Page.enable").catch(() => {});
  }
  async evaluate(expression) {
    const r = await this.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${this.label}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result?.value;
  }
  async click(selector) {
    const ok = await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new MouseEvent("mousedown", init));
      el.dispatchEvent(new MouseEvent("mouseup", init));
      el.dispatchEvent(new MouseEvent("click", init));
      return true;
    })()`);
    if (!ok) throw new Error(`${this.label}: missing ${selector}`);
  }
  async clickText(text, selector = "button, [role=button], [role=menuitem], .fuzzy-item") {
    const ok = await this.evaluate(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .filter((el) => (el.textContent || "").replace(/\\s+/g, " ").trim().includes(${JSON.stringify(text)}));
      const el = els[0];
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new MouseEvent("mousedown", init));
      el.dispatchEvent(new MouseEvent("mouseup", init));
      el.dispatchEvent(new MouseEvent("click", init));
      return true;
    })()`);
    if (!ok) throw new Error(`${this.label}: missing text ${text}`);
  }
  async clickButton(label) {
    const ok = await this.evaluate(`(() => {
      const els = [...document.querySelectorAll("button")].filter((b) => (b.textContent || "").replace(/\\s+/g, " ").trim() === ${JSON.stringify(label)});
      const el = els[0] || [...document.querySelectorAll("button")].find((b) => (b.textContent || "").trim().includes(${JSON.stringify(label)}));
      if (!el || el.disabled) return false;
      const r = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new MouseEvent("mousedown", init));
      el.dispatchEvent(new MouseEvent("mouseup", init));
      el.dispatchEvent(new MouseEvent("click", init));
      return true;
    })()`);
    if (!ok) throw new Error(`${this.label}: missing enabled button “${label}”`);
  }
  async setInput(selector, value) {
    const ok = await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.focus();
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      setter ? setter.call(el, ${JSON.stringify(value)}) : (el.value = ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`${this.label}: missing input ${selector}`);
  }
  async waitFor(expression, timeoutMs = 15000) {
    const end = Date.now() + timeoutMs;
    let last;
    while (Date.now() < end) {
      try { last = await this.evaluate(expression); if (last) return last; } catch (e) { last = e; }
      await sleep(120);
    }
    const text = await this.evaluate("document.body?.innerText?.slice(0, 900) || ''").catch(() => "");
    throw new Error(`${this.label}: timed out waiting for ${expression}\n${String(last)}\n${text}`);
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function cdpTargets(debugPort) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    try {
      return await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    } catch { /* retry */ }
    await sleep(200);
  }
  return [];
}
async function waitForTarget(debugPort, match, timeoutMs = 40000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const list = await cdpTargets(debugPort);
    const t = (list || []).find((x) => x.type === "page" && match(x));
    if (t) return t;
    await sleep(200);
  }
  throw new Error(`No CDP page target on port ${debugPort}`);
}

// ---- Launch the desktop app ourselves when not attaching ------------------
let launchedApp = null;
/** True when something already answers CDP on the port. */
async function portHasCdp(debugPort) {
  try {
    const r = await fetch(`http://127.0.0.1:${debugPort}/json/version`, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch { return false; }
}
function killAppTree() {
  const child = launchedApp;
  launchedApp = null;
  if (!child || child.exitCode != null) return;
  const kill = (sig) => { try { process.kill(-child.pid, sig); } catch { try { child.kill(sig); } catch { /* ignore */ } } };
  kill("SIGTERM");
  // Wait briefly so the app releases its ports before the script exits (a
  // leftover app on the same CDP/LAN port would hijack the next walkthrough).
  const end = Date.now() + 1500;
  while (Date.now() < end) {
    try { process.kill(-child.pid, 0); } catch { return; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);
  }
  kill("SIGKILL");
}
async function ensureDesktop() {
  if (attach) {
    if (!(await portHasCdp(port))) throw new Error(`No app is listening with CDP on 127.0.0.1:${port} (start one with --remote-debugging-port=${port})`);
    return;
  }
  if (await portHasCdp(port)) {
    throw new Error(`Something already answers CDP on 127.0.0.1:${port} (maybe a previous walkthrough app). Close it, or pass --attach to use it, or --port <other>.`);
  }
  const electronPath = require("electron");
  const extra = process.platform === "linux" ? ["--ozone-platform=wayland", "--disable-gpu"] : [];
  const env = {
    ...process.env,
    BASELESS_ROOT: workspace,
    ELECTRON_DISABLE_SECURITY_WARNINGS: "1",
  };
  // detached:true puts Electron (+ its children) in their own process group so
  // the whole tree can be killed reliably on exit.
  launchedApp = spawn(electronPath, [".", `--remote-debugging-port=${port}`, "--no-sandbox", ...extra], {
    cwd: repoRoot, env, stdio: ["ignore", "ignore", "ignore"], detached: true,
  });
  launchedApp.unref();
  say(`Launched app on ${workspace} (CDP ${port}) — pid ${launchedApp.pid}`);
  // Wait for the CDP endpoint before continuing.
  const end = Date.now() + 20000;
  while (Date.now() < end && !(await portHasCdp(port))) await sleep(200);
  if (!(await portHasCdp(port))) throw new Error(`App did not expose CDP on 127.0.0.1:${port}`);
  return launchedApp;
}

// ---- Phone client (headless or visible Chromium) ---------------------------
async function launchPhone(joinUrl, name, idx) {
  if (!chromium) throw new Error("chromium not found; install Chromium or pass --players 0");
  const dbgPort = 9400 + idx + Math.floor(Math.random() * 60);
  const dir = `/tmp/opencode/quiz-phone-${idx}-${Date.now()}`;
  mkdirSync(dir, { recursive: true });
  const child = spawn(chromium, [
    ...(visiblePhone ? [] : ["--headless=new"]),
    "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    `--remote-debugging-port=${dbgPort}`,
    "--window-size=412,915",
    `--user-data-dir=${dir}`,
    "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore"], detached: true });
  child.unref();
  const target = await waitForTarget(dbgPort, () => true, 20000).catch((e) => {
    try { process.kill(-child.pid, "SIGKILL"); } catch { /* ignore */ }
    throw e;
  });
  const cdp = new Cdp(target.webSocketDebuggerUrl, `phone ${name}`);
  await cdp.init();
  await cdp.call("Page.navigate", { url: joinUrl });
  await cdp.waitFor(`!!document.querySelector('#quiz-join') && !document.querySelector('#quiz-join').hidden && !!document.querySelector('#quiz-join-form')`, 25000);
  // Wait for the client script to finish its boot (join handler attached,
  // passcode prefilled from the QR url, join-info fetched).
  await sleep(900);
  await cdp.setInput("#quiz-name", name);
  // Make sure the passcode is in the input even if the field stayed visible.
  await cdp.evaluate(`(() => {
    const input = document.getElementById('quiz-passcode');
    const url = new URL(location.href).searchParams.get('passcode') || '';
    if (input && !input.value && url) { input.value = url; input.dispatchEvent(new Event('input', { bubbles: true })); }
  })()`);
  // Submit via requestSubmit (fires the submit listener) with a click fallback.
  await cdp.evaluate(`(() => {
    const form = document.getElementById('quiz-join-form');
    if (form && typeof form.requestSubmit === 'function') form.requestSubmit(); else form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`);
  try {
    await cdp.waitFor(`!document.querySelector('#quiz-play').hidden`, 20000);
  } catch {
    const dbg = await cdp.evaluate(`({
      err: document.getElementById('quiz-join-error')?.textContent || '',
      name: document.getElementById('quiz-name')?.value || '',
      passcode: document.getElementById('quiz-passcode')?.value || '',
      passcodeHidden: document.getElementById('quiz-passcode-row')?.hidden,
      href: location.href,
    })`);
    cdp.close();
    try { process.kill(-child.pid, "SIGKILL"); } catch { /* ignore */ }
    throw new Error(`join failed for ${name}: ${JSON.stringify(dbg)}`);
  }
  return {
    name, idx, cdp, child,
    async answer() {
      return cdp.evaluate(`(() => {
        if (document.getElementById('quiz-intro') && !document.getElementById('quiz-intro').hidden) return { skipped: 'intro' };
        if (document.querySelector('.quiz-answered-note')) return { skipped: 'already answered' };
        const submit = document.querySelector('.quiz-submit');
        if (submit && submit.textContent.includes('Lock in')) {
          if (submit.disabled) return { skipped: 'number not ready' };
          submit.click(); return { number: true };
        }
        const opts = [...document.querySelectorAll('.quiz-option')].filter((b) => !b.disabled);
        if (!opts.length) return { skipped: 'no options' };
        opts[0].click();
        const s = document.querySelector('.quiz-submit');
        if (s && !s.disabled) s.click();
        return { option: opts.map((o) => o.textContent.trim()).slice(0, 4) };
      })()`);
    },
    async view() {
      return cdp.evaluate(`({
        progress: document.getElementById('quiz-progress')?.textContent || '',
        stage: (document.getElementById('quiz-stage')?.innerText || '').replace(/\\n+/g, ' | ').slice(0, 200),
        intro: !!(document.getElementById('quiz-intro') && !document.getElementById('quiz-intro').hidden),
      })`);
    },
    close() {
      cdp.close();
      // Kill the whole Chromium process group (renderer/GPU/zygote children).
      try { process.kill(-child.pid, "SIGKILL"); } catch { try { child.kill("SIGKILL"); } catch { /* ignore */ } }
    },
  };
}

// ---- Main ------------------------------------------------------------------
async function main() {
  await ensureDesktop();
  say(`Quiz walkthrough — desktop CDP on 127.0.0.1:${port}`);
  const target = await waitForTarget(port, (t) => /index\.html/.test(t.url || "") && !/presenter/.test(t.url || ""));
  const app = new Cdp(target.webSocketDebuggerUrl, "desktop");
  await app.init();
  await app.waitFor("document.body && document.querySelector('.workspace-btn, .sidebar, .home-hero')", 25000);

  // 1. Find quiz pages via the core sidebar, then open one via the fuzzy finder.
  const quizPages = await app.evaluate(`(async () => {
    const r = await window.baseless.request("sidebar", {});
    return (r?.result?.elements || []).filter((e) => e.kind === "page" && (e.icon === "material:quiz" || /quiz/i.test(e.title || ""))).map((e) => ({ id: e.id, title: e.title, icon: e.icon }));
  })()`);
  say(`\nQuiz pages: ${quizPages.map((p) => `“${p.title}”`).join(", ") || "(none found by name)"}`);
  const wanted = quizTitle || (quizPages[0]?.title || "");
  await stage("1/7 Open the quiz page", `About to open ${wanted ? `“${wanted}”` : "a quiz page"} via the fuzzy finder.`);

  // The tab-strip "+" handles mousedown (not click), so use the real click helper.
  await app.click(".tab-new-btn");
  await app.waitFor('!!document.querySelector(".fuzzy-overlay")', 10000);
  await app.setInput(".fuzzy-input", wanted);
  await app.waitFor('document.querySelectorAll(".fuzzy-item").length > 0', 10000);
  // Fuzzy items also open on mousedown/click via the DOM helper; for safety click the first.
  const fuzzyClicked = await app.evaluate(`(() => {
    const el = document.querySelector(".fuzzy-item");
    if (!el) return false;
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, view: window }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, button: 0, view: window }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, view: window }));
    return true;
  })()`);
  if (!fuzzyClicked) throw new Error("fuzzy finder returned no items");
  await app.waitFor('!!document.querySelector(".quiz-locked-view, .quiz-accordion, .quiz-preview-panel, [data-quiz-preview]")', 25000);
  await sleep(settleMs);

  const pageInfo = await app.evaluate(`({
    title: document.querySelector('.page-title')?.value || '',
    locked: !!document.querySelector('.quiz-locked-view'),
    editQuiz: !!document.querySelector('.quiz-edit-btn'),
    present: !!(document.querySelector('.quiz-present-btn') || document.querySelector('.quiz-locked-present-btn')),
  })`);
  say(`Opened: ${JSON.stringify(pageInfo)}`);

  await stage("2/7 Quiz page (view / edit)", "Look at the quiz page: locked view hides answers, Edit quiz shows the editor + live preview. Try switching, then continue and we'll click Present.");

  // 3. Present (enter edit first if the Present button is only in the preview panel).
  let presentSelector = pageInfo.locked ? ".quiz-locked-present-btn" : ".quiz-present-btn";
  if (!(await app.evaluate(`!!document.querySelector(${JSON.stringify(presentSelector)})`))) {
    await app.click(".quiz-edit-btn").catch(() => {});
    await app.waitFor('!!document.querySelector(".quiz-present-btn")', 15000);
    presentSelector = ".quiz-present-btn";
  }
  await app.click(presentSelector);
  await app.waitFor('!!document.querySelector(".quiz-player-overlay")', 30000);
  await app.waitFor('!!document.querySelector(".quiz-player-join-url, .quiz-player-join, .quiz-player-qr")', 20000).catch(() => {});
  await sleep(settleMs);

  const roomInfo = await app.evaluate(`(async () => {
    const info = await window.baseless.webInfo();
    const quiz = (info?.state?.shares || []).find((s) => s.kind === 'quiz');
    if (!quiz) return null;
    const r = await window.baseless.quizRoomState(quiz.token);
    const st = r?.state || {};
    const base = st.joinUrl || quiz.url || '';
    return { token: quiz.token, url: quiz.url, joinUrl: base, qrUrl: st.qrUrl || (base && st.joinPasscode ? base + '?passcode=' + encodeURIComponent(st.joinPasscode) : base), passcode: st.joinPasscode || '', bind: st.bindAddress || '' };
  })()`);
  const joinUrl = roomInfo?.joinUrl || roomInfo?.url || "";
  const phoneUrl = roomInfo?.qrUrl || joinUrl;
  const passcode = roomInfo?.passcode || "";
  say(`\nLAN room: ${joinUrl || "(URL pending)"}`);
  say(`Passcode: ${passcode || "(none)"}   (open in a phone/browser on the same Wi-Fi)`);
  await stage("3/7 Presenting: host lobby + QR", `${joinUrl ? `Phone join URL: ${joinUrl}\n   Passcode: ${passcode}` : "Host lobby is open (LAN room may still be starting)."}\n   Check the QR code, join URL/passcode and the Join as a player button.`);

  // 4. Spawn external phone clients and let them join.
  const phones = [];
  if (answerMode !== "hold" || playerCount > 0) {
    if (joinUrl && playerCount > 0) {
      if (!chromium) say("   (headless chromium not found — skipping external phone clients)");
      else {
        const names = ["Alex", "Bo", "Cleo", "Dee"];
        for (let i = 0; i < playerCount; i++) {
          try {
            const p = await launchPhone(phoneUrl, names[i] || `Player ${i + 1}`, i);
            phones.push(p); livePhones.push(p);
            say(`   phone client ${p.name} joined → ${JSON.stringify(await p.view())}`);
          } catch (e) { say(`   phone client ${i + 1} failed: ${e.message}`); }
        }
      }
    }
    await stage("4/7 Players joined (external phone clients)", phones.length ? `${phones.length} phone client(s) joined the lobby — the host roster should show them.` : "No phone clients running; join from a real phone with the URL above, then continue.");
  }

  // 5. Start quiz, then step through the question flow.
  if (!phones.length && answerMode !== "hold") say("   (no phone clients — the host will not auto-advance between questions; use Reveal/Next buttons)");
  await app.clickButton("Start quiz");
  await sleep(400);
  let guard = 0;
  let lastSig = "";
  while (guard++ < 400) {
    const host = await app.evaluate(`(() => {
      const o = document.querySelector('.quiz-player-overlay');
      if (!o) return { closed: true };
      return {
        intro: !!document.querySelector('.quiz-intro-overlay:not([hidden])'),
        introTitle: [...document.querySelectorAll('.quiz-intro-title')].map((e) => e.textContent).join(' ') || '',
        kicker: [...document.querySelectorAll('.quiz-player-kicker')].map((e) => e.textContent).join(' · ').slice(0, 200),
        heading: [...document.querySelectorAll('.quiz-player-heading')].map((e) => e.textContent).join(' ').slice(0, 120),
        controls: [...document.querySelectorAll('.quiz-player-controls .quiz-player-btn')].map((b) => ({ label: b.textContent.trim(), enabled: !b.disabled, primary: b.classList.contains('primary') })),
        text: (o.innerText || '').replace(/\\n+/g, ' | ').slice(0, 360),
      };
    })()`);
    if (!host || host.closed) break;
    if (process.env.WALK_DEBUG) say(`   [dbg ${guard}] intro=${host.intro} controls=${JSON.stringify(host.controls)} kicker=${host.kicker.slice(0,60)}`);

    if (host.intro) {
      await sleep(120);
      const title = host.introTitle || "intro";
      const sig = `intro:${host.introTitle}:${host.kicker}`;
      if (sig !== lastSig) {
        lastSig = sig;
        await stage("Question intro card", `The question-type card is up: “${title}”. It animates in, holds and animates out; the question timer starts after it.`);
      }
      await app.waitFor("!document.querySelector('.quiz-intro-overlay:not([hidden])')", 10000).catch(() => {});
      continue;
    }
    const reveal = host.controls.find((c) => /^Reveal answers$/.test(c.label));
    if (reveal && reveal.enabled) {
      const sig = `q:${host.kicker}:${host.heading}`;
      if (sig !== lastSig) {
        lastSig = sig;
        // Let external clients answer as the question opens.
        if (phones.length && answerMode === "auto") {
          await sleep(900);
          for (const p of phones) {
            const res = await p.answer().catch((e) => ({ error: e.message }));
            say(`   phone ${p.name} answered → ${JSON.stringify(res)} · view: ${JSON.stringify(await p.view().catch(() => ({})))}`);
          }
        }
        await stage("Question open (options + timer)", `Host: ${host.text}\n   Answered roster on host + phones should now show activity; phones show the prompt + answer cards + timer.`);
        if (phones.length && answerMode === "hold") {
          say("   (answer mode = hold: phone clients joined but did not answer)");
        }
      } else if (phones.length && answerMode === "auto") {
        for (const p of phones) await p.answer().catch(() => {});
      }
      // Wait a moment; if every player answered, the room may have already
      // locked the question on its own (no Reveal button any more).
      await sleep(450);
      const stillReveal = await app.evaluate("[...document.querySelectorAll('.quiz-player-controls .quiz-player-btn')].some((b) => /^Reveal answers$/.test(b.textContent.trim()) && !b.disabled)");
      if (stillReveal) {
        if (!phones.length || answerMode === "hold") {
          await stage("Reveal answers", "Click Reveal answers on the host (or press Space) when you're ready — the script will do it for you on Enter.");
        }
        await app.clickButton("Reveal answers");
      } else if (phones.length && answerMode === "auto") {
        say("   (all players answered — question locked automatically)");
      }
      await sleep(settleMs);
      continue;
    }
    const next = host.controls.find((c) => c.primary && /^(Next question|Show final results|Start quiz|Start )/i.test(c.label));
    if (next && next.enabled) {
      const sig = `res:${next.label}:${host.text.slice(0, 80)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        if (/^Start /i.test(next.label) && /Round break/i.test(host.kicker)) {
          await stage("Round separator", `Host: ${host.text}`);
        } else {
          await stage("Results + scoreboard", `Host: ${host.text}\n   Review the results screen (scoreboard, crown/emoji, auto-advance bar).`);
        }
      }
      await app.clickButton(next.label);
      await sleep(settleMs);
      continue;
    }
    const unlock = host.controls.find((c) => c.enabled && /^(Show answer options|Skip wait)$/.test(c.label));
    if (unlock) {
      const sig = `wait:${host.kicker}:${unlock.label}:${host.text.slice(-60)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        await stage("Video / pre-options wait", `Host: ${host.text}\n   The question card is waiting before the options open (video ends / answer delay). The script will click “${unlock.label}” for you.`);
      }
      try { await app.clickButton(unlock.label); } catch { /* the wait may have ended on its own */ }
      await sleep(settleMs);
      continue;
    }
    if (host.controls.some((c) => /Finish quiz/.test(c.label)) && /final/i.test(host.kicker)) break;
    await sleep(500);
  }

  const final = await app.evaluate("(document.querySelector('.quiz-player-overlay')?.innerText || '').replace(/\\n+/g, ' | ').slice(0, 420)");
  await stage("Final results", `Host: ${final}`);
  const errs = [...app.errors, ...phones.flatMap((p) => p.cdp.errors.map((e) => `${p.name}: ${e}`))];
  say(`\nEncountered ${errs.length} renderer error(s)${errs.length ? `: ${errs.join(" | ")}` : " — none"}`);
  if (notes.length) {
    mkdirSync(dirname(notesFile), { recursive: true });
    writeFileSync(notesFile, "# Quiz walkthrough notes\n\n" + notes.map((n) => `## ${n.title}\n${n.note}\n`).join("\n"));
    say(`\nYour feedback notes were saved to ${notesFile}`);
  } else {
    say("\n(no feedback notes typed this run)");
  }
  await stage("Done", "Walkthrough finished. Press Enter to close the phone clients and exit.");
  app.close();
  rl?.close();
  // Interactive runs leave the desktop app open so you can keep clicking
  // around after the scripted pass; unattended runs clean everything up.
  for (const p of livePhones.splice(0)) { try { p.close(); } catch { /* ignore */ } }
  if (noPause) { killAppTree(); }
  else if (launchedApp) { say(`Walkthrough app left open (pid ${launchedApp.pid}). Close its window or Ctrl+C this script to quit it.`); process.on("SIGINT", () => { killAppTree(); process.exit(130); }); }
  else { say("App was attached (--attach) and is left running."); }
}

main().catch((e) => { console.error(e?.stack || String(e)); rl?.close(); cleanupChildren(); process.exit(1); });
