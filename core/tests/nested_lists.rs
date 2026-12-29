//! Nested lists: list items carry a depth (indent level). Markdown uses two
//! spaces per level; the block model keeps the depth explicit so the editor
//! can Tab/Shift+Tab and the drag menu can indent/outdent.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, Block, BlockType};

fn b(ty: BlockType, text: &str, depth: u8) -> Block {
    Block { ty, text: text.to_string(), checked: false, depth, lang: None, line_numbers: false, preview_only: false, caption: String::new(), columns: 0, column: 0, column_group: None }
}

#[test]
fn parse_indented_lists_into_depth() {
    let md = "- a\n  - b\n    - c\n  - d\n- e\n";
    let blocks = markdown_to_blocks(md);
    let got: Vec<(&str, u8)> = blocks.iter().map(|b| (b.text.as_str(), b.depth)).collect();
    assert_eq!(got, vec![("a", 0), ("b", 1), ("c", 2), ("d", 1), ("e", 0)]);
    assert!(blocks.iter().all(|b| b.ty == BlockType::Bullet));
}

#[test]
fn nested_numbered_and_todo_lists_roundtrip() {
    let src = "1. one\n  1. one-a\n2. two\n- [ ] task\n  - [x] done task\n";
    let blocks = markdown_to_blocks(src);
    assert_eq!(
        blocks.iter().map(|b| (b.ty, b.text.as_str(), b.depth, b.checked)).collect::<Vec<_>>(),
        vec![
            (BlockType::Numbered, "one", 0, false),
            (BlockType::Numbered, "one-a", 1, false),
            (BlockType::Numbered, "two", 0, false),
            (BlockType::Todo, "task", 0, false),
            (BlockType::Todo, "done task", 1, true),
        ]
    );
    // Serialization normalizes: each list kind is its own group separated by a blank line.
    let normalized = "1. one\n  1. one-a\n2. two\n\n- [ ] task\n  - [x] done task\n";
    assert_eq!(blocks_to_markdown(&blocks), normalized);
    // And the normalized markdown parses back to the same blocks (round-trip stable).
    assert_eq!(markdown_to_blocks(normalized), blocks);
}

#[test]
fn bullet_list_with_depth_serializes_with_two_space_indent() {
    let blocks = vec![b(BlockType::Bullet, "a", 0), b(BlockType::Bullet, "b", 1), b(BlockType::Bullet, "c", 2)];
    assert_eq!(blocks_to_markdown(&blocks), "- a\n  - b\n    - c\n");
}

#[test]
fn depth_survives_json_roundtrip() {
    let blk = b(BlockType::Bullet, "x", 2);
    let j = block_to_json(&blk);
    assert_eq!(j["depth"], 2);
    assert_eq!(block_from_json(&j).unwrap().depth, 2);
    // depth 0 is omitted from JSON for compactness / back-compat, and parses as 0.
    let plain = Block::new(BlockType::Paragraph, "p");
    let jp = block_to_json(&plain);
    assert!(jp.get("depth").is_none());
    assert_eq!(block_from_json(&jp).unwrap().depth, 0);
}

#[test]
fn non_list_blocks_ignore_depth_when_serializing() {
    // Depth only matters for list items; a heading with depth still serializes as a plain heading.
    let blocks = vec![b(BlockType::Heading2, "H", 1)];
    assert_eq!(blocks_to_markdown(&blocks), "## H\n");
}
