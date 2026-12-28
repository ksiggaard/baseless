//! Video blocks: standalone `[video](assets/...)` lines in page markdown.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};
use baseless_core::workspace::file_format_of;

#[test]
fn video_line_parses_and_round_trips() {
    let md = "before\n\n[video](assets/ab/abcdef.webm)\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Paragraph, BlockType::Video, BlockType::Paragraph]);
    assert_eq!(blocks[1].text, "[video](assets/ab/abcdef.webm)");
    let json = block_to_json(&blocks[1]);
    assert_eq!(json["type"], "video");
    let back = block_from_json(&json).expect("block from json");
    assert_eq!(back.ty, BlockType::Video);
    let out = blocks_to_markdown(&[back]);
    assert_eq!(out.trim_end(), "[video](assets/ab/abcdef.webm)");
}

#[test]
fn only_standalone_assets_video_lines_are_video_blocks() {
    let md = "watch [video](assets/ab/one.webm) here\n\n[video](https://example.com/v.mp4)\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2);
    assert!(blocks.iter().all(|b| b.ty == BlockType::Paragraph), "inline/remote video stays paragraph text");
}

#[test]
fn recording_webm_extension_is_a_video_file_format() {
    assert_eq!(file_format_of("recording-123.webm"), "video");
}
