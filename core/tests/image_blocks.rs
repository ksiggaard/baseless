//! Image blocks: standalone `![alt](assets/…){attrs}` lines round-trip as
//! `image` blocks with the markdown line kept verbatim in `text`.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks};

#[test]
fn image_line_parses_to_image_block_with_attrs() {
    let md = "![pic.png](assets/ab/abc_pic.png){width=320}\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 1);
    assert_eq!(blocks[0].ty.as_str(), "image");
    assert_eq!(blocks[0].text, "![pic.png](assets/ab/abc_pic.png){width=320}");
}

#[test]
fn image_line_with_crop_and_width_round_trips() {
    let line = "![pic.png](assets/ab/abc_pic.png){width=320 crop=0.100,0.050,0.100,0.050}";
    let md = format!("before\n\n{line}\n\nafter\n");
    let blocks = markdown_to_blocks(&md);
    let types: Vec<&str> = blocks.iter().map(|b| b.ty.as_str()).collect();
    assert_eq!(types, vec!["paragraph", "image", "paragraph"]);
    assert_eq!(blocks[1].text, line);
    let out = blocks_to_markdown(&blocks);
    assert_eq!(out, md, "markdown round-trips exactly");
}

#[test]
fn non_asset_image_lines_stay_paragraphs() {
    let blocks = markdown_to_blocks("![x](https://example.com/a.png)\n");
    assert_eq!(blocks[0].ty.as_str(), "paragraph");
}

#[test]
fn image_block_json_round_trips() {
    let line = "![a](assets/aa/aa_x.png){width=100}";
    let b = markdown_to_blocks(line).remove(0);
    let j = block_to_json(&b);
    assert_eq!(j["type"], "image");
    assert_eq!(j["text"], line);
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.ty.as_str(), "image");
    assert_eq!(back.text, line);
    let j2 = serde_json::json!({"type": "image", "text": line});
    assert_eq!(block_from_json(&j2).unwrap().ty.as_str(), "image");
}

#[test]
fn standalone_page_link_line_parses_to_pagelink_block_and_roundtrips() {
    use baseless_core::blocks::{block_from_json, block_to_json};
    let md = "Intro\n\n[[DOC-123]]\n\nAfter text\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<&str> = blocks.iter().map(|b| b.ty.as_str()).collect();
    assert_eq!(types, vec!["paragraph", "pagelink", "paragraph"], "{types:?}");
    assert_eq!(blocks[1].text, "[[DOC-123]]");
    assert_eq!(blocks_to_markdown(&blocks), md);
    let j = block_to_json(&blocks[1]);
    assert_eq!(j["type"], "pagelink");
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.ty.as_str(), "pagelink");
    // Inline mention inside a sentence stays a paragraph (inline page ref).
    let inline = markdown_to_blocks("see [[DOC-123]] here\n");
    assert_eq!(inline[0].ty.as_str(), "paragraph");
}

#[test]
fn link_block_line_roundtrips_as_link_type() {
    use baseless_core::blocks::{block_from_json, block_to_json};
    let link = "[link:card] https://example.com/page {\"title\":\"Example\",\"description\":\"\",\"site\":\"Example\",\"image\":\"\"}";
    let md = format!("Before\n\n{link}\n\nAfter\n");
    let blocks = markdown_to_blocks(&md);
    let types: Vec<&str> = blocks.iter().map(|b| b.ty.as_str()).collect();
    assert_eq!(types, vec!["paragraph", "link", "paragraph"], "{types:?}");
    assert_eq!(blocks[1].text, link);
    assert_eq!(blocks_to_markdown(&blocks), md);
    let j = block_to_json(&blocks[1]);
    assert_eq!(j["type"], "link");
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.ty.as_str(), "link");
    // An inline link mention in a sentence stays a paragraph.
    let inline = markdown_to_blocks("open [link:card] https://x.test/ {}\n");
    assert_eq!(inline[0].ty.as_str(), "paragraph");
}

#[test]
fn embed_link_block_roundtrips() {
    let link = "[link:embed] https://www.youtube.com/watch?v=dQw4w9WgXcQ {\"title\":\"T\",\"description\":\"\",\"site\":\"YouTube\",\"image\":\"\"}";
    let blocks = markdown_to_blocks(&format!("{link}\n"));
    assert_eq!(blocks.len(), 1);
    assert_eq!(blocks[0].ty.as_str(), "link");
    assert_eq!(blocks_to_markdown(&blocks).trim(), link);
}
