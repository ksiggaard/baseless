//! The `table` block: fenced ```table with JSON body, parsed as BlockType::Table
//! and round-tripped verbatim.
use baseless_core::blocks::{block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};
use serde_json::json;

#[test]
fn table_fence_parses_as_table_block_with_json_text() {
    let md = "before\n\n```table\n{\"columns\":[{\"key\":\"c0\"}],\"rows\":[{\"id\":\"r0\"}],\"cells\":{\"r0|c0\":\"A\"}}\n```\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Paragraph, BlockType::Table, BlockType::Paragraph]);
    let t = &blocks[1];
    assert!(t.text.starts_with("{") && t.text.contains("\"r0|c0\":\"A\""), "{}", t.text);
    // JSON value round-trips identically.
    assert_eq!(block_to_json(t)["type"], "table");
}

#[test]
fn table_block_serializes_back_to_a_table_fence_roundtrip() {
    let md = "intro\n\n```table\n{\"rows\":[{\"id\":\"r0\"}],\"columns\":[{\"key\":\"c0\"}]}\n```\n";
    let blocks = markdown_to_blocks(md);
    let back = blocks_to_markdown(&blocks);
    assert_eq!(back, md, "round-trip is byte-stable");
    // through JSON too
    let json_blocks: Vec<serde_json::Value> = blocks.iter().map(block_to_json).collect();
    let parsed_json = json_blocks.iter().map(|v| baseless_core::blocks::block_from_json(v).unwrap()).collect::<Vec<_>>();
    assert_eq!(blocks_to_markdown(&parsed_json), md);
}

#[test]
fn invalid_or_empty_table_json_is_still_a_table_block() {
    let blocks = markdown_to_blocks("```table\nnot json at all\n```\n");
    assert_eq!(blocks.len(), 1);
    assert_eq!(blocks[0].ty, BlockType::Table);
    assert_eq!(blocks[0].text, "not json at all");
    assert_eq!(blocks_to_markdown(&blocks), "```table\nnot json at all\n```\n");
}

#[test]
fn regular_code_fence_named_table_language_is_not_confused_with_tables() {
    // The info string is exactly `table`; `table foo` or `table linenos` stays code/raw as before.
    let blocks = markdown_to_blocks("```rust\nfn main() {}\n```\n\n```table linenos\nx\n```\n");
    assert_eq!(blocks[0].ty, BlockType::Code);
    assert_ne!(blocks[1].ty, BlockType::Table, "only the exact `table` info string is a table block");
}
