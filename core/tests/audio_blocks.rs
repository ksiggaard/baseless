//! Audio blocks: standalone `[audio](assets/...)` lines in page markdown.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};
use baseless_core::workspace::file_format_of;

#[test]
fn audio_line_parses_and_round_trips() {
    let md = "before\n\n[audio](assets/ab/abcdef.weba)\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Paragraph, BlockType::Audio, BlockType::Paragraph]);
    assert_eq!(blocks[1].text, "[audio](assets/ab/abcdef.weba)");
    let json = block_to_json(&blocks[1]);
    assert_eq!(json["type"], "audio");
    let back = block_from_json(&json).expect("block from json");
    assert_eq!(back.ty, BlockType::Audio);
    let out = blocks_to_markdown(&[back]);
    assert_eq!(out.trim_end(), "[audio](assets/ab/abcdef.weba)");
}

#[test]
fn only_standalone_assets_audio_lines_are_audio_blocks() {
    let md = "listen to [audio](assets/ab/one.weba) here\n\n[audio](https://example.com/a.mp3)\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2);
    assert!(blocks.iter().all(|b| b.ty == BlockType::Paragraph), "inline/remote audio stays paragraph text");
}

#[test]
fn recording_weba_extension_is_an_audio_file_format() {
    assert_eq!(file_format_of("recording-123.weba"), "audio");
}
