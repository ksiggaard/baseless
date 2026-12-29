//! Block model: markdown body <-> array of blocks. Markdown stays the on-disk
//! format; blocks are the editing model (each paragraph/markdown chunk is
//! one block). Unknown/custom fenced blocks are preserved verbatim as `Raw`.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlockType {
    Paragraph,
    Heading1,
    Heading2,
    Heading3,
    Heading4,
    Bullet,
    Numbered,
    Todo,
    Quote,
    Code,
    Divider,
    /// Slides step break: a standalone `+++` line. Reveals the next step in a
    /// presentation; harmless on ordinary pages.
    Step,
    /// Standalone image line: `![alt](assets/…){width=… crop=…}` kept verbatim in `text`.
    Image,
    /// Standalone audio line: `[audio](assets/…)` kept verbatim in `text`.
    Audio,
    /// Standalone local video line: `[video](assets/…)` kept verbatim in `text`.
    Video,
    /// Standalone page link block: `[[DOC-id]]` on its own line.
    PageLink,
    /// Standalone external link block: `[link:<style>] <url> <json-meta>`.
    Link,
    /// Table block: fenced ```table with a JSON body (see docs/superpowers/specs/2026-12-19-table-block-design.md).
    Table,
    /// Inline database block: fenced ```inline-database with JSON config
    /// (source table id + page-local views).
    InlineDatabase,
    /// Drawing block: fenced ```baseless-drawing with a compact compressed
    /// drawing payload (decoded/rendered by the renderer).
    Drawing,
    /// Math block: fenced ```math with LaTeX-style math rendered as MathML.
    Math,
    /// Graphing calculator block: fenced ```graph with y = f(x) expressions.
    Graph,
    /// Spoiler block: fenced ```spoiler whose text is hidden until revealed.
    Spoiler,
    /// Verbatim chunk we don't understand (e.g. ```db-view ...```).
    Raw,
}

impl BlockType {
    pub fn as_str(&self) -> &'static str {
        match self {
            BlockType::Paragraph => "paragraph",
            BlockType::Heading1 => "h1",
            BlockType::Heading2 => "h2",
            BlockType::Heading3 => "h3",
            BlockType::Heading4 => "h4",
            BlockType::Bullet => "bullet",
            BlockType::Numbered => "numbered",
            BlockType::Todo => "todo",
            BlockType::Quote => "quote",
            BlockType::Code => "code",
            BlockType::Divider => "divider",
            BlockType::Step => "step",
            BlockType::Image => "image",
            BlockType::Audio => "audio",
            BlockType::Video => "video",
            BlockType::PageLink => "pagelink",
            BlockType::Link => "link",
            BlockType::Table => "table",
            BlockType::InlineDatabase => "inlinedb",
            BlockType::Drawing => "drawing",
            BlockType::Math => "math",
            BlockType::Graph => "graph",
            BlockType::Spoiler => "spoiler",
            BlockType::Raw => "raw",
        }
    }
    pub fn from_str(s: &str) -> Option<BlockType> {
        Some(match s {
            "paragraph" | "p" | "text" => BlockType::Paragraph,
            "h1" | "heading1" | "title" => BlockType::Heading1,
            "h2" | "heading2" => BlockType::Heading2,
            "h3" | "heading3" => BlockType::Heading3,
            "h4" | "heading4" => BlockType::Heading4,
            "bullet" | "ul" | "list" => BlockType::Bullet,
            "numbered" | "ol" => BlockType::Numbered,
            "todo" | "checkbox" | "task" => BlockType::Todo,
            "quote" | "blockquote" => BlockType::Quote,
            "code" | "codeblock" => BlockType::Code,
            "divider" | "hr" => BlockType::Divider,
            "step" | "stepbreak" | "step-break" => BlockType::Step,
            "image" => BlockType::Image,
            "audio" => BlockType::Audio,
            "video" => BlockType::Video,
            "pagelink" => BlockType::PageLink,
            "link" => BlockType::Link,
            "table" => BlockType::Table,
            "inlinedb" | "inline_database" | "inline-database" => BlockType::InlineDatabase,
            "drawing" => BlockType::Drawing,
            "math" | "latex" | "equation" => BlockType::Math,
            "graph" | "plot" | "calculator" => BlockType::Graph,
            "spoiler" => BlockType::Spoiler,
            "raw" => BlockType::Raw,
            _ => return None,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Block {
    pub ty: BlockType,
    pub text: String,
    /// Only meaningful for `Todo`: whether the checkbox is checked.
    pub checked: bool,
    /// Indent level for list items (0 = root). Ignored by non-list types.
    pub depth: u8,
    /// Code block language (fence info string, e.g. "rust"), or None.
    pub lang: Option<String>,
    /// Code block: show line numbers (fence info token `linenos`).
    pub line_numbers: bool,
    /// Code block: hide the source and show only a rendered preview
    /// (fence info token `preview`, used by Mermaid blocks).
    pub preview_only: bool,
    /// Small caption rendered under captionable media/diagram blocks
    /// (image, video, drawing, chart and mermaid code blocks).
    pub caption: String,
    /// Column layout: total number of equal-width columns in the row (0 =
    /// not in a column row; 2..=4 when in one), this block's column index,
    /// and an id shared by the blocks of the same column row.
    pub columns: u8,
    pub column: u8,
    pub column_group: Option<String>,
}

impl Block {
    pub fn new(ty: BlockType, text: &str) -> Block {
        Block { ty, text: text.to_string(), checked: false, depth: 0, lang: None, line_numbers: false, preview_only: false, caption: String::new(), columns: 0, column: 0, column_group: None }
    }
}

/// JSON shape used across the protocol: { "type": "h1", "text": "...", "checked": false?, "depth": 1? }
pub fn block_to_json(b: &Block) -> serde_json::Value {
    let mut obj = serde_json::Map::new();
    obj.insert("type".into(), serde_json::Value::String(b.ty.as_str().into()));
    obj.insert("text".into(), serde_json::Value::String(b.text.clone()));
    if b.ty == BlockType::Todo {
        obj.insert("checked".into(), serde_json::Value::Bool(b.checked));
    }
    if b.depth > 0 {
        obj.insert("depth".into(), serde_json::Value::Number(b.depth.into()));
    }
    if b.ty == BlockType::Code {
        if let Some(lang) = &b.lang {
            if !lang.is_empty() {
                obj.insert("lang".into(), serde_json::Value::String(lang.clone()));
            }
        }
        if b.line_numbers {
            obj.insert("line_numbers".into(), serde_json::Value::Bool(true));
        }
        if b.preview_only {
            obj.insert("preview_only".into(), serde_json::Value::Bool(true));
        }
    } else if matches!(b.ty, BlockType::Math | BlockType::Graph) && b.preview_only {
        obj.insert("preview_only".into(), serde_json::Value::Bool(true));
    }
    if block_supports_caption(b) && !b.caption.is_empty() {
        obj.insert("caption".into(), serde_json::Value::String(b.caption.clone()));
    }
    if b.columns >= 2 {
        obj.insert("columns".into(), serde_json::Value::Number(b.columns.into()));
        obj.insert("column".into(), serde_json::Value::Number(b.column.into()));
        if let Some(g) = &b.column_group {
            obj.insert("column_group".into(), serde_json::Value::String(g.clone()));
        }
    }
    serde_json::Value::Object(obj)
}

pub fn block_from_json(v: &serde_json::Value) -> Option<Block> {
    let ty = BlockType::from_str(v.get("type")?.as_str()?)?;
    let text = v.get("text").and_then(|t| t.as_str()).unwrap_or("").to_string();
    let checked = v.get("checked").and_then(|c| c.as_bool()).unwrap_or(false);
    let depth = v.get("depth").and_then(|d| d.as_u64()).unwrap_or(0).min(8) as u8;
    let lang = v.get("lang").and_then(|l| l.as_str()).map(|x| x.to_string());
    let line_numbers = v.get("line_numbers").and_then(|c| c.as_bool()).unwrap_or(false);
    let preview_only = v.get("preview_only").and_then(|c| c.as_bool()).unwrap_or(false);
    let caption = normalize_caption_text(v.get("caption").and_then(|c| c.as_str()).unwrap_or(""));
    let columns = v.get("columns").and_then(|c| c.as_u64()).unwrap_or(0).min(4) as u8;
    let column = v.get("column").and_then(|c| c.as_u64()).unwrap_or(0).min(3) as u8;
    let column_group = v.get("column_group").and_then(|g| g.as_str()).map(|x| x.to_string());
    Some(Block { ty, text, checked, depth, lang, line_numbers, preview_only, caption, columns, column, column_group })
}

/// Placeholder line used in page markdown for an empty paragraph block.
/// Markdown blank lines separate blocks, so an empty paragraph would otherwise
/// disappear on save/reload; an HTML comment keeps the spacing block while
/// staying invisible to markdown readers.
pub const EMPTY_PARAGRAPH_MARKER: &str = "<!-- Space -->";

fn is_empty_paragraph_marker(line: &str) -> bool {
    let t = line.trim();
    // Earlier dev builds wrote `<!-- empty -->`; accept case variants too.
    t.eq_ignore_ascii_case(EMPTY_PARAGRAPH_MARKER) || t.eq_ignore_ascii_case("<!-- empty -->")
}

/// Metadata comment line appended directly after a captionable block in page
/// markdown so captions move/round-trip with their block while remaining
/// invisible in ordinary Markdown renderers.
pub const CAPTION_MARKER_PREFIX: &str = "<!-- baseless-caption: ";
pub const CAPTION_MARKER_SUFFIX: &str = " -->";

fn normalize_caption_text(text: &str) -> String {
    let one_line: String = text
        .chars()
        .map(|c| if c == '\r' || c == '\n' { ' ' } else { c })
        .collect();
    one_line.trim().to_string()
}

fn encode_caption_marker(text: &str) -> String {
    let clean = normalize_caption_text(text);
    if clean.is_empty() {
        return String::new();
    }
    let escaped = clean.replace('&', "&amp;").replace("-->", "--&gt;");
    format!("{CAPTION_MARKER_PREFIX}{escaped}{CAPTION_MARKER_SUFFIX}")
}

fn parse_caption_marker(line: &str) -> Option<String> {
    let t = line.trim();
    let inner = t.strip_prefix(CAPTION_MARKER_PREFIX)?.strip_suffix(CAPTION_MARKER_SUFFIX)?;
    let decoded = inner.replace("&gt;", ">").replace("&amp;", "&");
    let clean = normalize_caption_text(&decoded);
    if clean.is_empty() { None } else { Some(clean) }
}

/// Whether a block can carry a caption under its visual content.
pub fn block_supports_caption(b: &Block) -> bool {
    match b.ty {
        BlockType::Image | BlockType::Video | BlockType::Drawing => true,
        BlockType::Code => matches!(
            b.lang.as_deref().map(|l| l.trim().to_ascii_lowercase()).as_deref(),
            Some("chart") | Some("mermaid")
        ),
        _ => false,
    }
}

/// Parse markdown body into blocks. Line-based, respecting fenced code blocks
/// and soft-wrapped paragraphs (consecutive non-blank lines join into one paragraph).
pub fn markdown_to_blocks(md: &str) -> Vec<Block> {
    let trimmed = md.trim_start_matches('\n');
    if trimmed.trim().is_empty() {
        return Vec::new();
    }
    let lines: Vec<&str> = trimmed.trim_end_matches('\n').lines().collect();
    let mut blocks: Vec<Block> = Vec::new();
    let mut i = 0;
    let mut para: Vec<&str> = Vec::new();

    fn flush(para: &mut Vec<&str>, blocks: &mut Vec<Block>) {
        if para.is_empty() { return; }
        blocks.push(Block::new(BlockType::Paragraph, &para.join("\n")));
        para.clear();
    }

    while i < lines.len() {
        let line = lines[i];
        let t = line.trim_start();
        // Caption metadata attaches to the immediately preceding captionable block.
        if para.is_empty() {
            if let Some(caption) = parse_caption_marker(t) {
                if let Some(last) = blocks.last_mut() {
                    if block_supports_caption(last) {
                        last.caption = caption;
                        i += 1;
                        continue;
                    }
                }
            }
        }
        // Indent level of a list item: two spaces per level (tabs count as 4).
        let indent_spaces: usize = line.chars().take_while(|c| *c == ' ' || *c == '\t').map(|c| if c == '\t' { 4 } else { 1 }).sum();
        let list_depth: u8 = (indent_spaces / 2).min(8) as u8;

        // Column row: ::: columns ... ::: with ::: column ... ::: sections.
        if t == "::: columns" {
            flush(&mut para, &mut blocks);
            let start = i;
            let mut j = i + 1;
            // Find the closing ::: of the columns container: a `:::` line that
            // is not the terminator of a `::: column` section.
            let mut end = None;
            let mut in_section = false;
            while j < lines.len() {
                let lt = lines[j].trim();
                if lt == "::: column" { in_section = true; }
                else if lt == ":::" {
                    if in_section { in_section = false; }
                    else { end = Some(j); break; }
                }
                j += 1;
            }
            let Some(end) = end else {
                // Unterminated: keep going as plain text (treat the line normally below).
                para.push(line);
                i += 1;
                continue;
            };
            let inner = &lines[start + 1..end];
            // Split into columns on lines equal to "::: column".
            let mut columns: Vec<Vec<&str>> = Vec::new();
            let mut cur: Vec<&str> = Vec::new();
            let mut in_col = false;
            for l in inner {
                let lt = l.trim();
                if lt == "::: column" {
                    if in_col { columns.push(std::mem::take(&mut cur)); }
                    in_col = true;
                    continue;
                }
                if lt == ":::" && in_col {
                    columns.push(std::mem::take(&mut cur));
                    in_col = false;
                    continue;
                }
                if in_col { cur.push(*l); }
            }
            if in_col { columns.push(cur); }
            let n = columns.len().min(4) as u8;
            if n >= 2 {
                let group_id = format!("col-{}", blocks.len());
                for (ci, col_lines) in columns.iter().take(4).enumerate() {
                    let inner_md = col_lines.join("\n");
                    let mut inner = markdown_to_blocks(&inner_md);
                    // An empty column still holds one (empty) paragraph block so
                    // the column isn't dropped on round-trip.
                    if inner.is_empty() {
                        inner.push(Block::new(BlockType::Paragraph, ""));
                    }
                    for mut b in inner {
                        b.columns = n;
                        b.column = ci as u8;
                        b.column_group = Some(group_id.clone());
                        blocks.push(b);
                    }
                }
            } else if n == 1 {
                // A single ::: column is just its content, unwrapped.
                for mut b in markdown_to_blocks(&columns[0].join("\n")) {
                    b.columns = 0;
                    blocks.push(b);
                }
            }
            i = end + 1;
            continue;
        }

        // Fenced code block (``` or ~~~).
        if t.starts_with("```") || t.starts_with("~~~") {
            flush(&mut para, &mut blocks);
            let fence = &t[..3];
            let info = t[3..].trim();
            let start = i;
            let mut j = i + 1;
            let mut body: Vec<&str> = Vec::new();
            while j < lines.len() {
                if lines[j].trim_start().starts_with(fence) { break; }
                body.push(lines[j]);
                j += 1;
            }
            let end = if j < lines.len() { j } else { lines.len() - 1 };
            // Fence info: optional language tag (e.g. `rust`) and/or the
            // `linenos` / `preview` tokens. Any other info string (e.g.
            // `db-view VIEW-1`) is a directive-like custom block we keep verbatim.
            if info == "table" {
                blocks.push(Block::new(BlockType::Table, &body.join("\n")));
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            if info == "inline-database" {
                blocks.push(Block::new(BlockType::InlineDatabase, &body.join("\n")));
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            if info == "baseless-drawing" {
                blocks.push(Block::new(BlockType::Drawing, &body.join("\n")));
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            let special_tokens: Vec<&str> = info.split_whitespace().collect();
            let special_preview = special_tokens.iter().skip(1).all(|t| *t == "preview") && special_tokens.len() <= 2;
            if special_preview && matches!(special_tokens.first(), Some(&"math") | Some(&"latex") | Some(&"equation")) {
                let mut blk = Block::new(BlockType::Math, &body.join("\n"));
                blk.preview_only = special_tokens.len() == 2;
                blocks.push(blk);
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            if special_preview && matches!(special_tokens.first(), Some(&"graph") | Some(&"plot") | Some(&"calculator")) {
                let mut blk = Block::new(BlockType::Graph, &body.join("\n"));
                blk.preview_only = special_tokens.len() == 2;
                blocks.push(blk);
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            if info == "spoiler" {
                blocks.push(Block::new(BlockType::Spoiler, &body.join("\n")));
                i = if j < lines.len() { j + 1 } else { lines.len() };
                continue;
            }
            let tokens: Vec<&str> = info.split_whitespace().collect();
            let valid_lang = |t: &str| !t.is_empty() && t.chars().all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '-' || c == '_' || c == '#');
            // Code when info is empty, a language, and/or flag tokens
            // `linenos` and `preview` in any order.
            let mut rest = tokens.as_slice();
            let mut linenos = false;
            let mut preview_only = false;
            loop {
                match rest.last() {
                    Some(&"linenos") if !linenos => { linenos = true; rest = &rest[..rest.len() - 1]; }
                    Some(&"preview") if !preview_only => { preview_only = true; rest = &rest[..rest.len() - 1]; }
                    _ => break,
                }
            }
            let is_code = rest.len() <= 1 && rest.iter().all(|t| valid_lang(t));
            if is_code {
                let mut blk = Block::new(BlockType::Code, &body.join("\n"));
                blk.line_numbers = linenos;
                blk.preview_only = preview_only;
                blk.lang = rest.first().map(|t| t.to_string()).filter(|t| !t.is_empty());
                blocks.push(blk);
            } else {
                blocks.push(Block::new(BlockType::Raw, &lines[start..=end].join("\n")));
            }
            i = if j < lines.len() { j + 1 } else { lines.len() };
            continue;
        }

        if t.is_empty() {
            flush(&mut para, &mut blocks);
            i += 1;
            continue;
        }

        // Explicit empty paragraph marker so spacing blocks survive roundtrip.
        if is_empty_paragraph_marker(t) {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Paragraph, ""));
            i += 1;
            continue;
        }

        // Standalone image line: ![...](assets/...) with optional {attrs} suffix.
        if let Some(rest) = t.strip_prefix("![") {
            if let Some(paren) = rest.find("](") {
                let target = &rest[paren + 2..];
                if target.starts_with("assets/") {
                    let close = target.find(')');
                    let after_ok = close.map(|c| {
                        let tail = target[c + 1..].trim();
                        tail.is_empty() || (tail.starts_with('{') && tail.ends_with('}'))
                    }).unwrap_or(false);
                    if after_ok {
                        flush(&mut para, &mut blocks);
                        blocks.push(Block::new(BlockType::Image, t.trim_end()));
                        i += 1;
                        continue;
                    }
                }
            }
        }

        // Standalone audio block: `[audio](assets/...)`.
        if let Some(rest) = t.strip_prefix("[audio](") {
            if let Some(path) = rest.strip_suffix(')') {
                if path.starts_with("assets/") && !path.is_empty() && !path.chars().any(char::is_whitespace) {
                    flush(&mut para, &mut blocks);
                    blocks.push(Block::new(BlockType::Audio, t.trim_end()));
                    i += 1;
                    continue;
                }
            }
        }

        // Standalone video block: `[video](assets/...)`.
        if let Some(rest) = t.strip_prefix("[video](") {
            if let Some(path) = rest.strip_suffix(')') {
                if path.starts_with("assets/") && !path.is_empty() && !path.chars().any(char::is_whitespace) {
                    flush(&mut para, &mut blocks);
                    blocks.push(Block::new(BlockType::Video, t.trim_end()));
                    i += 1;
                    continue;
                }
            }
        }

        // Standalone link block: `[link:card|url|title] <url> <json>`.
        if t.starts_with("[link:card] ") || t.starts_with("[link:url] ") || t.starts_with("[link:title] ") || t.starts_with("[link:embed] ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Link, t.trim_end()));
            i += 1;
            continue;
        }

        // Standalone page link: a line that is exactly [[id]].
        if t.starts_with("[[") && t.ends_with("]]") && t.len() > 4 {
            let id = &t[2..t.len() - 2];
            if !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
                flush(&mut para, &mut blocks);
                blocks.push(Block::new(BlockType::PageLink, t.trim_end()));
                i += 1;
                continue;
            }
        }

        // Divider: a line of 3+ dashes.
        if t.chars().all(|c| c == '-') && t.len() >= 3 && !t.starts_with("- ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Divider, ""));
            i += 1;
            continue;
        }

        // Step break (Slides): a line of 3+ pluses.
        if t.chars().all(|c| c == '+') && t.len() >= 3 {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Step, ""));
            i += 1;
            continue;
        }

        // Headings (longest prefix first).
        if let Some(rest) = t.strip_prefix("#### ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Heading4, rest.trim()));
            i += 1;
            continue;
        }
        if let Some(rest) = t.strip_prefix("### ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Heading3, rest.trim()));
            i += 1;
            continue;
        }
        if let Some(rest) = t.strip_prefix("## ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Heading2, rest.trim()));
            i += 1;
            continue;
        }
        if let Some(rest) = t.strip_prefix("# ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Heading1, rest.trim()));
            i += 1;
            continue;
        }

        // Quote.
        if let Some(rest) = t.strip_prefix("> ") {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Quote, rest.trim()));
            i += 1;
            continue;
        }
        if t == ">" {
            flush(&mut para, &mut blocks);
            blocks.push(Block::new(BlockType::Quote, ""));
            i += 1;
            continue;
        }

        // Todo: "- [ ] x" / "- [x] x" (also "*"). Done state is kept in a
        // "done: " prefix inside the text so it round-trips without a separate field.
        if let Some(rest) = t.strip_prefix("- [ ] ").or_else(|| t.strip_prefix("* [ ] ")) {
            flush(&mut para, &mut blocks);
            blocks.push(Block { depth: list_depth, ..Block::new(BlockType::Todo, rest) });
            i += 1;
            continue;
        }
        if let Some(rest) = t.strip_prefix("- [x] ").or_else(|| t.strip_prefix("* [x] ")) {
            flush(&mut para, &mut blocks);
            blocks.push(Block { ty: BlockType::Todo, text: rest.to_string(), checked: true, depth: list_depth, lang: None, line_numbers: false, preview_only: false, caption: String::new(), columns: 0, column: 0, column_group: None });
            i += 1;
            continue;
        }

        // Bullet.
        if let Some(rest) = t.strip_prefix("- ").or_else(|| t.strip_prefix("* ")) {
            flush(&mut para, &mut blocks);
            blocks.push(Block { depth: list_depth, ..Block::new(BlockType::Bullet, rest) });
            i += 1;
            continue;
        }

        // Numbered: "1. text".
        if let Some(rest) = strip_numbered(t) {
            flush(&mut para, &mut blocks);
            blocks.push(Block { depth: list_depth, ..Block::new(BlockType::Numbered, rest) });
            i += 1;
            continue;
        }

        // Continuation of a paragraph: append line.
        para.push(line);
        i += 1;
    }
    flush(&mut para, &mut blocks);
    blocks
}

fn strip_numbered(t: &str) -> Option<&str> {
    let digits_end = t.find(|c: char| !c.is_ascii_digit())?;
    if digits_end == 0 { return None; }
    let rest = &t[digits_end..];
    let rest = rest.strip_prefix(". ").or_else(|| rest.strip_prefix(") "))?;
    Some(rest)
}

/// Serialize blocks back to clean markdown. Consecutive list blocks are
/// grouped; everything else is separated by a blank line.
pub fn blocks_to_markdown(blocks: &[Block]) -> String {
    if blocks.is_empty() {
        return String::new();
    }
    let mut out: Vec<String> = Vec::new();
    let mut i = 0;
    while i < blocks.len() {
        // A column row: consecutive blocks sharing a column group are
        // serialized as a `::: columns` container with `::: column` sections.
        if blocks[i].columns >= 2 {
            let group_id = blocks[i].column_group.clone();
            let n = blocks[i].columns;
            let mut j = i;
            let mut row: Vec<&Block> = Vec::new();
            while j < blocks.len()
                && blocks[j].columns == n
                && (group_id.is_none() || blocks[j].column_group == group_id)
            {
                row.push(&blocks[j]);
                j += 1;
            }
            let mut md = String::from("::: columns");
            for ci in 0..n {
                md.push_str("\n::: column\n");
                let col_blocks: Vec<Block> = row
                    .iter()
                    .filter(|b| b.column == ci)
                    .map(|b| {
                        let mut c = (*b).clone();
                        c.columns = 0;
                        c.column = 0;
                        c.column_group = None;
                        c
                    })
                    .collect();
                // An empty column keeps its legacy blank form; the parser
                // still restores its (single) empty paragraph block.
                let only_empty_paragraph = col_blocks.len() == 1
                    && col_blocks[0].ty == BlockType::Paragraph
                    && col_blocks[0].text.is_empty();
                if !only_empty_paragraph {
                    md.push_str(blocks_to_markdown(&col_blocks).trim_end_matches('\n'));
                }
                md.push_str("\n:::");
            }
            md.push_str("\n:::");
            out.push(md);
            i = j;
            continue;
        }
        let ty = blocks[i].ty;
        match ty {
            BlockType::Bullet | BlockType::Numbered | BlockType::Todo => {
                // Group consecutive list items of the same kind.
                let mut group: Vec<String> = Vec::new();
                let mut numbers: [usize; 9] = [0; 9]; // per-depth counters for numbered lists
                while i < blocks.len() && blocks[i].ty == ty {
                    let text = &blocks[i].text;
                    let depth = (blocks[i].depth as usize).min(8);
                    let indent = "  ".repeat(depth);
                    let line = match ty {
                        BlockType::Bullet => format!("{indent}- {text}"),
                        BlockType::Numbered => {
                            numbers[depth] += 1;
                            // Deeper levels restart when we return to a shallower one.
                            for d in (depth + 1)..9 { numbers[d] = 0; }
                            format!("{indent}{}. {text}", numbers[depth])
                        }
                        BlockType::Todo => {
                            if blocks[i].checked {
                                format!("{indent}- [x] {text}")
                            } else {
                                format!("{indent}- [ ] {text}")
                            }
                        }
                        _ => unreachable!(),
                    };
                    group.push(line);
                    i += 1;
                }
                out.push(group.join("\n"));
            }
            _ => {
                let rendered = render_single(&blocks[i]);
                out.push(rendered);
                i += 1;
            }
        }
    }
    let mut md = out.join("\n\n");
    md.push('\n');
    md
}

fn render_single(b: &Block) -> String {
    let mut rendered = match b.ty {
        BlockType::Paragraph if b.text.is_empty() => EMPTY_PARAGRAPH_MARKER.to_string(),
        BlockType::Paragraph => b.text.clone(),
        BlockType::Heading1 => format!("# {}", b.text),
        BlockType::Heading2 => format!("## {}", b.text),
        BlockType::Heading3 => format!("### {}", b.text),
        BlockType::Heading4 => format!("#### {}", b.text),
        BlockType::Quote => format!("> {}", b.text),
        BlockType::Code => {
            let mut info: Vec<&str> = Vec::new();
            if let Some(l) = b.lang.as_deref() {
                if !l.is_empty() { info.push(l); }
            }
            if b.line_numbers { info.push("linenos"); }
            if b.preview_only { info.push("preview"); }
            format!("```{}\n{}\n```", info.join(" "), b.text)
        }
        BlockType::Divider => "---".to_string(),
        BlockType::Step => "+++".to_string(),
        BlockType::Image => b.text.clone(),
        BlockType::Audio => b.text.clone(),
        BlockType::Video => b.text.clone(),
        BlockType::PageLink => b.text.clone(),
        BlockType::Link => b.text.clone(),
        BlockType::Table => format!("```table\n{}\n```", b.text),
        BlockType::InlineDatabase => format!("```inline-database\n{}\n```", b.text),
        BlockType::Drawing => format!("```baseless-drawing\n{}\n```", b.text),
        BlockType::Math => format!("```math{}\n{}\n```", if b.preview_only { " preview" } else { "" }, b.text),
        BlockType::Graph => format!("```graph{}\n{}\n```", if b.preview_only { " preview" } else { "" }, b.text),
        BlockType::Spoiler => format!("```spoiler\n{}\n```", b.text),
        BlockType::Raw => b.text.clone(),
        BlockType::Bullet | BlockType::Numbered | BlockType::Todo => unreachable!(),
    };
    if block_supports_caption(b) && !b.caption.trim().is_empty() {
        rendered.push('\n');
        rendered.push_str(&encode_caption_marker(&b.caption));
    }
    rendered
}

/// Instant markdown input rule: if the block text starts with markdown block
/// syntax, return the converted block type and the remaining text. Called on
/// every input; `None` means no conversion.
pub fn markdown_input_rule(text: &str) -> Option<(BlockType, String)> {
    // Divider: a line of only dashes (3+).
    if text.len() >= 3 && text.chars().all(|c| c == '-') {
        return Some((BlockType::Divider, String::new()));
    }
    // Slides step break: a line of only pluses (3+).
    if text.len() >= 3 && text.chars().all(|c| c == '+') {
        return Some((BlockType::Step, String::new()));
    }
    // Fenced code start.
    if text == "```" || text == "~~~" {
        return Some((BlockType::Code, String::new()));
    }
    // Headings (longest first). Require a space after the hashes.
    for (prefix, ty) in [("#### ", BlockType::Heading4), ("### ", BlockType::Heading3), ("## ", BlockType::Heading2), ("# ", BlockType::Heading1)] {
        if let Some(rest) = text.strip_prefix(prefix) {
            return Some((ty, rest.to_string()));
        }
    }
    // Todo before bullet. Checked variants keep the check mark by swapping the text.
    if let Some(rest) = text.strip_prefix("- [ ] ").or_else(|| text.strip_prefix("* [ ] ")) {
        return Some((BlockType::Todo, rest.to_string()));
    }
    if let Some(rest) = text.strip_prefix("- [x] ").or_else(|| text.strip_prefix("* [x] ")) {
        return Some((BlockType::Todo, rest.to_string()));
    }
    // Quote.
    if let Some(rest) = text.strip_prefix("> ") {
        return Some((BlockType::Quote, rest.to_string()));
    }
    // Bullet.
    if let Some(rest) = text.strip_prefix("- ").or_else(|| text.strip_prefix("* ")) {
        return Some((BlockType::Bullet, rest.to_string()));
    }
    // Numbered list: "1. " / "1) ".
    if let Some(rest) = strip_numbered(text) {
        return Some((BlockType::Numbered, rest.to_string()));
    }
    None
}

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
fn tokenize_into(text: &str, out: &mut Vec<Inline>) {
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
