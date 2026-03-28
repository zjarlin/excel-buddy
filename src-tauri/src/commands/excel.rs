use calamine::{open_workbook, Data, Range, Reader, Xls, Xlsx};
use std::path::Path;

use crate::models::{ExcelPreview, ExportRequest, ParsedSheet};

fn expand_merged_cells(
    range: &Range<Data>,
    merges: &[(std::ops::Range<u32>, std::ops::Range<u32>)],
) -> Vec<Vec<String>> {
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

    for (row_range, col_range) in merges {
        let start_r = row_range.start as usize;
        let start_c = col_range.start as usize;
        if start_r < row_count && start_c < col_count {
            let val = grid[start_r][start_c].clone();
            for r in row_range.clone() {
                for c in col_range.clone() {
                    let r = r as usize;
                    let c = c as usize;
                    if r < row_count && c < col_count && (r != start_r || c != start_c) {
                        grid[r][c] = val.clone();
                    }
                }
            }
        }
    }

    grid
}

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

fn is_xls(path: &Path) -> bool {
    path.extension()
        .map(|ext| ext.eq_ignore_ascii_case("xls"))
        .unwrap_or(false)
}

#[tauri::command]
pub fn parse_excel_preview(
    file_path: String,
    sheet_name: Option<String>,
    max_rows: Option<usize>,
) -> Result<ExcelPreview, String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err(format!("File not found: {}", file_path));
    }

    if is_xls(path) {
        parse_preview_xls(path, sheet_name, max_rows)
    } else {
        parse_preview_xlsx(path, sheet_name, max_rows)
    }
}

fn parse_preview_xlsx(
    path: &Path,
    sheet_name: Option<String>,
    max_rows: Option<usize>,
) -> Result<ExcelPreview, String> {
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

    let mut grid = expand_merged_cells(&range, &merges);
    let limit = max_rows.unwrap_or(20);
    if grid.len() > limit {
        grid.truncate(limit);
    }

    Ok(ExcelPreview {
        sheet_names,
        rows: grid,
        current_sheet: target_sheet,
    })
}

fn parse_preview_xls(
    path: &Path,
    sheet_name: Option<String>,
    max_rows: Option<usize>,
) -> Result<ExcelPreview, String> {
    let mut workbook: Xls<_> =
        open_workbook(path).map_err(|e| format!("Failed to open workbook: {}", e))?;

    let sheet_names = workbook.sheet_names().to_vec();
    if sheet_names.is_empty() {
        return Err("Workbook has no sheets".to_string());
    }

    let target_sheet = sheet_name.unwrap_or_else(|| sheet_names[0].clone());

    let range = workbook
        .worksheet_range(&target_sheet)
        .map_err(|e| format!("Failed to read sheet '{}': {}", target_sheet, e))?;

    let mut grid = expand_merged_cells(&range, &[]);
    let limit = max_rows.unwrap_or(20);
    if grid.len() > limit {
        grid.truncate(limit);
    }

    Ok(ExcelPreview {
        sheet_names,
        rows: grid,
        current_sheet: target_sheet,
    })
}

#[tauri::command]
pub fn parse_excel_full(
    file_path: String,
    header_row: usize,
    sheet_name: Option<String>,
) -> Result<Vec<ParsedSheet>, String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err(format!("File not found: {}", file_path));
    }

    if is_xls(path) {
        parse_full_xls(path, &file_path, header_row, sheet_name)
    } else {
        parse_full_xlsx(path, &file_path, header_row, sheet_name)
    }
}

fn parse_full_xlsx(
    path: &Path,
    file_path: &str,
    header_row: usize,
    sheet_name: Option<String>,
) -> Result<Vec<ParsedSheet>, String> {
    let file_stem = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| file_path.to_string());

    let mut workbook: Xlsx<_> =
        open_workbook(path).map_err(|e| format!("Failed to open workbook: {}", e))?;

    let sheet_names = match sheet_name {
        Some(name) => vec![name],
        None => workbook.sheet_names().to_vec(),
    };

    let mut results = Vec::new();

    for sn in &sheet_names {
        let merges = get_xlsx_merges(&mut workbook, sn);
        let range = workbook
            .worksheet_range(sn)
            .map_err(|e| format!("Failed to read sheet '{}': {}", sn, e))?;

        let grid = expand_merged_cells(&range, &merges);
        if let Some(parsed) = extract_sheet_data(&grid, header_row, &file_stem, sn) {
            results.push(parsed);
        }
    }

    Ok(results)
}

fn parse_full_xls(
    path: &Path,
    file_path: &str,
    header_row: usize,
    sheet_name: Option<String>,
) -> Result<Vec<ParsedSheet>, String> {
    let file_stem = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| file_path.to_string());

    let mut workbook: Xls<_> =
        open_workbook(path).map_err(|e| format!("Failed to open workbook: {}", e))?;

    let sheet_names = match sheet_name {
        Some(name) => vec![name],
        None => workbook.sheet_names().to_vec(),
    };

    let mut results = Vec::new();

    for sn in &sheet_names {
        let range = workbook
            .worksheet_range(sn)
            .map_err(|e| format!("Failed to read sheet '{}': {}", sn, e))?;

        let grid = expand_merged_cells(&range, &[]);
        if let Some(parsed) = extract_sheet_data(&grid, header_row, &file_stem, sn) {
            results.push(parsed);
        }
    }

    Ok(results)
}

fn extract_sheet_data(
    grid: &[Vec<String>],
    header_row: usize,
    file_stem: &str,
    sheet_name: &str,
) -> Option<ParsedSheet> {
    if grid.is_empty() || header_row >= grid.len() {
        return None;
    }

    let headers: Vec<String> = grid[header_row]
        .iter()
        .map(|h| h.trim().to_string())
        .collect();

    let data_rows: Vec<Vec<String>> = grid[header_row + 1..]
        .iter()
        .filter(|row| row.iter().any(|cell| !cell.is_empty()))
        .cloned()
        .collect();

    Some(ParsedSheet {
        file_name: file_stem.to_string(),
        sheet_name: sheet_name.to_string(),
        headers,
        rows: data_rows,
    })
}

#[tauri::command]
pub fn export_xlsx(request: ExportRequest) -> Result<String, String> {
    use rust_xlsxwriter::Workbook;

    let mut workbook = Workbook::new();
    let worksheet = workbook
        .add_worksheet()
        .set_name("汇总数据")
        .map_err(|e| format!("Failed to create worksheet: {}", e))?;

    for (col, header) in request.headers.iter().enumerate() {
        worksheet
            .write_string(0, col as u16, header)
            .map_err(|e| format!("Failed to write header: {}", e))?;
    }

    for (row_idx, row) in request.rows.iter().enumerate() {
        for (col_idx, value) in row.values.iter().enumerate() {
            worksheet
                .write_string((row_idx + 1) as u32, col_idx as u16, value)
                .map_err(|e| format!("Failed to write cell: {}", e))?;
        }
    }

    workbook
        .save(&request.output_path)
        .map_err(|e| format!("Failed to save workbook: {}", e))?;

    Ok(request.output_path)
}

/// Read an Excel file (xlsx/xls) and return its contents as tab-separated text.
/// This allows the frontend to treat uploaded files identically to clipboard paste.
#[tauri::command]
pub fn read_ledger_as_tsv(
    file_path: String,
    sheet_name: Option<String>,
) -> Result<String, String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err(format!("File not found: {}", file_path));
    }

    let grid: Vec<Vec<String>>;

    if is_xls(path) {
        let mut wb: Xls<_> =
            open_workbook(path).map_err(|e| format!("Failed to open xls: {}", e))?;
        let names = wb.sheet_names().to_vec();
        let target = sheet_name.unwrap_or_else(|| names.first().cloned().unwrap_or_default());
        let range = wb
            .worksheet_range(&target)
            .map_err(|e| format!("Failed to read sheet '{}': {}", target, e))?;
        grid = build_plain_grid(&range);
    } else {
        let mut wb: Xlsx<_> =
            open_workbook(path).map_err(|e| format!("Failed to open xlsx: {}", e))?;
        let names = wb.sheet_names().to_vec();
        let target = sheet_name.unwrap_or_else(|| names.first().cloned().unwrap_or_default());
        let range = wb
            .worksheet_range(&target)
            .map_err(|e| format!("Failed to read sheet '{}': {}", target, e))?;
        grid = build_plain_grid(&range);
    }

    if grid.is_empty() {
        return Ok(String::new());
    }

    let tsv: String = grid
        .iter()
        .map(|row| row.join("\t"))
        .collect::<Vec<_>>()
        .join("\n");

    Ok(tsv)
}

fn build_plain_grid(range: &Range<Data>) -> Vec<Vec<String>> {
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
