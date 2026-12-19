//! Page frontmatter: parse the leading `---` YAML block with yaml-rust2 into a
//! JSON map, and emit a deterministic block back (fixed key order, minimal
//! quoting, nested maps and lists).
use serde_json::{Map, Value};
use yaml_rust2::{Yaml, YamlLoader};

fn yaml_to_json(y: &Yaml) -> Value {
    match y {
        Yaml::Null | Yaml::BadValue => Value::Null,
        Yaml::Boolean(b) => Value::Bool(*b),
        Yaml::Integer(i) => Value::Number((*i).into()),
        Yaml::Real(s) => s
            .parse::<f64>()
            .ok()
            .and_then(serde_json::Number::from_f64)
            .map(Value::Number)
            .unwrap_or_else(|| Value::String(s.clone())),
        Yaml::String(s) => Value::String(s.clone()),
        Yaml::Array(a) => Value::Array(a.iter().map(yaml_to_json).collect()),
        Yaml::Hash(h) => {
            let mut m = Map::new();
            for (k, v) in h {
                if let Yaml::String(ks) = k {
                    m.insert(ks.clone(), yaml_to_json(v));
                }
            }
            Value::Object(m)
        }
        Yaml::Alias(_) => Value::Null,
    }
}

/// Parse a `.md` file: returns `(valid, frontmatter map, body)`. `valid` is
/// true only when a well-formed leading `---` block with a YAML mapping exists.
pub fn parse(text: &str) -> (bool, Map<String, Value>, String) {
    let trimmed = text.trim_start_matches('\u{feff}');
    let rest = if let Some(r) = trimmed.strip_prefix("---\n") {
        r
    } else if let Some(r) = trimmed.strip_prefix("---\r\n") {
        r
    } else {
        return (false, Map::new(), text.to_string());
    };
    // Closing delimiter: a line that is exactly `---` (optionally CRLF).
    let mut yaml_end: Option<usize> = None;
    let mut body_start: Option<usize> = None;
    let mut offset = 0usize;
    for line in rest.split_inclusive('\n') {
        if line.trim_end_matches(['\r', '\n']) == "---" {
            yaml_end = Some(offset);
            body_start = Some(offset + line.len());
            break;
        }
        offset += line.len();
    }
    let (Some(ye), Some(bs)) = (yaml_end, body_start) else {
        return (false, Map::new(), text.to_string());
    };
    let yaml = &rest[..ye];
    // yaml-rust2's multi-document loader is fine here: take the first doc.
    let docs = match YamlLoader::load_from_str(yaml) {
        Ok(d) => d,
        Err(_) => return (false, Map::new(), rest[bs..].to_string()),
    };
    let map = match docs.first() {
        Some(Yaml::Hash(h)) => {
            let mut m = Map::new();
            for (k, v) in h {
                if let Yaml::String(ks) = k {
                    m.insert(ks.clone(), yaml_to_json(v));
                }
            }
            m
        }
        // Empty frontmatter block is still a valid (empty) mapping.
        None => Map::new(),
        _ => return (false, Map::new(), rest[bs..].to_string()),
    };
    (true, map, rest[bs..].to_string())
}

/// Returns the YAML scalar form of a string only when quoting is needed;
/// otherwise the bare string (matching the historical emitter's style).
fn needs_quotes(s: &str) -> bool {
    s.is_empty()
        || s.contains(':')
        || s.contains('#')
        || s.contains('\n')
        || s.contains('"')
        || s.starts_with([' ', '-', '[', '{', ']', '}', '*', '&', '!', '|', '>', '%', '@', '`', '\''])
        || s.ends_with(' ')
        || matches!(
            s,
            "true" | "false" | "null" | "~" | "True" | "False" | "Null" | "TRUE" | "FALSE" | "NULL"
        )
        || s.parse::<i64>().is_ok()
        || s.parse::<f64>().is_ok()
}

fn quote_string(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c.is_control() => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn scalar(v: &Value) -> String {
    match v {
        Value::String(s) => {
            if needs_quotes(s) {
                quote_string(s)
            } else {
                s.clone()
            }
        }
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Null => "null".into(),
        other => quote_string(&other.to_string()),
    }
}

fn emit_value_lines(key: &str, v: &Value, indent: usize, out: &mut Vec<String>) {
    let pad = " ".repeat(indent);
    match v {
        Value::Object(m) if !m.is_empty() => {
            out.push(format!("{pad}{key}:"));
            for (k, child) in m {
                emit_value_lines(&yaml_key(k), child, indent + 2, out);
            }
        }
        Value::Array(items) if !items.is_empty() && items.iter().any(|x| !is_scalar(x)) => {
            out.push(format!("{pad}{key}:"));
            for item in items {
                match item {
                    Value::Object(m) => {
                        let mut it = m.iter();
                        if let Some((k, first)) = it.next() {
                            if is_scalar(first) {
                                out.push(format!("{pad}  - {}: {}", yaml_key(k), scalar(first)));
                                for (k2, v2) in it {
                                    emit_value_lines(&yaml_key(k2), v2, indent + 4, out);
                                }
                            } else {
                                out.push(format!("{pad}  -"));
                                emit_value_lines(&yaml_key(k), v2_or(first), indent + 4, out);
                                for (k2, v2) in it {
                                    emit_value_lines(&yaml_key(k2), v2, indent + 4, out);
                                }
                            }
                        }
                    }
                    _ => {
                        out.push(format!("{pad}  -"));
                        emit_value_lines("value", item, indent + 4, out);
                    }
                }
            }
        }
        Value::Array(items) => {
            let parts: Vec<String> = items.iter().map(scalar).collect();
            if parts.is_empty() {
                out.push(format!("{pad}{key}: []"));
            } else {
                out.push(format!("{pad}{key}: [{}]", parts.join(", ")));
            }
        }
        _ => out.push(format!("{pad}{key}: {}", scalar(v))),
    }
}

fn v2_or(v: &Value) -> &Value { v }

fn is_scalar(v: &Value) -> bool {
    !matches!(v, Value::Object(_) | Value::Array(_))
}

/// YAML keys that need quoting: everything `needs_quotes` flags plus `: ` and
/// leading indicator chars. Keys are truncated to plain words in practice.
fn yaml_key(k: &str) -> String {
    if needs_quotes(k) || k.contains(' ') {
        quote_string(k)
    } else {
        k.to_string()
    }
}

/// Emit a deterministic frontmatter block (including the `---` delimiters)
/// given the ordered properties (already excluding `id`). `id` is always
/// emitted first. The result ends with `---\n`; the caller appends the body.
pub fn emit(id: &str, props: &Map<String, Value>, preferred_order: &[&str]) -> String {
    let mut lines: Vec<String> = vec!["---".into(), format!("id: {id}")];
    for key in preferred_order {
        if let Some(v) = props.get(*key) {
            emit_value_lines(&yaml_key(key), v, 0, &mut lines);
        }
    }
    for (k, v) in props {
        if preferred_order.contains(&k.as_str()) {
            continue;
        }
        emit_value_lines(&yaml_key(k), v, 0, &mut lines);
    }
    lines.push("---".into());
    format!("{}\n", lines.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_nested_maps_block_lists_and_escapes() {
        let text = "---\nid: DOC-1\ntitle: \"A: colon \\\"quoted\\\"\"\nnested:\n  a: 1\n  b:\n    - x\n    - y\ntags:\n  - one\n  - two\nnumstr: \"42\"\nflag: true\n---\n# Body\n";
        let (valid, fm, body) = parse(text);
        assert!(valid);
        assert_eq!(fm["id"], "DOC-1");
        assert_eq!(fm["title"], "A: colon \"quoted\"");
        assert_eq!(fm["nested"]["a"], 1);
        assert_eq!(fm["nested"]["b"], json!(["x", "y"]));
        assert_eq!(fm["tags"], json!(["one", "two"]));
        assert_eq!(fm["numstr"], json!("42"));
        assert_eq!(fm["flag"], true);
        assert_eq!(body, "# Body\n");
    }

    #[test]
    fn emit_roundtrips_nested_and_block_list_values() {
        let mut props = Map::new();
        props.insert("title".into(), json!("A: colon \"quoted\""));
        props.insert("tags".into(), json!(["one", "two: three"]));
        props.insert("nested".into(), json!({"a": 1, "b": ["x", "y"], "num": "42"}));
        props.insert("cwd".into(), json!("plain"));
        let out = emit("DOC-9", &props, &["title"]);
        let (valid, fm, body) = parse(&out);
        assert!(valid, "{out}");
        assert_eq!(body, "");
        assert_eq!(fm["title"], "A: colon \"quoted\"");
        assert_eq!(fm["tags"], json!(["one", "two: three"]));
        assert_eq!(fm["nested"], json!({"a": 1, "b": ["x", "y"], "num": "42"}));
        assert_eq!(fm["cwd"], "plain");
    }

    #[test]
    fn blocks_without_frontmatter_or_unclosed_are_invalid() {
        let (valid, fm, body) = parse("# just markdown\n");
        assert!(!valid);
        assert!(fm.is_empty());
        assert_eq!(body, "# just markdown\n");
        let (valid, _, _) = parse("---\nid: X\n");
        assert!(!valid);
    }
}
