//! Math and graphing-calculator fenced blocks round-trip as first-class blocks.
use baseless_core::blocks::{block_from_json, block_to_json, blocks_to_markdown, markdown_to_blocks, BlockType};

#[test]
fn math_and_graph_fences_parse_and_round_trip() {
    let md = "before\n\n```math\n\\frac{a}{b} = \\sqrt{x}\n```\n\n```graph\ny = sin(x)\nxmin = -6\nxmax = 6\n```\n\nafter\n";
    let blocks = markdown_to_blocks(md);
    let types: Vec<BlockType> = blocks.iter().map(|b| b.ty).collect();
    assert_eq!(types, vec![BlockType::Paragraph, BlockType::Math, BlockType::Graph, BlockType::Paragraph]);
    assert_eq!(blocks[1].text, "\\frac{a}{b} = \\sqrt{x}");
    assert_eq!(blocks[2].text, "y = sin(x)\nxmin = -6\nxmax = 6");

    let math_json = block_to_json(&blocks[1]);
    assert_eq!(math_json["type"], "math");
    let graph_json = block_to_json(&blocks[2]);
    assert_eq!(graph_json["type"], "graph");
    let math_back = block_from_json(&math_json).expect("math block from json");
    let graph_back = block_from_json(&graph_json).expect("graph block from json");
    assert_eq!(math_back.ty, BlockType::Math);
    assert_eq!(graph_back.ty, BlockType::Graph);
    let out = blocks_to_markdown(&[math_back, graph_back]);
    assert!(out.contains("```math\n\\frac{a}{b} = \\sqrt{x}\n```"), "{out}");
    assert!(out.contains("```graph\ny = sin(x)\nxmin = -6\nxmax = 6\n```"), "{out}");
}

#[test]
fn math_and_graph_preview_flag_round_trips_and_is_json_visible() {
    let md = "```math preview\nE = mc^2\n```\n\n```graph preview\ny = x^2\n```\n";
    let blocks = markdown_to_blocks(md);
    assert_eq!(blocks[0].ty, BlockType::Math);
    assert!(blocks[0].preview_only);
    assert_eq!(blocks[1].ty, BlockType::Graph);
    assert!(blocks[1].preview_only);
    let math_json = block_to_json(&blocks[0]);
    assert_eq!(math_json["preview_only"], true);
    let graph_json = block_to_json(&blocks[1]);
    assert_eq!(graph_json["preview_only"], true);
    let out = blocks_to_markdown(&blocks);
    assert!(out.contains("```math preview\nE = mc^2\n```"), "{out}");
    assert!(out.contains("```graph preview\ny = x^2\n```"), "{out}");
    assert!(block_from_json(&math_json).unwrap().preview_only);
    assert!(block_from_json(&graph_json).unwrap().preview_only);
}

#[test]
fn math_and_graph_blocks_inside_columns_round_trip() {
    let md = "::: columns\n::: column\n```math\na^2+b^2=c^2\n```\n:::\n::: column\n```graph\ny = x^2\n```\n:::\n:::\n";
    let blocks = markdown_to_blocks(md);
    assert!(blocks.iter().any(|b| b.ty == BlockType::Math && b.columns == 2 && b.column == 0));
    assert!(blocks.iter().any(|b| b.ty == BlockType::Graph && b.columns == 2 && b.column == 1));
    let out = blocks_to_markdown(&blocks);
    assert!(out.contains("```math\na^2+b^2=c^2\n```"), "{out}");
    assert!(out.contains("```graph\ny = x^2\n```"), "{out}");
}
