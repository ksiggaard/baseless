//! Block captions are attached to image/video/drawing/chart/mermaid blocks and
//! persisted as an adjacent `<!-- baseless-caption: … -->` metadata line.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};

#[test]
fn captions_round_trip_for_all_supported_blocks_and_json() {
    let md = "![pic.png](assets/ab/pic.png){width=320}\n<!-- baseless-caption: A view -->\n\n\
[video](assets/ab/clip.webm)\n<!-- baseless-caption: A clip -->\n\n\
```baseless-drawing\nabc123\n\ndef456\n```\n<!-- baseless-caption: A drawing -->\n\n\
```chart\n{\"v\":1}\n```\n<!-- baseless-caption: Sales -->\n\n\
```mermaid\ngraph TD\n  A --> B\n```\n<!-- baseless-caption: Flow -->\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Image, BlockType::Video, BlockType::Drawing, BlockType::Code, BlockType::Code]);
    let captions: Vec<&str> = blocks.iter().map(|b| b.caption.as_str()).collect();
    assert_eq!(captions, vec!["A view", "A clip", "A drawing", "Sales", "Flow"]);
    for b in &blocks {
        let j = block_to_json(b);
        assert_eq!(j["caption"], b.caption);
        let back = block_from_json(&j).expect("block from json");
        assert_eq!(back.caption, b.caption);
    }
    assert_eq!(blocks_to_markdown(&blocks), md, "captions round-trip in markdown");
}

#[test]
fn caption_marker_after_unsupported_block_stays_a_paragraph() {
    let md = "plain paragraph\n\n<!-- baseless-caption: Not attached -->\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2);
    assert_eq!(blocks[0].ty, BlockType::Paragraph);
    assert_eq!(blocks[1].ty, BlockType::Paragraph);
    assert_eq!(blocks[1].text, "<!-- baseless-caption: Not attached -->");
}

#[test]
fn caption_marker_escapes_html_comment_terminators_and_ampersands() {
    let md = "```mermaid\ngraph TD\n```\n<!-- baseless-caption: A --&gt; B &amp; C -->\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks[0].caption, "A --> B & C");
    let out = blocks_to_markdown(&blocks);
    assert_eq!(out, md);
    assert!(!out.contains("A --> B"), "caption cannot terminate the metadata comment: {out}");
}

#[test]
fn blocks_without_captions_do_not_emit_caption_json_or_markers() {
    let blocks = markdown_to_blocks("plain\n");
    let j = block_to_json(&blocks[0]);
    assert!(j.get("caption").is_none());
    let code = markdown_to_blocks("```js\nlet x = 1;\n```\n");
    assert!(!block_to_json(&code[0]).as_object().unwrap().contains_key("caption"));
}
