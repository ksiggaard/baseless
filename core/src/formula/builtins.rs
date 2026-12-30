//! Eager built-in formula function implementations.
use super::*;

pub(super) fn call_eager(env: &EvalEnv, lname: &str, vals: &[Val]) -> Result<Val, String> {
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
            // style(text, style1, style2, ...): rich styles b|i|u|c|s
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

