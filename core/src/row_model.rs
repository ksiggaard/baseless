//! Row-model namespace contract shared by mutation validation and projection.
//!
//! User column values are stored in `row_field_scalar` under the column key,
//! while a few hidden row fields and response metadata use fixed names. Keeping
//! all reserved names here makes it impossible for a user column to shadow the
//! row id/page/link metadata or corrupt row ordering.

/// Hidden row fields stored alongside user columns in `row_field_scalar`.
pub(crate) const RESERVED_ROW_FIELD_KEYS: &[&str] = &["page", "position", "table_id"];

/// Row metadata keys emitted alongside label-keyed column values by `table`.
pub(crate) const RESERVED_ROW_METADATA_LABELS: &[&str] = &[
    "id",
    "page",
    "page_icon",
    "page_icon_image",
    "page_icon_color",
    "page_cover",
    "private",
];

/// Internal working-row metadata namespace used inside `execute_ast` before
/// label-keyed projection. The `__ext__/` prefix is reserved for storage keys
/// and can never be a user column key.
pub(crate) const ROW_META_PREFIX: &str = "__ext__/baseless/row_meta/";

pub(crate) fn row_meta_key(field: &str) -> String {
    format!("{ROW_META_PREFIX}{field}")
}

/// True when a column key names a hidden row field or uses the reserved
/// extension/internal namespace.
pub(crate) fn is_reserved_column_key(key: &str) -> bool {
    key.starts_with("__ext__/") || RESERVED_ROW_FIELD_KEYS.contains(&key)
}

pub(crate) fn reserved_column_key_error(key: &str) -> String {
    if key.starts_with("__ext__/") {
        "column keys beginning with '__ext__/' are reserved".into()
    } else {
        format!("column key '{key}' is reserved by the row model")
    }
}

/// Table row responses put column values under their labels and row metadata
/// under fixed keys; an exact collision would hide one of them.
pub(crate) fn is_reserved_column_label(label: &str) -> bool {
    RESERVED_ROW_METADATA_LABELS.contains(&label.trim())
}

pub(crate) fn check_column_label(label: &str) -> Result<(), String> {
    if is_reserved_column_label(label) {
        return Err(format!("column label '{}' is reserved by the row model", label.trim()));
    }
    Ok(())
}
