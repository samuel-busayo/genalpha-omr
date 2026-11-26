use serde::Serialize;
use std::path::PathBuf;
use tauri::{Emitter, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppRuntimeInfo {
    version: String,
    platform: &'static str,
    is_desktop: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct InAppDownloadEvent {
    file_name: String,
    path: String,
    success: bool,
}

fn sanitize_filename(raw: &str) -> String {
    let base = raw
        .rsplit(|c| c == '/' || c == '\\')
        .next()
        .unwrap_or("genalpha-omr-file.pdf");
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "genalpha-omr-file.pdf".to_string()
    } else {
        trimmed.to_string()
    }
}

fn resolve_suite_downloads_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().app_local_data_dir())
        .map_err(|e| format!("Failed to locate Downloads directory: {e}"))?;
    let suite_dir = base_dir.join("GenAlphaOMR");
    std::fs::create_dir_all(&suite_dir)
        .map_err(|e| format!("Failed to prepare Downloads/GenAlphaOMR directory: {e}"))?;
    Ok(suite_dir)
}

fn decode_base64_bytes(input: &str) -> Result<Vec<u8>, String> {
    let cleaned = input
        .split_once(',')
        .map(|(_, b64)| b64)
        .unwrap_or(input);

    let mut out = Vec::with_capacity((cleaned.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;

    for b in cleaned.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            b'=' => break,
            b' ' | b'\n' | b'\r' | b'\t' => continue,
            _ => return Err("Invalid base64 character in file payload.".to_string()),
        };
        buf = (buf << 6) | u32::from(val);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn unique_target_path(dir: &PathBuf, filename: &str) -> PathBuf {
    let clean = sanitize_filename(filename);
    let initial = dir.join(&clean);
    if !initial.exists() {
        return initial;
    }

    let (stem, ext) = match clean.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (clean, String::new()),
    };

    for idx in 1..=999 {
        let candidate = dir.join(format!("{stem} ({idx}){ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    initial
}

#[tauri::command]
fn get_app_runtime_info(app: tauri::AppHandle) -> AppRuntimeInfo {
    let platform = if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "linux") {
        "linux"
    } else {
        "desktop"
    };

    let is_desktop = !(cfg!(target_os = "android") || cfg!(target_os = "ios"));

    AppRuntimeInfo {
        version: app.package_info().version.to_string(),
        platform,
        is_desktop,
    }
}

#[tauri::command]
fn save_download_file(
    app: tauri::AppHandle,
    filename: String,
    data_base64: String,
) -> Result<String, String> {
    let bytes = decode_base64_bytes(&data_base64)?;
    if bytes.is_empty() {
        return Err("Refusing to write empty download file.".to_string());
    }
    let dir = resolve_suite_downloads_dir(&app)?;
    let target_path = unique_target_path(&dir, &filename);
    std::fs::write(&target_path, &bytes)
        .map_err(|e| format!("Failed to save file '{}': {e}", target_path.display()))?;
    let path_str = target_path.to_string_lossy().to_string();
    let _ = app.emit(
        "omr://download-finished",
        InAppDownloadEvent {
            file_name: sanitize_filename(&filename),
            path: path_str.clone(),
            success: true,
        },
    );
    Ok(path_str)
}

#[tauri::command]
fn open_in_app_browser(
    app: tauri::AppHandle,
    url: String,
    title: Option<String>,
) -> Result<(), String> {
    let parsed: tauri::Url = url
        .trim()
        .parse()
        .map_err(|e| format!("Invalid URL for in-app browser: {e}"))?;

    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Only http:// and https:// URLs can open inside the built-in browser.".into());
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let window_title = title
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .unwrap_or_else(|| "GenAlpha OMR — In-App Portal".to_string());

        if let Some(existing) = app.get_webview_window("inapp-browser") {
            let _ = existing.set_title(&window_title);
            let _ = existing.navigate(parsed);
            let _ = existing.show();
            let _ = existing.set_focus();
            return Ok(());
        }

        let app_for_dl = app.clone();
        tauri::WebviewWindowBuilder::new(
            &app,
            "inapp-browser",
            tauri::WebviewUrl::External(parsed),
        )
        .title(&window_title)
        .inner_size(1160.0, 800.0)
        .min_inner_size(420.0, 560.0)
        .center()
        .on_download(move |_webview, event| match event {
            tauri::webview::DownloadEvent::Requested { url: dl_url, destination } => {
                let raw_name = dl_url
                    .path_segments()
                    .and_then(|s| s.last())
                    .filter(|s| !s.is_empty())
                    .unwrap_or("genalpha-omr-download.pdf");
                if let Ok(dir) = resolve_suite_downloads_dir(&app_for_dl) {
                    *destination = unique_target_path(&dir, raw_name);
                }
                true
            }
            tauri::webview::DownloadEvent::Finished {
                url: _,
                path,
                success,
            } => {
                let resolved_path = path
                    .as_ref()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();
                let file_name = path
                    .as_ref()
                    .and_then(|p| p.file_name())
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "download".to_string());
                let _ = app_for_dl.emit(
                    "omr://download-finished",
                    InAppDownloadEvent {
                        file_name,
                        path: resolved_path,
                        success,
                    },
                );
                true
            }
            _ => true,
        })
        .build()
        .map_err(|e| format!("Failed to open built-in portal browser: {e}"))?;

        return Ok(());
    }

    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, title);
        Err("USE_MOBILE_NATIVE_BRIDGE".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|_app| {
            #[cfg(target_os = "windows")]
            if let Some(main_window) = _app.get_webview_window("main") {
                let _ = main_window.with_webview(|platform_webview| {
                    use webview2_com::Microsoft::Web::WebView2::Win32::{
                        COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CAMERA,
                        COREWEBVIEW2_PERMISSION_STATE_ALLOW,
                    };
                    use webview2_com::PermissionRequestedEventHandler;

                    unsafe {
                        if let Ok(webview) = platform_webview.controller().CoreWebView2() {
                            let mut token: i64 = 0;
                            let _ = webview.add_PermissionRequested(
                                &PermissionRequestedEventHandler::create(Box::new(|_, args| {
                                    let Some(args) = args else {
                                        return Ok(());
                                    };
                                    let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                                    args.PermissionKind(&mut kind)?;
                                    if kind == COREWEBVIEW2_PERMISSION_KIND_CAMERA {
                                        args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
                                    }
                                    Ok(())
                                })),
                                &mut token,
                            );
                        }
                    }
                });
            }
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            get_app_runtime_info,
            save_download_file,
            open_in_app_browser
        ])
        .run(tauri::generate_context!())
        .expect("error while running GenAlpha OMR application");
}
