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
    /// Relative width of this block's column (1..=4, default 1). Only
    /// meaningful when `columns >= 2`.
    pub column_weight: u8,
    /// Box container (`::: box`): id shared by the blocks inside one box,
    /// the variant (note/tip/warn/success/danger) and an optional title.
    pub box_group: Option<String>,
    pub box_variant: String,
    pub box_title: String,
}

impl Block {
    pub fn new(ty: BlockType, text: &str) -> Block {
        Block { ty, text: text.to_string(), checked: false, depth: 0, lang: None, line_numbers: false, preview_only: false, caption: String::new(), columns: 0, column: 0, column_group: None, column_weight: 1, box_group: None, box_variant: "note".to_string(), box_title: String::new() }
    }
}

/// Canonical box variant name: note, tip, warn, success or danger.
pub fn normalize_box_variant(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "tip" | "hint" => "tip".into(),
        "warn" | "warning" | "caution" => "warn".into(),
        "success" | "ok" | "done" => "success".into(),
        "danger" | "error" | "important" => "danger".into(),
        _ => "note".into(),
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
        if b.column_weight > 1 {
            obj.insert("column_weight".into(), serde_json::Value::Number(b.column_weight.into()));
        }
    }
    if let Some(g) = &b.box_group {
        obj.insert("box_group".into(), serde_json::Value::String(g.clone()));
        obj.insert("box_variant".into(), serde_json::Value::String(b.box_variant.clone()));
        if !b.box_title.is_empty() {
            obj.insert("box_title".into(), serde_json::Value::String(b.box_title.clone()));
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
    let column_weight = v.get("column_weight").and_then(|c| c.as_u64()).unwrap_or(1).clamp(1, 4) as u8;
    let box_group = v.get("box_group").and_then(|g| g.as_str()).filter(|g| !g.is_empty()).map(|x| x.to_string());
    let box_variant = normalize_box_variant(v.get("box_variant").and_then(|g| g.as_str()).unwrap_or("note"));
    let box_title = v.get("box_title").and_then(|g| g.as_str()).unwrap_or("").trim().to_string();
    Some(Block { ty, text, checked, depth, lang, line_numbers, preview_only, caption, columns, column, column_group, column_weight, box_group, box_variant, box_title })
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


mod markdown;
mod inline;

pub use markdown::*;
pub use inline::*;
