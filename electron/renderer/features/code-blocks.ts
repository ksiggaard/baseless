// Code blocks: language list, highlight.js rendering, line numbers and
// coalesced highlight/autosize helpers.
// @ts-expect-error generated highlight.js bundle has no declaration
import hljs from "../hljs.bundle.js";
import { isMermaidLang } from "../mermaid-block.js";
import { isChartLang } from "../chart-model.js";

export interface CodeBlockContext {
  escapeHtml: (text: string) => string;
  scheduleMermaidRender: (host: any, text: string, immediate?: boolean) => void;
  scheduleChartRender: (host: any, text: string, immediate?: boolean) => void;
}

/** Auto-size a simple block textarea (math/graph source) to its content. */
export function autosizeBlockSource(ta: any, minH = 54, maxH = 260): void {
  if (!ta || !ta.isConnected) return;
  ta.style.height = "auto";
  ta.style.height = `${Math.max(minH, Math.min(maxH, ta.scrollHeight))}px`;
}

export function createCodeBlockFeature(ctx: CodeBlockContext) {
  const { escapeHtml, scheduleMermaidRender, scheduleChartRender } = ctx;
  const CODE_LANGUAGES: Array<[string, string]> = [
    ["", "Plain text"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["python", "Python"],
    ["rust", "Rust"], ["json", "JSON"], ["bash", "Bash"], ["shell", "Shell"], ["css", "CSS"],
    ["xml", "HTML / XML"], ["sql", "SQL"], ["yaml", "YAML"], ["markdown", "Markdown"], ["go", "Go"],
    ["c", "C"], ["cpp", "C++"], ["java", "Java"], ["kotlin", "Kotlin"], ["php", "PHP"], ["ruby", "Ruby"],
    ["swift", "Swift"], ["csharp", "C#"], ["dockerfile", "Dockerfile"], ["ini", "TOML / INI"],
    ["powershell", "PowerShell"], ["lua", "Lua"], ["r", "R"], ["scala", "Scala"], ["dart", "Dart"],
    ["graphql", "GraphQL"], ["mermaid", "Mermaid"], ["chart", "Chart"],
  ];
  function highlightCode(text: string, lang: string): string {
    const safeLang = lang && hljs.getLanguage(lang) ? lang : null;
    try {
      if (safeLang) return hljs.highlight(text, { language: safeLang, ignoreIllegals: true }).value;
    } catch { /* fall through */ }
    return escapeHtml(text || "");
  }

  /** Update just the highlighted <pre> behind a code textarea (no full re-render). */
  function updateCodeHighlight(codeBlockEl: any, text: string, lang: string): void {
    const pre = codeBlockEl.querySelector(".code-hl code");
    if (pre) pre.innerHTML = highlightCode(text, lang);
    const gutter = codeBlockEl.querySelector(".code-gutter");
    if (gutter) {
      const n = text.split("\n").length;
      gutter.textContent = Array.from({ length: n }, (_, i) => String(i + 1)).join("\n");
    }
    const mermaidHost = codeBlockEl.querySelector(".mermaid-preview");
    if (mermaidHost) {
      if (isMermaidLang(lang)) {
        mermaidHost.hidden = false;
        codeBlockEl.classList.add("is-mermaid");
        scheduleMermaidRender(mermaidHost, text);
      } else {
        if (mermaidHost.__mermaidTimer) clearTimeout(mermaidHost.__mermaidTimer);
        mermaidHost.hidden = true;
        mermaidHost.replaceChildren();
        codeBlockEl.classList.remove("is-mermaid");
      }
    }
    const chartHost = codeBlockEl.querySelector("[data-chart-preview]");
    if (chartHost) {
      if (isChartLang(lang)) {
        chartHost.hidden = false;
        codeBlockEl.classList.add("is-chart");
        scheduleChartRender(chartHost, text);
      } else {
        if (chartHost.__chartTimer) clearTimeout(chartHost.__chartTimer);
        chartHost.hidden = true;
        chartHost.replaceChildren();
        codeBlockEl.classList.remove("is-chart");
      }
    }
  }

  /** Coalesce textarea auto-sizing to one layout read per animation frame. */
  function scheduleCodeAutoSize(codeInput: any): void {
    if (!codeInput || !codeInput.isConnected) return;
    if (codeInput.__autoSizeRaf) return;
    codeInput.__autoSizeRaf = requestAnimationFrame(() => {
      codeInput.__autoSizeRaf = 0;
      if (!codeInput.isConnected) return;
      codeInput.style.height = "auto";
      codeInput.style.height = `${Math.max(codeInput.scrollHeight, 22)}px`;
    });
  }

  /** Coalesce code highlighting off the keystroke path. Normal blocks highlight
   *  on the next frame; very large blocks show plain textarea text immediately
   *  and debounce highlight.js until typing pauses briefly. */
  function scheduleCodeHighlight(codeBlockEl: any, text: string, lang: string): void {
    if (!codeBlockEl) return;
    const src = String(text || "");
    codeBlockEl.__pendingCodeText = src;
    codeBlockEl.__pendingCodeLang = lang;
    if (codeBlockEl.__codeHighlightTimer) { clearTimeout(codeBlockEl.__codeHighlightTimer); codeBlockEl.__codeHighlightTimer = 0; }
    if (codeBlockEl.__codeHighlightRaf) { cancelAnimationFrame(codeBlockEl.__codeHighlightRaf); codeBlockEl.__codeHighlightRaf = 0; }
    const run = () => {
      codeBlockEl.__codeHighlightRaf = 0;
      codeBlockEl.__codeHighlightTimer = 0;
      if (!codeBlockEl.isConnected) return;
      codeBlockEl.classList.remove("code-live-plain");
      updateCodeHighlight(codeBlockEl, codeBlockEl.__pendingCodeText || "", codeBlockEl.__pendingCodeLang || "");
    };
    const length = src.length;
    const large = length > 6000 || (length > 3000 && (src.match(/\n/g) || []).length > 120);
    if (large) {
      codeBlockEl.classList.add("code-live-plain");
      codeBlockEl.__codeHighlightTimer = setTimeout(run, 120);
    } else {
      codeBlockEl.__codeHighlightRaf = requestAnimationFrame(run);
    }
  }

  return {
    CODE_LANGUAGES, highlightCode, updateCodeHighlight, scheduleCodeAutoSize,
    scheduleCodeHighlight, autosizeBlockSource,
  };
}
