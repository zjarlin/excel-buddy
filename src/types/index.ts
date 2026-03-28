export interface ExcelPreview {
  sheet_names: string[];
  rows: string[][];
  current_sheet: string;
}

export interface ParsedSheet {
  file_name: string;
  sheet_name: string;
  headers: string[];
  rows: string[][];
}

export type MatchType = "Exact" | "Similar" | "Unmatched";

export interface Candidate {
  header: string;
  similarity: number;
}

export interface ColumnMatch {
  standard_header: string;
  matched_header: string | null;
  similarity: number;
  match_type: MatchType;
  candidates: Candidate[];
}

export interface SimilarityResult {
  matches: ColumnMatch[];
  extra_columns: string[];
}

export interface TemplateConfig {
  name: string;
  file_path: string;
  header_row: number;
  headers: string[];
}

export interface ExportRow {
  values: string[];
}

export interface ExportRequest {
  headers: string[];
  rows: ExportRow[];
  output_path: string;
}

export type ExtraColumnPolicy = "enrich" | "discard" | "metadata";

export interface ExtraColumnDecision {
  column: string;
  policy: ExtraColumnPolicy;
}

export interface ImportedFile {
  file_path: string;
  file_name: string;
  sheets: ParsedSheet[];
}

export interface ColumnMappingEntry {
  standard_header: string;
  mapped_to: string | null;
  match_type: MatchType;
  candidates: Candidate[];
}

/**
 * How a standard header gets its value for a given header-group.
 * - "column"      → mapped from a user column header
 * - "manual"      → user types a fixed value
 * - "workbook"    → filled with the workbook (file) name
 * - "sheet"       → filled with the sheet name
 * - "none"        → leave blank
 */
export type MappingSourceType = "column" | "manual" | "workbook" | "sheet" | "none";

export interface MappingSource {
  type: MappingSourceType;
  /** column header name (when type="column") or literal text (when type="manual") */
  value: string;
  match_type: MatchType;
  candidates: Candidate[];
}

/** A group of sheets that share the same header structure */
export interface HeaderGroup {
  /** unique key = sorted headers joined */
  key: string;
  headers: string[];
  sheets: { file: ImportedFile; sheet: ParsedSheet }[];
}

/** Per-group mapping: for each standard header, how to fill it */
export interface GroupMapping {
  groupKey: string;
  mappings: Record<string, MappingSource>;
}

// ─── Template Fill types ─────────────────────────────────────────

export type PlaceholderKind = "Single" | "Collection";

export interface PlaceholderInfo {
  raw: string;
  kind: PlaceholderKind;
  collection_name: string | null;
  field_path: string;
  row: number;
  col: number;
}

export interface MergedRegion {
  start_row: number;
  start_col: number;
  end_row: number;
  end_col: number;
}

export interface ScanResult {
  placeholders: PlaceholderInfo[];
  unique_fields: string[];
  preview_rows: string[][];
  merged_regions: MergedRegion[];
  sheet_names: string[];
  current_sheet: string;
}

export interface FillRequest {
  template_path: string;
  template_sheet: string | null;
  /** JSON Array of 1d context records. Each element → one output file. */
  context_json: string;
  /** Optional: JSON Object of 2d collections keyed by name.
   *  e.g. {"samples": [{...}, {...}]} */
  list_json: string | null;
  /** Directory to save filled files */
  output_dir: string;
  /** Optional: field name from context to use in output file name */
  file_name_field: string | null;
  /** Optional: base index for sequential file naming (0-based) */
  record_index: number | null;
}

export interface FillResult {
  output_paths: string[];
  total_records: number;
  filled_fields_per_record: number;
}
