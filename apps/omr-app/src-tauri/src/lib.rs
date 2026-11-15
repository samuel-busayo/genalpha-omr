use serde::Serialize;

#[derive(Serialize)]
struct AppRuntimeInfo {
    version: String,
    platform: &'static str,
}

#[tauri::command]
fn get_app_runtime_info(app: tauri::AppHandle) -> AppRuntimeInfo {
    let platform = if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else {
        "mobile-preview"
    };

    AppRuntimeInfo {
        version: app.package_info().version.to_string(),
        platform,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![get_app_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running GenAlpha OMR application");
}
