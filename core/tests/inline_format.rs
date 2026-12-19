//! Extra inline markdown: strikethrough, highlight (10 colors) and links.
//! The editor formats selections into these and renders them back.
use baseless_core::blocks::{inline_tokens, Inline};

#[test]
fn strikethrough_token() {
    let toks = inline_tokens("a ~~gone~~ b");
    assert_eq!(toks.len(), 3);
    assert_eq!(toks[1].text, "gone");
    assert!(toks[1].strike);
    assert_eq!(toks[1].text(), "~~gone~~");
}

#[test]
fn highlight_token_keeps_color_and_is_validated() {
    let toks = inline_tokens("a <mark data-color=\"yellow\">hi</mark> b");
    assert_eq!(toks.len(), 3);
    assert_eq!(toks[1].text, "hi");
    assert_eq!(toks[1].highlight.as_deref(), Some("yellow"));
    assert_eq!(toks[1].text(), "<mark data-color=\"yellow\">hi</mark>");
    // Unknown color names fall back to yellow (never arbitrary CSS injected into the doc).
    let bad = inline_tokens("<mark data-color=\"url(javascript:alert(1))\">x</mark>");
    assert_eq!(bad[0].highlight.as_deref(), Some("yellow"));
}

#[test]
fn link_token() {
    let toks = inline_tokens("see [the docs](https://example.test/a?b=1) now");
    assert_eq!(toks.len(), 3);
    assert_eq!(toks[1].text, "the docs");
    assert_eq!(toks[1].link.as_deref(), Some("https://example.test/a?b=1"));
    assert_eq!(toks[1].text(), "[the docs](https://example.test/a?b=1)");
}

#[test]
fn all_ten_highlight_colors_are_accepted() {
    for c in ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"] {
        let src = format!("<mark data-color=\"{c}\">t</mark>");
        let toks = inline_tokens(&src);
        assert_eq!(toks[0].highlight.as_deref(), Some(c), "{c}");
    }
}

#[test]
fn text_color_token_and_validation() {
    let toks = inline_tokens("a <span data-color=\"blue\">cool</span> b");
    assert_eq!(toks.len(), 3);
    assert_eq!(toks[1].text, "cool");
    assert_eq!(toks[1].color.as_deref(), Some("blue"));
    assert_eq!(toks[1].text(), "<span data-color=\"blue\">cool</span>");
    // Unknown color falls back to the default text color name.
    let bad = inline_tokens("<span data-color=\"javascript:x\">x</span>");
    assert_eq!(bad[0].color.as_deref(), Some("yellow"));
    // All ten palette names are valid for text color too.
    for c in ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"] {
        let src = format!("<span data-color=\"{c}\">t</span>");
        assert_eq!(inline_tokens(&src)[0].color.as_deref(), Some(c), "{c}");
    }
}

#[test]
fn combined_formats_roundtrip_via_text() {
    // A highlight inside bold: the wrapper recurses, so the inner part keeps
    // both flags (bold + red highlight) and the plain part stays bold.
    let toks = inline_tokens("**bold <mark data-color=\"red\">hot</mark>**");
    assert_eq!(toks.len(), 2, "{toks:?}");
    assert_eq!(toks[0].text, "bold ");
    assert!(toks[0].bold && toks[0].highlight.is_none());
    assert_eq!(toks[1].text, "hot");
    assert!(toks[1].bold);
    assert_eq!(toks[1].highlight.as_deref(), Some("red"));
    // Re-serializing both tokens still round-trips through the tokenizer.
    let reparsed: Vec<String> = toks.iter().map(|t| t.text()).collect();
    assert!(reparsed[0].contains("bold") && reparsed[1].contains("hot"));
}

#[test]
fn page_reference_token() {
    // Wiki-style page link: [[DOC-id]] — stored as an id, rendered with the
    // target page's icon and title by the editor.
    let toks = inline_tokens("see [[DOC-1a2b3c]] now");
    assert_eq!(toks.len(), 3);
    assert_eq!(toks[1].page_ref.as_deref(), Some("DOC-1a2b3c"));
    assert_eq!(toks[1].text(), "[[DOC-1a2b3c]]");
    // Without an id (empty brackets) it stays plain text.
    let plain = inline_tokens("[[not an id]]");
    let joined: String = plain.iter().map(|t| t.text()).collect();
    assert_eq!(joined, "[[not an id]]");
    // A page ref inside a sentence keeps surrounding text.
    let toks2 = inline_tokens("a [[DOC-x]] b [[DOC-y]] c");
    let refs: Vec<&str> = toks2.iter().filter_map(|t| t.page_ref.as_deref()).collect();
    assert_eq!(refs, vec!["DOC-x", "DOC-y"]);
}

#[test]
fn nested_formats_combine_flags() {
    // Bold wrapping underline: **<u>x</u>**
    let t = inline_tokens("**<u>x</u>**");
    assert_eq!(t.len(), 1, "{t:?}");
    assert!(t[0].bold && t[0].underline && !t[0].italic);
    assert_eq!(t[0].text, "x");
    // Highlight wrapping bold: <mark data-color="yellow">**x**</mark>
    let t2 = inline_tokens("<mark data-color=\"yellow\">**x**</mark>");
    assert_eq!(t2.len(), 1, "{t2:?}");
    assert_eq!(t2[0].highlight.as_deref(), Some("yellow"));
    assert!(t2[0].bold);
    assert_eq!(t2[0].text, "x");
    // Color span wrapping italic and strike: <span data-color="red">*~~x~~*</span>
    let t3 = inline_tokens("<span data-color=\"red\">*~~x~~*</span>");
    assert_eq!(t3.len(), 1, "{t3:?}");
    assert_eq!(t3[0].color.as_deref(), Some("red"));
    assert!(t3[0].italic && t3[0].strike);
    assert_eq!(t3[0].text, "x");
    // Bold inside underline: <u>**x**</u>
    let t4 = inline_tokens("<u>**x**</u>");
    assert_eq!(t4.len(), 1, "{t4:?}");
    assert!(t4[0].underline && t4[0].bold);
}
