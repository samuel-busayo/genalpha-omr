use serde::Serialize;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::io::Write;
use std::path::PathBuf;
use tauri::{Emitter, Manager};
use tauri_plugin_opener::OpenerExt;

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

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct UpdateDownloadProgressEvent {
    stage: String,
    percent: u8,
    received_bytes: u64,
    total_bytes: u64,
    file_path: Option<String>,
    file_name: Option<String>,
    error: Option<String>,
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
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let clean = url.trim();
    let parsed: tauri::Url = clean
        .parse()
        .map_err(|e| format!("Invalid URL for external browser: {e}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Only http:// and https:// URLs can be opened in browser.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| format!("Failed to open external browser: {e}"))?;
    Ok(())
}

#[tauri::command]
async fn download_and_install_update(
    app: tauri::AppHandle,
    url: String,
    filename: Option<String>,
) -> Result<String, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let parsed: tauri::Url = url
            .trim()
            .parse()
            .map_err(|e| format!("Invalid update URL: {e}"))?;
        if !matches!(parsed.scheme(), "http" | "https") {
            return Err("Only http:// and https:// URLs can download updates.".into());
        }

        let _ = app.emit(
            "omr://update-progress",
            UpdateDownloadProgressEvent {
                stage: "downloading".into(),
                percent: 0,
                received_bytes: 0,
                total_bytes: 0,
                file_path: None,
                file_name: filename.clone(),
                error: None,
            },
        );

        let client = tauri_plugin_http::reqwest::Client::builder()
            .redirect(tauri_plugin_http::reqwest::redirect::Policy::limited(8))
            .user_agent("GenAlphaOMR-Updater/1.0")
            .build()
            .map_err(|e| format!("Failed to initialize updater HTTP client: {e}"))?;

        let mut resp = client
            .get(parsed.clone())
            .send()
            .await
            .map_err(|e| format!("Failed to connect to update server: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("Update server returned HTTP {}", resp.status()));
        }

        let final_url_name = resp
            .url()
            .path_segments()
            .and_then(|s| s.last())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());

        let resolved_name = sanitize_filename(
            filename
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .or(final_url_name.as_deref())
                .unwrap_or("GenAlpha-OMR-Update.exe"),
        );

        let dir = resolve_suite_downloads_dir(&app)?;
        let target_path = unique_target_path(&dir, &resolved_name);
        let mut out_file = std::fs::File::create(&target_path)
            .map_err(|e| format!("Failed to create installer file: {e}"))?;

        let total_bytes = resp.content_length().unwrap_or(0);
        let mut received_bytes: u64 = 0;
        let mut last_percent: i16 = -1;

        while let Some(chunk) = resp
            .chunk()
            .await
            .map_err(|e| format!("Update download interrupted: {e}"))?
        {
            out_file
                .write_all(&chunk)
                .map_err(|e| format!("Failed saving installer bytes: {e}"))?;
            received_bytes += chunk.len() as u64;
            let pct: u8 = if total_bytes > 0 {
                ((received_bytes.saturating_mul(100)) / total_bytes).min(100) as u8
            } else {
                0
            };
            if i16::from(pct) != last_percent {
                last_percent = i16::from(pct);
                let _ = app.emit(
                    "omr://update-progress",
                    UpdateDownloadProgressEvent {
                        stage: "downloading".into(),
                        percent: pct,
                        received_bytes,
                        total_bytes,
                        file_path: None,
                        file_name: Some(resolved_name.clone()),
                        error: None,
                    },
                );
            }
        }
        out_file
            .flush()
            .map_err(|e| format!("Failed finalizing installer file: {e}"))?;

        let path_str = target_path.to_string_lossy().to_string();
        let _ = app.emit(
            "omr://update-progress",
            UpdateDownloadProgressEvent {
                stage: "ready".into(),
                percent: 100,
                received_bytes,
                total_bytes: if total_bytes > 0 { total_bytes } else { received_bytes },
                file_path: Some(path_str.clone()),
                file_name: Some(resolved_name.clone()),
                error: None,
            },
        );

        let _ = app.opener().open_path(&path_str, None::<&str>);
        return Ok(path_str);
    }

    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, url, filename);
        Err("USE_MOBILE_NATIVE_BRIDGE".to_string())
    }
}

#[tauri::command]
async fn open_in_app_browser(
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
        let target_for_fallback = parsed.to_string();
        let init_script = format!(
            r#"(function() {{
                try {{
                    var fallbackUrl = {fallback_json};
                    var paintFallbackCard = function() {{
                        try {{
                            var root = document.body || document.documentElement;
                            if (!root) return;
                            var existing = document.getElementById('ga-inapp-fallback-card');
                            if (existing) return;
                            var text = (document.body && document.body.innerText) ? document.body.innerText.trim() : '';
                            if (!text) {{
                                var banner = document.createElement('div');
                                banner.id = 'ga-inapp-fallback-card';
                                banner.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;padding:24px;z-index:2147483647;';
                                banner.innerHTML = '<div style="max-width:440px;text-align:center;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 10px 25px rgba(15,23,42,0.08);"><h3 style="margin:0 0 8px;font-size:16px;font-weight:800;color:#141f52;">Page Still Loading or Downloading</h3><p style="margin:0 0 16px;font-size:12px;color:#475569;line-height:1.5;">If this link triggered a file download or did not appear in-app, reload or open it in your system browser.</p><div style="display:flex;gap:8px;justify-content:center;"><button id="ga-reload-btn" style="padding:8px 14px;border-radius:10px;border:1px solid #cbd5e1;background:#f1f5f9;font-weight:700;font-size:12px;cursor:pointer;">Reload</button><a href="' + fallbackUrl + '" target="_blank" rel="noopener" style="padding:8px 14px;border-radius:10px;background:#141f52;color:#fff;text-decoration:none;font-weight:700;font-size:12px;">Open External</a></div></div>';
                                root.appendChild(banner);
                                var btn = document.getElementById('ga-reload-btn');
                                if (btn) btn.onclick = function() {{ window.location.reload(); }};
                            }}
                        }} catch (_e) {{}}
                    }};
                    setTimeout(paintFallbackCard, 3500);
                    window.addEventListener('DOMContentLoaded', function() {{
                        setTimeout(paintFallbackCard, 3000);
                    }});
                }} catch (_e) {{}}
            }})();"#,
            fallback_json = serde_json::to_string(&target_for_fallback).unwrap_or_else(|_| "\"\"".into())
        );

        let built = tauri::WebviewWindowBuilder::new(
            &app,
            "inapp-browser",
            tauri::WebviewUrl::External(parsed),
        )
        .title(&window_title)
        .inner_size(1160.0, 800.0)
        .min_inner_size(420.0, 560.0)
        .background_color(tauri::window::Color(255, 255, 255, 255))
        .initialization_script(&init_script)
        .visible(true)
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
                        file_name: file_name.clone(),
                        path: resolved_path.clone(),
                        success,
                    },
                );
                if success && !resolved_path.is_empty() {
                    let lower = resolved_path.to_lowercase();
                    if lower.ends_with(".exe") || lower.ends_with(".msi") {
                        let _ = app_for_dl.opener().open_path(&resolved_path, None::<&str>);
                    }
                    if let Some(browser_win) = app_for_dl.get_webview_window("inapp-browser") {
                        let status_html = format!(
                            "data:text/html;charset=utf-8,<html><body style='margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:%23f8fafc;font-family:system-ui,-apple-system,sans-serif;color:%230f172a;'><div style='max-width:460px;padding:28px;border-radius:20px;background:%23fff;border:1px solid %23e2e8f0;text-align:center;box-shadow:0 10px 25px rgba(15,23,42,0.08)'><h2 style='margin:0 0 8px;font-size:18px;color:%23141f52'>Download Complete</h2><p style='margin:0 0 12px;font-size:13px;color:%23475569'>Saved <strong>{}</strong> to your Downloads/GenAlphaOMR folder.</p><p style='margin:0;font-size:11px;color:%2364748b;word-break:break-all'>{}</p></div></body></html>",
                            file_name.replace('&', "&amp;").replace('<', "&lt;"),
                            resolved_path.replace('&', "&amp;").replace('<', "&lt;")
                        );
                        if let Ok(done_url) = tauri::Url::parse(&status_html) {
                            let _ = browser_win.navigate(done_url);
                        }
                    }
                }
                true
            }
            _ => true,
        })
        .build()
        .map_err(|e| format!("Failed to open built-in portal browser: {e}"))?;

        let _ = built.show();
        let _ = built.set_focus();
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
            open_in_app_browser,
            open_external_url,
            download_and_install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running GenAlpha OMR application");
}
