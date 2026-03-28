use calamine::{open_workbook, Data, Range, Reader, Xlsx};
use regex::Regex;
use serde_json::Value;
use std::collections::HashSet;
use std::path::Path;

use crate::models::{
    FillRequest, FillResult, MergedRegion, PlaceholderInfo, PlaceholderKind, ScanResult,
};

// ─── calamine helpers ────────────────────────────────────────────

fn cell_to_string(val: &Data) -> String {
    match val {
        Data::Empty => String::new(),
        Data::String(s) => s.clone(),
        Data::Float(f) => {
            if *f == (*f as i64) as f64 {
                format!("{}", *f as i64)
            } else {
                format!("{}", f)
            }
        }
        Data::Int(i) => format!("{}", i),
        Data::Bool(b) => format!("{}", b),
        Data::Error(e) => format!("{:?}", e),
        Data::DateTime(dt) => format!("{}", dt),
        Data::DateTimeIso(s) => s.clone(),
        Data::DurationIso(s) => s.clone(),
    }
}

fn build_grid(range: &Range<Data>) -> Vec<Vec<String>> {
    let (row_count, col_count) = range.get_size();
    if row_count == 0 || col_count == 0 {
        return vec![];
    }
    let mut grid: Vec<Vec<String>> = Vec::with_capacity(row_count);
    for r in 0..row_count {
        let mut row = Vec::with_capacity(col_count);
        for c in 0..col_count {
            let val = range
                .get_value((r as u32, c as u32))
                .map(|v| cell_to_string(v))
                .unwrap_or_default();
            row.push(val);
        }
        grid.push(row);
    }
    grid
}

/// Raw calamine merged regions → (row_range, col_range)
fn get_xlsx_merges(
    workbook: &mut Xlsx<std::io::BufReader<std::fs::File>>,
    sheet_name: &str,
) -> Vec<(std::ops::Range<u32>, std::ops::Range<u32>)> {
    if workbook.load_merged_regions().is_err() {
        return vec![];
    }
    workbook
        .merged_regions_by_sheet(sheet_name)
        .into_iter()
        .map(|(_sheet, _name, dim)| (dim.start.0..dim.end.0 + 1, dim.start.1..dim.end.1 + 1))
        .collect()
}

/// Convert calamine merges to our MergedRegion type for frontend
fn merges_to_regions(
    merges: &[(std::ops::Range<u32>, std::ops::Range<u32>)],
) -> Vec<MergedRegion> {
    merges
        .iter()
        .map(|(rr, cr)| MergedRegion {
            start_row: rr.start,
            start_col: cr.start,
            end_row: rr.end.saturating_sub(1),
            end_col: cr.end.saturating_sub(1),
        })
        .collect()
}

// ─── placeholder parsing ─────────────────────────────────────────

fn parse_placeholder(raw: &str) -> Option<(PlaceholderKind, Option<String>, String)> {
    let inner = raw.trim_start_matches('{').trim_end_matches('}').trim();
    if inner.is_empty() {
        return None;
    }

    if inner.starts_with('.') {
        let path = &inner[1..];
        let parts: Vec<&str> = path.split('.').filter(|s| !s.is_empty()).collect();
        if parts.is_empty() {
            return None;
        }

        // Support both syntaxes:
        // 1) {.collection.field}
        // 2) {.field}  -> implicit _default collection
        let (collection_name, field_path) = if parts.len() == 1 {
            ("_default".to_string(), parts[0].to_string())
        } else {
            (parts[0].to_string(), parts[1..].join("."))
        };

        Some((PlaceholderKind::Collection, Some(collection_name), field_path))
    } else {
        Some((PlaceholderKind::Single, None, inner.to_string()))
    }
}

fn scan_placeholders_from_grid(grid: &[Vec<String>]) -> Vec<PlaceholderInfo> {
    let re = Regex::new(r"\{([^}]+)\}").unwrap();
    let mut results = Vec::new();
    for (row_idx, row) in grid.iter().enumerate() {
        for (col_idx, cell) in row.iter().enumerate() {
            for cap in re.captures_iter(cell) {
                let raw = cap[0].to_string();
                if let Some((kind, collection_name, field_path)) = parse_placeholder(&raw) {
                    results.push(PlaceholderInfo {
                        raw,
                        kind,
                        collection_name,
                        field_path,
                        row: row_idx as u32,
                        col: col_idx as u16,
                    });
                }
            }
        }
    }
    results
}

fn deduplicate_fields(placeholders: &[PlaceholderInfo]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut unique = Vec::new();
    for p in placeholders {
        if seen.insert(p.raw.clone()) {
            unique.push(p.raw.clone());
        }
    }
    unique
}

// ─── JSON helpers ────────────────────────────────────────────────

fn resolve_json_path(data: &Value, path: &str) -> String {
    if path.is_empty() {
        return value_to_string(data);
    }
    let parts: Vec<&str> = path.split('.').collect();
    let mut current = data;
    for part in &parts {
        match current {
            Value::Object(map) => {
                if let Some(v) = map.get(*part) {
                    current = v;
                } else {
                    return String::new();
                }
            }
            _ => return String::new(),
        }
    }
    value_to_string(current)
}

fn value_to_string(val: &Value) -> String {
    match val {
        Value::Null => String::new(),
        Value::Bool(b) => format!("{}", b),
        Value::Number(n) => format!("{}", n),
        Value::String(s) => s.clone(),
        Value::Array(_) | Value::Object(_) => serde_json::to_string(val).unwrap_or_default(),
    }
}

// ─── scan command ────────────────────────────────────────────────

#[tauri::command]
pub fn scan_template_placeholders(
    file_path: String,
    sheet_name: Option<String>,
) -> Result<ScanResult, String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err(format!("File not found: {}", file_path));
    }

    let mut workbook: Xlsx<_> =
        open_workbook(path).map_err(|e| format!("Failed to open workbook: {}", e))?;

    let sheet_names = workbook.sheet_names().to_vec();
    if sheet_names.is_empty() {
        return Err("Workbook has no sheets".to_string());
    }

    let target_sheet = sheet_name.unwrap_or_else(|| sheet_names[0].clone());

    let merges = get_xlsx_merges(&mut workbook, &target_sheet);
    let range = workbook
        .worksheet_range(&target_sheet)
        .map_err(|e| format!("Failed to read sheet '{}': {}", target_sheet, e))?;

    let grid = build_grid(&range);
    let placeholders = scan_placeholders_from_grid(&grid);
    let unique_fields = deduplicate_fields(&placeholders);
    let merged_regions = merges_to_regions(&merges);

    Ok(ScanResult {
        placeholders,
        unique_fields,
        preview_rows: grid,
        merged_regions,
        sheet_names,
        current_sheet: target_sheet,
    })
}

// ─── fill command ────────────────────────────────────────────────
//
// context_json: JSON Array — each element is a 1d record (key-value).
//   Each record produces one output file.
//   {key} placeholders are replaced from this record.
//
// list_json (optional): JSON Object keyed by collection name.
//   e.g. {"samples": [{...}, {...}]}
//   {.samples.品种} placeholders are filled row-by-row.
//   The row containing collection placeholders is duplicated N times.
//
// For each record we open the template via umya-spreadsheet (preserving
// all formatting, merged cells, styles, images, etc.), replace
// placeholders, and save to output_dir.

#[tauri::command]
pub fn fill_template(request: FillRequest) -> Result<FillResult, String> {
    let ctx_data: Value = serde_json::from_str(&request.context_json)
        .map_err(|e| format!("Invalid context_json: {}", e))?;

    let records = match &ctx_data {
        Value::Array(arr) => arr.clone(),
        Value::Object(_) => vec![ctx_data.clone()],
        _ => return Err("context_json 必须是一个 JSON 数组".to_string()),
    };

    if records.is_empty() {
        return Err("数据列表为空".to_string());
    }

    // Parse optional list data (2d collections)
    let list_data: Option<Value> = if let Some(ref lj) = request.list_json {
        let v: Value =
            serde_json::from_str(lj).map_err(|e| format!("Invalid list_json: {}", e))?;
        Some(v)
    } else {
        None
    };

    let template_path = Path::new(&request.template_path);
    if !template_path.exists() {
        return Err(format!("Template not found: {}", request.template_path));
    }

    let output_dir = Path::new(&request.output_dir);
    if !output_dir.exists() {
        std::fs::create_dir_all(output_dir)
            .map_err(|e| format!("Failed to create output directory: {}", e))?;
    }

    let re = Regex::new(r"\{([^}]+)\}").unwrap();
    let template_stem = template_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("filled");

    // Determine target sheet
    let target_sheet = {
        let cal_wb: Xlsx<_> = open_workbook(template_path)
            .map_err(|e| format!("Failed to open template: {}", e))?;
        let names = cal_wb.sheet_names().to_vec();
        request
            .template_sheet
            .clone()
            .unwrap_or_else(|| names.first().cloned().unwrap_or_default())
    };

    // Count unique placeholders
    let filled_fields_per_record = {
        let mut cal_wb: Xlsx<_> = open_workbook(template_path)
            .map_err(|e| format!("Failed to open template: {}", e))?;
        let merges = get_xlsx_merges(&mut cal_wb, &target_sheet);
        let range = cal_wb
            .worksheet_range(&target_sheet)
            .map_err(|e| format!("Failed to read sheet: {}", e))?;
        let grid = build_grid(&range);
        // Expand merged values for placeholder scanning
        let mut full_grid = grid;
        for (rr, cr) in &merges {
            let sr = rr.start as usize;
            let sc = cr.start as usize;
            if sr < full_grid.len() && sc < full_grid[sr].len() {
                let val = full_grid[sr][sc].clone();
                for r in rr.clone() {
                    for c in cr.clone() {
                        let r = r as usize;
                        let c = c as usize;
                        if r < full_grid.len() && c < full_grid[r].len() {
                            full_grid[r][c] = val.clone();
                        }
                    }
                }
            }
        }
        let phs = scan_placeholders_from_grid(&full_grid);
        deduplicate_fields(&phs).len()
    };

    let mut output_paths: Vec<String> = Vec::new();

    let base_index = request.record_index.unwrap_or(0);

    for (idx, record) in records.iter().enumerate() {
        let global_idx = base_index + idx;
        let suffix = if let Some(ref field) = request.file_name_field {
            let val = resolve_json_path(record, field);
            if val.is_empty() {
                format!("{}", global_idx + 1)
            } else {
                val.replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_")
            }
        } else {
            format!("{}", global_idx + 1)
        };
        let out_name = format!("{}_{}.xlsx", template_stem, suffix);
        let out_path = output_dir.join(&out_name);

        // Open template with umya-spreadsheet
        let mut book = umya_spreadsheet::reader::xlsx::read(template_path)
            .map_err(|e| format!("Failed to open template with umya: {}", e))?;

        let sheet = book
            .get_sheet_by_name_mut(&target_sheet)
            .ok_or_else(|| format!("Sheet '{}' not found", target_sheet))?;

        let (max_row, max_col) = sheet.get_highest_column_and_row();

        // Determine which field names are "list fields" (from _default collection)
        // so Phase 1 knows to skip them on expandable rows.
        let default_list_fields: HashSet<String> = if let Some(ref ld) = list_data {
            if let Some(Value::Array(arr)) = ld.get("_default") {
                if let Some(Value::Object(first)) = arr.first() {
                    first.keys().cloned().collect()
                } else {
                    HashSet::new()
                }
            } else {
                HashSet::new()
            }
        } else {
            HashSet::new()
        };
        let has_default_list = !default_list_fields.is_empty();

        // Re-open original template for Phase 2 scanning (before any modifications)
        let mut orig_book = umya_spreadsheet::reader::xlsx::read(template_path)
            .map_err(|e| format!("Failed to re-open template: {}", e))?;
        let orig_sheet = orig_book
            .get_sheet_by_name_mut(&target_sheet)
            .ok_or_else(|| format!("Sheet '{}' not found", target_sheet))?;

        // --- Pre-scan: find expandable rows BEFORE modifying the sheet ---
        // collection_rows: (row_number, collection_name)
        let mut collection_rows: Vec<(u32, String)> = Vec::new();
        let mut expandable_row_set = HashSet::new();
        for r in 1..=max_row {
            for c in 1..=max_col {
                if let Some(cell) = orig_sheet.get_cell((c, r)) {
                    let cell_val = cell.get_value().to_string();
                    for cap in re.captures_iter(&cell_val) {
                        let raw = &cap[0];
                        if let Some((kind, coll_name, field_path)) = parse_placeholder(raw) {
                            match kind {
                                PlaceholderKind::Collection => {
                                    if let Some(cname) = coll_name {
                                        if expandable_row_set.insert(r) {
                                            collection_rows.push((r, cname));
                                        }
                                    }
                                }
                                PlaceholderKind::Single => {
                                    // For _default collection: if this {field} matches a
                                    // list column name, mark this row as expandable
                                    if has_default_list
                                        && default_list_fields.contains(&field_path)
                                        && expandable_row_set.insert(r)
                                    {
                                        collection_rows
                                            .push((r, "_default".to_string()));
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // --- Phase 1: Replace simple {key} placeholders ---
        // Skip list-field placeholders on expandable rows (Phase 2 handles them)
        let mut cells_to_update: Vec<(u32, u32, String)> = Vec::new();
        for r in 1..=max_row {
            for c in 1..=max_col {
                if let Some(cell) = sheet.get_cell((c, r)) {
                    let cell_val = cell.get_value().to_string();
                    if cell_val.contains('{') && re.is_match(&cell_val) {
                        let is_expandable_row = expandable_row_set.contains(&r);
                        let new_val = re
                            .replace_all(&cell_val, |caps: &regex::Captures| {
                                let raw = &caps[0];
                                if let Some((kind, coll_name, field_path)) = parse_placeholder(raw)
                                {
                                    match kind {
                                        PlaceholderKind::Single => {
                                            // If this field is a list field on an expandable row,
                                            // leave it for Phase 2
                                            if is_expandable_row
                                                && has_default_list
                                                && default_list_fields.contains(&field_path)
                                            {
                                                return raw.to_string();
                                            }
                                            resolve_json_path(record, &field_path)
                                        }
                                        PlaceholderKind::Collection => {
                                            // Leave for Phase 2
                                            if is_expandable_row {
                                                return raw.to_string();
                                            }
                                            // Fallback: try first item
                                            if let Some(ref ld) = list_data {
                                                let cname =
                                                    coll_name.as_deref().unwrap_or_default();
                                                if let Some(Value::Array(arr)) = ld.get(cname) {
                                                    if let Some(first) = arr.first() {
                                                        return resolve_json_path(
                                                            first,
                                                            &field_path,
                                                        );
                                                    }
                                                }
                                            }
                                            String::new()
                                        }
                                    }
                                } else {
                                    raw.to_string()
                                }
                            })
                            .to_string();
                        if new_val != cell_val {
                            cells_to_update.push((r, c, new_val));
                        }
                    }
                }
            }
        }

        // Apply simple replacements
        for (r, c, val) in &cells_to_update {
            sheet.get_cell_mut((*c, *r)).set_value_string(val);
        }

        // --- Phase 2: Handle collection row expansion ---
        if let Some(ref ld) = list_data {
            // Process from bottom to top to keep row indices stable
            collection_rows.sort_by(|a, b| b.0.cmp(&a.0));
            for (orig_row, coll_name) in &collection_rows {
                if let Some(Value::Array(items)) = ld.get(coll_name.as_str()) {
                    if items.is_empty() {
                        continue;
                    }

                    let is_default = coll_name == "_default";

                    // Insert (items.len() - 1) new rows below orig_row
                    if items.len() > 1 {
                        let insert_count = items.len() - 1;
                        let insert_at = *orig_row + 1;
                        for _ in 0..insert_count {
                            sheet.insert_new_row(&insert_at, &1);
                        }
                    }

                    // Fill all rows for this collection
                    for (item_idx, item) in items.iter().enumerate() {
                        let target_row = *orig_row + item_idx as u32;
                        for c in 1..=max_col {
                            let template_val = if let Some(cell) =
                                orig_sheet.get_cell((c, *orig_row))
                            {
                                cell.get_value().to_string()
                            } else {
                                continue;
                            };

                            if !template_val.contains('{') {
                                // Copy static content to new rows
                                if item_idx > 0 {
                                    sheet
                                        .get_cell_mut((c, target_row))
                                        .set_value_string(&template_val);
                                }
                                continue;
                            }

                            let filled = re
                                .replace_all(&template_val, |caps: &regex::Captures| {
                                    let raw = &caps[0];
                                    if let Some((kind, _, field_path)) = parse_placeholder(raw) {
                                        match kind {
                                            PlaceholderKind::Single => {
                                                // For _default: if field matches list data, use item
                                                if is_default
                                                    && default_list_fields.contains(&field_path)
                                                {
                                                    resolve_json_path(item, &field_path)
                                                } else {
                                                    resolve_json_path(record, &field_path)
                                                }
                                            }
                                            PlaceholderKind::Collection => {
                                                resolve_json_path(item, &field_path)
                                            }
                                        }
                                    } else {
                                        raw.to_string()
                                    }
                                })
                                .to_string();

                            sheet
                                .get_cell_mut((c, target_row))
                                .set_value_string(&filled);
                        }
                    }
                }
            }
        }

        // Save
        umya_spreadsheet::writer::xlsx::write(&book, &out_path)
            .map_err(|e| format!("Failed to save filled file: {}", e))?;

        output_paths.push(out_path.to_string_lossy().to_string());
    }

    Ok(FillResult {
        output_paths,
        total_records: records.len(),
        filled_fields_per_record,
    })
}
