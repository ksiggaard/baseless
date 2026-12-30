//! Expression evaluator, value comparison and function dispatch.
use super::*;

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

pub(super) struct EvalEnv<'a> {
    pub(super) ctx: &'a dyn Ctx,
    pub(super) current_row: Option<RowRef>,
    pub(super) vars: HashMap<String, Val>,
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

pub(super) fn eval_expr(e: &Expr, env: &mut EvalEnv) -> Result<Val, String> {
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

pub(super) fn member_access(env: &mut EvalEnv, target: &Val, name: &str) -> Result<Val, String> {
    match target {
        Val::Row(r) => {
            if name == "title" {
                return Ok(Val::Text(r.title.clone()));
            }
            env.ctx.prop(&Some(r.clone()), name).ok_or_else(|| format!("Unknown property '{name}'"))
        }
        Val::List(items) => {
            // member access maps over a list of rows (list.field is allowed)
            let mut out = Vec::new();
            for it in items {
                out.push(member_access(env, it, name)?);
            }
            Ok(Val::List(out))
        }
        other => Err(format!("cannot read '.{name}' on a {}", other.type_name())),
    }
}

pub(super) fn eval_binary(op: &str, l: Val, r: Val) -> Result<Val, String> {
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

pub(super) fn val_eq(a: &Val, b: &Val) -> bool {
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

pub(super) fn compare(op: &str, a: &Val, b: &Val) -> bool {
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

pub(super) fn arg_str(v: &Val) -> Result<String, String> {
    match v {
        Val::Text(t) => Ok(t.clone()),
        other => Ok(other.to_text()),
    }
}

/// Evaluate a call: `recv` = the method receiver (if any), `args` = raw AST
/// args (unevaluated, because callbacks/let need lambdas). When `recv` is
/// given it is treated as the first argument and args are the method args.
pub(super) fn call_function(env: &mut EvalEnv, name: &str, recv: Vec<Val>, args: &[Expr], _recv_ref: Option<&Val>) -> Result<Val, String> {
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

pub(super) fn req_num(v: &Val) -> Result<f64, String> {
    v.to_num().ok_or_else(|| format!("expected a number, got {}", v.type_name()))
}

