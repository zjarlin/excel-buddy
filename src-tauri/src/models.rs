use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcelPreview {
    pub sheet_names: Vec<String>,
    pub rows: Vec<Vec<String>>,
    pub current_sheet: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedSheet {
    pub file_name: String,
    pub sheet_name: String,
    pub headers: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnMatch {
    pub standard_header: String,
    pub matched_header: Option<String>,
    pub similarity: f64,
    pub match_type: MatchType,
    pub candidates: Vec<Candidate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MatchType {
    Exact,
    Similar,
    Unmatched,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Candidate {
    pub header: String,
    pub similarity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SimilarityResult {
    pub matches: Vec<ColumnMatch>,
    pub extra_columns: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateConfig {
    pub name: String,
    pub file_path: String,
    pub header_row: usize,
    pub headers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportRow {
    pub values: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportRequest {
    pub headers: Vec<String>,
    pub rows: Vec<ExportRow>,
    pub output_path: String,
}

// ─── Template Fill models ────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PlaceholderKind {
    Single,
    Collection,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaceholderInfo {
    pub raw: String,
    pub kind: PlaceholderKind,
    /// For single: the key path, e.g. "name" or "user.name"
    /// For collection field: ("userlist", "name")
    pub collection_name: Option<String>,
    pub field_path: String,
    pub row: u32,
    pub col: u16,
}

/// A merged region for faithful template preview rendering
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MergedRegion {
    pub start_row: u32,
    pub start_col: u32,
    pub end_row: u32,
    pub end_col: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResult {
    /// All occurrences (for highlighting in preview)
    pub placeholders: Vec<PlaceholderInfo>,
    /// Deduplicated placeholder field names (for data binding UI)
    pub unique_fields: Vec<String>,
    /// Cell grid (row-major), merged cells expanded with value in top-left
    pub preview_rows: Vec<Vec<String>>,
    /// Merged regions for faithful colspan/rowspan rendering
    pub merged_regions: Vec<MergedRegion>,
    pub sheet_names: Vec<String>,
    pub current_sheet: String,
}

/// Fill request: context_json = 1d key-value (one per output file),
/// list_json = optional 2d collection for {.collection.field} placeholders.
/// context_json is a JSON Array — each element → one output file.
/// list_json is a JSON Object mapping collection_name → array of records.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FillRequest {
    pub template_path: String,
    pub template_sheet: Option<String>,
    /// JSON Array of 1d records. Each element = one output file.
    /// e.g. [{"工程部位":"A区","编号":"001"}, {"工程部位":"B区","编号":"002"}]
    pub context_json: String,
    /// Optional: JSON Object of 2d collections, keyed by collection name.
    /// e.g. {"samples": [{"品种":"C30","数量":"3"}, ...]}
    /// If null, no collection filling.
    pub list_json: Option<String>,
    /// Directory to save filled files
    pub output_dir: String,
    /// Optional: a field name from context to use in the output file name
    pub file_name_field: Option<String>,
    /// Optional: base index offset for sequential file naming (default 0).
    /// When the frontend calls fill_template once per record, this ensures
    /// unique filenames: record 0 → index 0, record 1 → index 1, etc.
    pub record_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FillResult {
    pub output_paths: Vec<String>,
    pub total_records: usize,
    pub filled_fields_per_record: usize,
}
