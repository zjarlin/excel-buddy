mod commands;
mod models;

use commands::config::{delete_config, list_configs, load_config, open_data_dir, save_config};
use commands::examples::generate_example_files;
use commands::excel::{export_xlsx, parse_excel_full, parse_excel_preview, read_ledger_as_tsv};
use commands::similarity::compute_similarity;
use commands::template_fill::{fill_template, scan_template_placeholders};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            parse_excel_preview,
            parse_excel_full,
            export_xlsx,
            compute_similarity,
            save_config,
            load_config,
            list_configs,
            delete_config,
            open_data_dir,
            scan_template_placeholders,
            fill_template,
            generate_example_files,
            read_ledger_as_tsv,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
