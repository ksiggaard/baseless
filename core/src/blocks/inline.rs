//! Inline markdown tokenization and types.
/// Inline markdown token: text + optional emphasis flags. `text` is the plain
/// content; the flags say how to render it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Inline {
    pub text: String,
    pub bold: bool,
    pub italic: bool,
    pub underline: bool,
    pub code: bool,
    pub strike: bool,
    /// Highlight color name (one of HIGHLIGHT_COLORS) or None.
    pub highlight: Option<String>,
    /// Link target URL or None.
    pub link: Option<String>,
    /// Text (foreground) color name — same palette as highlight — or None.
    pub color: Option<String>,
    /// Page reference `[[DOC-id]]` (inline link to another page) or None.
    pub page_ref: Option<String>,
}

/// The ten highlight colors available in the selection toolbar.
pub const HIGHLIGHT_COLORS: [&str; 10] = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];

impl Inline {
    pub fn plain(t: &str) -> Inline {
        Inline { text: t.to_string(), bold: false, italic: false, underline: false, code: false, strike: false, highlight: None, link: None, color: None, page_ref: None }
    }
    pub fn bold(t: &str) -> Inline {
        Inline { bold: true, ..Inline::plain(t) }
    }
    pub fn italic(t: &str) -> Inline {
        Inline { italic: true, ..Inline::plain(t) }
    }
    pub fn underline(t: &str) -> Inline {
        Inline { underline: true, ..Inline::plain(t) }
    }
    pub fn code(t: &str) -> Inline {
        Inline { code: true, ..Inline::plain(t) }
    }
    pub fn text(&self) -> String {
        if self.code {
            return format!("`{}`", self.text);
        }
        if let Some(id) = &self.page_ref {
            return format!("[[{}]]", id);
        }
        if let Some(url) = &self.link {
            return format!("[{}]({})", self.text, url);
        }
        let inner = if self.strike { format!("~~{}~~", self.text) } else { self.text.clone() };
        let inner = match &self.highlight {
            Some(color) => format!("<mark data-color=\"{}\">{}</mark>", color, inner),
            None => inner,
        };
        let inner = match &self.color {
            Some(color) => format!("<span data-color=\"{}\">{}</span>", color, inner),
            None => inner,
        };
        if self.underline { format!("<u>{}</u>", inner) }
        else if self.bold && self.italic { format!("***{}***", inner) }
        else if self.bold { format!("**{}**", inner) }
        else if self.italic { format!("*{}*", inner) }
        else { inner }
    }
    pub fn plain_text(&self) -> &str {
        &self.text
    }
}

/// Tokenize inline markdown: `**bold**`, `*italic*`, `<u>underline</u>`, `` `code` ``.
/// Unmatched markers stay as plain text (no data loss).
pub fn inline_tokens(text: &str) -> Vec<Inline> {
    let mut out: Vec<Inline> = Vec::new();
    tokenize_into(text, &mut out);
    out
}

/// Push tokens for `text` into `out`. Wrapper constructs (emphasis, underline,
/// highlight, color, strike) recurse into their inner text and combine flags
/// on whatever tokens that produces, so formats nest cleanly.
pub(super) fn tokenize_into(text: &str, out: &mut Vec<Inline>) {
    let chars: Vec<char> = text.chars().collect();
    let mut plain = String::new();
    let mut i = 0;

    fn flush(out: &mut Vec<Inline>, plain: &mut String) {
        if !plain.is_empty() {
            out.push(Inline::plain(plain));
            plain.clear();
        }
    }

    // Recurse into `inner`, then apply `f` to the tokens produced.
    fn nested(out: &mut Vec<Inline>, inner: &str, f: impl Fn(&mut Inline)) {
        let start = out.len();
        tokenize_into(inner, out);
        for t in &mut out[start..] {
            f(t);
        }
    }

    while i < chars.len() {
        let rest: String = chars[i..].iter().collect();
        // Code span: `...` (literal contents, not nested).
        if chars[i] == '`' {
            if let Some(end) = rest[1..].find('`') {
                let inner: String = chars[i + 1..i + 1 + end].iter().collect();
                if !inner.is_empty() {
                    flush(out, &mut plain);
                    out.push(Inline::code(&inner));
                    i += end + 2;
                    continue;
                }
            }
        }
        // Underline: <u>...</u>
        if rest.starts_with("<u>") {
            if let Some(end) = rest.find("</u>") {
                let inner: String = rest[3..end].to_string();
                flush(out, &mut plain);
                nested(out, &inner, |t| t.underline = true);
                i += 3 + inner.chars().count() + 4;
                continue;
            }
        }
        // Highlight: <mark data-color="c">...</mark>
        const MARK_PREFIX: &str = "<mark data-color=\"";
        if let Some(after_prefix) = rest.strip_prefix(MARK_PREFIX) {
            if let Some(q_end) = after_prefix.find('"') {
                let color: String = after_prefix[..q_end].to_string();
                let tail = &after_prefix[q_end..];
                if let Some(after_tag) = tail.strip_prefix("\">") {
                    if let Some(end) = after_tag.find("</mark>") {
                        let inner: String = after_tag[..end].to_string();
                        let color = if HIGHLIGHT_COLORS.contains(&color.as_str()) { color } else { "yellow".to_string() };
                        flush(out, &mut plain);
                        nested(out, &inner, move |t| t.highlight = Some(color.clone()));
                        i += MARK_PREFIX.len() + q_end + 2 + inner.chars().count() + 7;
                        continue;
                    }
                }
            }
        }
        // Text color: <span data-color="c">...</span>
        const SPAN_PREFIX: &str = "<span data-color=\"";
        if let Some(after_prefix) = rest.strip_prefix(SPAN_PREFIX) {
            if let Some(q_end) = after_prefix.find('"') {
                let color: String = after_prefix[..q_end].to_string();
                let tail = &after_prefix[q_end..];
                if let Some(after_tag) = tail.strip_prefix("\">") {
                    if let Some(end) = after_tag.find("</span>") {
                        let inner: String = after_tag[..end].to_string();
                        let color = if HIGHLIGHT_COLORS.contains(&color.as_str()) { color } else { "yellow".to_string() };
                        flush(out, &mut plain);
                        nested(out, &inner, move |t| t.color = Some(color.clone()));
                        i += SPAN_PREFIX.len() + q_end + 2 + inner.chars().count() + 7;
                        continue;
                    }
                }
            }
        }
        // Strikethrough: ~~...~~
        if rest.starts_with("~~") {
            if let Some(end) = rest[2..].find("~~") {
                let inner: String = rest[2..2 + end].to_string();
                if !inner.is_empty() {
                    flush(out, &mut plain);
                    nested(out, &inner, |t| t.strike = true);
                    i += 2 + inner.chars().count() + 2;
                    continue;
                }
            }
        }
        // Page reference: [[DOC-id]]
        if rest.starts_with("[[") {
            if let Some(end) = rest[2..].find("]]") {
                let id: String = rest[2..2 + end].to_string();
                let valid = !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
                if valid {
                    flush(out, &mut plain);
                    out.push(Inline { text: id.clone(), page_ref: Some(id), ..Inline::plain("") });
                    i += 2 + end + 2;
                    continue;
                }
            }
        }
        // Link: [text](url) — the label may itself contain nested formatting.
        if chars[i] == '[' {
            if let Some(close) = rest.find("](") {
                if let Some(url_end) = rest[close + 2..].find(')') {
                    let label: String = rest[1..close].to_string();
                    let url: String = rest[close + 2..close + 2 + url_end].to_string();
                    if !label.is_empty() && !url.is_empty() && !url.contains(' ') {
                        flush(out, &mut plain);
                        let url_len = url.chars().count();
                        let label_len = label.chars().count();
                        nested(out, &label, move |t| t.link = Some(url.clone()));
                        i += 1 + label_len + 2 + url_len + 1;
                        continue;
                    }
                }
            }
        }
        // Bold+italic: ***...***
        if rest.starts_with("***") {
            if let Some(end) = rest[3..].find("***") {
                let inner: String = rest[3..3 + end].to_string();
                if !inner.is_empty() {
                    flush(out, &mut plain);
                    nested(out, &inner, |t| { t.bold = true; t.italic = true; });
                    i += 3 + inner.chars().count() + 3;
                    continue;
                }
            }
        }
        // Bold: **...**
        if rest.starts_with("**") {
            if let Some(end) = rest[2..].find("**") {
                let inner: String = rest[2..2 + end].to_string();
                if !inner.is_empty() {
                    flush(out, &mut plain);
                    nested(out, &inner, |t| t.bold = true);
                    i += 2 + inner.chars().count() + 2;
                    continue;
                }
            }
        }
        // Italic: *...*
        if chars[i] == '*' && !rest.starts_with("**") {
            if let Some(end) = rest[1..].find('*') {
                let inner: String = rest[1..1 + end].to_string();
                if !inner.is_empty() {
                    flush(out, &mut plain);
                    nested(out, &inner, |t| t.italic = true);
                    i += 1 + inner.chars().count() + 1;
                    continue;
                }
            }
        }
        plain.push(chars[i]);
        i += 1;
    }
    flush(out, &mut plain);
}
