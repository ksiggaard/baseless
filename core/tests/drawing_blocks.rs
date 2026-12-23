//! Drawing blocks: fenced ```baseless-drawing payload in page markdown.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};

#[test]
fn drawing_fence_parses_and_round_trips_without_decoding_payload() {
    let md = "before\n\n```baseless-drawing\nabc123\n\ndef456\n```\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Paragraph, BlockType::Drawing, BlockType::Paragraph]);
    assert_eq!(blocks[1].text, "abc123\n\ndef456");
    let json = block_to_json(&blocks[1]);
    assert_eq!(json["type"], "drawing");
    let back = block_from_json(&json).expect("block from json");
    assert_eq!(back.ty, BlockType::Drawing);
    let out = blocks_to_markdown(&[back]);
    assert_eq!(out.trim_end(), "```baseless-drawing\nabc123\n\ndef456\n```");
}
