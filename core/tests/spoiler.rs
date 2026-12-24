//! Spoiler blocks: text hidden by default, persisted as a ```spoiler fence.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, Block, BlockType};

#[test]
fn spoiler_fence_roundtrips_multiline_text() {
    let md = "before\n\n```spoiler\nsecret **text**\nsecond line\n```\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 3, "{blocks:?}");
    assert_eq!(blocks[1].ty, BlockType::Spoiler);
    assert_eq!(blocks[1].text, "secret **text**\nsecond line");
    let back = blocks_to_markdown(&blocks);
    assert_eq!(back, md);
}

#[test]
fn spoiler_block_json_roundtrips() {
    let block = Block::new(BlockType::Spoiler, "hidden");
    let j = block_to_json(&block);
    assert_eq!(j["type"], "spoiler");
    assert_eq!(j["text"], "hidden");
    let back = block_from_json(&j).unwrap();
    assert_eq!(back, block);
}
