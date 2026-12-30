//! Formula tokenizer, AST and recursive-descent parser.
#[derive(Clone, Debug, PartialEq)]
pub(super) enum Tok {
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

pub(super) fn lex(src: &str) -> Result<Vec<Tok>, String> {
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

pub(super) struct Parser {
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

