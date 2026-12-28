//! Input rules: typing markdown syntax at the start of a block instantly
//! converts the block type ("# " -> h1, "- " -> bullet, "---" -> divider, ...).
//! Also inline markdown tokenization used by the editor to render bold/italic/
//! underline/code as formatted text while keeping markdown in the model.
use baseless_core::blocks::{blocks_to_markdown, inline_tokens, markdown_input_rule, markdown_to_blocks, BlockType, Inline};

#[test]
fn block_prefix_rules_convert_text_blocks_instantly() {
    let cases: Vec<(&str, BlockType, &str)> = vec![
        ("# Title", BlockType::Heading1, "Title"),
        ("## Sub", BlockType::Heading2, "Sub"),
        ("### Deep", BlockType::Heading3, "Deep"),
        ("#### Small", BlockType::Heading4, "Small"),
        ("- item", BlockType::Bullet, "item"),
        ("* item", BlockType::Bullet, "item"),
        ("1. first", BlockType::Numbered, "first"),
        ("> quote", BlockType::Quote, "quote"),
        ("- [ ] task", BlockType::Todo, "task"),
        ("- [x] done", BlockType::Todo, "done"),
        ("```", BlockType::Code, ""),
        ("---", BlockType::Divider, ""),
        ("+++", BlockType::Step, ""),
    ];
    for (typed, ty, rest) in cases {
        let got = markdown_input_rule(typed);
        assert_eq!(got.as_ref().map(|(t, _)| *t), Some(ty), "typed {typed:?} -> {got:?}");
        assert_eq!(got.as_ref().map(|(_, r)| r.as_str()), Some(rest), "typed {typed:?}");
    }
}

#[test]
fn non_rule_text_is_not_converted() {
    for s in ["hello", "#hash no space", "-dash", "1.5 million", "*emphasis no space", "[ ] no dash", "##", "++"] {
        assert!(markdown_input_rule(s).is_none(), "{s:?} should not convert");
    }
}

#[test]
fn h4_is_supported_both_ways() {
    let blocks = markdown_to_blocks("#### Small\n");
    assert_eq!(blocks[0].ty, BlockType::Heading4);
    assert_eq!(blocks_to_markdown(&blocks), "#### Small\n");
}

#[test]
fn step_break_round_trips_through_markdown() {
    let blocks = markdown_to_blocks("First\n\n+++\n\nSecond\n");
    assert_eq!(blocks.iter().map(|b| b.ty).collect::<Vec<_>>(), vec![BlockType::Paragraph, BlockType::Step, BlockType::Paragraph]);
    assert_eq!(blocks_to_markdown(&blocks), "First\n\n+++\n\nSecond\n");
}

#[test]
fn inline_markdown_tokenizes_bold_italic_underline_code() {
    let toks = inline_tokens("a **b** *i* <u>u</u> `c` d");
    assert_eq!(
        toks,
        vec![
            Inline::plain("a "),
            Inline::bold("b"),
            Inline::plain(" "),
            Inline::italic("i"),
            Inline::plain(" "),
            Inline::underline("u"),
            Inline::plain(" "),
            Inline::code("c"),
            Inline::plain(" d"),
        ]
    );
}

#[test]
fn inline_tokens_preserve_unmatched_markers_and_links() {
    let toks = inline_tokens("a **b");
    let joined: String = toks.iter().map(|t| t.text()).collect();
    assert_eq!(joined, "a **b");
    let toks2 = inline_tokens("plain [link](https://x.test) text");
    let joined2: String = toks2.iter().map(|t| t.text()).collect();
    assert_eq!(joined2, "plain [link](https://x.test) text");
}
