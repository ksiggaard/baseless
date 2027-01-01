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

// ---- Weighted columns, nested containers and boxes (ADR-0159) ---------------

#[test]
fn column_weights_parse_serialize_and_survive_json() {
    // `::: column 2` gives that column weight 2 (default 1).
    let md = "::: columns\n::: column 2\nwide\n:::\n::: column\nnarrow\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2, "{blocks:?}");
    assert_eq!(blocks[0].column_weight, 2);
    assert_eq!(blocks[1].column_weight, 1);
    assert_eq!(blocks[0].columns, 2);
    assert_eq!(blocks_to_markdown(&blocks), md);
    let j = block_to_json(&blocks[0]);
    assert_eq!(j["column_weight"], 2);
    assert_eq!(block_from_json(&j).unwrap().column_weight, 2);
    // Default weight 1 is omitted from JSON so existing blocks are unchanged.
    assert!(block_to_json(&blocks[1]).get("column_weight").is_none());

    let md2 = "::: columns\n::: column 1\nleft\n:::\n::: column 3\nright\n:::\n:::\n";
    let b2 = markdown_to_blocks(md2);
    assert_eq!(b2.iter().map(|b| b.column_weight).collect::<Vec<_>>(), vec![1, 3]);
    // Canonical form omits the default weight (`::: column 1` → `::: column`).
    assert_eq!(blocks_to_markdown(&b2), "::: columns\n::: column\nleft\n:::\n::: column 3\nright\n:::\n:::\n");
}

#[test]
fn partially_weighted_columns_roundtrip_with_column_headers() {
    // Weights are stored per block; a mixed row serializes each weight on its
    // `::: column N` header when any column is not 1.
    let md = "::: columns\n::: column\none\n:::\n::: column 3\nthree\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.iter().map(|b| b.column_weight).collect::<Vec<_>>(), vec![1, 3]);
    assert_eq!(blocks_to_markdown(&blocks), md);
}

#[test]
fn box_container_groups_blocks_with_variant_and_title() {
    let md = "intro\n\n::: box\nfirst\n\nsecond\n:::\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 4, "{blocks:?}");
    assert_eq!(blocks[1].text, "first");
    assert_eq!(blocks[2].text, "second");
    assert!(blocks[1].box_group.is_some());
    assert_eq!(blocks[1].box_group, blocks[2].box_group);
    assert_ne!(blocks[1].box_group, blocks[0].box_group);
    assert_eq!(blocks[1].box_variant, "note");
    assert_eq!(blocks[1].box_title, "");
    assert_eq!(blocks[0].box_group, None);
    assert_eq!(blocks[3].box_group, None);
    assert_eq!(blocks_to_markdown(&blocks), md);

    let md2 = "::: box warn Careful\nHot surface\n\n- a\n- b\n:::\n";
    let b2 = markdown_to_blocks(md2);
    assert_eq!(b2.len(), 3);
    assert!(b2.iter().all(|b| b.box_variant == "warn" && b.box_title == "Careful"));
    assert_eq!(blocks_to_markdown(&b2), md2);
}

#[test]
fn box_defaults_accept_named_variants_and_unknown_variants_fall_back() {
    for (head, variant, title) in [
        ("::: box", "note", ""),
        ("::: box tip", "tip", ""),
        ("::: box warning Watch out", "warn", "Watch out"),
        ("::: box success Done!", "success", "Done!"),
        ("::: box danger Crash", "danger", "Crash"),
        ("::: box weird stuff", "note", "weird stuff"),
    ] {
        let md = format!("{head}\nbody\n:::\n");
        let b = markdown_to_blocks(&md);
        assert_eq!(b.len(), 1, "{head}");
        assert_eq!(b[0].box_variant, variant, "{head}");
        assert_eq!(b[0].box_title, title, "{head}");
        let back = blocks_to_markdown(&b);
        assert!(back.contains("::: box"), "{back}");
        let again = markdown_to_blocks(&back);
        assert_eq!((again[0].box_variant.as_str(), again[0].box_title.as_str()), (variant, title), "roundtrip {head}");
    }
    let j = block_to_json(&markdown_to_blocks("::: box tip\nhi\n:::\n")[0]);
    assert_eq!(j["box_variant"], "tip");
    assert_eq!(j["box_group"].as_str().is_some(), true);
    assert!(block_to_json(&Block::new(BlockType::Paragraph, "p")).get("box_group").is_none());
}

#[test]
fn columns_inside_boxes_and_boxes_inside_columns_parse_and_roundtrip() {
    // A box wrapping a column row.
    let md = "::: box\n::: columns\n::: column\nleft\n:::\n::: column\nright\n:::\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2, "{blocks:?}");
    assert_eq!(blocks[0].text, "left");
    assert_eq!(blocks[1].text, "right");
    assert_eq!(blocks[0].column, 0);
    assert_eq!(blocks[1].column, 1);
    assert_eq!(blocks[0].columns, 2);
    assert!(blocks[0].box_group.is_some());
    assert_eq!(blocks[0].box_group, blocks[1].box_group);
    assert_eq!(blocks_to_markdown(&blocks), md);

    // A column row whose columns each hold a box.
    let md2 = "::: columns\n::: column\n::: box tip A\none\n:::\n:::\n::: column\n::: box warn B\ntwo\n:::\n:::\n:::\n";
    let blocks2 = markdown_to_blocks(md2);
    assert_eq!(blocks2.len(), 2, "{blocks2:?}");
    assert_eq!(blocks2[0].text, "one");
    assert_eq!(blocks2[0].column, 0);
    assert_eq!(blocks2[0].box_variant, "tip");
    assert_eq!(blocks2[0].box_title, "A");
    assert_eq!(blocks2[1].column, 1);
    assert_eq!(blocks2[1].box_variant, "warn");
    assert_eq!(blocks2[1].box_title, "B");
    assert_ne!(blocks2[0].box_group, blocks2[1].box_group);
    assert_eq!(blocks2[0].column_group, blocks2[1].column_group);
    assert_eq!(blocks_to_markdown(&blocks2), md2);
}

#[test]
fn columns_with_boxes_roundtrip_with_weights() {
    // `note` is the default variant and is written as a bare `::: box`.
    let md = "::: columns\n::: column 2\n::: box\nwide box\n:::\n:::\n::: column\nnarrow\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks.len(), 2, "{blocks:?}");
    assert_eq!(blocks[0].column_weight, 2);
    assert_eq!(blocks[1].column_weight, 1);
    assert_eq!(blocks[0].box_variant, "note");
    assert_eq!(blocks[1].box_group, None);
    assert_eq!(blocks_to_markdown(&blocks), md);
}
