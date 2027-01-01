//! Shared feature playbook for MCP clients.
//!
//! `ai_feature_guide.json` is generated from `electron/ai-feature-guide.js`
//! (the built-in AI assistant's progressive-disclosure playbook) by
//! `scripts/build-ai-feature-guide.mjs`. The MCP server serves it through the
//! read-only `read_feature_guide` tool so external MCP clients get the same
//! authoring skills — quizzes, slides, buttons, formulas, views, etc. — as
//! the in-app assistant. `test/ai-feature-guide.test.ts` fails on drift.
use serde_json::Value;

const DATA: &str = include_str!("ai_feature_guide.json");

/// Parsed guide data: `{ index: string, topics: [{ id, title, summary, content }] }`.
pub fn data() -> Value {
    serde_json::from_str(DATA).unwrap_or_else(|_| serde_json::json!({"index": "", "topics": []}))
}

/// Resolve one or more topic ids (case-insensitive) to guide sections.
/// Returns `(sections, unknown)`; sections keep the requested order and carry
/// only `id`, `title` and `content` (same shape as the in-app tool).
pub fn sections_for(ids: &[String]) -> (Vec<Value>, Vec<String>) {
    let data = data();
    let topics = data.get("topics").and_then(|t| t.as_array()).cloned().unwrap_or_default();
    let mut sections = Vec::new();
    let mut unknown = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for raw in ids {
        let id = raw.trim().to_lowercase();
        if id.is_empty() || seen.contains(&id) {
            continue;
        }
        seen.push(id.clone());
        match topics.iter().find(|t| t.get("id").and_then(|v| v.as_str()) == Some(id.as_str())) {
            Some(t) => sections.push(serde_json::json!({
                "id": t.get("id").cloned().unwrap_or(Value::Null),
                "title": t.get("title").cloned().unwrap_or(Value::Null),
                "content": t.get("content").cloned().unwrap_or(Value::Null),
            })),
            None => unknown.push(id),
        }
    }
    (sections, unknown)
}

/// Compact topic list (id, title, summary) for the no-arguments call.
pub fn topic_list() -> Vec<Value> {
    let data = data();
    data.get("topics")
        .and_then(|t| t.as_array())
        .map(|topics| {
            topics
                .iter()
                .map(|t| serde_json::json!({
                    "id": t.get("id").cloned().unwrap_or(Value::Null),
                    "title": t.get("title").cloned().unwrap_or(Value::Null),
                    "summary": t.get("summary").cloned().unwrap_or(Value::Null),
                }))
                .collect()
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serves_the_quizzes_skill() {
        let (sections, unknown) = sections_for(&["quizzes".to_string()]);
        assert!(unknown.is_empty());
        assert_eq!(sections.len(), 1);
        let content = sections[0]["content"].as_str().unwrap();
        for token in ["Put-in-order questions", "\"type\": \"ordering\"", "Pick-a-date questions", "Test from here", "simulated players"] {
            assert!(content.contains(token), "quizzes guide has {token}");
        }
        assert!(topic_list().iter().any(|t| t["id"] == "quizzes"));
        assert!(data()["index"].as_str().unwrap().contains("read_feature_guide"));
    }
}
