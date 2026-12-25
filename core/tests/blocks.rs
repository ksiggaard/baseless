//! Notion-style block model: markdown body <-> block array (pure functions,
//! no file I/O). Markdown stays the on-disk format; blocks are the editing model.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, Block, BlockType};

fn b(ty: BlockType, text: &str) -> Block {
    Block::new(ty, text)
}

#[test]
fn parses_markdown_lines_into_blocks() {
    let md = "# Title\n\nA paragraph.\n\n- first\n- second\n\n1. one\n2. two\n\n- [ ] todo\n- [x] done\n\n> a quote\n\n```rust\nlet x = 1;\n```\n\n---\n";
    let blocks = markdown_to_blocks(md);
    let want: Vec<(BlockType, &str)> = vec![
        (BlockType::Heading1, "Title"),
        (BlockType::Paragraph, "A paragraph."),
        (BlockType::Bullet, "first"),
        (BlockType::Bullet, "second"),
        (BlockType::Numbered, "one"),
        (BlockType::Numbered, "two"),
        (BlockType::Todo, "todo"),
        (BlockType::Todo, "done"),
        (BlockType::Quote, "a quote"),
        (BlockType::Code, "let x = 1;"),
        (BlockType::Divider, ""),
    ];
    assert_eq!(blocks.len(), want.len(), "{blocks:?}");
    for (got, (ty, text)) in blocks.iter().zip(want) {
        assert_eq!(got.ty, ty, "{got:?}");
        assert_eq!(got.text, text, "{got:?}");
    }
}

#[test]
fn blocks_roundtrip_to_clean_markdown() {
    let blocks = vec![
        b(BlockType::Heading2, "Section"),
        b(BlockType::Paragraph, "Some text with **bold** and a [link](https://x.test)."),
        b(BlockType::Bullet, "alpha"),
        b(BlockType::Bullet, "beta"),
        b(BlockType::Numbered, "first"),
        b(BlockType::Numbered, "second"),
        b(BlockType::Todo, "unchecked"),
        b(BlockType::Quote, "q"),
        b(BlockType::Code, "fn main() {}"),
        b(BlockType::Divider, ""),
    ];
    let md = blocks_to_markdown(&blocks);
    assert_eq!(
        md,
        "## Section\n\nSome text with **bold** and a [link](https://x.test).\n\n- alpha\n- beta\n\n1. first\n2. second\n\n- [ ] unchecked\n\n> q\n\n```\nfn main() {}\n```\n\n---\n"
    );
    let back = markdown_to_blocks(&md);
    assert_eq!(back.len(), blocks.len(), "{back:?}");
    for (got, orig) in back.iter().zip(&blocks) {
        assert_eq!(got.ty, orig.ty);
        assert_eq!(got.text, orig.text);
    }
}

#[test]
fn inline_markdown_inside_a_paragraph_is_not_reinterpreted_as_blocks() {
    // A line starting with `- ` is a bullet; but inline markers stay in the text.
    let blocks = markdown_to_blocks("Text with - dash inside\nand *stars* and `code`.");
    assert_eq!(blocks.len(), 1);
    assert_eq!(blocks[0].ty, BlockType::Paragraph);
    assert_eq!(blocks[0].text, "Text with - dash inside\nand *stars* and `code`.");
}

#[test]
fn custom_directive_blocks_survive_roundtrip() {
    // Unknown/custom blocks (e.g. embedded db-view) are preserved verbatim.
    let md = "```db-view VIEW-1\n```\n\nAfter.\n";
    let blocks = markdown_to_blocks(md);
    let back = blocks_to_markdown(&blocks);
    assert_eq!(back, md);
}

#[test]
fn empty_body_yields_no_blocks_and_empty_markdown() {
    assert!(markdown_to_blocks("").is_empty());
    assert_eq!(blocks_to_markdown(&[]), "");
}

#[test]
fn numbered_list_restarts_when_interrupted_by_paragraph() {
    let md = "1. a\n\npara\n\n1. b\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Numbered, BlockType::Paragraph, BlockType::Numbered]);
}

#[test]
fn code_block_keeps_language_and_line_numbers_in_fence_info() {
    // Fence info: language first, optional `linenos` flag.
    let md = "```rust\nfn main() {}\n```\n\n```python linenos\nprint(1)\nprint(2)\n```\n\n```\nplain\n```\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 3, "{blocks:?}");
    assert_eq!(blocks[0].ty, BlockType::Code);
    assert_eq!(blocks[0].lang.as_deref(), Some("rust"));
    assert!(!blocks[0].line_numbers);
    assert_eq!(blocks[0].text, "fn main() {}");
    assert_eq!(blocks[1].lang.as_deref(), Some("python"));
    assert!(blocks[1].line_numbers);
    assert_eq!(blocks[1].text, "print(1)\nprint(2)");
    assert_eq!(blocks[2].lang, None);
    assert!(!blocks[2].line_numbers);
    // Round-trip: the fence info is written back.
    let back = blocks_to_markdown(&blocks);
    assert_eq!(back, md);
}

#[test]
fn code_block_language_and_line_numbers_survive_json() {
    let mut b = Block::new(BlockType::Code, "let x = 1;");
    b.lang = Some("rust".into());
    b.line_numbers = true;
    let j = block_to_json(&b);
    assert_eq!(j["lang"], "rust");
    assert_eq!(j["line_numbers"], true);
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.lang.as_deref(), Some("rust"));
    assert!(back.line_numbers);
    // Non-code blocks don't emit lang / line_numbers.
    let p = Block::new(BlockType::Paragraph, "x");
    let jp = block_to_json(&p);
    assert!(jp.get("lang").is_none() && jp.get("line_numbers").is_none());
}

#[test]
fn unknown_fence_info_still_raw_but_lang_and_linenos_accepts_multiple_tokens() {
    // `ts linenos` is a language token + the linenos flag → Code.
    let blocks = markdown_to_blocks("```ts linenos\nlet a = 1;\n```\n");
    assert_eq!(blocks[0].ty, BlockType::Code);
    assert_eq!(blocks[0].lang.as_deref(), Some("ts"));
    assert!(blocks[0].line_numbers);
    // A directive-looking info string stays Raw (e.g. db-view VIEW-1).
    let raw = markdown_to_blocks("```db-view VIEW-1\n{}\n```\n");
    assert_eq!(raw[0].ty, BlockType::Raw);
}

#[test]
fn empty_paragraph_blocks_survive_markdown_roundtrip() {
    // Spacing paragraphs (leading, between, consecutive, trailing) must not be
    // swallowed by the blank lines markdown normally uses between blocks.
    let blocks = vec![
        b(BlockType::Paragraph, ""),
        b(BlockType::Paragraph, "before"),
        b(BlockType::Paragraph, ""),
        b(BlockType::Paragraph, ""),
        b(BlockType::Paragraph, "after"),
        b(BlockType::Paragraph, ""),
    ];
    let md = blocks_to_markdown(&blocks);
    assert!(md.contains("<!-- Space -->"), "empty paragraph marker missing from markdown: {md:?}");
    let back = markdown_to_blocks(&md);
    assert_eq!(back, blocks, "roundtrip markdown was: {md:?}");
}

#[test]
fn a_single_empty_paragraph_roundtrips_without_becoming_an_empty_page() {
    let blocks = vec![b(BlockType::Paragraph, "")];
    let md = blocks_to_markdown(&blocks);
    assert_eq!(markdown_to_blocks(&md), blocks);
}

#[test]
fn legacy_and_case_variant_empty_paragraph_markers_still_parse() {
    // Older dev pages used `<!-- empty -->`; hand edits may vary case.
    for marker in ["<!-- empty -->", "<!-- space -->", "<!-- SPACE -->"] {
        let md = format!("before\n\n{marker}\n\nafter\n");
        let blocks = markdown_to_blocks(&md);
        assert_eq!(blocks.len(), 3, "{marker}: {blocks:?}");
        assert_eq!(blocks[1].ty, BlockType::Paragraph);
        assert_eq!(blocks[1].text, "");
    }
}

#[test]
fn code_block_preview_only_fence_token_and_json_roundtrip() {
    // `preview` hides the source and shows only the rendered preview; it can
    // combine with `linenos` and round-trips through markdown and JSON.
    let md = "```mermaid preview\ngraph TD\n  A --> B\n```\n\n```mermaid linenos preview\ngraph LR\n  A --> B\n```\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2, "{blocks:?}");
    assert_eq!(blocks[0].ty, BlockType::Code);
    assert_eq!(blocks[0].lang.as_deref(), Some("mermaid"));
    let j0 = block_to_json(&blocks[0]);
    assert_eq!(j0["preview_only"], true);
    assert!(j0.get("line_numbers").is_none());
    assert_eq!(blocks[1].ty, BlockType::Code);
    let j1 = block_to_json(&blocks[1]);
    assert_eq!(j1["preview_only"], true);
    assert_eq!(j1["line_numbers"], true);
    let back = block_from_json(&j0).unwrap();
    assert_eq!(block_to_json(&back)["preview_only"], true);
    let back1 = block_from_json(&j1).unwrap();
    assert_eq!(block_to_json(&back1)["line_numbers"], true);
    assert_eq!(block_to_json(&back1)["preview_only"], true);
    assert_eq!(blocks_to_markdown(&blocks), md);
    // Non-code blocks don't emit preview_only.
    let p = Block::new(BlockType::Paragraph, "x");
    assert!(block_to_json(&p).get("preview_only").is_none());
}
