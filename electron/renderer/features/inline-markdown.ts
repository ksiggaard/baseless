// Inline markdown tokenization, safe inline HTML and editable DOM syncing.
import { convertBaselessLinks } from "../page-refs.js";
import { todoInputRule } from "../md-blocks.js";

export interface InlineMarkdownContext {
  attachmentUrl: any;
  caretOffsetInEditable: any;
  pointAtTextOffset: any;
  render: any;
  selectionOffsetsInEditable: any;
  state: any;
  getHighlightColors: () => string[];
}

export function createInlineMarkdownFeature(ctx: InlineMarkdownContext) {
  const { attachmentUrl, caretOffsetInEditable, pointAtTextOffset, render, selectionOffsetsInEditable, state, getHighlightColors } = ctx;
  function escapeHtml(s: any) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /** Render inline markdown (bold/italic/underline/code) into safe HTML. */

  /** Render a page reference chip (icon + title of the target page) as HTML. */
  function renderPageRefHtml(id: any) {
    const target = state.elements.find((e: any) => e.id === id);
    const title = target ? (target.title || id) : id;
    const iconHtml = target
      ? target.icon_image
        ? `<img class="page-ref-icon" src="${escapeHtml(attachmentUrl(target.icon_image))}" alt="">`
        : target.icon
          ? `<span class="page-ref-icon">${escapeHtml(target.icon)}</span>`
          : `<span class="page-ref-icon page-ref-nicon">□</span>`
      : `<span class="page-ref-icon page-ref-nicon">□</span>`;
    return `<span class="page-ref" data-page-ref="${escapeHtml(id)}" contenteditable="false">${iconHtml}<span class="page-ref-title">${escapeHtml(title)}</span></span>`;
  }

  function renderInlineHtml(text: any) {
    return inlineHtmlFromTokens(inlineTokensFor(text));
  }

  /** Tokenize inline markdown, converting copied baseless:// links to page refs. */
  function inlineTokensFor(text: any) {
    const src = convertBaselessLinks(text);
    const tokens: any[] = [];
    tokenizeInline(src, tokens);
    return tokens;
  }

  /** Structural signature of inline tokens (formatting/links, ignoring text
   *  lengths) so plain typing inside a block does not rewrite its DOM. */
  function inlineTokenSignature(tokens: any) {
    if (!tokens || !tokens.length) return "";
    return tokens.map((t: any) => {
      let s = "";
      if (t.code) s += "c";
      if (t.pageRef) s += `p:${t.pageRef};`;
      if (t.link) s += `l:${t.link};`;
      if (t.strike) s += "s";
      if (t.highlight) s += `h:${t.highlight};`;
      if (t.color) s += `f:${t.color};`;
      if (t.underline) s += "u";
      if (t.italic) s += "i";
      if (t.bold) s += "b";
      return s || "-";
    }).join("|");
  }

  function inlineHtmlFromTokens(tokens: any) {
    return tokens.map((t: any) => {
      let html = escapeHtml(t.text);
      if (t.code) return `<code>${html}</code>`;
      if (t.pageRef) return renderPageRefHtml(t.pageRef);
      if (t.link && /^baseless:\/\/(?:page|database)\//.test(t.link)) {
        const id = t.link.replace(/^baseless:\/\/(?:page|database)\//, "");
        return renderPageRefHtml(id);
      }
      if (t.link) html = `<a href="${escapeHtml(t.link)}" target="_blank" rel="noopener">${html}</a>`;
      if (t.strike) html = `<s>${html}</s>`;
      if (t.highlight) html = `<mark data-color="${t.highlight}" class="hl-${t.highlight}">${html}</mark>`;
      if (t.color) html = `<span data-color="${t.color}" class="fg-${t.color}">${html}</span>`;
      if (t.underline) html = `<u>${html}</u>`;
      if (t.italic) html = `<em>${html}</em>`;
      if (t.bold) html = `<strong>${html}</strong>`;
      return html;
    }).join("");
  }

  /** Render inline markdown into an editable and remember its structural sig. */
  function setEditableInlineHtml(editable: any, text: any) {
    const tokens = inlineTokensFor(text || "");
    editable.innerHTML = inlineHtmlFromTokens(tokens);
    editable.__inlineSig = inlineTokenSignature(tokens);
  }

  const PLAIN_INLINE_RE = /[*~`<\[\]]|baseless:\/\//;

  /** Live inline formatting while typing: only touch the contenteditable DOM
   *  when the markdown formatting structure actually changes. Plain keystrokes
   *  keep the browser's native text editing (no innerHTML swap, no caret work). */
  function syncEditableInlineRendering(editable: any, markdown: any) {
    if (!editable || !editable.isConnected) return;
    const text = markdown == null ? "" : String(markdown);
    const plainDom = editable.children.length === 0;
    if (plainDom && !PLAIN_INLINE_RE.test(text)) {
      editable.__inlineSig = text ? "-" : "";
      return;
    }
    const tokens = inlineTokensFor(text);
    const sig = inlineTokenSignature(tokens);
    if (editable.__inlineSig === sig) return;
    const structured = tokens.some((t: any) => t.code || t.pageRef || t.link || t.strike || t.highlight || t.color || t.underline || t.italic || t.bold);
    if (plainDom && !structured) {
      // Still plain source (e.g. typing an incomplete ** marker): leave the DOM
      // and caret untouched; the markers stay visible as typed.
      editable.__inlineSig = sig;
      return;
    }
    const caretOff = caretOffsetInEditable(editable);
    const selectedOff = caretOff == null ? selectionOffsetsInEditable(editable) : null;
    editable.innerHTML = inlineHtmlFromTokens(tokens);
    editable.__inlineSig = sig;
    const range = document.createRange();
    if (caretOff != null) {
      const pt = pointAtTextOffset(editable, caretOff);
      range.setStart(pt.node, pt.offset);
      range.collapse(true);
    } else if (selectedOff) {
      const startPt = pointAtTextOffset(editable, selectedOff.start);
      const endPt = pointAtTextOffset(editable, selectedOff.end);
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, endPt.offset);
    } else {
      range.selectNodeContents(editable);
      range.collapse(false);
    }
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(range); }
  }

  /** Tokenize inline markdown into an array of tokens. */
  function inlineTokens(text: any) {
    const out: any[] = [];
    tokenizeInline(text, out);
    return out;
  }

  /** Serialize inline tokens back to markdown (inverse of tokenizeInline). */
  function tokensToMarkdown(tokens: any) {
    return tokens.map((t: any) => {
      if (t.code) return "`" + t.text + "`";
      if (t.pageRef) return "[[" + t.pageRef + "]]";
      let s = t.text;
      if (t.strike) s = `~~${s}~~`;
      if (t.highlight) s = `<mark data-color="${t.highlight}">${s}</mark>`;
      if (t.color) s = `<span data-color="${t.color}">${s}</span>`;
      if (t.underline) s = `<u>${s}</u>`;
      if (t.italic) s = `*${s}*`;
      if (t.bold) s = `**${s}**`;
      if (t.link) s = `[${s}](${t.link})`;
      return s;
    }).join("");
  }

  /** Plain (unformatted) text of a markdown inline string. */
  function plainTextOfMarkdown(md: any) {
    return inlineTokens(md).map((t: any) => t.text).join("");
  }

  function tokenizeInline(text: any, tokens: any) {
    tokenizeInlineRange(text, 0, text.length, tokens);
  }

  /** Index-based recursive inline tokenizer (avoids O(n²) substring slicing). */
  function tokenizeInlineRange(text: any, from: any, to: any, tokens: any) {
    let plain = "";
    const pushPlain = () => { if (plain) { tokens.push({ text: plain }); plain = ""; } };
    const nested = (start: any, end: any, apply: any) => {
      const tokStart = tokens.length;
      tokenizeInlineRange(text, start, end, tokens);
      for (let k = tokStart; k < tokens.length; k++) apply(tokens[k]);
    };
    let i = from;
    while (i < to) {
      const ch = text[i];
      if (ch === "`") {
        const end = text.indexOf("`", i + 1);
        if (end > i + 1 && end < to) { pushPlain(); tokens.push({ text: text.slice(i + 1, end), code: true }); i = end + 1; continue; }
      }
      if (ch === "<" && text.startsWith("<u>", i)) {
        const end = text.indexOf("</u>", i + 3);
        if (end > i + 3 && end < to) { pushPlain(); nested(i + 3, end, (t: any) => { t.underline = true; }); i = end + 4; continue; }
      }
      if (ch === "<" && text.startsWith("<mark data-color=\"", i)) {
        const prefixLen = "<mark data-color=\"".length;
        const q = text.indexOf("\"", i + prefixLen);
        if (q > i + prefixLen && q + 2 <= to && text.startsWith("\">", q)) {
          const color = text.slice(i + prefixLen, q);
          const innerStart = q + 2;
          const end = text.indexOf("</mark>", innerStart);
          if (end > innerStart && end < to) {
            pushPlain();
            const c = getHighlightColors().includes(color) ? color : "yellow";
            nested(innerStart, end, (t: any) => { t.highlight = c; });
            i = end + 7;
            continue;
          }
        }
      }
      if (ch === "<" && text.startsWith("<span data-color=\"", i)) {
        const prefixLen = "<span data-color=\"".length;
        const q = text.indexOf("\"", i + prefixLen);
        if (q > i + prefixLen && q + 2 <= to && text.startsWith("\">", q)) {
          const color = text.slice(i + prefixLen, q);
          const innerStart = q + 2;
          const end = text.indexOf("</span>", innerStart);
          if (end > innerStart && end < to) {
            pushPlain();
            const c = getHighlightColors().includes(color) ? color : "yellow";
            nested(innerStart, end, (t: any) => { t.color = c; });
            i = end + 7;
            continue;
          }
        }
      }
      if (ch === "~" && text.startsWith("~~", i)) {
        const end = text.indexOf("~~", i + 2);
        if (end > i + 2 && end < to) { pushPlain(); nested(i + 2, end, (t: any) => { t.strike = true; }); i = end + 2; continue; }
      }
      if (ch === "[" && text.startsWith("[[", i)) {
        const end = text.indexOf("]]", i + 2);
        if (end > i + 2 && end < to) {
          const id = text.slice(i + 2, end);
          if (/^[A-Za-z0-9_-]+$/.test(id)) {
            pushPlain(); tokens.push({ text: id, pageRef: id }); i = end + 2; continue;
          }
        }
      }
      if (ch === "[") {
        const close = text.indexOf("](", i + 1);
        if (close > i + 1 && close < to) {
          const urlEnd = text.indexOf(")", close + 2);
          if (urlEnd > close + 2 && urlEnd < to) {
            const label = text.slice(i + 1, close);
            const url = text.slice(close + 2, urlEnd);
            if (label && url && !url.includes(" ")) {
              pushPlain(); nested(i + 1, close, (tok: any) => { tok.link = url; }); i = urlEnd + 1; continue;
            }
          }
        }
      }
      if (ch === "*" && text.startsWith("***", i)) {
        const end = text.indexOf("***", i + 3);
        if (end > i + 3 && end < to) { pushPlain(); nested(i + 3, end, (t: any) => { t.bold = true; t.italic = true; }); i = end + 3; continue; }
      }
      if (ch === "*" && text.startsWith("**", i)) {
        const end = text.indexOf("**", i + 2);
        if (end > i + 2 && end < to) { pushPlain(); nested(i + 2, end, (t: any) => { t.bold = true; }); i = end + 2; continue; }
      }
      if (ch === "*" && !text.startsWith("**", i)) {
        const end = text.indexOf("*", i + 1);
        if (end > i + 1 && end < to) { pushPlain(); nested(i + 1, end, (t: any) => { t.italic = true; }); i = end + 1; continue; }
      }
      plain += ch;
      i++;
    }
    pushPlain();
  }


  /** Serialize an editable DOM back to markdown inline source (inverse of renderInlineHtml). */
  function domToMarkdown(root: any) {
    let out = "";
    for (const node of root.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        out += node.textContent;
        continue;
      }
      if (node.nodeName === "BR") { out += "\n"; continue; }
      const inner = domToMarkdown(node);
      // Empty formatting wrappers (e.g. left behind by a cloned range boundary)
      // must not emit `****` / `* *` markers.
      const isEmptyWrapper = inner === "" && ["STRONG", "B", "EM", "I", "U", "CODE", "S", "STRIKE", "DEL", "MARK", "A"].includes(node.nodeName);
      if (isEmptyWrapper) continue;
      switch (node.nodeName) {
        case "STRONG": case "B": out += `**${inner}**`; break;
        case "EM": case "I": out += `*${inner}*`; break;
        case "U": out += `<u>${inner}</u>`; break;
        case "CODE": out += `\`${inner}\``; break;
        case "S": case "STRIKE": case "DEL": out += `~~${inner}~~`; break;
        case "MARK": {
          const color = getHighlightColors().includes(node.getAttribute("data-color")) ? node.getAttribute("data-color") : "yellow";
          out += `<mark data-color="${color}">${inner}</mark>`;
          break;
        }
        case "A": {
          const href = node.getAttribute("href") || "";
          out += `[${inner}](${href})`;
          break;
        }
        case "SPAN": {
          const pageRef = node.getAttribute("data-page-ref");
          if (pageRef) {
            // Page reference chip: the markdown is just the id, title/icon are resolved at render.
            out += `[[${pageRef}]]`;
            break;
          }
          const dataColor = node.getAttribute("data-color");
          if (dataColor) {
            // Text color span (the same 10-color palette as highlight).
            if (inner === "") break;
            const color = getHighlightColors().includes(dataColor) ? dataColor : "yellow";
            out += `<span data-color="${color}">${inner}</span>`;
            break;
          }
          // execCommand / styleWithCSS can produce spans with inline styles.
          const st = node.style || {};
          let s = inner;
          if (st.fontWeight === "bold" || st.fontWeight === "700") s = `**${s}**`;
          if (st.fontStyle === "italic") s = `*${s}*`;
          if (st.textDecoration && st.textDecoration.includes("underline")) s = `<u>${s}</u>`;
          if (st.textDecoration && st.textDecoration.includes("line-through")) s = `~~${s}~~`;
          out += s;
          break;
        }
        default: out += inner;
      }
    }
    return out;
  }

  /** Markdown input rule mirroring core/src/blocks.rs markdown_input_rule. */
  function markdownInputRule(text: any) {
    if (text.length >= 3 && /^-+$/.test(text)) return { type: "divider", text: "", checked: false };
    if (text.length >= 3 && /^\+{3,}$/.test(text)) return { type: "step", text: "", checked: false };
    if (text === "```" || text === "~~~") return { type: "code", text: "", checked: false };
    for (const [prefix, type] of [["#### ", "h4"], ["### ", "h3"], ["## ", "h2"], ["# ", "h1"]]) {
      if (text.startsWith(String(prefix))) return { type, text: text.slice(String(prefix).length), checked: false };
    }
    const todo = todoInputRule(text);
    if (todo) return { type: "todo", text: todo.text, checked: todo.checked };
    if (text.startsWith("> ")) return { type: "quote", text: text.slice(2), checked: false };
    if (text.startsWith("- ") || text.startsWith("* ")) return { type: "bullet", text: text.slice(2), checked: false };
    const m = /^\d+[.)] /.exec(text);
    if (m) return { type: "numbered", text: text.slice(m[0].length), checked: false };
    return null;
  }
  return {
    escapeHtml, renderPageRefHtml, renderInlineHtml, inlineTokensFor, inlineTokenSignature,
    inlineHtmlFromTokens, setEditableInlineHtml, PLAIN_INLINE_RE, syncEditableInlineRendering,
    inlineTokens, tokensToMarkdown, plainTextOfMarkdown, tokenizeInline, tokenizeInlineRange,
    domToMarkdown, markdownInputRule,
  };
}
