//! Formula language (ADR-0019), inspired by database formulas.
//!
//! A formula is an expression evaluated per row. The context can read the
//! row's properties (`prop("Name")` or bare `Name`/`name`), follow relations
//! (a relation property is a list of row references whose properties can be
//! read with `.prop("X")` / `.X`), and call functions similar to database formulas:
//! text, number, date and list functions, `if`/`ifs`, `let`/`lets`, and the
//! list callbacks `map/filter/find/some/every/findIndex` with `current`.
//!
//! Values: number, text, boolean, date (ms since epoch), list, row
//! reference, or null. Results are rendered to JSON for storage/display.

use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::collections::HashMap;

const DAY_MS: f64 = 86_400_000.0;

#[derive(Clone, Debug, PartialEq)]
pub enum Val {
    Null,
    Bool(bool),
    Num(f64),
    Text(String),
    Date(f64), // unix ms
    List(Vec<Val>),
    Row(RowRef),
    /// Text with rich styles: `b i u c s` and colours (+ `_background`).
    Styled(String, Vec<String>),
}

#[derive(Clone, Debug, PartialEq)]
pub struct RowRef {
    pub id: String,
    pub table_id: String,
    pub title: String,
}

impl Val {
    fn truthy(&self) -> bool {
        match self {
            Val::Null => false,
            Val::Bool(b) => *b,
            Val::Num(n) => *n != 0.0 && !n.is_nan(),
            Val::Text(t) => !t.is_empty(),
            Val::Date(_) => true,
            Val::List(l) => !l.is_empty(),
            Val::Row(_) => true,
            Val::Styled(t, _) => !t.is_empty(),
        }
    }
    fn is_empty(&self) -> bool {
        match self {
            Val::Null => true,
            Val::Text(t) => t.trim().is_empty(),
            Val::Num(n) => *n == 0.0,
            Val::List(l) => l.is_empty(),
            Val::Styled(t, _) => t.trim().is_empty(),
            _ => false,
        }
    }
    pub fn as_text(&self) -> Option<String> {
        match self {
            Val::Text(t) => Some(t.clone()),
            Val::Styled(t, _) => Some(t.clone()),
            _ => None,
        }
    }
    /// Plain text of a styled value (style stripped), else None.
    pub fn styled_parts(&self) -> Option<(&str, &[String])> {
        match self {
            Val::Styled(t, styles) => Some((t.as_str(), styles.as_slice())),
            _ => None,
        }
    }
    /// Wrap/drop styles: `restyle(None)` keeps the text plain.
    pub fn restyle(self, styles: Option<Vec<String>>) -> Val {
        let text = match &self {
            Val::Styled(t, _) => t.clone(),
            other => other.to_text(),
        };
        match styles {
            Some(st) if !st.is_empty() => Val::Styled(text, st),
            _ => Val::Text(text),
        }
    }
    pub fn to_text(&self) -> String {
        match self {
            Val::Null => String::new(),
            Val::Bool(b) => b.to_string(),
            Val::Num(n) => fmt_num(*n),
            Val::Text(t) => t.clone(),
            Val::Date(ms) => iso_date(*ms),
            Val::List(items) => items.iter().map(|v| v.to_text()).collect::<Vec<_>>().join(", "),
            Val::Row(r) => r.title.clone(),
            Val::Styled(t, _) => t.clone(),
        }
    }
    fn to_num(&self) -> Option<f64> {
        match self {
            Val::Num(n) => Some(*n),
            Val::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
            Val::Text(t) => parse_number(t),
            Val::Date(ms) => Some(*ms),
            _ => None,
        }
    }
    fn to_list(&self) -> Vec<Val> {
        match self {
            Val::List(l) => l.clone(),
            Val::Null => Vec::new(),
            other => vec![other.clone()],
        }
    }
    /// Render to the stored/displayed JSON value.
    pub fn to_json(&self) -> Value {
        match self {
            Val::Null => Value::Null,
            Val::Bool(b) => json!(b),
            Val::Num(n) => {
                if n.fract() == 0.0 && n.is_finite() && n.abs() < 9e15 {
                    json!(*n as i64)
                } else {
                    json!(n)
                }
            }
            Val::Text(t) => json!(t),
            Val::Date(ms) => json!(iso_date(*ms)),
            Val::List(items) => Value::Array(items.iter().map(|v| v.to_json()).collect()),
            Val::Row(r) => json!({"$row": {"id": r.id, "table_id": r.table_id, "title": r.title}}),
            Val::Styled(t, styles) => json!({"$style": styles, "text": t}),
        }
    }
    pub fn type_name(&self) -> &'static str {
        match self {
            Val::Null => "empty",
            Val::Bool(_) => "boolean",
            Val::Num(_) => "number",
            Val::Text(_) | Val::Styled(_, _) => "text",
            Val::Date(_) => "date",
            Val::List(_) => "list",
            Val::Row(_) => "page",
        }
    }
}

/// Valid `style()` style names: b/i/u/c/s and colour names (+ `_background`).
fn is_valid_style(name: &str) -> bool {
    const TEXT: [&str; 5] = ["b", "i", "u", "c", "s"];
    const COLORS: [&str; 9] = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];
    if TEXT.contains(&name) {
        return true;
    }
    let base = name.strip_suffix("_background").unwrap_or(name);
    COLORS.contains(&base)
}

fn fmt_num(n: f64) -> String {
    if n.fract() == 0.0 && n.is_finite() && n.abs() < 9e15 {
        format!("{}", n as i64)
    } else {
        format!("{}", n)
    }
}

pub fn iso_date(ms: f64) -> String {
    // Civil date/time from unix ms (UTC).
    let secs = (ms / 1000.0).floor() as i64;
    let days = secs.div_euclid(86400);
    let sod = secs.rem_euclid(86400);
    let (y, m, d) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z", y, m, d, sod / 3600, (sod % 3600) / 60, sod % 60)
}

fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = if m > 2 { m - 3 } else { m + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

pub fn parse_date(text: &str) -> Option<f64> {
    let t = text.trim();
    if t.is_empty() {
        return None;
    }
    // YYYY-MM-DD[THH:MM[:SS][Z]] (trailing timezone offset ignored/UTC)
    let (date_part, time_part) = match t.find(['T', ' ']) {
        Some(i) => (&t[..i], &t[i + 1..]),
        None => (t, ""),
    };
    let dparts: Vec<&str> = date_part.split('-').filter(|s| !s.is_empty()).collect();
    if dparts.len() != 3 {
        // Epoch milliseconds as a string? no.
        return None;
    }
    let y: i64 = dparts[0].parse().ok()?;
    let mo: i64 = dparts[1].parse().ok()?;
    let d: i64 = dparts[2].parse().ok()?;
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) {
        return None;
    }
    let mut secs = days_from_civil(y, mo, d) * 86400;
    if !time_part.is_empty() {
        let tp = time_part.trim_end_matches('Z').trim_end_matches('z');
        // strip a +HH:MM / -HH:MM offset if any
        let tp = if let Some(idx) = tp.rfind(['+', '-']) {
            &tp[..idx]
        } else {
            tp
        };
        let tparts: Vec<&str> = tp.split(':').collect();
        let h: i64 = tparts.first().and_then(|s| s.parse().ok()).unwrap_or(0);
        let mi: i64 = tparts.get(1).and_then(|s| s.parse().ok()).unwrap_or(0);
        let s: f64 = tparts.get(2).and_then(|s| s.parse().ok()).unwrap_or(0.0);
        let seg = h * 3600 + mi * 60 + s as i64;
        secs += seg;
    }
    Some(secs as f64 * 1000.0)
}

fn parse_number(text: &str) -> Option<f64> {
    let t = text.trim();
    if t.is_empty() {
        return None;
    }
    t.parse::<f64>().ok().filter(|n| n.is_finite())
}

// ---- Lexer -----------------------------------------------------------------

mod parser;
mod eval;
mod builtins;
mod db_eval;

pub use parser::*;
pub use eval::*;
pub use builtins::*;
pub use db_eval::*;
