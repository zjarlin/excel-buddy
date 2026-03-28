use crate::models::TemplateConfig;
use std::collections::HashMap;
use tauri::{AppHandle, Manager};
use tauri_plugin_store::StoreExt;

const STORE_PATH: &str = "config.json";
const TEMPLATES_KEY: &str = "templates";

fn load_all(app: &AppHandle) -> Result<HashMap<String, TemplateConfig>, String> {
    let store = app
        .store(STORE_PATH)
        .map_err(|e| format!("Failed to open store: {}", e))?;
    match store.get(TEMPLATES_KEY) {
        Some(val) => serde_json::from_value(val.clone())
            .map_err(|e| format!("Failed to deserialize templates: {}", e)),
        None => Ok(HashMap::new()),
    }
}

fn persist_all(app: &AppHandle, map: &HashMap<String, TemplateConfig>) -> Result<(), String> {
    let store = app
        .store(STORE_PATH)
        .map_err(|e| format!("Failed to open store: {}", e))?;
    let json_val =
        serde_json::to_value(map).map_err(|e| format!("Failed to serialize templates: {}", e))?;
    store.set(TEMPLATES_KEY, json_val);
    store
        .save()
        .map_err(|e| format!("Failed to save store: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn save_config(app: AppHandle, config: TemplateConfig) -> Result<(), String> {
    let mut map = load_all(&app)?;
    map.insert(config.name.clone(), config);
    persist_all(&app, &map)
}

#[tauri::command]
pub fn load_config(app: AppHandle, name: String) -> Result<Option<TemplateConfig>, String> {
    let map = load_all(&app)?;
    Ok(map.get(&name).cloned())
}

#[tauri::command]
pub fn list_configs(app: AppHandle) -> Result<Vec<TemplateConfig>, String> {
    let map = load_all(&app)?;
    Ok(map.into_values().collect())
}

#[tauri::command]
pub fn delete_config(app: AppHandle, name: String) -> Result<(), String> {
    let mut map = load_all(&app)?;
    map.remove(&name);
    persist_all(&app, &map)
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle) -> Result<String, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;

    if !data_dir.exists() {
        std::fs::create_dir_all(&data_dir)
            .map_err(|e| format!("Failed to create data dir: {}", e))?;
    }

    let path_str = data_dir.to_string_lossy().to_string();

    #[cfg(target_os = "macos")]
    std::process::Command::new("open")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| format!("Failed to open Finder: {}", e))?;

    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| format!("Failed to open Explorer: {}", e))?;

    #[cfg(target_os = "linux")]
    std::process::Command::new("xdg-open")
        .arg(&data_dir)
        .spawn()
        .map_err(|e| format!("Failed to open file manager: {}", e))?;

    Ok(path_str)
}
