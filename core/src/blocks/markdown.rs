//! Block markdown parsing/rendering and input rules.
use super::*;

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

        // Containers: `::: columns` holds `::: column [weight]` sections,
        // `::: box [variant] [title]` wraps blocks in a card. Containers may
        // nest (a box inside a column, columns inside a box).
        if is_container_open(t) {
            if let Some((inner, next)) = parse_container(&lines, i) {
                flush(&mut para, &mut blocks);
                blocks.extend(inner);
                i = next;
                continue;
            }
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
            blocks.push(Block { ty: BlockType::Todo, text: rest.to_string(), checked: true, depth: list_depth, ..Block::new(BlockType::Todo, rest) });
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

pub(super) fn strip_numbered(t: &str) -> Option<&str> {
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
        // Containers (column rows and boxes), possibly nested.
        if is_container_root(&blocks[i]) {
            let (rendered, next) = render_container(&blocks, i, &[]);
            out.push(rendered);
            i = next;
            continue;
        }
        let ty = blocks[i].ty;
        match ty {
            BlockType::Bullet | BlockType::Numbered | BlockType::Todo => {
                let (chunk, next) = render_list_run(blocks, i, ty);
                out.push(chunk);
                i = next;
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

pub(super) fn render_single(b: &Block) -> String {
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


// ---- Containers: columns (weighted, nested) and boxes (ADR-0159) -----------

fn is_box_open(lt: &str) -> bool {
    lt == "::: box" || lt.starts_with("::: box ")
}

fn is_container_open(lt: &str) -> bool {
    lt == "::: columns" || is_box_open(lt)
}

fn is_column_open(lt: &str) -> bool {
    lt == "::: column" || lt.starts_with("::: column ")
}

fn parse_column_weight(lt: &str) -> u8 {
    lt.strip_prefix("::: column")
        .unwrap_or("")
        .split_whitespace()
        .next()
        .and_then(|w| w.parse::<u8>().ok())
        .map(|w| w.clamp(1, 4))
        .unwrap_or(1)
}

/// Parse `::: box [variant] [title…]`. The first word is a variant when it is
/// one of the recognised names, otherwise the whole rest is the title.
fn parse_box_header(lt: &str) -> (String, String) {
    let rest = lt.strip_prefix("::: box").unwrap_or("").trim();
    if rest.is_empty() {
        return ("note".to_string(), String::new());
    }
    let mut parts = rest.splitn(2, char::is_whitespace);
    let first = parts.next().unwrap_or("");
    let after = parts.next().unwrap_or("").trim();
    if is_box_variant(first) {
        (normalize_box_variant(first), after.to_string())
    } else {
        ("note".to_string(), rest.to_string())
    }
}

pub(super) fn is_box_variant(word: &str) -> bool {
    matches!(
        word.to_lowercase().as_str(),
        "note" | "tip" | "hint" | "warn" | "warning" | "caution" | "success" | "ok" | "done" | "danger" | "error" | "important"
    )
}

/// Split a `::: columns` container body at its direct `::: column [weight]`
/// sections (nesting aware). Each section is `(weight, start, end)` line
/// indices into `body`.
/// Scan container lines (`::: columns`, `::: box`, `::: column …`, `:::`) with
/// a proper nesting stack. Returns the index of the closer for the container
/// opened at `start`, plus the parsed body description used by callers.
fn container_end_index(lines: &[&str], start: usize, columns_head: bool) -> Option<usize> {
    #[derive(Clone, Copy, PartialEq)]
    enum Open { Columns, Column, Box }
    let mut stack: Vec<Open> = vec![if columns_head { Open::Columns } else { Open::Box }];
    let mut j = start + 1;
    while j < lines.len() {
        let lt = lines[j].trim();
        if is_box_open(lt) {
            stack.push(Open::Box);
        } else if lt == "::: columns" {
            stack.push(Open::Columns);
        } else if is_column_open(lt) && stack.last() == Some(&Open::Columns) {
            stack.push(Open::Column);
        } else if lt == ":::" {
            match stack.pop() {
                Some(Open::Column) | None => {}
                Some(Open::Columns) | Some(Open::Box) => {
                    if stack.is_empty() { return Some(j); }
                }
            }
        }
        j += 1;
    }
    None
}

/// Split a columns container body at its direct `::: column [weight]`
/// sections. Each section is `(weight, start, end)` line indices into `body`.
fn split_columns_sections(body: &[&str]) -> Vec<(u8, usize, usize)> {
    #[derive(PartialEq)]
    enum Open { Columns, Column, Box }
    let mut sections: Vec<(u8, usize, usize)> = Vec::new();
    let mut stack: Vec<Open> = vec![Open::Columns];
    let mut open: Option<(u8, usize)> = None;
    for (i, l) in body.iter().enumerate() {
        let lt = l.trim();
        if is_box_open(lt) {
            stack.push(Open::Box);
        } else if lt == "::: columns" {
            stack.push(Open::Columns);
        } else if is_column_open(lt) && stack.last() == Some(&Open::Columns) {
            if let Some((w, st)) = open.take() {
                sections.push((w, st, i));
            }
            stack.push(Open::Column);
            open = Some((parse_column_weight(lt), i + 1));
        } else if lt == ":::" {
            match stack.pop() {
                Some(Open::Column) => {
                    if let Some((w, st)) = open.take() {
                        sections.push((w, st, i));
                    }
                }
                Some(Open::Columns) => {
                    if stack.is_empty() {
                        break;
                    }
                }
                Some(Open::Box) | None => {}
            }
        }
    }
    if let Some((w, st)) = open {
        sections.push((w, st, body.len()));
    }
    sections
}

/// Parse a container opened at `lines[start]`; `None` when unterminated.
fn parse_container(lines: &[&str], start: usize) -> Option<(Vec<Block>, usize)> {
    let head = lines[start].trim();
    let seq = || {
        use std::sync::atomic::{AtomicUsize, Ordering};
        static SEQ: AtomicUsize = AtomicUsize::new(0);
        SEQ.fetch_add(1, Ordering::Relaxed)
    };
    let columns_head = head == "::: columns";
    let end = container_end_index(lines, start, columns_head)?;
    let body = &lines[start + 1..end];
    let next = end + 1;

    if is_box_open(head) {
        let (variant, title) = parse_box_header(head);
        if body.iter().all(|l| l.trim().is_empty()) {
            return Some((vec![], next));
        }
        let group_id = format!("box-{}", seq());
        let inner = markdown_to_blocks(&body.join("\n"));
        let out = inner
            .into_iter()
            .map(|mut b| {
                b.box_group = Some(group_id.clone());
                b.box_variant = variant.clone();
                b.box_title = title.clone();
                b
            })
            .collect();
        return Some((out, next));
    }

    let body_lines: Vec<&str> = body.iter().map(|l| l.trim_end()).collect();
    let sections = split_columns_sections(&body_lines);
    if sections.is_empty() {
        // `::: columns` without `::: column` sections: unwrap its content.
        return Some((markdown_to_blocks(&body.join("\n")), next));
    }
    if sections.len() == 1 {
        let (_, a, b) = sections[0];
        return Some((markdown_to_blocks(&body_lines[a..b].join("\n")), next));
    }
    let n = sections.len().min(4) as u8;
    let group_id = format!("col-{}", seq());
    let mut out: Vec<Block> = Vec::new();
    let push_section = |sec: (u8, usize, usize), ci: u8, out: &mut Vec<Block>| {
        let (w, a, b) = sec;
        let weight = w.clamp(1, 4);
        let mut inner = markdown_to_blocks(&body_lines[a..b].join("\n"));
        if inner.is_empty() {
            inner.push(Block::new(BlockType::Paragraph, ""));
        }
        for mut block in inner {
            block.columns = n;
            block.column = ci;
            block.column_group = Some(group_id.clone());
            block.column_weight = weight;
            out.push(block);
        }
    };
    for (ci, sec) in sections.iter().take(4).enumerate() {
        push_section((sec.0, sec.1, sec.2), ci as u8, &mut out);
    }
    // Columns beyond four are folded into the last column's section.
    for sec in sections.iter().skip(4) {
        push_section(*sec, n - 1, &mut out);
    }
    Some((out, next))
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ContainerKey {
    Columns { n: u8, group: Option<String> },
    Box { group: Option<String> },
}

/// True when `b` can start a container at the top level (not nested in an
/// already-rendered container handled by the recursive renderer).
fn is_container_root(b: &Block) -> bool {
    b.columns >= 2 || b.box_group.is_some()
}

/// Ordered container keys for the block at `blocks[start]`: outermost first.
/// A box wrapping a whole column row is outer; otherwise the column row is.
fn container_keys_for(blocks: &[Block], start: usize) -> Vec<ContainerKey> {
    let b = &blocks[start];
    let mut keys = Vec::new();
    if b.columns >= 2 {
        let n = b.columns;
        let group = b.column_group.clone();
        let mut j = start;
        while j > 0 && blocks[j - 1].columns == n && (group.is_none() || blocks[j - 1].column_group == group) {
            j -= 1;
        }
        let mut k = j;
        let mut row_box: Option<&Option<String>> = None;
        let mut uniform = true;
        while k < blocks.len() && blocks[k].columns == n && (group.is_none() || blocks[k].column_group == group) {
            if let Some(first) = row_box {
                if first != &blocks[k].box_group {
                    uniform = false;
                }
            } else {
                row_box = Some(&blocks[k].box_group);
            }
            k += 1;
        }
        let box_outer = uniform && b.box_group.is_some();
        if box_outer {
            keys.push(ContainerKey::Box { group: b.box_group.clone() });
            keys.push(ContainerKey::Columns { n, group });
        } else if b.box_group.is_some() {
            keys.push(ContainerKey::Columns { n, group });
            keys.push(ContainerKey::Box { group: b.box_group.clone() });
        } else {
            keys.push(ContainerKey::Columns { n, group });
        }
        return keys;
    }
    if let Some(g) = &b.box_group {
        keys.push(ContainerKey::Box { group: Some(g.clone()) });
    }
    keys
}

/// Render the container at `blocks[start]` while `stack` holds the container
/// contexts already being rendered (outermost first).
fn render_container(blocks: &[Block], start: usize, stack: &[ContainerKey]) -> (String, usize) {
    let keys = container_keys_for(blocks, start);
    let current = keys.iter().find(|k| !stack.contains(k)).cloned();
    match current {
        Some(ContainerKey::Box { .. }) => render_box(blocks, start, stack),
        Some(ContainerKey::Columns { n, .. }) => render_columns(blocks, start, n, stack),
        None => (render_single(&blocks[start]), start + 1),
    }
}

fn render_box(blocks: &[Block], start: usize, stack: &[ContainerKey]) -> (String, usize) {
    let head = &blocks[start];
    let group = head.box_group.clone();
    let variant = head.box_variant.clone();
    let title = head.box_title.clone();
    let key = ContainerKey::Box { group: group.clone() };
    let mut j = start;
    while j < blocks.len() && blocks[j].box_group == group {
        j += 1;
    }
    let mut child_stack = stack.to_vec();
    child_stack.push(key);
    let inner = render_blocks(&blocks[start..j], &child_stack);
    let mut header = String::from("::: box");
    if variant != "note" || !title.is_empty() {
        header.push(' ');
        header.push_str(&variant);
    }
    if !title.is_empty() {
        header.push(' ');
        header.push_str(&title);
    }
    let body = inner.trim_end_matches('\n');
    let md = if body.is_empty() { format!("{header}\n:::") } else { format!("{header}\n{body}\n:::") };
    (md, j)
}

fn render_columns(blocks: &[Block], start: usize, n: u8, stack: &[ContainerKey]) -> (String, usize) {
    let head = &blocks[start];
    let group = head.column_group.clone();
    let key = ContainerKey::Columns { n, group: group.clone() };
    let mut j = start;
    while j < blocks.len()
        && blocks[j].columns == n
        && (group.is_none() || blocks[j].column_group == group)
    {
        j += 1;
    }
    let row: Vec<&Block> = (start..j).map(|k| &blocks[k]).collect();
    let weights: Vec<u8> = (0..n as usize)
        .map(|c| row.iter().find(|b| b.column == c as u8).map(|b| b.column_weight).unwrap_or(1).clamp(1, 4))
        .collect();
    let mut child_stack = stack.to_vec();
    child_stack.push(key);
    let mut md = String::from("::: columns");
    for (ci, w) in weights.iter().enumerate() {
        md.push_str(&(if *w > 1 { format!("\n::: column {w}") } else { "\n::: column".to_string() }));
        let col_blocks: Vec<Block> = row.iter().filter(|b| b.column == ci as u8).map(|b| (*b).clone()).collect();
        // An empty column keeps its legacy blank form (`::: column` then `:::`);
        // the parser restores its single empty paragraph block.
        let only_empty_paragraph = col_blocks.len() == 1
            && col_blocks[0].ty == BlockType::Paragraph
            && col_blocks[0].text.is_empty();
        let body = if only_empty_paragraph { String::new() } else { render_blocks(&col_blocks, &child_stack) };
        let body = body.trim_end_matches('\n');
        if !body.is_empty() {
            md.push('\n');
            md.push_str(body);
            md.push_str("\n:::");
        } else if only_empty_paragraph {
            md.push_str("\n\n:::");
        } else {
            md.push_str("\n:::");
        }
    }
    md.push_str("\n:::");
    (md, j)
}

/// Render a slice of blocks as markdown chunks (without the trailing
/// newline), skipping the containers in `stack` so nested content is
/// rendered inline inside its container.
fn render_blocks(blocks: &[Block], stack: &[ContainerKey]) -> String {
    let mut out: Vec<String> = Vec::new();
    let mut i = 0;
    while i < blocks.len() {
        let b = &blocks[i];
        if is_container_root(b) {
            let keys = container_keys_for(blocks, i);
            let current = keys.iter().find(|k| !stack.contains(k)).cloned();
            match current {
                Some(ContainerKey::Box { .. }) => {
                    let (md, next) = render_box(blocks, i, stack);
                    out.push(md);
                    i = next;
                    continue;
                }
                Some(ContainerKey::Columns { n, .. }) => {
                    let (md, next) = render_columns(blocks, i, n, stack);
                    out.push(md);
                    i = next;
                    continue;
                }
                None => { /* already inside this container: render singularly below */ }
            }
        }
        let ty = b.ty;
        match ty {
            BlockType::Bullet | BlockType::Numbered | BlockType::Todo => {
                // Group consecutive list items of the same type that belong to
                // the same innermost container.
                let mut group: Vec<String> = Vec::new();
                let mut numbers: [usize; 9] = [0; 9];
                while i < blocks.len()
                    && blocks[i].ty == ty
                    && inner_container_key(blocks, i, stack) == inner_container_key(blocks, i, stack)
                {
                    let text = &blocks[i].text;
                    let depth = (blocks[i].depth as usize).min(8);
                    let indent = "  ".repeat(depth);
                    let line = match ty {
                        BlockType::Bullet => format!("{indent}- {text}"),
                        BlockType::Numbered => {
                            numbers[depth] += 1;
                            for d in (depth + 1)..9 { numbers[d] = 0; }
                            format!("{indent}{}. {text}", numbers[depth])
                        }
                        BlockType::Todo => {
                            if blocks[i].checked { format!("{indent}- [x] {text}") } else { format!("{indent}- [ ] {text}") }
                        }
                        _ => unreachable!(),
                    };
                    group.push(line);
                    i += 1;
                }
                out.push(group.join("\n"));
            }
            _ => {
                out.push(render_single(b));
                i += 1;
            }
        }
    }
    out.join("\n\n")
}

/// The container keys of the block at `blocks[i]` not already accounted for
/// by `stack`; blocks with the same result belong to the same innermost
/// container.
fn inner_container_key(blocks: &[Block], i: usize, stack: &[ContainerKey]) -> Vec<ContainerKey> {
    container_keys_for(blocks, i).into_iter().filter(|k| !stack.contains(k)).collect()
}

/// Render a run of consecutive list blocks (same type, not inside a
/// container), returning the markdown and the next index.
fn render_list_run(blocks: &[Block], start: usize, ty: BlockType) -> (String, usize) {
    let mut group: Vec<String> = Vec::new();
    let mut numbers: [usize; 9] = [0; 9];
    let mut i = start;
    while i < blocks.len() && blocks[i].ty == ty && !is_container_root(&blocks[i]) {
        let text = &blocks[i].text;
        let depth = (blocks[i].depth as usize).min(8);
        let indent = "  ".repeat(depth);
        let line = match ty {
            BlockType::Bullet => format!("{indent}- {text}"),
            BlockType::Numbered => {
                numbers[depth] += 1;
                for d in (depth + 1)..9 { numbers[d] = 0; }
                format!("{indent}{}. {text}", numbers[depth])
            }
            BlockType::Todo => {
                if blocks[i].checked { format!("{indent}- [x] {text}") } else { format!("{indent}- [ ] {text}") }
            }
            _ => unreachable!(),
        };
        group.push(line);
        i += 1;
    }
    (group.join("\n"), i)
}




