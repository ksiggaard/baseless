//! Formula language (ADR-0019), inspired by Notion formulas.
//!
//! A formula is an expression evaluated per row. The context can read the
//! row's properties (`prop("Name")` or bare `Name`/`name`), follow relations
//! (a relation property is a list of row references whose properties can be
//! read with `.prop("X")` / `.X`), and call functions similar to Notion's:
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
    /// Text with Notion-like styles: `b i u c s` and colours (+ `_background`).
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

#[derive(Clone, Debug, PartialEq)]
enum Tok {
    Num(f64),
    Str(String),
    Ident(String),
    Op(String),
    LParen,
    RParen,
    Comma,
    Dot,
    LBracket,
    RBracket,
    Question,
    Colon,
    Eof,
}

fn lex(src: &str) -> Result<Vec<Tok>, String> {
    let chars: Vec<char> = src.chars().collect();
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c.is_ascii_digit() || (c == '.' && i + 1 < chars.len() && chars[i + 1].is_ascii_digit()) {
            let start = i;
            while i < chars.len() && (chars[i].is_ascii_digit() || chars[i] == '.') {
                i += 1;
            }
            if i < chars.len() && (chars[i] == 'e' || chars[i] == 'E') {
                let mut j = i + 1;
                if j < chars.len() && (chars[j] == '+' || chars[j] == '-') {
                    j += 1;
                }
                if j < chars.len() && chars[j].is_ascii_digit() {
                    i = j + 1;
                    while i < chars.len() && chars[i].is_ascii_digit() {
                        i += 1;
                    }
                }
            }
            let s: String = chars[start..i].iter().collect();
            let n: f64 = s.parse().map_err(|_| format!("invalid number '{s}'"))?;
            out.push(Tok::Num(n));
            continue;
        }
        if c == '"' || c == '\'' {
            let quote = c;
            i += 1;
            let mut s = String::new();
            let mut closed = false;
            while i < chars.len() {
                let ch = chars[i];
                if ch == '\\' && i + 1 < chars.len() {
                    let n = chars[i + 1];
                    s.push(match n {
                        'n' => '\n',
                        't' => '\t',
                        'r' => '\r',
                        other => other,
                    });
                    i += 2;
                    continue;
                }
                if ch == quote {
                    closed = true;
                    i += 1;
                    break;
                }
                s.push(ch);
                i += 1;
            }
            if !closed {
                return Err("unterminated string".into());
            }
            out.push(Tok::Str(s));
            continue;
        }
        if c.is_alphabetic() || c == '_' {
            let start = i;
            while i < chars.len() && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let s: String = chars[start..i].iter().collect();
            out.push(Tok::Ident(s));
            continue;
        }
        // operators
        let two: String = chars[i..(i + 2).min(chars.len())].iter().collect();
        if matches!(two.as_str(), "==" | "!=" | ">=" | "<=" | "&&" | "||") {
            out.push(Tok::Op(two));
            i += 2;
            continue;
        }
        match c {
            '+' | '-' | '*' | '/' | '%' | '^' | '>' | '<' | '!' => {
                out.push(Tok::Op(c.to_string()));
                i += 1;
            }
            '(' => {
                out.push(Tok::LParen);
                i += 1;
            }
            ')' => {
                out.push(Tok::RParen);
                i += 1;
            }
            '[' => {
                out.push(Tok::LBracket);
                i += 1;
            }
            ']' => {
                out.push(Tok::RBracket);
                i += 1;
            }
            ',' => {
                out.push(Tok::Comma);
                i += 1;
            }
            '.' => {
                out.push(Tok::Dot);
                i += 1;
            }
            '?' => {
                out.push(Tok::Question);
                i += 1;
            }
            ':' => {
                out.push(Tok::Colon);
                i += 1;
            }
            other => return Err(format!("unexpected character '{other}'")),
        }
    }
    out.push(Tok::Eof);
    Ok(out)
}

// ---- Parser (Pratt) ----------------------------------------------------------

#[derive(Clone, Debug)]
pub enum Expr {
    Num(f64),
    Str(String),
    Bool(bool),
    Ident(String),
    Call { name: String, args: Vec<Expr> },
    Method { target: Box<Expr>, name: String, args: Vec<Expr> },
    Member { target: Box<Expr>, name: String },
    Unary { op: String, expr: Box<Expr> },
    Binary { op: String, l: Box<Expr>, r: Box<Expr> },
    Ternary { cond: Box<Expr>, a: Box<Expr>, b: Box<Expr> },
    List(Vec<Expr>),
}

struct Parser {
    toks: Vec<Tok>,
    pos: usize,
}

impl Parser {
    fn peek(&self) -> &Tok {
        &self.toks[self.pos]
    }
    fn next(&mut self) -> Tok {
        let t = self.toks[self.pos].clone();
        if self.pos < self.toks.len() - 1 {
            self.pos += 1;
        }
        t
    }
    fn parse_expr(&mut self) -> Result<Expr, String> {
        self.parse_ternary()
    }
    fn parse_ternary(&mut self) -> Result<Expr, String> {
        let cond = self.parse_or()?;
        if *self.peek() == Tok::Question {
            self.next();
            let a = self.parse_expr()?;
            if *self.peek() != Tok::Colon {
                return Err("expected ':' in ternary expression".into());
            }
            self.next();
            let b = self.parse_expr()?;
            return Ok(Expr::Ternary { cond: Box::new(cond), a: Box::new(a), b: Box::new(b) });
        }
        Ok(cond)
    }
    fn parse_or(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_and()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == "||" => {
                    self.next();
                    let r = self.parse_and()?;
                    l = Expr::Binary { op: "or".into(), l: Box::new(l), r: Box::new(r) };
                }
                Tok::Ident(id) if id == "or" => {
                    // keyword `or` only when not a column name `or`
                    if self.toks.get(self.pos + 1).map(|t| matches!(t, Tok::LParen | Tok::Dot)).unwrap_or(false) {
                        break;
                    }
                    self.next();
                    let r = self.parse_and()?;
                    l = Expr::Binary { op: "or".into(), l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_and(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_equality()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == "&&" => {
                    self.next();
                    let r = self.parse_equality()?;
                    l = Expr::Binary { op: "and".into(), l: Box::new(l), r: Box::new(r) };
                }
                Tok::Ident(id) if id == "and" => {
                    if self.toks.get(self.pos + 1).map(|t| matches!(t, Tok::LParen | Tok::Dot)).unwrap_or(false) {
                        break;
                    }
                    self.next();
                    let r = self.parse_equality()?;
                    l = Expr::Binary { op: "and".into(), l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_equality(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_comparison()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == "==" || op == "!=" => {
                    self.next();
                    let r = self.parse_comparison()?;
                    l = Expr::Binary { op, l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_comparison(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_additive()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == ">" || op == ">=" || op == "<" || op == "<=" => {
                    self.next();
                    let r = self.parse_additive()?;
                    l = Expr::Binary { op, l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_additive(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_multiplicative()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == "+" || op == "-" => {
                    self.next();
                    let r = self.parse_multiplicative()?;
                    l = Expr::Binary { op, l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_multiplicative(&mut self) -> Result<Expr, String> {
        let mut l = self.parse_unary()?;
        loop {
            match self.peek().clone() {
                Tok::Op(op) if op == "*" || op == "/" || op == "%" => {
                    self.next();
                    let r = self.parse_unary()?;
                    l = Expr::Binary { op, l: Box::new(l), r: Box::new(r) };
                }
                _ => break,
            }
        }
        Ok(l)
    }
    fn parse_unary(&mut self) -> Result<Expr, String> {
        match self.peek().clone() {
            Tok::Op(op) if op == "-" || op == "+" || op == "!" => {
                self.next();
                let e = self.parse_unary()?;
                Ok(Expr::Unary { op, expr: Box::new(e) })
            }
            Tok::Ident(id) if id == "not" => {
                if self.toks.get(self.pos + 1).map(|t| matches!(t, Tok::LParen | Tok::Dot)).unwrap_or(false) {
                    return self.parse_power();
                }
                self.next();
                let e = self.parse_unary()?;
                Ok(Expr::Unary { op: "not".into(), expr: Box::new(e) })
            }
            _ => self.parse_power(),
        }
    }
    fn parse_power(&mut self) -> Result<Expr, String> {
        let base = self.parse_postfix()?;
        if let Tok::Op(op) = self.peek().clone() {
            if op == "^" {
                self.next();
                let exp = self.parse_unary()?;
                return Ok(Expr::Binary { op: "^".into(), l: Box::new(base), r: Box::new(exp) });
            }
        }
        Ok(base)
    }
    fn parse_postfix(&mut self) -> Result<Expr, String> {
        let mut e = self.parse_primary()?;
        loop {
            match self.peek().clone() {
                Tok::Dot => {
                    self.next();
                    let name = match self.next() {
                        Tok::Ident(n) => n,
                        other => return Err(format!("expected property or method name after '.', got {other:?}")),
                    };
                    if *self.peek() == Tok::LParen {
                        let args = self.parse_args()?;
                        e = Expr::Method { target: Box::new(e), name, args };
                    } else {
                        e = Expr::Member { target: Box::new(e), name };
                    }
                }
                _ => break,
            }
        }
        Ok(e)
    }
    fn parse_args(&mut self) -> Result<Vec<Expr>, String> {
        // assumes peek is LParen
        self.next();
        let mut args = Vec::new();
        if *self.peek() == Tok::RParen {
            self.next();
            return Ok(args);
        }
        loop {
            if matches!(self.peek(), Tok::Ident(id) if id == "current" || id == "index" || id == "let" || id == "lets")
                && false
            {
                // placeholder; handled in eval
            }
            args.push(self.parse_expr()?);
            match self.peek() {
                Tok::Comma => {
                    self.next();
                }
                Tok::RParen => {
                    self.next();
                    break;
                }
                other => return Err(format!("expected ',' or ')' in argument list, got {other:?}")),
            }
        }
        Ok(args)
    }
    fn parse_primary(&mut self) -> Result<Expr, String> {
        match self.next() {
            Tok::Num(n) => Ok(Expr::Num(n)),
            Tok::Str(s) => Ok(Expr::Str(s)),
            Tok::LParen => {
                let e = self.parse_expr()?;
                if *self.peek() != Tok::RParen {
                    return Err("expected ')'".into());
                }
                self.next();
                Ok(e)
            }
            Tok::LBracket => {
                let mut items = Vec::new();
                if *self.peek() == Tok::RBracket {
                    self.next();
                    return Ok(Expr::List(items));
                }
                loop {
                    items.push(self.parse_expr()?);
                    match self.peek() {
                        Tok::Comma => {
                            self.next();
                        }
                        Tok::RBracket => {
                            self.next();
                            break;
                        }
                        other => return Err(format!("expected ',' or ']' in list, got {other:?}")),
                    }
                }
                Ok(Expr::List(items))
            }
            Tok::Ident(id) => match id.as_str() {
                "true" => Ok(Expr::Bool(true)),
                "false" => Ok(Expr::Bool(false)),
                _ => {
                    if *self.peek() == Tok::LParen {
                        let args = self.parse_args()?;
                        Ok(Expr::Call { name: id, args })
                    } else {
                        Ok(Expr::Ident(id))
                    }
                }
            },
            other => Err(format!("unexpected token {other:?}")),
        }
    }
}

pub fn parse(src: &str) -> Result<Expr, String> {
    let toks = lex(src)?;
    let mut p = Parser { toks, pos: 0 };
    if *p.peek() == Tok::Eof {
        return Err("formula is empty".into());
    }
    let e = p.parse_expr()?;
    if *p.peek() != Tok::Eof {
        return Err(format!("unexpected token {:?}", p.peek()));
    }
    Ok(e)
}

/// Syntax check for validation: returns a human-readable error (with a hint).
pub fn check_syntax(src: &str) -> Result<(), String> {
    parse(src).map(|_| ())
}

// ---- Evaluation context ------------------------------------------------------

/// Property lookup used by the evaluator. Implemented for a DB-backed row
/// context (`DbCtx`) and for tests (mapping-based `MapCtx`).
pub trait Ctx {
    fn prop(&self, row: &Option<RowRef>, name: &str) -> Option<Val>;
    fn now_ms(&self) -> f64;
}

pub struct DbCtx<'a> {
    pub conn: &'a Connection,
    pub now: f64,
    pub cache: std::cell::RefCell<HashMap<String, Option<Val>>>,
}

struct EvalEnv<'a> {
    ctx: &'a dyn Ctx,
    current_row: Option<RowRef>,
    vars: HashMap<String, Val>,
}

impl<'a> EvalEnv<'a> {
    fn new(ctx: &'a dyn Ctx, row: Option<RowRef>) -> Self {
        EvalEnv { ctx, current_row: row, vars: HashMap::new() }
    }
    fn lookup_prop(&self, row: &Option<RowRef>, name: &str) -> Result<Val, String> {
        // direct var (let-bound) first
        if let Some(v) = self.vars.get(name) {
            return Ok(v.clone());
        }
        if let Some(v) = self.ctx.prop(row, name) {
            return Ok(v);
        }
        // try case-insensitive / label->key matching in the ctx impl (prop handles it);
        // if the name is the current row itself
        if name == "current" {
            return match row {
                Some(r) => Ok(Val::Row(r.clone())),
                None => Ok(Val::Null),
            };
        }
        Err(format!("Unknown name '{name}'"))
    }
}

/// Evaluate a parsed expression for a row.
pub fn eval(expr: &Expr, ctx: &dyn Ctx, row: Option<RowRef>) -> Result<Val, String> {
    let mut env = EvalEnv::new(ctx, row);
    eval_expr(expr, &mut env)
}

fn eval_expr(e: &Expr, env: &mut EvalEnv) -> Result<Val, String> {
    match e {
        Expr::Num(n) => Ok(Val::Num(*n)),
        Expr::Str(s) => Ok(Val::Text(s.clone())),
        Expr::Bool(b) => Ok(Val::Bool(*b)),
        Expr::Ident(name) => env.lookup_prop(&env.current_row.clone(), name),
        Expr::Unary { op, expr } => {
            let v = eval_expr(expr, env)?;
            match op.as_str() {
                "-" => Ok(Val::Num(-v.to_num().ok_or("cannot negate a non-number")?)),
                "+" => Ok(Val::Num(v.to_num().ok_or("unary + needs a number")?)),
                "!" | "not" => Ok(Val::Bool(!v.truthy())),
                other => Err(format!("unknown unary operator '{other}'")),
            }
        }
        Expr::Binary { op, l, r } => {
            // short-circuit for and/or
            if op == "and" {
                let lv = eval_expr(l, env)?;
                if !lv.truthy() {
                    return Ok(Val::Bool(false));
                }
                let rv = eval_expr(r, env)?;
                return Ok(Val::Bool(rv.truthy()));
            }
            if op == "or" {
                let lv = eval_expr(l, env)?;
                if lv.truthy() {
                    return Ok(Val::Bool(true));
                }
                let rv = eval_expr(r, env)?;
                return Ok(Val::Bool(rv.truthy()));
            }
            let lv = eval_expr(l, env)?;
            let rv = eval_expr(r, env)?;
            eval_binary(op, lv, rv)
        }
        Expr::Ternary { cond, a, b } => {
            let c = eval_expr(cond, env)?;
            if c.truthy() {
                eval_expr(a, env)
            } else {
                eval_expr(b, env)
            }
        }
        Expr::List(items) => {
            let mut out = Vec::new();
            for it in items {
                out.push(eval_expr(it, env)?);
            }
            Ok(Val::List(out))
        }
        Expr::Member { target, name } => {
            let v = eval_expr(target, env)?;
            member_access(env, &v, name)
        }
        Expr::Method { target, name, args } => {
            let recv = eval_expr(target, env)?;
            call_function(env, name, vec![recv], args, None)
        }
        Expr::Call { name, args } => call_function(env, name, Vec::new(), args, None),
    }
}

fn member_access(env: &mut EvalEnv, target: &Val, name: &str) -> Result<Val, String> {
    match target {
        Val::Row(r) => {
            if name == "title" {
                return Ok(Val::Text(r.title.clone()));
            }
            env.ctx.prop(&Some(r.clone()), name).ok_or_else(|| format!("Unknown property '{name}'"))
        }
        Val::List(items) => {
            // member access maps over a list of rows (Notion allows list.field)
            let mut out = Vec::new();
            for it in items {
                out.push(member_access(env, it, name)?);
            }
            Ok(Val::List(out))
        }
        other => Err(format!("cannot read '.{name}' on a {}", other.type_name())),
    }
}

fn eval_binary(op: &str, l: Val, r: Val) -> Result<Val, String> {
    match op {
        "==" => Ok(Val::Bool(val_eq(&l, &r))),
        "!=" => Ok(Val::Bool(!val_eq(&l, &r))),
        "+" => {
            // Text concatenation: styled text keeps its styles (union) when
            // joined with text; two plain texts give plain text.
            let is_textish = |v: &Val| matches!(v, Val::Text(_) | Val::Styled(_, _));
            if is_textish(&l) || is_textish(&r) {
                if matches!(l, Val::Styled(_, _)) || matches!(r, Val::Styled(_, _)) {
                    let mut styles: Vec<String> = Vec::new();
                    for v in [&l, &r] {
                        if let Some((_, st)) = v.styled_parts() {
                            for s in st { if !styles.contains(s) { styles.push(s.clone()); } }
                        }
                    }
                    return Ok(Val::Styled(format!("{}{}", l.to_text(), r.to_text()), styles));
                }
                return Ok(Val::Text(format!("{}{}", l.to_text(), r.to_text())));
            }
            if let (Val::Date(a), Some(n)) = (&l, r.to_num()) {
                return Ok(Val::Date(a + n * DAY_MS));
            }
            Ok(Val::Num(l.to_num().ok_or("'+' needs numbers or text")? + r.to_num().ok_or("'+' needs numbers or text")?))
        }
        "-" => {
            if let (Val::Date(a), Val::Date(b)) = (&l, &r) {
                return Ok(Val::Num((a - b) / DAY_MS));
            }
            if let (Val::Date(a), Some(n)) = (&l, r.to_num()) {
                return Ok(Val::Date(a - n * DAY_MS));
            }
            Ok(Val::Num(l.to_num().ok_or("'-' needs numbers")? - r.to_num().ok_or("'-' needs numbers")?))
        }
        "*" => Ok(Val::Num(l.to_num().ok_or("'*' needs numbers")? * r.to_num().ok_or("'*' needs numbers")?)),
        "/" => {
            let d = r.to_num().ok_or("'/' needs numbers")?;
            if d == 0.0 {
                return Err("division by zero".into());
            }
            Ok(Val::Num(l.to_num().ok_or("'/' needs numbers")? / d))
        }
        "%" => {
            let d = r.to_num().ok_or("'%' needs numbers")?;
            if d == 0.0 {
                return Err("modulo by zero".into());
            }
            Ok(Val::Num(l.to_num().ok_or("'%' needs numbers")? % d))
        }
        "^" => Ok(Val::Num(l.to_num().ok_or("'^' needs numbers")?.powf(r.to_num().ok_or("'^' needs numbers")?))),
        ">" | ">=" | "<" | "<=" => Ok(Val::Bool(compare(op, &l, &r))),
        other => Err(format!("unknown operator '{other}'")),
    }
}

fn val_eq(a: &Val, b: &Val) -> bool {
    if a.is_empty() && b.is_empty() {
        return true;
    }
    if let Val::Styled(_, _) = a {
        return val_eq(&Val::Text(a.to_text()), b);
    }
    if let Val::Styled(_, _) = b {
        return val_eq(a, &Val::Text(b.to_text()));
    }
    match (a, b) {
        (Val::List(items), other) | (other, Val::List(items)) => {
            if matches!(other, Val::List(_)) {
                let bi = b.to_list();
                let ai = a.to_list();
                ai.len() == bi.len() && ai.iter().zip(bi.iter()).all(|(x, y)| val_eq(x, y))
            } else {
                items.iter().any(|x| val_eq(x, other))
            }
        }
        (Val::Row(x), _) => {
            // compare by title (formulas see resolved titles)
            let xs = Val::Text(x.title.clone());
            val_eq(&xs, b)
        }
        (_, Val::Row(y)) => {
            let ys = Val::Text(y.title.clone());
            val_eq(a, &ys)
        }
        (Val::Num(_), _) | (_, Val::Num(_)) => match (a.to_num(), b.to_num()) {
            (Some(x), Some(y)) => (x - y).abs() < 1e-12,
            _ => false,
        },
        (Val::Date(x), _) | (_, Val::Date(x)) => {
            let d = if matches!(a, Val::Date(_)) {
                b.to_num()
            } else {
                a.to_num()
            };
            match d {
                Some(y) => (x - y).abs() < 1e-6,
                None => a.to_text() == b.to_text(),
            }
        }
        (Val::Bool(x), _) | (_, Val::Bool(x)) => {
            let other = if matches!(a, Val::Bool(_)) { b } else { a };
            match other {
                Val::Bool(y) => x == y,
                Val::Text(t) => (x.to_string()) == t.to_ascii_lowercase(),
                Val::Num(n) => (*x && *n != 0.0) || (!*x && *n == 0.0),
                _ => false,
            }
        }
        _ => a.to_text() == b.to_text(),
    }
}

fn compare(op: &str, a: &Val, b: &Val) -> bool {
    let ord = if let (Some(x), Some(y)) = (a.to_num(), b.to_num()) {
        if matches!(a, Val::Date(_)) || matches!(b, Val::Date(_)) {
            x.partial_cmp(&y)
        } else if matches!(a, Val::Text(_)) && matches!(b, Val::Text(_)) {
            // text comparison is lexicographic unless both numeric strings
            if parse_number(&a.to_text()).is_some() && parse_number(&b.to_text()).is_some() {
                x.partial_cmp(&y)
            } else {
                a.to_text().partial_cmp(&b.to_text())
            }
        } else {
            x.partial_cmp(&y)
        }
    } else {
        a.to_text().partial_cmp(&b.to_text())
    };
    match ord {
        Some(o) => match op {
            ">" => o.is_gt(),
            ">=" => o.is_ge(),
            "<" => o.is_lt(),
            "<=" => o.is_le(),
            _ => false,
        },
        None => false,
    }
}

fn arg_str(v: &Val) -> Result<String, String> {
    match v {
        Val::Text(t) => Ok(t.clone()),
        other => Ok(other.to_text()),
    }
}

/// Evaluate a call: `recv` = the method receiver (if any), `args` = raw AST
/// args (unevaluated, because callbacks/let need lambdas). When `recv` is
/// given it is treated as the first argument and args are the method args.
fn call_function(env: &mut EvalEnv, name: &str, recv: Vec<Val>, args: &[Expr], _recv_ref: Option<&Val>) -> Result<Val, String> {
    let lname = name.to_ascii_lowercase();
    let mut vals: Vec<Val> = recv;
    match lname.as_str() {
        // ---- special forms (lazy / bindings) ----
        "if" => {
            if args.len() != 3 {
                return Err(format!("if() expects 3 arguments, got {}", args.len()));
            }
            let c = eval_expr(&args[0], env)?;
            return if c.truthy() { eval_expr(&args[1], env) } else { eval_expr(&args[2], env) };
        }
        "ifs" => {
            if args.is_empty() || args.len() % 2 == 0 {
                return Err("ifs() expects condition/value pairs and an optional default".into());
            }
            let mut i = 0;
            while i + 1 < args.len() {
                let c = eval_expr(&args[i], env)?;
                if c.truthy() {
                    return eval_expr(&args[i + 1], env);
                }
                i += 2;
            }
            return eval_expr(&args[args.len() - 1], env);
        }
        "let" => {
            if args.len() != 3 {
                return Err("let() expects (name, value, expression)".into());
            }
            let var = match &args[0] {
                Expr::Ident(n) => n.clone(),
                _ => return Err("let(): first argument must be a variable name".into()),
            };
            let v = eval_expr(&args[1], env)?;
            let prev = env.vars.insert(var.clone(), v);
            let res = eval_expr(&args[2], env);
            if let Some(p) = prev { env.vars.insert(var, p); } else { env.vars.remove(&var); }
            return res;
        }
        "lets" => {
            if args.len() < 3 || args.len() % 2 == 0 {
                return Err("lets() expects name, value pairs and a final expression".into());
            }
            let mut saved: Vec<(String, Option<Val>)> = Vec::new();
            for pair in args[..args.len() - 1].chunks(2) {
                let var = match &pair[0] {
                    Expr::Ident(n) => n.clone(),
                    _ => return Err("lets(): variable names must be identifiers".into()),
                };
                let v = eval_expr(&pair[1], env)?;
                saved.push((var.clone(), env.vars.insert(var, v)));
            }
            let res = eval_expr(&args[args.len() - 1], env);
            for (k, prev) in saved {
                if let Some(p) = prev { env.vars.insert(k, p); } else { env.vars.remove(&k); }
            }
            return res;
        }
        "map" | "filter" | "find" | "findindex" | "some" | "every" => {
            // receiver-as-first-arg style: map(list, expr) OR list.map(expr)
            let (list_val, expr_idx) = if vals.is_empty() {
                (eval_expr(args.first().ok_or(format!("{name}() needs a list"))?, env)?, 1usize)
            } else {
                (vals.remove(0), 0usize)
            };
            let body = args.get(expr_idx).ok_or(format!("{name}() needs a condition/expression"))?;
            let items = list_val.to_list();
            let prev_row = env.current_row.clone();
            let prev_current_var = env.vars.remove("current");
            let prev_index_var = env.vars.remove("index");
            let mut results: Vec<Val> = Vec::new();
            let mut found: Option<Val> = None;
            let mut found_idx: Option<f64> = None;
            for (idx, item) in items.iter().enumerate() {
                env.vars.insert("current".into(), item.clone());
                if let Val::Row(r) = item {
                    env.current_row = Some(r.clone());
                }
                env.vars.insert("index".into(), Val::Num(idx as f64));
                let r = eval_expr(body, env);
                let r = match r {
                    Ok(v) => v,
                    Err(e) => {
                        env.current_row = prev_row;
                        if let Some(c) = prev_current_var { env.vars.insert("current".into(), c); } else { env.vars.remove("current"); }
                        if let Some(i) = prev_index_var { env.vars.insert("index".into(), i); } else { env.vars.remove("index"); }
                        return Err(e);
                    }
                };
                match lname.as_str() {
                    "map" => results.push(r),
                    "filter" => { if r.truthy() { results.push(item.clone()); } }
                    "find" => {
                        if found.is_none() && r.truthy() { found = Some(item.clone()); }
                    }
                    "findindex" => {
                        if found_idx.is_none() && r.truthy() { found_idx = Some(idx as f64); }
                    }
                    "some" => { if r.truthy() { found = Some(Val::Bool(true)); break; } }
                    "every" => { if !r.truthy() { found = Some(Val::Bool(false)); break; } }
                    _ => {}
                }
            }
            env.current_row = prev_row;
            if let Some(c) = prev_current_var { env.vars.insert("current".into(), c); } else { env.vars.remove("current"); }
            if let Some(i) = prev_index_var { env.vars.insert("index".into(), i); } else { env.vars.remove("index"); }
            return Ok(match lname.as_str() {
                "map" | "filter" => Val::List(results),
                "find" => found.unwrap_or(Val::Null),
                "findindex" => Val::Num(found_idx.unwrap_or(-1.0)),
                "some" => found.unwrap_or(Val::Bool(false)),
                "every" => found.unwrap_or(Val::Bool(true)),
                _ => Val::Null,
            });
        }
        _ => {}
    }
    // eager functions: evaluate all remaining args
    for a in args {
        vals.push(eval_expr(a, env)?);
    }
    call_eager(env, &lname, &vals)
}

fn req_num(v: &Val) -> Result<f64, String> {
    v.to_num().ok_or_else(|| format!("expected a number, got {}", v.type_name()))
}

fn call_eager(env: &EvalEnv, lname: &str, vals: &[Val]) -> Result<Val, String> {
    let a = |i: usize| -> Result<&Val, String> { vals.get(i).ok_or_else(|| format!("{lname}() is missing argument #{}", i + 1)) };
    let nargs = vals.len();
    match lname {
        "prop" => {
            // prop("Name") on the current row, or row.prop("Name") on a Row.
            let (row, name) = if nargs >= 2 {
                let name = arg_str(a(1)?)?;
                match a(0)? {
                    Val::Row(r) => (Some(r.clone()), name),
                    other => return Err(format!("prop(): expected a row before '.prop', got {}", other.type_name())),
                }
            } else {
                (env.current_row.clone(), arg_str(a(0)?)?)
            };
            env.ctx.prop(&row, &name).ok_or_else(|| format!("Unknown property '{name}'"))
        }
        "empty" => {
            if nargs != 1 { return Err("empty() expects 1 argument".into()); }
            Ok(Val::Bool(vals[0].is_empty()))
        }
        "length" => {
            if nargs != 1 { return Err("length() expects 1 argument".into()); }
            match &vals[0] {
                Val::List(l) => Ok(Val::Num(l.len() as f64)),
                Val::Text(t) => Ok(Val::Num(t.chars().count() as f64)),
                Val::Row(r) => Ok(Val::Num(r.title.chars().count() as f64)),
                other => Ok(Val::Num(other.to_text().chars().count() as f64)),
            }
        }
        "substring" => {
            let s: Vec<char> = arg_str(a(0)?)?.chars().collect();
            let start = req_num(a(1)?)? as i64;
            let start = start.clamp(0, s.len() as i64) as usize;
            let end = if nargs > 2 { (req_num(a(2)?)? as i64).clamp(start as i64, s.len() as i64) as usize } else { s.len() };
            if end < start { return Err("substring(): end before start".into()); }
            Ok(Val::Text(s[start..end].iter().collect()))
        }
        "contains" => {
            if nargs != 2 { return Err("contains() expects 2 arguments".into()); }
            match &vals[0] {
                Val::List(items) => Ok(Val::Bool(items.iter().any(|x| val_eq(x, &vals[1])))),
                other => Ok(Val::Bool(other.to_text().to_lowercase().contains(&vals[1].to_text().to_lowercase()))),
            }
        }
        "test" => {
            let text = arg_str(a(0)?)?;
            let pat = arg_str(a(1)?)?;
            let re = regex::Regex::new(&pat).map_err(|e| format!("invalid regex: {e}"))?;
            Ok(Val::Bool(re.is_match(&text)))
        }
        "match" => {
            let text = arg_str(a(0)?)?;
            let pat = arg_str(a(1)?)?;
            let re = regex::Regex::new(&pat).map_err(|e| format!("invalid regex: {e}"))?;
            Ok(Val::List(re.find_iter(&text).map(|m| Val::Text(m.as_str().to_string())).collect()))
        }
        "replace" | "replaceall" => {
            let text = arg_str(a(0)?)?;
            let pat = arg_str(a(1)?)?;
            let rep = arg_str(a(2)?)?;
            let re = regex::Regex::new(&pat).map_err(|e| format!("invalid regex: {e}"))?;
            let out = if lname == "replace" { re.replacen(&text, 1, rep.as_str()).into_owned() } else { re.replace_all(&text, rep.as_str()).into_owned() };
            Ok(Val::Text(out))
        }
        "lower" => Ok(Val::Text(arg_str(a(0)?)?.to_lowercase())),
        "upper" => Ok(Val::Text(arg_str(a(0)?)?.to_uppercase())),
        "trim" => Ok(Val::Text(arg_str(a(0)?)?.trim().to_string())),
        "repeat" => {
            let s = arg_str(a(0)?)?;
            let n = req_num(a(1)?)?.max(0.0) as usize;
            if n * s.len() > 1_000_000 { return Err("repeat(): result too large".into()); }
            Ok(Val::Text(s.repeat(n)))
        }
        "format" => Ok(Val::Text(a(0)?.to_text())),
        "totext" => Ok(Val::Text(a(0)?.to_text())),
        "tonumber" => {
            if nargs != 1 { return Err("toNumber() expects 1 argument".into()); }
            let n = vals[0].to_num().ok_or_else(|| format!("toNumber(): cannot convert '{}'", vals[0].to_text()))?;
            Ok(Val::Num(n))
        }
        "add" | "subtract" | "multiply" | "divide" | "mod" | "pow" => {
            if nargs != 2 { return Err(format!("{lname}() expects 2 arguments")); }
            let op = match lname { "add" => "+", "subtract" => "-", "multiply" => "*", "divide" => "/", "mod" => "%", _ => "^" };
            eval_binary(op, vals[0].clone(), vals[1].clone())
        }
        "min" | "max" | "sum" | "median" | "mean" => {
            let mut nums: Vec<f64> = Vec::new();
            for v in vals {
                match v {
                    Val::List(items) => {
                        for it in items {
                            nums.push(req_num(it)?);
                        }
                    }
                    other => nums.push(req_num(other)?),
                }
            }
            if nums.is_empty() { return Ok(Val::Null); }
            Ok(Val::Num(match lname {
                "min" => nums.iter().cloned().fold(f64::INFINITY, f64::min),
                "max" => nums.iter().cloned().fold(f64::NEG_INFINITY, f64::max),
                "sum" => nums.iter().sum(),
                "mean" => nums.iter().sum::<f64>() / nums.len() as f64,
                _ => {
                    nums.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
                    let n = nums.len();
                    if n % 2 == 1 { nums[n / 2] } else { (nums[n / 2 - 1] + nums[n / 2]) / 2.0 }
                }
            }))
        }
        "abs" => Ok(Val::Num(req_num(a(0)?)?.abs())),
        "round" => {
            let n = req_num(a(0)?)?;
            let digits = if nargs > 1 { req_num(a(1)?)? as i32 } else { 0 };
            let p = 10f64.powi(digits);
            Ok(Val::Num((n * p).round() / p))
        }
        "ceil" => Ok(Val::Num(req_num(a(0)?)?.ceil())),
        "floor" => Ok(Val::Num(req_num(a(0)?)?.floor())),
        "sqrt" => Ok(Val::Num(req_num(a(0)?)?.sqrt())),
        "cbrt" => Ok(Val::Num(req_num(a(0)?)?.cbrt())),
        "exp" => Ok(Val::Num(req_num(a(0)?)?.exp())),
        "ln" => Ok(Val::Num(req_num(a(0)?)?.ln())),
        "log10" => Ok(Val::Num(req_num(a(0)?)?.log10())),
        "log2" => Ok(Val::Num(req_num(a(0)?)?.log2())),
        "sign" => Ok(Val::Num(req_num(a(0)?)?.signum())),
        "pi" => Ok(Val::Num(std::f64::consts::PI)),
        "e" => Ok(Val::Num(std::f64::consts::E)),
        // ---- dates ----
        "now" => Ok(Val::Date(env.ctx.now_ms())),
        "today" => {
            let ms = env.ctx.now_ms();
            let day = (ms / DAY_MS).floor() * DAY_MS;
            Ok(Val::Date(day))
        }
        "parsedate" => {
            let s = arg_str(a(0)?)?;
            Ok(Val::Date(parse_date(&s).ok_or_else(|| format!("parseDate(): cannot parse '{s}'"))?))
        }
        "timestamp" => Ok(Val::Num(match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("timestamp(): expected a date")? })),
        "fromtimestamp" => Ok(Val::Date(req_num(a(0)?)?)),
        "year" | "month" | "date" | "hour" | "minute" => {
            let ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or_else(|| format!("{lname}(): expected a date"))? };
            let secs = (ms / 1000.0).floor() as i64;
            let days = secs.div_euclid(86400);
            let sod = secs.rem_euclid(86400);
            let (y, m, d) = civil_from_days(days);
            Ok(Val::Num(match lname {
                "year" => y as f64,
                "month" => m as f64,
                "date" => d as f64,
                "hour" => (sod / 3600) as f64,
                _ => ((sod % 3600) / 60) as f64,
            }))
        }
        "day" => {
            // 1 = Monday .. 7 = Sunday
            let ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("day(): expected a date")? };
            let days = ((ms / 1000.0).floor() as i64).div_euclid(86400);
            // 1970-01-01 was a Thursday (4): Monday=1 => ((days+3) mod 7)+1
            Ok(Val::Num((((days + 3).rem_euclid(7)) + 1) as f64))
        }
        "week" => {
            let ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("week(): expected a date")? };
            let days = ((ms / 1000.0).floor() as i64).div_euclid(86400);
            let dow = ((days + 3).rem_euclid(7)) + 1; // 1=Mon
            let (y, _, _) = civil_from_days(days - (dow - 1));
            let jan1 = days_from_civil(y, 1, 1);
            let week = ((days - (dow - 1) - jan1) / 7) + 1;
            Ok(Val::Num(week.max(1) as f64))
        }
        "dateadd" | "datesubtract" => {
            let ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("dateAdd(): expected a date")? };
            let amount = req_num(a(1)?)?;
            let unit = arg_str(a(2)?)?.to_ascii_lowercase();
            let sign = if lname == "datesubtract" { -1.0 } else { 1.0 };
            let delta = match unit.trim_end_matches('s') {
                "year" => amount * 365.0 * DAY_MS,
                "quarter" => amount * 91.25 * DAY_MS,
                "month" => amount * 30.4375 * DAY_MS,
                "week" => amount * 7.0 * DAY_MS,
                "day" => amount * DAY_MS,
                "hour" => amount * 3_600_000.0,
                "minute" => amount * 60_000.0,
                other => return Err(format!("dateAdd(): unknown unit '{other}'")),
            };
            Ok(Val::Date(ms + sign * delta))
        }
        "datebetween" => {
            let a_ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("dateBetween(): expected dates")? };
            let b_ms = match a(1)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("dateBetween(): expected dates")? };
            let unit = arg_str(a(2)?)?.to_ascii_lowercase();
            let diff = a_ms - b_ms;
            let out = match unit.trim_end_matches('s') {
                "year" => diff / (365.0 * DAY_MS),
                "quarter" => diff / (91.25 * DAY_MS),
                "month" => diff / (30.4375 * DAY_MS),
                "week" => diff / (7.0 * DAY_MS),
                "day" => diff / DAY_MS,
                "hour" => diff / 3_600_000.0,
                "minute" => diff / 60_000.0,
                other => return Err(format!("dateBetween(): unknown unit '{other}'")),
            };
            Ok(Val::Num(out.trunc()))
        }
        "formatdate" => {
            let ms = match a(0)? { Val::Date(ms) => *ms, other => other.to_num().ok_or("formatDate(): expected a date")? };
            let fmt = arg_str(a(1)?)?;
            let secs = (ms / 1000.0).floor() as i64;
            let days = secs.div_euclid(86400);
            let sod = secs.rem_euclid(86400);
            let (y, m, d) = civil_from_days(days);
            let (hh, mi) = (sod / 3600, (sod % 3600) / 60);
            let months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
            let out = fmt
                .replace("YYYY", &format!("{:04}", y))
                .replace("MMMM", months[(m - 1) as usize])
                .replace("MM", &format!("{:02}", m))
                .replace("DD", &format!("{:02}", d))
                .replace("HH", &format!("{:02}", hh))
                .replace("mm", &format!("{:02}", mi));
            Ok(Val::Text(out))
        }
        // ---- lists ----
        "at" => {
            let list = a(0)?.to_list();
            let idx = req_num(a(1)?)? as i64;
            let i = if idx < 0 { list.len() as i64 + idx } else { idx };
            Ok(list.get(i.max(0) as usize).cloned().unwrap_or(Val::Null))
        }
        "first" => Ok(a(0)?.to_list().into_iter().next().unwrap_or(Val::Null)),
        "last" => Ok(a(0)?.to_list().into_iter().last().unwrap_or(Val::Null)),
        "slice" => {
            let list = a(0)?.to_list();
            let start = (req_num(a(1)?)? as i64).clamp(0, list.len() as i64) as usize;
            let end = if nargs > 2 { (req_num(a(2)?)? as i64).clamp(start as i64, list.len() as i64) as usize } else { list.len() };
            Ok(Val::List(list[start..end].to_vec()))
        }
        "concat" => {
            let mut out = Vec::new();
            for v in vals {
                match v {
                    Val::List(l) => out.extend(l.clone()),
                    other => out.push(other.clone()),
                }
            }
            Ok(Val::List(out))
        }
        "sort" => {
            let mut list = a(0)?.to_list();
            list.sort_by(|x, y| x.to_text().to_lowercase().cmp(&y.to_text().to_lowercase()));
            Ok(Val::List(list))
        }
        "reverse" => {
            let mut list = a(0)?.to_list();
            list.reverse();
            Ok(Val::List(list))
        }
        "join" => {
            let list = a(0)?.to_list();
            let sep = if nargs > 1 { arg_str(a(1)?)? } else { String::new() };
            Ok(Val::Text(list.iter().map(|v| v.to_text()).collect::<Vec<_>>().join(&sep)))
        }
        "split" => {
            let s = arg_str(a(0)?)?;
            let sep = arg_str(a(1)?)?;
            Ok(Val::List(s.split(&sep).map(|p| Val::Text(p.to_string())).collect()))
        }
        "unique" => {
            let mut out: Vec<Val> = Vec::new();
            for v in a(0)?.to_list() {
                if !out.iter().any(|x| val_eq(x, &v)) {
                    out.push(v);
                }
            }
            Ok(Val::List(out))
        }
        "includes" => {
            if nargs != 2 { return Err("includes() expects 2 arguments".into()); }
            Ok(Val::Bool(a(0)?.to_list().iter().any(|x| val_eq(x, &vals[1]))))
        }
        "flat" => {
            let mut out = Vec::new();
            fn flatten(v: &Val, out: &mut Vec<Val>) {
                match v {
                    Val::List(items) => {
                        for it in items {
                            if matches!(it, Val::List(_)) {
                                flatten(it, out);
                            } else {
                                out.push(it.clone());
                            }
                        }
                    }
                    other => out.push(other.clone()),
                }
            }
            flatten(&vals.first().cloned().unwrap_or(Val::Null), &mut out);
            Ok(Val::List(out))
        }
        "equal" => {
            if nargs != 2 { return Err("equal() expects 2 arguments".into()); }
            Ok(Val::Bool(val_eq(&vals[0], &vals[1])))
        }
        "unequal" => {
            if nargs != 2 { return Err("unequal() expects 2 arguments".into()); }
            Ok(Val::Bool(!val_eq(&vals[0], &vals[1])))
        }
        "and" => Ok(Val::Bool(vals.iter().all(|v| v.truthy()))),
        "or" => Ok(Val::Bool(vals.iter().any(|v| v.truthy()))),
        "not" => Ok(Val::Bool(!a(0)?.truthy())),
        "style" => {
            // style(text, style1, style2, ...): Notion-like styles b|i|u|c|s
            // and colours (gray, brown, orange, yellow, green, blue, purple,
            // pink, red), optionally with the `_background` suffix.
            if nargs == 0 { return Err("style() expects text and at least one style".into()); }
            let base = a(0)?;
            let mut styles: Vec<String> = base.styled_parts().map(|(_, st)| st.to_vec()).unwrap_or_default();
            for v in &vals[1..] {
                let name = match v {
                    Val::Text(t) => t.trim().to_ascii_lowercase(),
                    other => other.to_text().trim().to_ascii_lowercase(),
                };
                let name = match name.as_str() {
                    "bold" => "b".to_string(),
                    "italic" | "italics" => "i".to_string(),
                    "underline" => "u".to_string(),
                    "code" => "c".to_string(),
                    "strikethrough" => "s".to_string(),
                    other => other.to_string(),
                };
                if is_valid_style(&name) {
                    if !styles.contains(&name) { styles.push(name); }
                } else {
                    return Err(format!("style(): unknown style '{name}'"));
                }
            }
            Ok(base.clone().restyle(Some(styles)))
        }
        "unstyle" => {
            if nargs == 0 { return Err("unstyle() expects a value".into()); }
            let base = a(0)?;
            if nargs == 1 {
                return Ok(base.clone().restyle(None));
            }
            let drop: Vec<String> = vals[1..].iter().map(|v| {
                let n = v.to_text().trim().to_ascii_lowercase();
                match n.as_str() { "bold" => "b".to_string(), "italic" | "italics" => "i".to_string(), "underline" => "u".to_string(), "code" => "c".to_string(), "strikethrough" => "s".to_string(), other => other.to_string() }
            }).collect();
            let remaining: Vec<String> = base.styled_parts().map(|(_, st)| st.iter().filter(|x| !drop.contains(x)).cloned().collect()).unwrap_or_default();
            Ok(base.clone().restyle(Some(remaining)))
        }
        "name" | "email" => Ok(Val::Text(a(0)?.to_text())),
        "id" => match a(0)? {
            Val::Row(r) => Ok(Val::Text(r.id.clone())),
            _ => Ok(Val::Text(String::new())),
        },
        other => Err(format!("Unknown function '{other}'")),
    }
}

/// Evaluate a formula source string for a row in the DB context.
pub fn eval_source(src: &str, ctx: &dyn Ctx, row: Option<RowRef>) -> Result<Val, String> {
    let expr = parse(src)?;
    eval(&expr, ctx, row)
}

// ---- DB-backed context -------------------------------------------------------

impl<'a> Ctx for DbCtx<'a> {
    fn now_ms(&self) -> f64 {
        self.now
    }

    fn prop(&self, row: &Option<RowRef>, name: &str) -> Option<Val> {
        let row = row.as_ref()?;
        let cache_key = format!("{}:{}", row.id, name.to_ascii_lowercase());
        if let Some(hit) = self.cache.borrow().get(&cache_key) {
            return hit.clone();
        }
        let val = self.lookup_prop(row, name);
        self.cache.borrow_mut().insert(cache_key, val.clone());
        val
    }
}

impl<'a> DbCtx<'a> {
    fn lookup_prop(&self, row: &RowRef, name: &str) -> Option<Val> {
        // Find the column on the row's table by key, label (case-insensitive).
        let cols: Vec<(String, String, String, String, Option<String>)> = self
            .conn
            .prepare("SELECT id, key, COALESCE(label, key), field_type, config_json FROM columns WHERE table_id = ?1 AND deleted = 0 AND overlay = '' ORDER BY (sort_order IS NULL), sort_order, rowid")
            .ok()?
            .query_map(params![row.table_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
            .ok()?
            .filter_map(|r| r.ok())
            .collect();
        let lower = name.to_ascii_lowercase();
        let found = cols
            .iter()
            .find(|(_, key, _, _, _)| key.eq_ignore_ascii_case(&lower))
            .or_else(|| cols.iter().find(|(_, _, label, _, _)| label.to_ascii_lowercase() == lower)
                .or_else(|| cols.iter().find(|(_, _, label, _, _)| label.eq_ignore_ascii_case(name))));
        let (col_key, ftype, cfg_json) = match found {
            Some((_, k, _, ft, cfg)) => (k.clone(), ft.clone(), cfg.clone()),
            None => {
                // `title`/`name` fallback: the row's title
                if lower == "title" || lower == "name" {
                    return Some(Val::Text(row.title.clone()));
                }
                return None;
            }
        };
        let cfg: Option<Value> = cfg_json.as_deref().and_then(|c| serde_json::from_str::<Value>(c).ok());
        let prop_type = cfg.as_ref().and_then(|c| c.get("prop_type").and_then(|p| p.as_str())).unwrap_or("");
        // Scalar value
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT value_json FROM row_field_scalar WHERE row_id = ?1 AND overlay = '' AND field_key = ?2 AND deleted = 0",
                params![row.id, col_key],
                |r| r.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten();
        if let Some(t) = raw {
            if let Ok(v) = serde_json::from_str::<Value>(&t) {
                if prop_type == "date" || ftype == "date" {
                    if let Some(s) = v.as_str() {
                        if let Some(ms) = parse_date(s) {
                            return Some(Val::Date(ms));
                        }
                    }
                }
                return Some(json_to_val(&v, &col_key, &row.table_id, "", self.conn));
            }
        }
        // Set members
        let mut stmt = self
            .conn
            .prepare(
                "SELECT value FROM row_field_set WHERE row_id = ?1 AND overlay = '' AND field_key = ?2
                 AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value",
            )
            .ok()?;
        let members: Vec<String> = stmt
            .query_map(params![row.id, col_key], |r| r.get::<_, String>(0))
            .ok()?
            .filter_map(|r| r.ok())
            .collect();
        if !members.is_empty() {
            if ftype == "edge_ref" || prop_type == "relation" {
                let items: Vec<Val> = members
                    .iter()
                    .map(|m| self.row_ref(m, &col_key, &row.table_id))
                    .collect();
                return Some(Val::List(items));
            }
            return Some(Val::List(members.into_iter().map(Val::Text).collect()));
        }
        // Rollup/formula computed value
        if ftype == "rollup" || ftype == "formula" || prop_type == "formula" {
            let table = if ftype == "formula" || prop_type == "formula" { "row_field_formula" } else { "row_field_rollup" };
            let sql = format!("SELECT value_json FROM {} WHERE row_id = ?1 AND overlay = '' AND field_key = ?2", table);
            if let Ok(Some(t)) = self.conn.query_row(&sql, params![row.id, col_key], |r| r.get::<_, Option<String>>(0)) {
                if let Ok(v) = serde_json::from_str::<Value>(&t) {
                    return Some(json_to_val(&v, &col_key, &row.table_id, "", self.conn));
                }
            }
        }
        // default empties
        if prop_type == "checkbox" {
            return Some(Val::Bool(false));
        }
        Some(Val::Null)
    }

    fn row_ref(&self, id: &str, _from_col: &str, _from_table: &str) -> Val {
        // Resolve the target row's table + title.
        let info: Option<(String, String)> = self
            .conn
            .query_row(
                "SELECT table_id, COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' AND active = 1 LIMIT 1",
                params![id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
            )
            .ok();
        match info {
            Some((tid, title)) => Val::Row(RowRef { id: id.to_string(), table_id: tid, title }),
            None => Val::Null,
        }
    }
}

fn json_to_val(v: &Value, col_key: &str, table_id: &str, _title: &str, conn: &Connection) -> Val {
    match v {
        Value::Null => Val::Null,
        Value::Bool(b) => Val::Bool(*b),
        Value::Number(n) => Val::Num(n.as_f64().unwrap_or(0.0)),
        Value::String(s) => Val::Text(s.clone()),
        Value::Object(o) if o.get("$row").is_some() => {
            // Structured formula relation ref: restore the row identity so
            // formulas can traverse a formula that returned a relation.
            let r = o.get("$row").and_then(|x| x.as_object());
            let id = r.and_then(|x| x.get("id")).and_then(|x| x.as_str()).unwrap_or("").to_string();
            if id.is_empty() {
                Val::Null
            } else {
                let table_id = r.and_then(|x| x.get("table_id")).and_then(|x| x.as_str()).unwrap_or("").to_string();
                let title = r.and_then(|x| x.get("title")).and_then(|x| x.as_str()).unwrap_or(&id).to_string();
                Val::Row(RowRef { id, table_id, title })
            }
        }
        Value::Array(items) => {
            let ftype: String = conn
                .query_row(
                    "SELECT field_type FROM columns WHERE table_id = ?1 AND key = ?2 AND deleted = 0 AND overlay = '' LIMIT 1",
                    params![table_id, col_key],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            if ftype == "edge_ref" {
                Val::List(
                    items
                        .iter()
                        .filter_map(|x| x.as_str())
                        .map(|id| {
                            let info: Option<(String, String)> = conn
                                .query_row(
                                    "SELECT table_id, COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' AND active = 1 LIMIT 1",
                                    params![id],
                                    |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
                                )
                                .ok();
                            match info {
                                Some((tid, title)) => Val::Row(RowRef { id: id.to_string(), table_id: tid, title }),
                                None => Val::Null,
                            }
                        })
                        .collect(),
                )
            } else {
                Val::List(items.iter().map(|x| json_to_val(x, col_key, table_id, "", conn)).collect())
            }
        }
        other => Val::Text(other.to_string()),
    }
}

/// Convert a JSON temporary variable value into a formula `Val`.
pub fn var_from_json(v: &Value) -> Val {
    match v {
        Value::Null => Val::Null,
        Value::Bool(b) => Val::Bool(*b),
        Value::Number(n) => Val::Num(n.as_f64().unwrap_or(0.0)),
        Value::String(s) => Val::Text(s.clone()),
        Value::Array(items) => Val::List(items.iter().map(var_from_json).collect()),
        Value::Object(o) => {
            if let Some(r) = o.get("$row").and_then(|x| x.as_object()) {
                let id = r.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let table_id = r.get("table_id").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let title = r.get("title").and_then(|x| x.as_str()).unwrap_or(&id).to_string();
                return Val::Row(RowRef { id, table_id, title });
            }
            Val::Text(v.to_string())
        }
    }
}

/// Convert a JSON object of temporary variables into formula values.
pub fn vars_from_json(raw: &Value) -> HashMap<String, Val> {
    let mut out = HashMap::new();
    if let Some(o) = raw.as_object() {
        for (k, v) in o {
            if !k.trim().is_empty() {
                out.insert(k.trim().to_string(), var_from_json(v));
            }
        }
    }
    out
}

/// Evaluate a formula source string with temporary variables in scope.
pub fn eval_source_with_vars(src: &str, ctx: &dyn Ctx, row: Option<RowRef>, vars: &HashMap<String, Val>) -> Result<Val, String> {
    let expr = parse(src)?;
    let mut env = EvalEnv { ctx, current_row: row, vars: vars.clone() };
    eval_expr(&expr, &mut env)
}

/// Evaluate a formula expression for a row in a table (DB context).
pub fn eval_for_row(conn: &Connection, table_id: &str, row_id: &str, src: &str, now_ms: f64) -> Result<Val, String> {
    eval_for_row_with_vars(conn, table_id, row_id, src, now_ms, &HashMap::new())
}

/// Evaluate a formula expression for a row with temporary variables.
pub fn eval_for_row_with_vars(conn: &Connection, table_id: &str, row_id: &str, src: &str, now_ms: f64, vars: &HashMap<String, Val>) -> Result<Val, String> {
    let title: String = conn
        .query_row(
            "SELECT COALESCE(NULLIF(title, ''), entity_id) FROM refs WHERE entity_id = ?1 AND overlay = '' LIMIT 1",
            params![row_id],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| row_id.to_string());
    let ctx = DbCtx { conn, now: now_ms, cache: std::cell::RefCell::new(HashMap::new()) };
    if vars.is_empty() {
        eval_source(src, &ctx, Some(RowRef { id: row_id.to_string(), table_id: table_id.to_string(), title }))
    } else {
        eval_source_with_vars(src, &ctx, Some(RowRef { id: row_id.to_string(), table_id: table_id.to_string(), title }), vars)
    }
}

/// Recompute all formula columns for rows of every table that has one.
/// Stores JSON values in `row_field_formula` (errors store null).
pub fn recompute_all_formulas(conn: &Connection) -> rusqlite::Result<()> {
    let mut tables: Vec<String> = {
        let mut stmt = conn.prepare("SELECT DISTINCT table_id FROM columns WHERE overlay = '' AND deleted = 0 AND (field_type = 'formula' OR config_json LIKE '%\"formula\"%')")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    tables.sort();
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as f64).unwrap_or(0.0);
    for tid in tables {
        recompute_formulas_for_table(conn, &tid, now)?;
    }
    Ok(())
}

pub fn recompute_formulas_for_table(conn: &Connection, table_id: &str, now_ms: f64) -> rusqlite::Result<()> {
    let cols: Vec<(String, String, Option<String>)> = {
        let mut stmt = conn.prepare("SELECT key, field_type, config_json FROM columns WHERE table_id = ?1 AND overlay = '' AND deleted = 0 AND config_json IS NOT NULL ORDER BY (sort_order IS NULL), sort_order, rowid")?;
        let rows = stmt.query_map(params![table_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?)))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let formulas: Vec<(String, String)> = cols
        .into_iter()
        .filter_map(|(key, ftype, cfg)| {
            let v: Value = cfg.as_deref().and_then(|c| serde_json::from_str(c).ok())?;
            let is_formula = ftype == "formula" || v.get("prop_type").and_then(|p| p.as_str()) == Some("formula") || v.get("formula").map(|f| f.is_object()).unwrap_or(false);
            if !is_formula {
                return None;
            }
            let expr = v.pointer("/formula/expr").and_then(|e| e.as_str())?.to_string();
            if expr.trim().is_empty() {
                return None;
            }
            Some((key, expr))
        })
        .collect();
    if formulas.is_empty() {
        return Ok(());
    }
    let row_ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM rows WHERE table_id = ?1 AND overlay = '' AND deleted = 0")?;
        let rows = stmt.query_map(params![table_id], |r| r.get::<_, String>(0))?;
        rows.filter_map(|r| r.ok()).collect()
    };
    let now_str = crate::db::now_utc();
    for row_id in &row_ids {
        for (key, expr) in &formulas {
            let value = match eval_for_row(conn, table_id, row_id, expr, now_ms) {
                Ok(v) => v.to_json(),
                Err(_) => Value::Null,
            };
            conn.execute(
                "INSERT INTO row_field_formula (row_id, overlay, field_key, value_json, computed_at) VALUES (?1,'',?2,?3,?4)
                 ON CONFLICT(row_id, overlay, field_key) DO UPDATE SET value_json = excluded.value_json, computed_at = excluded.computed_at",
                params![row_id, key, value.to_string(), now_str],
            )?;
        }
    }
    Ok(())
}

/// Validate a column's `formula` config block (if any): `{ formula: { expr } }`.
pub fn validate_formula_config(cfg: &Value) -> Result<(), String> {
    let Some(f) = cfg.get("formula") else { return Ok(()) };
    if f.is_null() {
        return Ok(());
    }
    let Some(o) = f.as_object() else {
        return Err("formula config must be an object".into());
    };
    let expr = o.get("expr").and_then(|e| e.as_str()).unwrap_or("");
    if expr.trim().is_empty() {
        return Err("formula expr is required".into());
    }
    parse(expr).map_err(|e| format!("invalid formula: {e}"))?;
    Ok(())
}
