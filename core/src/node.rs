//! Per-install identity and segment heads. Lives under `<sync_root>/.baseless/`
//! which is never synced across devices.
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::collections::HashMap;

static NODE_CACHE: Mutex<Option<HashMap<PathBuf, String>>> = Mutex::new(None);

pub fn random_hex(n: usize) -> String {
    hex_from_urandom(n)
}

fn hex_from_urandom(n: usize) -> String {
    use std::io::Read;
    let mut bytes = vec![0u8; n];
    if let Ok(mut f) = fs::File::open("/dev/urandom") {
        let _ = f.read_exact(&mut bytes);
    } else {
        let t = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0) as u64;
        for (i, b) in bytes.iter_mut().enumerate() {
            *b = ((t >> (i * 7)) & 0xff) as u8;
        }
    }
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn meta_dir(sync_root: &Path) -> PathBuf {
    sync_root.join(".baseless")
}

fn now_utc() -> String {
    crate::db::now_utc()
}

/// Return this install's `node_id`, creating `.baseless/node.json` on first
/// call. Cached per process (keyed by the sync root path).
pub fn node_id(sync_root: &Path) -> Result<String, String> {
    let key = sync_root.to_path_buf();
    {
        let guard = NODE_CACHE.lock().unwrap();
        if let Some(map) = guard.as_ref() {
            if let Some(id) = map.get(&key) {
                return Ok(id.clone());
            }
        }
    }
    let dir = meta_dir(sync_root);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("node.json");
    let id = if path.exists() {
        let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let v: Value = serde_json::from_str(&text).map_err(|e| format!("bad node.json: {e}"))?;
        v.get("node_id")
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .ok_or("node.json is missing node_id")?
            .to_string()
    } else {
        let id = hex_from_urandom(16);
        let doc = serde_json::json!({ "node_id": id, "created_at": now_utc() });
        write_atomic(&path, format!("{}\n", doc).as_bytes())?;
        id
    };
    let mut guard = NODE_CACHE.lock().unwrap();
    guard.get_or_insert_with(HashMap::new).insert(key, id.clone());
    Ok(id)
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension(format!("tmp-{}", hex_from_urandom(4)));
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

/// Persisted heads: `origin_node -> last segment_id` for this workspace (all
/// nodes, so chaining works even for segments written elsewhere).
pub fn read_heads(sync_root: &Path) -> HashMap<String, String> {
    let path = meta_dir(sync_root).join("heads.json");
    let mut map = HashMap::new();
    if let Ok(text) = fs::read_to_string(&path) {
        if let Ok(Value::Object(obj)) = serde_json::from_str::<Value>(&text) {
            for (k, v) in obj {
                if let Some(s) = v.as_str() {
                    map.insert(k, s.to_string());
                }
            }
        }
    }
    map
}

/// Read-modify-write heads for one node atomically.
pub fn set_head(sync_root: &Path, node: &str, segment_id: &str) -> Result<(), String> {
    let dir = meta_dir(sync_root);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut heads = read_heads(sync_root);
    heads.insert(node.to_string(), segment_id.to_string());
    let mut obj = serde_json::Map::new();
    let mut keys: Vec<_> = heads.keys().cloned().collect();
    keys.sort();
    for k in keys {
        obj.insert(k.clone(), Value::String(heads[&k].clone()));
    }
    let text = serde_json::to_string_pretty(&Value::Object(obj)).map_err(|e| e.to_string())?;
    write_atomic(&dir.join("heads.json"), format!("{text}\n").as_bytes())
}

/// Reset the in-process cache (tests that create workspaces at reused paths).
#[allow(dead_code)]
pub fn clear_cache() {
    if let Ok(mut guard) = NODE_CACHE.lock() {
        *guard = None;
    }
}
