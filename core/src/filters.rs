//! Filter-tree evaluator for database views and `table` filters.
//!
//! A filter is a group `{combinator: "and"|"or", children: [rule|group]}`;
//! a rule is `{field: <column key>, op: <op>, value: <json>}`. Legacy flat
//! rules (no `children`) are accepted as a one-child AND group. The shapes
//! and operator semantics are documented in ADR-0017.
use serde_json::{json, Value};
use std::collections::HashSet;

pub const MAX_DEPTH: usize = 16;

fn known_op(op: &str) -> bool {
    matches!(
        op,
        "=" | "!=" | "contains" | "not_contains" | "starts_with" | "ends_with" | ">" | ">=" | "<" | "<=" | "is_empty" | "is_not_empty" | "in" | "not_in"
    )
}

/// Structural validation used by `upsert_view` (and `set_view` callers that
/// send a filter tree). Evaluator inputs that were never validated are
/// treated leniently (unknown ops/fields are inert, see `matches_filter`).
pub fn validate_filter(v: &Value) -> Result<(), String> {
    validate_node(v, 0)
}

fn validate_node(v: &Value, depth: usize) -> Result<(), String> {
    let Some(obj) = v.as_object() else {
        return Err("filter node must be an object".into());
    };
    if let Some(children) = obj.get("children") {
        if depth >= MAX_DEPTH {
            return Err("filter group nesting too deep".into());
        }
        let comb = obj.get("combinator").and_then(|c| c.as_str()).unwrap_or("and");
        if comb != "and" && comb != "or" {
            return Err(format!("unknown filter combinator '{comb}'"));
        }
        let Some(children) = children.as_array() else {
            return Err("filter group children must be an array".into());
        };
        for c in children {
            validate_node(c, depth + 1)?;
        }
        return Ok(());
    }
    let field = obj.get("field").and_then(|f| f.as_str()).unwrap_or("");
    if field.trim().is_empty() {
        return Err("filter rule requires field".into());
    }
    let op = obj.get("op").and_then(|o| o.as_str()).unwrap_or("");
    if !known_op(op) {
        return Err(format!("unknown filter op '{op}'"));
    }
    Ok(())
}

/// True when the filter matches every row (an empty AND/OR group after
/// dropping inert children).
pub fn is_empty_group(v: &Value) -> bool {
    let Some(obj) = v.as_object() else { return true };
    match obj.get("children").and_then(|c| c.as_array()) {
        Some(children) => children.is_empty(),
        None => false,
    }
}

/// Evaluate a filter tree against a row keyed by column key.
/// Unknown fields and unknown ops are inert (dropped before evaluating a
/// group; an empty group matches everything).
pub fn matches_filter(row: &Value, filter: &Value, known_fields: &HashSet<String>) -> bool {
    matches_node(row, filter, known_fields)
}

fn matches_node(row: &Value, node: &Value, known_fields: &HashSet<String>) -> bool {
    let Some(obj) = node.as_object() else { return true };
    if let Some(children) = obj.get("children").and_then(|c| c.as_array()) {
        let comb = obj.get("combinator").and_then(|c| c.as_str()).unwrap_or("and");
        let mut active: Vec<&Value> = Vec::new();
        for c in children {
            if is_inert(c, known_fields) {
                continue;
            }
            active.push(c);
        }
        if active.is_empty() {
            return true;
        }
        if comb == "or" {
            active.iter().any(|c| matches_node(row, c, known_fields))
        } else {
            active.iter().all(|c| matches_node(row, c, known_fields))
        }
    } else {
        match_rule(row, obj)
    }
}

/// An inert node is a rule whose field is unknown or whose op is not
/// supported (or not an object at all). Groups are never inert here.
fn is_inert(node: &Value, known_fields: &HashSet<String>) -> bool {
    let Some(obj) = node.as_object() else { return true };
    if obj.get("children").is_some() {
        return false;
    }
    let field = obj.get("field").and_then(|f| f.as_str()).unwrap_or("");
    let op = obj.get("op").and_then(|o| o.as_str()).unwrap_or("");
    field.trim().is_empty() || !known_fields.contains(field) || !known_op(op)
}

fn is_empty(v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::String(s) => s.trim().is_empty(),
        Value::Array(a) => a.is_empty(),
        _ => false,
    }
}

fn as_number(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => {
            let t = s.trim();
            if t.is_empty() {
                return None;
            }
            t.parse::<f64>().ok()
        }
        _ => None,
    }
}

fn as_bool(v: &Value) -> Option<bool> {
    match v {
        Value::Bool(b) => Some(*b),
        Value::String(s) => match s.trim().to_ascii_lowercase().as_str() {
            "true" => Some(true),
            "false" => Some(false),
            _ => None,
        },
        _ => None,
    }
}

/// Equality between one field value and a rule value. Relation/set members
/// arrive as strings (resolved titles); sets match when any element equals.
fn eq_value(cur: &Value, target: &Value) -> bool {
    match (cur, target) {
        (Value::Array(items), _) => items.iter().any(|x| eq_scalar(x, target)),
        _ => eq_scalar(cur, target),
    }
}

fn eq_scalar(cur: &Value, target: &Value) -> bool {
    if cur.is_null() || target.is_null() {
        return false;
    }
    match (cur, target) {
        (Value::Bool(_), _) | (_, Value::Bool(_)) => match (as_bool(cur), as_bool(target)) {
            (Some(a), Some(b)) => a == b,
            _ => cur == target,
        },
        (Value::Number(_), _) | (_, Value::Number(_)) => match (as_number(cur), as_number(target)) {
            (Some(a), Some(b)) => a == b,
            _ => false,
        },
        _ => match (as_number(cur), as_number(target)) {
            (Some(a), Some(b)) if is_numeric(cur) || is_numeric(target) => a == b,
            _ => cur == target,
        },
    }
}

fn is_numeric(v: &Value) -> bool {
    match v {
        Value::Number(_) => true,
        Value::String(s) => as_number(&Value::String(s.clone())).is_some(),
        _ => false,
    }
}

fn cmp_values(cur: &Value, target: &Value) -> Option<std::cmp::Ordering> {
    if cur.is_null() || target.is_null() {
        return None;
    }
    if let (Some(a), Some(b)) = (as_number(cur), as_number(target)) {
        // Numeric comparison only when both sides look numeric (for strings
        // that means the whole string parses as a number).
        if is_numeric(cur) && is_numeric(target) {
            return a.partial_cmp(&b);
        }
    }
    let a = string_of(cur);
    let b = string_of(target);
    Some(a.cmp(&b))
}

fn string_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn text_of(v: &Value) -> Option<String> {
    match v {
        Value::Null => None,
        Value::String(s) => Some(s.to_ascii_lowercase()),
        Value::Number(n) => Some(n.to_string().to_ascii_lowercase()),
        Value::Bool(b) => Some(b.to_string()),
        Value::Array(items) => items.iter().map(string_of).collect::<Vec<_>>().join("\u{1f}").to_ascii_lowercase().into(),
        other => Some(other.to_string().to_ascii_lowercase()),
    }
}

fn has_string(hay: &Value, needle: &str) -> bool {
    let n = needle.to_ascii_lowercase();
    match hay {
        Value::Null => false,
        Value::Array(items) => items.iter().any(|x| text_of(x).map(|t| t.contains(&n)).unwrap_or(false)),
        _ => text_of(hay).map(|t| t.contains(&n)).unwrap_or(false),
    }
}

fn cmp_any(cur: &Value, target: &Value, pred: fn(std::cmp::Ordering) -> bool) -> bool {
    match cur {
        Value::Array(items) => items.iter().any(|x| cmp_values(x, target).map(pred).unwrap_or(false)),
        _ => cmp_values(cur, target).map(pred).unwrap_or(false),
    }
}

/// Formula values can carry styled text or row references (`{$row: {id,
/// table_id, title}}`); filters and comparisons see their display text (and
/// lists of row refs match by target titles, like relation columns).
fn filter_value(v: &Value) -> Value {
    match v {
        Value::Object(o) if o.get("$style").is_some() => {
            Value::String(o.get("text").and_then(|t| t.as_str()).unwrap_or("").to_string())
        }
        Value::Object(o) if o.get("$row").is_some() => {
            let r = o.get("$row");
            Value::String(
                r.and_then(|x| x.get("title")).and_then(|t| t.as_str())
                    .or_else(|| r.and_then(|x| x.get("id")).and_then(|t| t.as_str()))
                    .unwrap_or("")
                    .to_string(),
            )
        }
        Value::Array(items) => Value::Array(items.iter().map(filter_value).collect()),
        other => other.clone(),
    }
}

fn match_rule(row: &Value, rule: &serde_json::Map<String, Value>) -> bool {
    let field = rule.get("field").and_then(|f| f.as_str()).unwrap_or("");
    let op = rule.get("op").and_then(|o| o.as_str()).unwrap_or("=");
    let target = rule.get("value").cloned().unwrap_or(Value::Null);
    let cur = filter_value(row.get(field).unwrap_or(&Value::Null));
    match op {
        "=" => eq_value(&cur, &target),
        "!=" => !is_empty(&cur) && !eq_value(&cur, &target),
        "contains" => has_string(&cur, target.as_str().map(|s| s.to_string()).unwrap_or_else(|| string_of(&target)).as_str()),
        "not_contains" => !is_empty(&cur) && !has_string(&cur, target.as_str().map(|s| s.to_string()).unwrap_or_else(|| string_of(&target)).as_str()),
        "starts_with" | "ends_with" => {
            if cur.is_null() {
                return false;
            }
            let needle = target.as_str().map(|s| s.to_ascii_lowercase()).unwrap_or_else(|| string_of(&target).to_ascii_lowercase());
            let test = |t: &str| if op == "starts_with" { t.starts_with(&needle) } else { t.ends_with(&needle) };
            match &cur {
                Value::Array(items) => items.iter().any(|x| text_of(x).map(|t| test(&t)).unwrap_or(false)),
                _ => text_of(&cur).map(|t| test(&t)).unwrap_or(false),
            }
        }
        ">" => cmp_any(&cur, &target, |o| o == std::cmp::Ordering::Greater),
        ">=" => cmp_any(&cur, &target, |o| o != std::cmp::Ordering::Less),
        "<" => cmp_any(&cur, &target, |o| o == std::cmp::Ordering::Less),
        "<=" => cmp_any(&cur, &target, |o| o != std::cmp::Ordering::Greater),
        "is_empty" => is_empty(&cur),
        "is_not_empty" => !is_empty(&cur),
        "in" => match target.as_array() {
            Some(arr) => arr.iter().any(|t| eq_value(&cur, t)),
            None => false,
        },
        "not_in" => {
            if is_empty(&cur) {
                return false;
            }
            match target.as_array() {
                Some(arr) => !arr.iter().any(|t| eq_value(&cur, t)),
                None => true,
            }
        }
        _ => true,
    }
}

// ---- group-by and multi-column sort (ADR-0017 §6) ---------------------------

const DATE_BUCKETS: [&str; 6] = ["hour", "day", "month", "year", "decade", "century"];

/// Validate a `group_by` config: `{field, date?, number?: {mode, interval?}}`.
pub fn validate_group_by(g: &Value) -> Result<(), String> {
    let Some(obj) = g.as_object() else {
        return Err("group_by must be an object".into());
    };
    let field = obj.get("field").and_then(|f| f.as_str()).unwrap_or("");
    if field.trim().is_empty() {
        return Err("group_by requires field".into());
    }
    if let Some(d) = obj.get("date").and_then(|v| v.as_str()) {
        if !DATE_BUCKETS.contains(&d) {
            return Err(format!("unknown group_by date bucket '{d}'"));
        }
    }
    if let Some(n) = obj.get("number").and_then(|v| v.as_object()) {
        let mode = n.get("mode").and_then(|v| v.as_str()).unwrap_or("distinct");
        if mode != "distinct" && mode != "range" {
            return Err(format!("unknown group_by number mode '{mode}'"));
        }
        if mode == "range" {
            let ok = n.get("interval").and_then(|v| v.as_f64()).map(|x| x > 0.0 && x.is_finite()).unwrap_or(false);
            if !ok {
                return Err("group_by.number.interval must be a positive number".into());
            }
        }
    }
    Ok(())
}

/// Sort rows by a multi-column sort array `[{field, direction}]` (fields are
/// column keys; nulls last; stable). Unknown fields are ignored.
pub fn sort_rows_multi(rows: &mut Vec<Value>, sort: &Value, _defs: &[(String, String)]) {
    let Some(list) = sort.as_array() else { return };
    rows.sort_by(|a, b| {
        for s in list {
            let Some(field) = s.get("field").and_then(|v| v.as_str()) else { continue };
            let av = a.get(field).cloned().unwrap_or(Value::Null);
            let bv = b.get(field).cloned().unwrap_or(Value::Null);
            let ord = compare_for_sort(&av, &bv);
            let ord = if s.get("direction").and_then(|v| v.as_str()) == Some("desc") { ord.reverse() } else { ord };
            if ord != std::cmp::Ordering::Equal {
                return ord;
            }
        }
        std::cmp::Ordering::Equal
    });
}

fn compare_for_sort(a: &Value, b: &Value) -> std::cmp::Ordering {
    let ae = is_empty(a);
    let be = is_empty(b);
    if ae && be {
        return std::cmp::Ordering::Equal;
    }
    if ae {
        return std::cmp::Ordering::Greater;
    }
    if be {
        return std::cmp::Ordering::Less;
    }
    if let (Some(x), Some(y)) = (as_number(a), as_number(b)) {
        if is_numeric(a) && is_numeric(b) {
            return x.partial_cmp(&y).unwrap_or(std::cmp::Ordering::Equal);
        }
    }
    string_of(a).to_ascii_lowercase().cmp(&string_of(b).to_ascii_lowercase())
}

/// Parse a date-ish scalar to (year, month, day, hour) in UTC. Accepts
/// `YYYY-MM-DD` and `YYYY-MM-DDTHH:MM...` (with optional `Z` / offset-less).
fn parse_date_parts(v: &Value) -> Option<(i64, u32, u32, u32)> {
    let s = v.as_str()?.trim();
    let b = s.as_bytes();
    if b.len() < 10 {
        return None;
    }
    let year: i64 = s.get(0..4)?.parse().ok()?;
    let month: u32 = s.get(5..7)?.parse().ok()?;
    let day: u32 = s.get(8..10)?.parse().ok()?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let hour: u32 = if b.len() >= 13 && (b[10] == b'T' || b[10] == b' ') {
        s.get(11..13).and_then(|h| h.parse().ok()).unwrap_or(0)
    } else {
        0
    };
    Some((year, month, day, hour.min(23)))
}

/// Group rows by a `group_by` config: `{field, date?, number?}`. Returns
/// `[{key, label, rows}]`: date/number buckets sorted ascending, text-like
/// values case-insensitively, "No value" last. `defs` is unused by the
/// grouping itself (kept for symmetry with sort_rows_multi).
pub fn group_rows(rows: &[Value], group_by: &Value, _defs: &[(String, String)]) -> Vec<Value> {
    let Some(obj) = group_by.as_object() else { return Vec::new() };
    let Some(field) = obj.get("field").and_then(|v| v.as_str()) else { return Vec::new() };
    // Rows may be keyed by column key (core rows) or by column label (table's
    // projected rows): projected rows carry metadata under keys such as `id`,
    // so prefer the column's label when the row has it and fall back to the
    // key for key-named rows.
    let field_key = field;
    let field_label: Option<&str> = _defs
        .iter()
        .find(|(k, _)| k == field_key)
        .map(|(_, l)| l.as_str())
        .filter(|l| !l.is_empty());
    let date_bucket = obj.get("date").and_then(|v| v.as_str()).unwrap_or("day");
    let number = obj.get("number").and_then(|v| v.as_object());
    let number_range: Option<f64> = number
        .filter(|n| n.get("mode").and_then(|m| m.as_str()) == Some("range"))
        .and_then(|n| n.get("interval").and_then(|i| i.as_f64()))
        .filter(|i| *i > 0.0);

    // (sort_key, label, is_unknown) per row
    let mut entries: Vec<(Value, String, bool, &Value)> = Vec::new();
    for row in rows {
        let raw = match field_label.and_then(|l| row.get(l)) {
            Some(v) => v.clone(),
            None => row.get(field_key).cloned().unwrap_or(Value::Null),
        };
        // Set/relation columns project to an array of values (titles for
        // relations): the row goes into each distinct member's group.
        if let Value::Array(items) = &raw {
            let members: Vec<Value> = items.iter().filter(|m| !is_empty(m)).cloned().collect();
            if members.is_empty() {
                entries.push((Value::Null, "No value".into(), true, row));
                continue;
            }
            let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
            for m in members {
                let label = string_of(&m);
                let lower = label.to_ascii_lowercase();
                if !seen.insert(lower.clone()) {
                    continue;
                }
                entries.push((json!(lower), label, false, row));
            }
            continue;
        }
        if is_empty(&raw) {
            entries.push((Value::Null, "No value".into(), true, row));
            continue;
        }
        // Date bucketing applies when the value parses as a date and either
        // the config says `date` or the value is a date-shaped string.
        // Only an explicit string `date` bucket enables date bucket mode — a
        // normalized config carries `"date": null` / `"number": null`.
        let date_mode = obj.get("date").and_then(|v| v.as_str());
        if date_mode.is_some() || raw.as_str().map(is_date_shaped).unwrap_or(false) {
            if let Some((y, m, d, h)) = parse_date_parts(&raw) {
                let (key, label) = match date_bucket {
                    "hour" => (json!(format!("{y:04}-{m:02}-{d:02} {h:02}:00")), format!("{y:04}-{m:02}-{d:02} {h:02}:00")),
                    "month" => (json!(format!("{y:04}-{m:02}")), format!("{y:04}-{m:02}")),
                    "year" => (json!(format!("{y:04}")), format!("{y:04}")),
                    "decade" => {
                        let dec = (y / 10) * 10;
                        (json!(format!("{dec}s")), format!("{dec}s"))
                    }
                    "century" => {
                        let c = (y / 100) * 100;
                        (json!(format!("{}s", c)), format!("{}s", c))
                    }
                    _ => (json!(format!("{y:04}-{m:02}-{d:02}")), format!("{y:04}-{m:02}-{d:02}")),
                };
                entries.push((key, label, false, row));
                continue;
            }
            if date_mode.is_some() {
                entries.push((Value::Null, "No value".into(), true, row));
                continue;
            }
        }
        // Number bucket (range interval) when configured.
        if let Some(interval) = number_range {
            if let Some(n) = as_number(&raw) {
                let a = (n / interval).floor() * interval;
                let b = a + interval;
                let fmt = |x: f64| if (x - x.round()).abs() < 1e-9 { format!("{}", x.round() as i64) } else { format!("{x}") };
                entries.push((json!(a), format!("{}–{}", fmt(a), fmt(b)), false, row));
                continue;
            }
            entries.push((Value::Null, "No value".into(), true, row));
            continue;
        }
        // Distinct value grouping: numbers by numeric key, text case-insensitive.
        if let Some(n) = as_number(&raw) {
            let label = if is_numeric(&raw) { number_label(n) } else { string_of(&raw) };
            entries.push((json!(n), label, false, row));
        } else {
            entries.push((json!(string_of(&raw).to_ascii_lowercase()), string_of(&raw), false, row));
        }
    }

    // Group by sort key; keep first label seen for the group.
    let mut order: Vec<Value> = Vec::new();
    let mut map: std::collections::HashMap<String, (Value, String, bool, Vec<Value>)> = std::collections::HashMap::new();
    for (key, label, unknown, row) in entries {
        let map_key = match &key {
            Value::Null => "\u{0}null".to_string(),
            other => format!("{}:{other}", if unknown { "u" } else { "v" }),
        };
        if !map.contains_key(&map_key) {
            order.push(key.clone());
            map.insert(map_key.clone(), (key.clone(), label, unknown, Vec::new()));
        }
        if let Some(e) = map.get_mut(&map_key) {
            e.3.push(row.clone());
        }
    }
    let mut group_keys: Vec<(Value, String, bool, Vec<Value>)> = map.into_values().collect();
    group_keys.sort_by(|a, b| {
        a.2.cmp(&b.2).then_with(|| {
            match (&a.0, &b.0) {
                (Value::Null, Value::Null) => std::cmp::Ordering::Equal,
                (Value::Null, _) => std::cmp::Ordering::Greater,
                (_, Value::Null) => std::cmp::Ordering::Less,
                (Value::Number(x), Value::Number(y)) => x.as_f64().partial_cmp(&y.as_f64()).unwrap_or(std::cmp::Ordering::Equal),
                (Value::String(x), Value::String(y)) => x.cmp(y),
                (x, y) => string_of(x).cmp(&string_of(y)),
            }
        })
    });
    let _ = order;
    group_keys
        .into_iter()
        .map(|(key, label, _unknown, rows)| {
            let key = if key.is_null() { Value::Null } else { key };
            json!({"key": key, "label": label, "rows": rows})
        })
        .collect()
}

fn number_label(n: f64) -> String {
    if (n - n.round()).abs() < 1e-9 {
        format!("{}", n.round() as i64)
    } else {
        format!("{n}")
    }
}

fn is_date_shaped(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() >= 10
        && b[..4].iter().all(|c| c.is_ascii_digit())
        && b[4] == b'-'
        && b[5..7].iter().all(|c| c.is_ascii_digit())
        && b[7] == b'-'
        && b[8..10].iter().all(|c| c.is_ascii_digit())
}

// ---- group display: hidden groups, hide ungrouped, custom order (§7) -------

/// String form of a group's key: `""` for the no-value group, the label for
/// date/number buckets (`key` is the label there), the key otherwise.
pub fn group_key_string(group: &Value) -> String {
    match group.get("key") {
        Some(Value::Null) | None => String::new(),
        Some(Value::Number(n)) => match n.as_f64() {
            Some(f) if (f - f.round()).abs() < 1e-9 => format!("{}", f.round() as i64),
            Some(f) => format!("{f}"),
            None => n.to_string(),
        },
        Some(Value::String(s)) => s.clone(),
        Some(other) => other.to_string(),
    }
}

fn string_list(v: &Value) -> Vec<String> {
    v.as_array()
        .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default()
}

/// Apply a view's group display settings to its groups: `hidden_groups`,
/// `hide_ungrouped` (hides the "No value" group) and `group_order` (listed
/// keys first, then the default order). Marks each group `hidden: true|false`.
pub fn apply_group_display(groups: Vec<Value>, view: &Value) -> Vec<Value> {
    let hidden = string_list(view.get("hidden_groups").unwrap_or(&Value::Null));
    let hide_ungrouped = view.get("hide_ungrouped").and_then(|v| v.as_bool()).unwrap_or(false);
    let order = string_list(view.get("group_order").unwrap_or(&Value::Null));

    let mut marked: Vec<Value> = groups
        .into_iter()
        .map(|mut g| {
            let ks = group_key_string(&g);
            let is_no_value = g.get("key").map(|k| k.is_null()).unwrap_or(false);
            let is_hidden = hidden.iter().any(|h| h == &ks) || (hide_ungrouped && is_no_value);
            g["hidden"] = Value::Bool(is_hidden);
            g
        })
        .collect();

    // Order: listed keys in their listed order, then the rest in default order.
    let mut ranked: Vec<(usize, Value)> = marked
        .drain(..)
        .map(|g| {
            let ks = group_key_string(&g);
            let rank = order.iter().position(|o| o == &ks).unwrap_or(usize::MAX);
            (rank, g)
        })
        .collect();
    ranked.sort_by_key(|(r, _)| *r);
    ranked.into_iter().map(|(_, g)| g).collect()
}
