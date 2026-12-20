//! Pure filter-tree evaluator: rules combined with AND/OR and nested groups.
use baseless_core::filters::{matches_filter, validate_filter};
use serde_json::{json, Value};
use std::collections::HashSet;

fn fields(keys: &[&str]) -> HashSet<String> {
    keys.iter().map(|k| k.to_string()).collect()
}

fn row() -> Value {
    json!({
        "title": "Alice",
        "age": 17,
        "active": true,
        "tags": ["backend", "v1"],
        "project": ["Alpha"],
        "empty": null,
        "blank": "   ",
        "zero": 0,
    })
}

fn m(filter: Value) -> bool {
    matches_filter(&row(), &filter, &fields(&["title", "age", "active", "tags", "project", "empty", "blank", "zero"]))
}

fn rule(field: &str, op: &str, value: Value) -> Value {
    json!({"field": field, "op": op, "value": value})
}

fn group(comb: &str, children: Vec<Value>) -> Value {
    json!({"combinator": comb, "children": children})
}

#[test]
fn equality_and_inequality_across_types() {
    assert!(m(rule("title", "=", json!("Alice"))));
    assert!(!m(rule("title", "=", json!("alice"))), "strings case-sensitive");
    assert!(m(rule("title", "!=", json!("Bob"))));
    assert!(m(rule("age", "=", json!(17))));
    assert!(m(rule("age", "=", json!("17"))), "numeric string coerced");
    assert!(m(rule("age", "=", json!("017"))), "'007' == 7");
    assert!(m(rule("age", "!=", json!(18))));
    assert!(m(rule("active", "=", json!(true))));
    assert!(m(rule("active", "=", json!("true"))), "boolean string coerced");
    assert!(m(rule("active", "!=", json!("false"))));
}

#[test]
fn sets_and_relations_match_any_element() {
    assert!(m(rule("tags", "=", json!("backend"))));
    assert!(!m(rule("tags", "=", json!("frontend"))));
    assert!(m(rule("tags", "!=", json!("frontend"))));
    assert!(!m(rule("tags", "!=", json!("backend"))), "neq requires no element equal");
    assert!(m(rule("project", "=", json!("Alpha"))));
    assert!(m(rule("project", "contains", json!("alp"))), "relation titles case-insensitive contains");
}

#[test]
fn string_ops_and_numeric_comparisons() {
    assert!(m(rule("title", "contains", json!("lic"))));
    assert!(!m(rule("title", "contains", json!("zzz"))));
    assert!(m(rule("title", "not_contains", json!("zzz"))));
    assert!(m(rule("title", "starts_with", json!("AL"))));
    assert!(m(rule("title", "ends_with", json!("ce"))));
    assert!(m(rule("age", ">", json!(10))));
    assert!(m(rule("age", ">=", json!(17))));
    assert!(m(rule("age", "<", json!(18))));
    assert!(m(rule("age", "<=", json!("17"))));
    assert!(!m(rule("age", "<", json!(17))));
    assert!(m(rule("title", ">", json!("A"))), "lexicographic when not numeric");
}

#[test]
fn null_and_empty_semantics() {
    assert!(m(rule("empty", "is_empty", json!(null))));
    assert!(m(rule("blank", "is_empty", json!(null))), "whitespace-only is empty");
    assert!(!m(rule("zero", "is_empty", json!(null))), "0 is not empty");
    assert!(!m(rule("age", "is_empty", json!(null))));
    assert!(m(rule("tags", "is_not_empty", json!(null))));
    assert!(m(rule("missing", "is_empty", json!(null))), "unknown field is inert, not empty-matching");
    // Negated ops never match NULL (SQL-like).
    assert!(!m(rule("empty", "!=", json!("x"))));
    assert!(!m(rule("empty", "not_contains", json!("x"))));
    assert!(!m(rule("empty", "not_in", json!(["a"]))));
    assert!(!m(rule("empty", ">", json!(1))));
    // Unknown field is inert (rule dropped → group empty → true), even for is_empty.
    assert!(m(rule("nope", "is_empty", json!(null))));
}

#[test]
fn in_and_not_in() {
    let f = fields(&["title", "age", "tags", "empty"]);
    let r = json!({"title": "Alice", "age": 17, "tags": ["a"], "empty": null});
    assert!(matches_filter(&r, &rule("age", "in", json!([16, 17, 18])), &f));
    assert!(!matches_filter(&r, &rule("age", "in", json!([])), &f));
    assert!(matches_filter(&r, &rule("age", "not_in", json!([1, 2])), &f));
    assert!(!matches_filter(&r, &rule("age", "not_in", json!([17])), &f));
    assert!(!matches_filter(&r, &rule("empty", "not_in", json!([1])), &f));
    assert!(matches_filter(&r, &rule("title", "in", json!(["Alice", "Bob"])), &f));
}

#[test]
fn nested_groups_and_or_precedence() {
    // (status = open OR status = review) AND age >= 18 — status missing → dropped.
    let f = fields(&["status", "age"]);
    let r = json!({"status": "review", "age": 20});
    let tree = group("and", vec![
        group("or", vec![rule("status", "=", json!("open")), rule("status", "=", json!("review"))]),
        rule("age", ">=", json!(18)),
    ]);
    assert!(matches_filter(&r, &tree, &f));
    let r2 = json!({"status": "open", "age": 12});
    assert!(!matches_filter(&r2, &tree, &f));
    // OR with one matching child is true.
    assert!(matches_filter(&r2, &group("or", vec![rule("age", "=", json!(12)), rule("age", "=", json!(99))]), &f));
    // Empty groups match everything.
    assert!(matches_filter(&r2, &group("and", vec![]), &f));
    assert!(matches_filter(&r2, &group("or", vec![]), &f));
    // Legacy flat rule (no combinator) is a one-child AND group.
    assert!(matches_filter(&r2, &rule("age", "=", json!(12)), &f));
    // Inert children are dropped before evaluating: OR(group: [missing-field, inert-op]) → empty → true.
    assert!(matches_filter(&r2, &group("or", vec![rule("nope", "=", json!(1)), rule("age", "wat", json!(1))]), &f));
}

#[test]
fn validate_filter_reports_structural_errors() {
    assert!(validate_filter(&group("and", vec![rule("age", ">", json!(1))])).is_ok());
    assert_eq!(validate_filter(&rule("age", "bogus", json!(1))).unwrap_err(), "unknown filter op 'bogus'");
    assert_eq!(validate_filter(&json!({"combinator": "xor", "children": []})).unwrap_err(), "unknown filter combinator 'xor'");
    assert_eq!(validate_filter(&rule("", "=", json!(1))).unwrap_err(), "filter rule requires field");
    assert!(validate_filter(&json!("nope")).is_err());
    // depth limit 16
    let mut deep = rule("title", "=", json!("x"));
    for _ in 0..17 {
        deep = group("and", vec![deep]);
    }
    assert_eq!(validate_filter(&deep).unwrap_err(), "filter group nesting too deep");
}
