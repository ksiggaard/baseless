//! Column layouts: a block can sit in a row of equal-width columns (up to 4).
//! Markdown stays the storage: a column row is a `::: columns` container with
//! `::: column` sections; each column holds blocks (parsed recursively).
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, Block, BlockType};

fn col(ty: BlockType, text: &str) -> Block {
    Block::new(ty, text)
}

#[test]
fn two_column_row_parses_into_blocks_with_column_metadata() {
    let md = "intro\n\n::: columns\n::: column\nleft text\n:::\n::: column\nright text\n:::\n:::\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 4, "{blocks:?}");
    assert_eq!(blocks[0].text, "intro");
    assert_eq!(blocks[0].columns, 0, "plain block has no columns");
    assert_eq!(blocks[1].text, "left text");
    assert_eq!(blocks[1].columns, 2);
    assert_eq!(blocks[1].column, 0);
    assert_eq!(blocks[2].text, "right text");
    assert_eq!(blocks[2].columns, 2);
    assert_eq!(blocks[2].column, 1);
    // Same group id for the blocks of one row.
    assert!(blocks[1].column_group.is_some());
    assert_eq!(blocks[1].column_group, blocks[2].column_group);
    assert_eq!(blocks[3].text, "after");
}

#[test]
fn column_row_roundtrips_to_markdown_and_supports_multi_block_columns() {
    let md = "::: columns\n::: column\n# Heading\n\nfirst para\n:::\n::: column\nsecond para\n\n- a\n- b\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Heading1, BlockType::Paragraph, BlockType::Paragraph, BlockType::Bullet, BlockType::Bullet]);
    assert!(blocks.iter().all(|b| b.columns == 2));
    assert_eq!(blocks[0].column, 0);
    assert_eq!(blocks[1].column, 0);
    assert_eq!(blocks[2].column, 1);
    assert_eq!(blocks[3].column, 1);
    assert_eq!(blocks[4].column, 1);
    let back = blocks_to_markdown(&blocks);
    assert_eq!(back, md);
}

#[test]
fn three_and_four_columns_and_limit() {
    let md = "::: columns\n::: column\na\n:::\n::: column\nb\n:::\n::: column\nc\n:::\n::: column\nd\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 4);
    assert!(blocks.iter().all(|b| b.columns == 4));
    assert_eq!(blocks.iter().map(|b| b.column).collect::<Vec<_>>(), vec![0, 1, 2, 3]);
    assert_eq!(blocks_to_markdown(&blocks), md);
}

#[test]
fn column_metadata_survives_json() {
    let md = "::: columns\n::: column\nx\n:::\n::: column\ny\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    let j = block_to_json(&blocks[1]);
    assert_eq!(j["columns"], 2);
    assert_eq!(j["column"], 1);
    let back = block_from_json(&j).unwrap();
    assert_eq!(back.columns, 2);
    assert_eq!(back.column, 1);
    // A plain block emits none of these.
    let p = Block::new(BlockType::Paragraph, "p");
    let jp = block_to_json(&p);
    assert!(jp.get("columns").is_none() && jp.get("column").is_none());
}

#[test]
fn consecutive_column_rows_are_separate_groups() {
    let md = "::: columns\n::: column\na\n:::\n::: column\nb\n:::\n:::\n\n::: columns\n::: column\nc\n:::\n::: column\nd\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 4);
    assert_ne!(blocks[0].column_group, blocks[2].column_group);
    assert_eq!(blocks_to_markdown(&blocks), md);
}

#[test]
fn empty_column_keeps_its_block_on_roundtrip() {
    let md = "::: columns\n::: column\n\n:::\n::: column\ntwo\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2, "{blocks:?}");
    assert_eq!(blocks[0].column, 0);
    assert_eq!(blocks[0].ty, BlockType::Paragraph);
    assert_eq!(blocks[0].text, "");
    assert_eq!(blocks[1].column, 1);
    assert_eq!(blocks[1].text, "two");
    assert_eq!(blocks_to_markdown(&blocks), md);
}
