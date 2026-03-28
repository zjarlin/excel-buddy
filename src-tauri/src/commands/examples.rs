use rust_xlsxwriter::{Format, Workbook, XlsxError};
use std::env;
use std::path::PathBuf;

/// Generate the two example xlsx files (台账示例.xlsx + 模板示例.xlsx) into a temp directory.
/// Returns a JSON object with both file paths.
#[tauri::command]
pub fn generate_example_files() -> Result<ExampleFiles, String> {
    let dir = env::temp_dir().join("excel-buddy-examples");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建临时目录失败: {}", e))?;

    let ledger_path = dir.join("台账示例.xlsx");
    let template_path = dir.join("模板示例.xlsx");

    generate_ledger_example(&ledger_path).map_err(|e| format!("生成台账示例失败: {}", e))?;
    generate_template_example(&template_path).map_err(|e| format!("生成模板示例失败: {}", e))?;

    Ok(ExampleFiles {
        ledger_path: ledger_path.to_string_lossy().to_string(),
        template_path: template_path.to_string_lossy().to_string(),
    })
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ExampleFiles {
    pub ledger_path: String,
    pub template_path: String,
}

/// 台账示例.xlsx — the unified data table that users paste from.
/// Columns: projectName, name, 二维字段1, 二维字段2, 二维字段3
/// Two records with continuation rows.
fn generate_ledger_example(path: &PathBuf) -> Result<(), XlsxError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("数据台账")?;

    let header_fmt = Format::new().set_bold().set_background_color(0x4472C4).set_font_color(0xFFFFFF);
    let context_fmt = Format::new().set_background_color(0xD6E4F0);
    let list_fmt = Format::new().set_background_color(0xFFF2CC);

    // Headers
    let headers = ["工程名称", "负责人", "检测项目", "检测结果", "备注"];
    for (c, h) in headers.iter().enumerate() {
        ws.write_string_with_format(0, c as u16, *h, &header_fmt)?;
        ws.set_column_width(c as u16, 14)?;
    }

    // Record 1: 华耀城一期 (3 list rows)
    ws.write_string_with_format(1, 0, "华耀城一期", &context_fmt)?;
    ws.write_string_with_format(1, 1, "张三", &context_fmt)?;
    ws.write_string_with_format(1, 2, "混凝土强度", &list_fmt)?;
    ws.write_string_with_format(1, 3, "合格", &list_fmt)?;
    ws.write_string_with_format(1, 4, "C30", &list_fmt)?;

    // continuation row 1
    ws.write_string(2, 0, "")?;
    ws.write_string(2, 1, "")?;
    ws.write_string_with_format(2, 2, "钢筋拉伸", &list_fmt)?;
    ws.write_string_with_format(2, 3, "合格", &list_fmt)?;
    ws.write_string_with_format(2, 4, "HRB400", &list_fmt)?;

    // continuation row 2
    ws.write_string(3, 0, "")?;
    ws.write_string(3, 1, "")?;
    ws.write_string_with_format(3, 2, "防水试验", &list_fmt)?;
    ws.write_string_with_format(3, 3, "不合格", &list_fmt)?;
    ws.write_string_with_format(3, 4, "需返工", &list_fmt)?;

    // Record 2: 翠湖花园 (2 list rows)
    ws.write_string_with_format(4, 0, "翠湖花园", &context_fmt)?;
    ws.write_string_with_format(4, 1, "李四", &context_fmt)?;
    ws.write_string_with_format(4, 2, "回弹检测", &list_fmt)?;
    ws.write_string_with_format(4, 3, "合格", &list_fmt)?;
    ws.write_string_with_format(4, 4, "强度达标", &list_fmt)?;

    // continuation row
    ws.write_string(5, 0, "")?;
    ws.write_string(5, 1, "")?;
    ws.write_string_with_format(5, 2, "沉降观测", &list_fmt)?;
    ws.write_string_with_format(5, 3, "合格", &list_fmt)?;
    ws.write_string_with_format(5, 4, "≤2mm", &list_fmt)?;

    wb.save(path)?;
    Ok(())
}

/// 模板示例.xlsx — the template file with placeholder syntax.
/// Contains {工程名称}, {负责人} as 1d placeholders,
/// and {.检测记录.检测项目}, {.检测记录.检测结果}, {.检测记录.备注} as 2d collection placeholders.
fn generate_template_example(path: &PathBuf) -> Result<(), XlsxError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("检测报告")?;

    let title_fmt = Format::new().set_bold().set_font_size(16).set_align(rust_xlsxwriter::FormatAlign::Center);
    let label_fmt = Format::new().set_bold().set_background_color(0xE2EFDA);
    let placeholder_fmt = Format::new().set_font_color(0x0070C0).set_background_color(0xDDEBF7);
    let coll_header_fmt = Format::new().set_bold().set_background_color(0xFFF2CC);
    let coll_placeholder_fmt = Format::new().set_font_color(0xC55A11).set_background_color(0xFFF2CC);

    // Set column widths
    for c in 0..4u16 {
        ws.set_column_width(c, 18)?;
    }

    // Title row (merged)
    ws.merge_range(0, 0, 0, 3, "工程检测报告", &title_fmt)?;

    // Row 1: 工程名称
    ws.write_string_with_format(1, 0, "工程名称", &label_fmt)?;
    ws.write_string_with_format(1, 1, "{工程名称}", &placeholder_fmt)?;
    ws.write_string_with_format(1, 2, "负责人", &label_fmt)?;
    ws.write_string_with_format(1, 3, "{负责人}", &placeholder_fmt)?;

    // Row 2: blank separator
    ws.write_string(2, 0, "")?;

    // Row 3: collection header
    ws.write_string_with_format(3, 0, "序号", &coll_header_fmt)?;
    ws.write_string_with_format(3, 1, "检测项目", &coll_header_fmt)?;
    ws.write_string_with_format(3, 2, "检测结果", &coll_header_fmt)?;
    ws.write_string_with_format(3, 3, "备注", &coll_header_fmt)?;

    // Row 4: collection data row (placeholders)
    ws.write_string_with_format(4, 0, "1", &coll_placeholder_fmt)?;
    ws.write_string_with_format(4, 1, "{.检测记录.检测项目}", &coll_placeholder_fmt)?;
    ws.write_string_with_format(4, 2, "{.检测记录.检测结果}", &coll_placeholder_fmt)?;
    ws.write_string_with_format(4, 3, "{.检测记录.备注}", &coll_placeholder_fmt)?;

    // Row 5: signature area
    ws.write_string(6, 0, "")?;
    ws.write_string_with_format(7, 0, "签字:", &label_fmt)?;
    ws.write_string(7, 1, "__________")?;
    ws.write_string_with_format(7, 2, "日期:", &label_fmt)?;
    ws.write_string(7, 3, "__________")?;

    wb.save(path)?;
    Ok(())
}
