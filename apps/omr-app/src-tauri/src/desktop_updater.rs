use crate::{resolve_suite_downloads_dir, sanitize_filename, UpdateDownloadProgressEvent};
use serde::{Deserialize, Serialize};
use std::fs::{File, OpenOptions};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tauri_plugin_http::reqwest;
use tauri_plugin_opener::OpenerExt;

const NUM_CONNECTIONS: usize = 4;
const MIN_PARALLEL_BYTES: u64 = 1_048_576; // 1 MB
const MIN_VALID_INSTALLER_BYTES: u64 = 1_000_000;
const MAX_SEGMENT_RETRIES: u32 = 12;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SegmentMeta {
    start: u64,
    end: u64,
    downloaded: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct DownloadMetaFile {
    url: String,
    final_url: String,
    etag: String,
    total_bytes: u64,
    parallel: bool,
    segments: Vec<SegmentMeta>,
}

struct ActiveSegment {
    start: u64,
    end: u64,
    downloaded: AtomicU64,
}

impl ActiveSegment {
    fn length(&self) -> u64 {
        self.end.saturating_sub(self.start).saturating_add(1)
    }

    fn is_complete(&self) -> bool {
        self.downloaded.load(Ordering::Relaxed) >= self.length()
    }
}

struct ProbeResult {
    final_url: String,
    total_bytes: u64,
    accepts_ranges: bool,
    etag: String,
}

fn make_event(
    stage: &str,
    percent: u8,
    received_bytes: u64,
    total_bytes: u64,
    file_name: Option<String>,
    url: Option<String>,
) -> UpdateDownloadProgressEvent {
    UpdateDownloadProgressEvent {
        stage: stage.into(),
        percent: percent.min(100),
        received_bytes,
        total_bytes,
        speed_bps: 0,
        eta_seconds: None,
        resumable: received_bytes > 0 && stage != "ready" && stage != "installing" && stage != "idle",
        file_path: None,
        file_name,
        url,
        message: None,
        error: None,
    }
}

#[derive(Default)]
pub struct DesktopUpdateControl {
    active: Arc<AtomicBool>,
    pause_requested: Arc<AtomicBool>,
    cancel_requested: Arc<AtomicBool>,
    current_url: Arc<Mutex<String>>,
    current_file_name: Arc<Mutex<String>>,
    last_state: Arc<Mutex<Option<UpdateDownloadProgressEvent>>>,
}

impl DesktopUpdateControl {
    fn emit_and_store(&self, app: &AppHandle, event: UpdateDownloadProgressEvent) {
        if let Ok(mut guard) = self.last_state.lock() {
            *guard = Some(event.clone());
        }
        let _ = app.emit("omr://update-progress", event);
    }

    pub fn request_pause(&self, app: &AppHandle) {
        self.pause_requested.store(true, Ordering::SeqCst);
        if !self.active.load(Ordering::SeqCst) {
            if let Ok(mut guard) = self.last_state.lock() {
                if let Some(prev) = guard.as_mut() {
                    if prev.stage == "downloading" || prev.stage == "reconnecting" {
                        prev.stage = "paused".into();
                        prev.speed_bps = 0;
                        prev.eta_seconds = None;
                        prev.message = Some("Download paused (progress saved).".into());
                        let cloned = prev.clone();
                        drop(guard);
                        let _ = app.emit("omr://update-progress", cloned);
                    }
                }
            }
        }
    }

    pub fn request_cancel(&self, app: &AppHandle, filename: Option<String>) {
        self.cancel_requested.store(true, Ordering::SeqCst);
        self.pause_requested.store(false, Ordering::SeqCst);
        let name = filename
            .filter(|s| !s.trim().is_empty())
            .or_else(|| self.current_file_name.lock().ok().map(|s| s.clone()))
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "GenAlpha-OMR-Update.exe".to_string());
        let safe_name = sanitize_filename(&name);

        if !self.active.load(Ordering::SeqCst) {
            if let Ok(dir) = resolve_suite_downloads_dir(app) {
                delete_partial_files(&dir, &safe_name);
            }
            self.emit_and_store(app, make_event("idle", 0, 0, 0, Some(safe_name), None));
        }
    }

    pub fn inspect_state(
        &self,
        app: &AppHandle,
        url: Option<String>,
        filename: Option<String>,
    ) -> UpdateDownloadProgressEvent {
        let safe_name = sanitize_filename(
            filename
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("GenAlpha-OMR-Update.exe"),
        );

        if self.active.load(Ordering::SeqCst) {
            let active_name = self
                .current_file_name
                .lock()
                .ok()
                .map(|s| s.clone())
                .unwrap_or_default();
            if active_name.is_empty() || active_name == safe_name {
                if let Ok(guard) = self.last_state.lock() {
                    if let Some(state) = guard.as_ref() {
                        return state.clone();
                    }
                }
            }
        }

        if let Ok(dir) = resolve_suite_downloads_dir(app) {
            let final_path = dir.join(&safe_name);
            let part_path = part_file_path(&dir, &safe_name);
            let meta_path = meta_file_path(&dir, &safe_name);

            if final_path.exists() && !part_path.exists() && verify_windows_installer_file(&final_path).is_ok() {
                if let Ok(meta) = std::fs::metadata(&final_path) {
                    let mut ev = make_event("ready", 100, meta.len(), meta.len(), Some(safe_name), url);
                    ev.file_path = Some(final_path.to_string_lossy().to_string());
                    ev.message = Some("Installer verified & ready to install.".into());
                    return ev;
                }
            }

            if let Some((recv, total, pct, saved_url)) = read_meta_snapshot(&meta_path, &part_path) {
                if recv > 0 {
                    let mut ev = make_event(
                        "paused",
                        pct,
                        recv,
                        total,
                        Some(safe_name),
                        url.or(Some(saved_url)),
                    );
                    ev.resumable = true;
                    ev.message = Some(format!("Download paused at {pct}% (progress saved)."));
                    return ev;
                }
            }
        }

        make_event("idle", 0, 0, 0, Some(safe_name), url)
    }

    pub fn cleanup_stale_files(&self, app: &AppHandle, current_version: &str) {
        if let Ok(mut guard) = self.last_state.lock() {
            if let Some(prev) = guard.as_ref() {
                let is_running = matches!(
                    prev.stage.as_str(),
                    "downloading" | "reconnecting" | "verifying" | "installing"
                );
                if !is_running {
                    let file_ver = prev
                        .file_name
                        .as_deref()
                        .and_then(extract_semver_from_name);
                    if file_ver
                        .as_deref()
                        .map(|v| !is_newer_semver(v, current_version))
                        .unwrap_or(false)
                    {
                        *guard = None;
                    }
                }
            }
        }

        let Ok(dir) = resolve_suite_downloads_dir(app) else {
            return;
        };
        let Ok(entries) = std::fs::read_dir(&dir) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let lower = name.to_ascii_lowercase();
            let looks_like_updater_artifact =
                lower.starts_with("omrtech-windows-") || lower.starts_with("genalpha-omr-update");
            if !looks_like_updater_artifact {
                continue;
            }
            if let Some(file_ver) = extract_semver_from_name(name) {
                if !is_newer_semver(&file_ver, current_version) {
                    let _ = std::fs::remove_file(&path);
                }
            }
        }
    }

    pub fn start_or_resume(
        &self,
        app: AppHandle,
        url: String,
        filename: Option<String>,
    ) -> Result<String, String> {
        let parsed: tauri::Url = url
            .trim()
            .parse()
            .map_err(|e| format!("Invalid update URL: {e}"))?;
        if !matches!(parsed.scheme(), "http" | "https") {
            return Err("Only http:// and https:// URLs can download updates.".into());
        }

        let url_clean = parsed.to_string();
        let fallback_name = parsed
            .path_segments()
            .and_then(|s| s.last())
            .filter(|s| !s.is_empty())
            .unwrap_or("GenAlpha-OMR-Update.exe");
        let resolved_name = sanitize_filename(
            filename
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or(fallback_name),
        );

        if self.active.load(Ordering::SeqCst) {
            let same_target = self
                .current_url
                .lock()
                .ok()
                .map(|u| *u == url_clean)
                .unwrap_or(false)
                && self
                    .current_file_name
                    .lock()
                    .ok()
                    .map(|n| *n == resolved_name)
                    .unwrap_or(false);
            if same_target {
                if let Ok(guard) = self.last_state.lock() {
                    if let Some(st) = guard.as_ref() {
                        let _ = app.emit("omr://update-progress", st.clone());
                    }
                }
                return Ok("ALREADY_DOWNLOADING".into());
            }
            self.pause_requested.store(true, Ordering::SeqCst);
        }

        let active = self.active.clone();
        let pause_flag = self.pause_requested.clone();
        let cancel_flag = self.cancel_requested.clone();
        let current_url = self.current_url.clone();
        let current_file_name = self.current_file_name.clone();
        let last_state = self.last_state.clone();

        tauri::async_runtime::spawn(async move {
            let wait_start = Instant::now();
            while active.load(Ordering::SeqCst) && wait_start.elapsed() < Duration::from_secs(3) {
                sleep_async(40).await;
            }
            if active
                .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                .is_err()
            {
                return;
            }

            pause_flag.store(false, Ordering::SeqCst);
            cancel_flag.store(false, Ordering::SeqCst);
            if let Ok(mut g) = current_url.lock() {
                *g = url_clean.clone();
            }
            if let Ok(mut g) = current_file_name.lock() {
                *g = resolved_name.clone();
            }

            let ctx = RunCtx {
                app: app.clone(),
                pause_flag: pause_flag.clone(),
                cancel_flag: cancel_flag.clone(),
                last_state: last_state.clone(),
            };

            run_download_task(ctx, url_clean, resolved_name).await;
            active.store(false, Ordering::SeqCst);
        });

        Ok("STARTED".into())
    }
}

#[derive(Clone)]
struct RunCtx {
    app: AppHandle,
    pause_flag: Arc<AtomicBool>,
    cancel_flag: Arc<AtomicBool>,
    last_state: Arc<Mutex<Option<UpdateDownloadProgressEvent>>>,
}

impl RunCtx {
    fn emit(&self, event: UpdateDownloadProgressEvent) {
        if let Ok(mut g) = self.last_state.lock() {
            *g = Some(event.clone());
        }
        let _ = self.app.emit("omr://update-progress", event);
    }

    fn stopped(&self) -> bool {
        self.pause_flag.load(Ordering::Relaxed) || self.cancel_flag.load(Ordering::Relaxed)
    }
}

fn verify_windows_installer_file(path: &Path) -> Result<u64, String> {
    let meta = std::fs::metadata(path)
        .map_err(|e| format!("Unable to inspect downloaded installer: {e}"))?;
    let size = meta.len();
    if size < MIN_VALID_INSTALLER_BYTES {
        return Err("Downloaded update package appears incomplete. Please try again.".into());
    }
    let mut f =
        File::open(path).map_err(|e| format!("Unable to verify downloaded installer: {e}"))?;
    let mut header = [0u8; 4];
    if f.read_exact(&mut header).is_err() {
        return Err("Downloaded installer is unreadable.".into());
    }
    let lower_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if lower_name.ends_with(".msi") {
        // Microsoft Compound File Binary (OLE) signature for .msi
        if header != [0xD0, 0xCF, 0x11, 0xE0] {
            return Err("Downloaded file is not a valid Windows .msi installer.".into());
        }
    } else if &header[..2] != b"MZ" {
        return Err("Downloaded file is not a valid Windows .exe installer.".into());
    }
    Ok(size)
}

#[cfg(target_os = "windows")]
fn install_and_restart_windows(
    app: &AppHandle,
    installer_path: &Path,
) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let pid = std::process::id();
    let ps_escape = |s: &str| s.replace('\'', "''");
    let installer_escaped = ps_escape(&installer_path.to_string_lossy());
    let exe_escaped = ps_escape(&current_exe.to_string_lossy());
    let is_msi = installer_path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.eq_ignore_ascii_case("msi"))
        .unwrap_or(false);

    let install_block = if is_msi {
        "        $installedOk = $false\r\n\
        try {\r\n\
            $proc = Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', $installer, '/passive', '/norestart') -WindowStyle Hidden -Wait -PassThru\r\n\
            if ($null -ne $proc -and $proc.ExitCode -eq 0) {\r\n\
                $installedOk = $true\r\n\
            } else {\r\n\
                $proc2 = Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', $installer) -Wait -PassThru\r\n\
                if ($null -ne $proc2 -and $proc2.ExitCode -eq 0) { $installedOk = $true }\r\n\
            }\r\n\
        } catch {\r\n\
            try {\r\n\
                $proc2 = Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', $installer) -Wait -PassThru\r\n\
                if ($null -ne $proc2 -and $proc2.ExitCode -eq 0) { $installedOk = $true }\r\n\
            } catch {}\r\n\
        }\r\n\
        if ($installedOk) {\r\n\
            Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue\r\n\
        }\r\n"
    } else {
        "        $installedOk = $false\r\n\
        try {\r\n\
            $proc = Start-Process -FilePath $installer -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru\r\n\
            if ($null -ne $proc -and $proc.ExitCode -eq 0) {\r\n\
                $installedOk = $true\r\n\
            } else {\r\n\
                $proc2 = Start-Process -FilePath $installer -Wait -PassThru\r\n\
                if ($null -ne $proc2 -and $proc2.ExitCode -eq 0) { $installedOk = $true }\r\n\
            }\r\n\
        } catch {\r\n\
            try {\r\n\
                $proc2 = Start-Process -FilePath $installer -Wait -PassThru\r\n\
                if ($null -ne $proc2 -and $proc2.ExitCode -eq 0) { $installedOk = $true }\r\n\
            } catch {}\r\n\
        }\r\n\
        if ($installedOk) {\r\n\
            Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue\r\n\
        }\r\n"
    };

    let ps_path = std::env::temp_dir().join("genalpha-omr-updater.ps1");
    let ps_content = format!(
        "$ErrorActionPreference = 'SilentlyContinue'\r\n\
$installer = '{installer}'\r\n\
$targetExe = '{exe}'\r\n\
Wait-Process -Id {pid} -Timeout 25 -ErrorAction SilentlyContinue\r\n\
Start-Sleep -Milliseconds 500\r\n\
if (Test-Path -LiteralPath $installer) {{\r\n\
{install_block}}}\r\n\
if (Test-Path -LiteralPath $targetExe) {{\r\n\
    Start-Process -FilePath $targetExe\r\n\
}}\r\n\
Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue\r\n",
        installer = installer_escaped,
        exe = exe_escaped,
        pid = pid,
        install_block = install_block
    );
    std::fs::write(&ps_path, ps_content).map_err(|e| format!("Failed writing updater helper: {e}"))?;

    let powershell_bin = std::env::var("SystemRoot")
        .ok()
        .map(|root| {
            PathBuf::from(root)
                .join("System32")
                .join("WindowsPowerShell")
                .join("v1.0")
                .join("powershell.exe")
        })
        .filter(|p| p.exists())
        .unwrap_or_else(|| PathBuf::from("powershell.exe"));

    Command::new(powershell_bin)
        .creation_flags(CREATE_NO_WINDOW)
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            ps_path.to_str().ok_or("Invalid updater script path")?,
        ])
        .spawn()
        .map_err(|e| format!("Unable to start background installer: {e}"))?;

    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(850));
        app_handle.exit(0);
    });
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn install_and_restart_windows(app: &AppHandle, installer_path: &Path) -> Result<(), String> {
    let path_str = installer_path.to_string_lossy().to_string();
    app.opener()
        .open_path(&path_str, None::<&str>)
        .map_err(|e| format!("Failed launching installer: {e}"))
}

pub fn launch_downloaded_installer(app: &AppHandle, filename: &str) -> Result<bool, String> {
    let dir = resolve_suite_downloads_dir(app)?;
    let safe_name = sanitize_filename(filename);
    let target = dir.join(&safe_name);
    if !target.exists() {
        return Ok(false);
    }
    let size = verify_windows_installer_file(&target)?;
    let mut ev = make_event("installing", 100, size, size, Some(safe_name), None);
    ev.file_path = Some(target.to_string_lossy().to_string());
    ev.message = Some("Installing update & restarting GenAlpha OMR...".into());
    let _ = app.emit("omr://update-progress", ev);
    install_and_restart_windows(app, &target)?;
    Ok(true)
}

async fn sleep_async(ms: u64) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(Duration::from_millis(ms));
    })
    .await;
}

async fn sleep_interruptible(ctx: &RunCtx, total_ms: u64) {
    let mut waited = 0u64;
    while waited < total_ms && !ctx.stopped() {
        let step = (total_ms - waited).min(200);
        sleep_async(step).await;
        waited += step;
    }
}

fn extract_semver_from_name(name: &str) -> Option<String> {
    let bytes = name.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let mut j = i;
            let mut dots = 0;
            let mut valid = true;
            while j < bytes.len() {
                let c = bytes[j];
                if c.is_ascii_digit() {
                    j += 1;
                } else if c == b'.' {
                    if j == i || j + 1 >= bytes.len() || !bytes[j + 1].is_ascii_digit() {
                        valid = false;
                        break;
                    }
                    dots += 1;
                    j += 1;
                } else {
                    break;
                }
            }
            if valid && dots == 2 {
                return Some(name[i..j].to_string());
            }
            i = j + 1;
        } else {
            i += 1;
        }
    }
    None
}

fn is_newer_semver(candidate: &str, current: &str) -> bool {
    let parse = |s: &str| -> (u64, u64, u64) {
        let mut parts = s
            .trim()
            .trim_start_matches(|c| c == 'v' || c == 'V')
            .split('.')
            .map(|p| p.parse::<u64>().unwrap_or(0));
        (
            parts.next().unwrap_or(0),
            parts.next().unwrap_or(0),
            parts.next().unwrap_or(0),
        )
    };
    parse(candidate) > parse(current)
}

fn part_file_path(dir: &Path, safe_name: &str) -> PathBuf {
    dir.join(format!("{safe_name}.part"))
}

fn meta_file_path(dir: &Path, safe_name: &str) -> PathBuf {
    dir.join(format!("{safe_name}.meta.json"))
}

fn etag_file_path(dir: &Path, safe_name: &str) -> PathBuf {
    dir.join(format!("{safe_name}.etag"))
}

fn delete_partial_files(dir: &Path, safe_name: &str) {
    let _ = std::fs::remove_file(part_file_path(dir, safe_name));
    let _ = std::fs::remove_file(meta_file_path(dir, safe_name));
    let _ = std::fs::remove_file(dir.join(format!("{safe_name}.meta.json.tmp")));
}

fn read_meta_file(meta_path: &Path) -> Option<DownloadMetaFile> {
    let text = std::fs::read_to_string(meta_path).ok()?;
    serde_json::from_str::<DownloadMetaFile>(&text).ok()
}

fn read_meta_snapshot(meta_path: &Path, part_path: &Path) -> Option<(u64, u64, u8, String)> {
    if !part_path.exists() {
        return None;
    }
    if let Some(meta) = read_meta_file(meta_path) {
        let recv: u64 = meta.segments.iter().map(|s| s.downloaded).sum();
        let pct = if meta.total_bytes > 0 {
            ((recv.saturating_mul(100)) / meta.total_bytes).min(100) as u8
        } else {
            0
        };
        return Some((recv, meta.total_bytes, pct, meta.url));
    }
    let len = std::fs::metadata(part_path).ok()?.len();
    Some((len, 0, 0, String::new()))
}

fn save_meta_file(
    meta_path: &Path,
    url: &str,
    probe: &ProbeResult,
    parallel: bool,
    segments: &[Arc<ActiveSegment>],
) {
    let payload = DownloadMetaFile {
        url: url.to_string(),
        final_url: probe.final_url.clone(),
        etag: probe.etag.clone(),
        total_bytes: probe.total_bytes,
        parallel,
        segments: segments
            .iter()
            .map(|s| SegmentMeta {
                start: s.start,
                end: s.end,
                downloaded: s.downloaded.load(Ordering::Relaxed),
            })
            .collect(),
    };
    if let Ok(json) = serde_json::to_string(&payload) {
        let tmp_path = meta_path.with_extension("json.tmp");
        if std::fs::write(&tmp_path, &json).is_ok() {
            if std::fs::rename(&tmp_path, meta_path).is_err() {
                let _ = std::fs::write(meta_path, &json);
                let _ = std::fs::remove_file(&tmp_path);
            }
        }
    }
}

fn write_all_at(file: &File, mut offset: u64, mut data: &[u8]) -> std::io::Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::FileExt;
        while !data.is_empty() {
            let n = file.seek_write(data, offset)?;
            if n == 0 {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::WriteZero,
                    "write zero bytes to installer file",
                ));
            }
            offset += n as u64;
            data = &data[n..];
        }
        Ok(())
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::FileExt;
        while !data.is_empty() {
            let n = file.write_at(data, offset)?;
            if n == 0 {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::WriteZero,
                    "write zero bytes to installer file",
                ));
            }
            offset += n as u64;
            data = &data[n..];
        }
        Ok(())
    }
}

async fn probe_remote_file(client: &reqwest::Client, url: &str) -> Result<ProbeResult, String> {
    if let Ok(resp) = client
        .head(url)
        .header("Accept-Encoding", "identity")
        .send()
        .await
    {
        if resp.status().is_success() {
            let final_url = resp.url().to_string();
            let total_bytes = resp
                .headers()
                .get("content-length")
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or(0);
            let accepts_ranges = resp
                .headers()
                .get("accept-ranges")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_ascii_lowercase().contains("bytes"))
                .unwrap_or(false);
            let etag = resp
                .headers()
                .get("etag")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("")
                .trim()
                .to_string();
            if total_bytes > 0 {
                return Ok(ProbeResult {
                    final_url,
                    total_bytes,
                    accepts_ranges,
                    etag,
                });
            }
        }
    }

    let resp = client
        .get(url)
        .header("Accept-Encoding", "identity")
        .header("Range", "bytes=0-0")
        .send()
        .await
        .map_err(|e| format!("Failed connecting to update server: {e}"))?;

    let status = resp.status();
    if !status.is_success() && status.as_u16() != 206 {
        return Err(format!("Update server returned HTTP {status}"));
    }

    let final_url = resp.url().to_string();
    let etag = resp
        .headers()
        .get("etag")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .trim()
        .to_string();

    if status.as_u16() == 206 {
        let total_bytes = resp
            .headers()
            .get("content-range")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.rsplit('/').next())
            .and_then(|s| s.trim().parse::<u64>().ok())
            .unwrap_or(0);
        return Ok(ProbeResult {
            final_url,
            total_bytes,
            accepts_ranges: true,
            etag,
        });
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let accepts_ranges = resp
        .headers()
        .get("accept-ranges")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_ascii_lowercase().contains("bytes"))
        .unwrap_or(false);

    Ok(ProbeResult {
        final_url,
        total_bytes,
        accepts_ranges,
        etag,
    })
}

fn load_or_create_parallel_segments(
    probe: &ProbeResult,
    part_path: &Path,
    meta_path: &Path,
) -> Vec<Arc<ActiveSegment>> {
    let total = probe.total_bytes;
    if part_path.exists() && meta_path.exists() {
        if let (Some(meta), Ok(file_meta)) = (read_meta_file(meta_path), std::fs::metadata(part_path))
        {
            let same_etag = probe.etag.is_empty() || meta.etag.is_empty() || meta.etag == probe.etag;
            if meta.parallel
                && meta.total_bytes == total
                && same_etag
                && file_meta.len() == total
                && !meta.segments.is_empty()
            {
                let mut valid = true;
                let mut restored = Vec::with_capacity(meta.segments.len());
                for seg in meta.segments {
                    if seg.end < seg.start || seg.end >= total {
                        valid = false;
                        break;
                    }
                    let len = seg.end - seg.start + 1;
                    restored.push(Arc::new(ActiveSegment {
                        start: seg.start,
                        end: seg.end,
                        downloaded: AtomicU64::new(seg.downloaded.min(len)),
                    }));
                }
                if valid && !restored.is_empty() {
                    return restored;
                }
            }
        }
    }

    let chunk = total / (NUM_CONNECTIONS as u64);
    let mut segs = Vec::with_capacity(NUM_CONNECTIONS);
    let mut pos = 0u64;
    for idx in 0..NUM_CONNECTIONS {
        let end = if idx == NUM_CONNECTIONS - 1 {
            total - 1
        } else {
            pos + chunk - 1
        };
        segs.push(Arc::new(ActiveSegment {
            start: pos,
            end,
            downloaded: AtomicU64::new(0),
        }));
        pos = end + 1;
    }
    segs
}

async fn run_download_task(ctx: RunCtx, url: String, safe_name: String) {
    let dir = match resolve_suite_downloads_dir(&ctx.app) {
        Ok(d) => d,
        Err(e) => {
            let mut ev = make_event("error", 0, 0, 0, Some(safe_name), Some(url));
            ev.error = Some(e);
            ctx.emit(ev);
            return;
        }
    };

    let final_path = dir.join(&safe_name);
    let part_path = part_file_path(&dir, &safe_name);
    let meta_path = meta_file_path(&dir, &safe_name);
    let etag_path = etag_file_path(&dir, &safe_name);

    let (init_recv, init_total, init_pct) = read_meta_snapshot(&meta_path, &part_path)
        .map(|(r, t, p, _)| (r, t, p))
        .unwrap_or((0, 0, 0));

    let mut start_ev = make_event(
        "downloading",
        init_pct,
        init_recv,
        init_total,
        Some(safe_name.clone()),
        Some(url.clone()),
    );
    start_ev.message = Some("Connecting to GenAlpha OMR release server...".into());
    ctx.emit(start_ev);

    let client = match reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(25))
        .tcp_keepalive(Some(Duration::from_secs(30)))
        .redirect(reqwest::redirect::Policy::limited(8))
        .user_agent("GenAlphaOMR-Updater/1.6")
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            let mut ev = make_event("error", init_pct, init_recv, init_total, Some(safe_name), Some(url));
            ev.error = Some(format!("Failed initializing HTTP updater: {e}"));
            ctx.emit(ev);
            return;
        }
    };

    let mut probe_opt: Option<ProbeResult> = None;
    let mut probe_err = String::new();
    for attempt in 1..=6u32 {
        if ctx.stopped() {
            break;
        }
        match probe_remote_file(&client, &url).await {
            Ok(p) => {
                probe_opt = Some(p);
                break;
            }
            Err(e) => {
                probe_err = e;
                if attempt < 6 && !ctx.stopped() {
                    let mut ev = make_event(
                        "reconnecting",
                        init_pct,
                        init_recv,
                        init_total,
                        Some(safe_name.clone()),
                        Some(url.clone()),
                    );
                    let msg = format!("Connection failed, retrying ({attempt}/6)...");
                    ev.message = Some(msg.clone());
                    ev.error = Some(msg);
                    ctx.emit(ev);
                    sleep_interruptible(&ctx, (attempt as u64 * 1500).min(10_000)).await;
                }
            }
        }
    }

    if ctx.cancel_flag.load(Ordering::Relaxed) {
        delete_partial_files(&dir, &safe_name);
        ctx.emit(make_event("idle", 0, 0, 0, Some(safe_name), Some(url)));
        return;
    }

    if ctx.pause_flag.load(Ordering::Relaxed) {
        let mut ev = make_event("paused", init_pct, init_recv, init_total, Some(safe_name), Some(url));
        ev.message = Some(format!("Download paused at {init_pct}% (progress saved)."));
        ctx.emit(ev);
        return;
    }

    let probe = match probe_opt {
        Some(p) => p,
        None => {
            let mut ev = make_event("error", init_pct, init_recv, init_total, Some(safe_name), Some(url));
            ev.error = Some(if probe_err.is_empty() {
                "Could not reach update server. Check internet and tap Resume.".into()
            } else {
                probe_err
            });
            ctx.emit(ev);
            return;
        }
    };

    // Already downloaded & verified? Verify signature then launch silent install + restart!
    let saved_etag = std::fs::read_to_string(&etag_path)
        .unwrap_or_default()
        .trim()
        .to_string();
    if final_path.exists()
        && probe.total_bytes > 0
        && std::fs::metadata(&final_path)
            .map(|m| m.len() == probe.total_bytes)
            .unwrap_or(false)
        && (probe.etag.is_empty() || saved_etag.is_empty() || saved_etag == probe.etag)
        && verify_windows_installer_file(&final_path).is_ok()
    {
        let mut ev = make_event(
            "installing",
            100,
            probe.total_bytes,
            probe.total_bytes,
            Some(safe_name),
            Some(url),
        );
        ev.file_path = Some(final_path.to_string_lossy().to_string());
        ev.message = Some("Installing update & restarting GenAlpha OMR...".into());
        ctx.emit(ev);
        let _ = install_and_restart_windows(&ctx.app, &final_path);
        return;
    }

    let total_bytes = probe.total_bytes;
    let use_parallel = probe.accepts_ranges && total_bytes >= MIN_PARALLEL_BYTES;

    let segments: Vec<Arc<ActiveSegment>> = if use_parallel {
        load_or_create_parallel_segments(&probe, &part_path, &meta_path)
    } else {
        let resume_offset = if probe.accepts_ranges && part_path.exists() {
            let file_len = std::fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
            let same_etag = read_meta_file(&meta_path)
                .map(|m| probe.etag.is_empty() || m.etag.is_empty() || m.etag == probe.etag)
                .unwrap_or(true);
            if same_etag && (total_bytes == 0 || file_len <= total_bytes) {
                file_len
            } else {
                0
            }
        } else {
            0
        };
        if resume_offset == 0 && part_path.exists() {
            let _ = std::fs::remove_file(&part_path);
        }
        let end = if total_bytes > 0 {
            total_bytes - 1
        } else {
            u64::MAX / 2
        };
        vec![Arc::new(ActiveSegment {
            start: 0,
            end,
            downloaded: AtomicU64::new(resume_offset),
        })]
    };

    save_meta_file(&meta_path, &url, &probe, use_parallel, &segments);

    let initial_received: u64 = segments
        .iter()
        .map(|s| s.downloaded.load(Ordering::Relaxed))
        .sum();
    let total_received = Arc::new(AtomicU64::new(initial_received));
    let done_ticker = Arc::new(AtomicBool::new(false));
    let reconnecting_flag = Arc::new(AtomicBool::new(false));

    let ticker_handle = {
        let done_flag = done_ticker.clone();
        let recv_atomic = total_received.clone();
        let reconn_flag = reconnecting_flag.clone();
        let ticker_ctx = ctx.clone();
        let ticker_name = safe_name.clone();
        let ticker_url = url.clone();
        let ticker_meta_path = meta_path.clone();
        let ticker_segs = segments.clone();
        let ticker_final_url = probe.final_url.clone();
        let ticker_etag = probe.etag.clone();

        std::thread::spawn(move || {
            let mut last_bytes = recv_atomic.load(Ordering::Relaxed);
            let mut last_speed_ts = Instant::now();
            let mut last_meta_ts = Instant::now();
            let mut speed_bps: u64 = 0;

            while !done_flag.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(250));
                if done_flag.load(Ordering::Relaxed) {
                    break;
                }
                let recv = recv_atomic.load(Ordering::Relaxed);
                let dt_ms = last_speed_ts.elapsed().as_millis() as u64;
                if dt_ms >= 1000 {
                    let delta = recv.saturating_sub(last_bytes);
                    let inst = delta.saturating_mul(1000) / dt_ms.max(1);
                    speed_bps = if speed_bps == 0 {
                        inst
                    } else {
                        (speed_bps * 3 + inst * 7) / 10
                    };
                    last_bytes = recv;
                    last_speed_ts = Instant::now();
                }

                let pct = if total_bytes > 0 {
                    ((recv.saturating_mul(100)) / total_bytes).min(98) as u8
                } else {
                    0
                };
                let eta_seconds = if total_bytes > 0 && speed_bps > 0 {
                    Some(total_bytes.saturating_sub(recv) / speed_bps)
                } else {
                    None
                };
                let is_reconn = reconn_flag.load(Ordering::Relaxed);

                let mut ev = make_event(
                    if is_reconn { "reconnecting" } else { "downloading" },
                    pct,
                    recv,
                    total_bytes,
                    Some(ticker_name.clone()),
                    Some(ticker_url.clone()),
                );
                ev.speed_bps = if is_reconn { 0 } else { speed_bps };
                ev.eta_seconds = if is_reconn { None } else { eta_seconds };
                ev.resumable = true;
                ev.message = Some(if is_reconn {
                    format!("Connection dropped at {pct}%, reconnecting...")
                } else {
                    "Downloading GenAlpha OMR installer...".into()
                });
                ev.error = if is_reconn { ev.message.clone() } else { None };
                ticker_ctx.emit(ev);

                if last_meta_ts.elapsed() >= Duration::from_millis(1500) {
                    last_meta_ts = Instant::now();
                    let snap_probe = ProbeResult {
                        final_url: ticker_final_url.clone(),
                        total_bytes,
                        accepts_ranges: use_parallel,
                        etag: ticker_etag.clone(),
                    };
                    save_meta_file(
                        &ticker_meta_path,
                        &ticker_url,
                        &snap_probe,
                        use_parallel,
                        &ticker_segs,
                    );
                }
            }
        })
    };

    let worker_error: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));

    if use_parallel {
        let open_res = OpenOptions::new()
            .create(true)
            .read(true)
            .write(true)
            .open(&part_path);
        match open_res {
            Ok(file) => {
                if let Err(e) = file.set_len(total_bytes) {
                    if let Ok(mut g) = worker_error.lock() {
                        *g = Some(format!("Failed pre-allocating installer file: {e}"));
                    }
                } else {
                    let shared_file = Arc::new(file);
                    let mut handles = Vec::new();

                    for seg in &segments {
                        if seg.is_complete() {
                            continue;
                        }
                        let seg_c = seg.clone();
                        let file_c = shared_file.clone();
                        let client_c = client.clone();
                        let ctx_c = ctx.clone();
                        let recv_c = total_received.clone();
                        let reconn_c = reconnecting_flag.clone();
                        let err_c = worker_error.clone();
                        let final_url_c = probe.final_url.clone();
                        let etag_c = probe.etag.clone();

                        handles.push(tauri::async_runtime::spawn(async move {
                            download_segment_parallel(
                                client_c,
                                final_url_c,
                                etag_c,
                                seg_c,
                                file_c,
                                recv_c,
                                reconn_c,
                                ctx_c,
                                err_c,
                            )
                            .await;
                        }));
                    }

                    for handle in handles {
                        let _ = handle.await;
                    }
                    let _ = shared_file.sync_data();
                }
            }
            Err(e) => {
                if let Ok(mut g) = worker_error.lock() {
                    *g = Some(format!("Failed opening installer temp file: {e}"));
                }
            }
        }
    } else {
        download_single_stream(
            &client,
            &probe,
            &segments[0],
            &part_path,
            &total_received,
            &reconnecting_flag,
            &ctx,
            &worker_error,
        )
        .await;
    }

    done_ticker.store(true, Ordering::SeqCst);
    let _ = ticker_handle.join();
    save_meta_file(&meta_path, &url, &probe, use_parallel, &segments);

    if ctx.cancel_flag.load(Ordering::Relaxed) {
        delete_partial_files(&dir, &safe_name);
        ctx.emit(make_event("idle", 0, 0, 0, Some(safe_name), Some(url)));
        return;
    }

    let final_recv = total_received.load(Ordering::Relaxed);
    let final_pct = if total_bytes > 0 {
        ((final_recv.saturating_mul(100)) / total_bytes).min(100) as u8
    } else {
        0
    };

    if ctx.pause_flag.load(Ordering::Relaxed) {
        let mut ev = make_event("paused", final_pct, final_recv, total_bytes, Some(safe_name), Some(url));
        ev.message = Some(format!("Download paused at {final_pct}% (progress saved)."));
        ctx.emit(ev);
        return;
    }

    let err_msg = worker_error.lock().ok().and_then(|g| g.clone());
    let part_len = std::fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
    let all_done = if total_bytes > 0 {
        segments.iter().all(|s| s.is_complete()) && part_len == total_bytes
    } else {
        err_msg.is_none() && part_len > 0
    };

    if !all_done {
        let mut ev = make_event("error", final_pct, final_recv, total_bytes, Some(safe_name), Some(url));
        ev.error = Some(err_msg.unwrap_or_else(|| {
            format!("Download interrupted at {final_pct}%. Tap Resume to continue.")
        }));
        ctx.emit(ev);
        return;
    }

    // Verify downloaded installer binary signature before finalizing
    let mut verify_ev = make_event(
        "verifying",
        99,
        final_recv,
        if total_bytes > 0 { total_bytes } else { final_recv },
        Some(safe_name.clone()),
        Some(url.clone()),
    );
    verify_ev.resumable = false;
    verify_ev.message = Some("Verifying downloaded installer package...".into());
    ctx.emit(verify_ev);

    if let Err(ver_err) = verify_windows_installer_file(&part_path) {
        delete_partial_files(&dir, &safe_name);
        let mut ev = make_event("error", 0, 0, 0, Some(safe_name), Some(url));
        ev.resumable = false;
        ev.error = Some(ver_err);
        ctx.emit(ev);
        return;
    }

    if final_path.exists() {
        let _ = std::fs::remove_file(&final_path);
    }
    if let Err(e) = std::fs::rename(&part_path, &final_path) {
        if let Err(copy_err) = std::fs::copy(&part_path, &final_path) {
            let mut ev = make_event("error", final_pct, final_recv, total_bytes, Some(safe_name), Some(url));
            ev.error = Some(format!("Failed finalizing installer ({e} / {copy_err})"));
            ctx.emit(ev);
            return;
        }
        let _ = std::fs::remove_file(&part_path);
    }
    let _ = std::fs::remove_file(&meta_path);
    if !probe.etag.is_empty() {
        let _ = std::fs::write(&etag_path, &probe.etag);
    }

    let final_size = std::fs::metadata(&final_path)
        .map(|m| m.len())
        .unwrap_or(final_recv);
    let path_str = final_path.to_string_lossy().to_string();

    let mut inst_ev = make_event(
        "installing",
        100,
        final_size,
        final_size,
        Some(safe_name.clone()),
        Some(url.clone()),
    );
    inst_ev.file_path = Some(path_str.clone());
    inst_ev.message = Some("Installing update & restarting GenAlpha OMR...".into());
    ctx.emit(inst_ev);

    if let Err(install_err) = install_and_restart_windows(&ctx.app, &final_path) {
        // Fallback: open manually if silent powershell script could not spawn
        let _ = ctx.app.opener().open_path(&path_str, None::<&str>);
        let mut ready_ev = make_event("ready", 100, final_size, final_size, Some(safe_name), Some(url));
        ready_ev.file_path = Some(path_str);
        ready_ev.error = Some(install_err);
        ready_ev.message = Some("Installer ready. Tap Install & Restart if prompt did not open.".into());
        ctx.emit(ready_ev);
    }
}

#[allow(clippy::too_many_arguments)]
async fn download_segment_parallel(
    client: reqwest::Client,
    final_url: String,
    etag: String,
    seg: Arc<ActiveSegment>,
    file: Arc<File>,
    total_received: Arc<AtomicU64>,
    reconnecting_flag: Arc<AtomicBool>,
    ctx: RunCtx,
    worker_error: Arc<Mutex<Option<String>>>,
) {
    let mut consecutive_errors: u32 = 0;

    while !seg.is_complete() && !ctx.stopped() {
        let offset = seg.start + seg.downloaded.load(Ordering::Relaxed);
        let remaining = seg.end.saturating_sub(offset).saturating_add(1);

        let mut req = client
            .get(&final_url)
            .header("Accept-Encoding", "identity")
            .header("Range", format!("bytes={offset}-{}", seg.end));
        if !etag.is_empty() {
            req = req.header("If-Range", &etag);
        }

        let send_res = req.send().await;
        match send_res {
            Ok(mut resp) => {
                if resp.status().as_u16() != 206 {
                    consecutive_errors += 1;
                    if consecutive_errors > MAX_SEGMENT_RETRIES {
                        if let Ok(mut g) = worker_error.lock() {
                            if g.is_none() {
                                *g = Some(format!(
                                    "Server returned HTTP {} instead of 206 Partial Content.",
                                    resp.status()
                                ));
                            }
                        }
                        return;
                    }
                    reconnecting_flag.store(true, Ordering::Relaxed);
                    sleep_interruptible(&ctx, (1000u64 << consecutive_errors.min(4)).min(15_000))
                        .await;
                    continue;
                }

                reconnecting_flag.store(false, Ordering::Relaxed);
                let mut seg_written: u64 = 0;
                let mut stream_err: Option<String> = None;

                while seg_written < remaining && !ctx.stopped() {
                    match resp.chunk().await {
                        Ok(Some(chunk)) => {
                            let max_take = (remaining - seg_written) as usize;
                            let slice = &chunk[..chunk.len().min(max_take)];
                            if let Err(e) = write_all_at(&file, offset + seg_written, slice) {
                                if let Ok(mut g) = worker_error.lock() {
                                    if g.is_none() {
                                        *g = Some(format!("Disk write error: {e}"));
                                    }
                                }
                                return;
                            }
                            let n = slice.len() as u64;
                            seg_written += n;
                            seg.downloaded.fetch_add(n, Ordering::Relaxed);
                            total_received.fetch_add(n, Ordering::Relaxed);
                            consecutive_errors = 0;
                        }
                        Ok(None) => break,
                        Err(e) => {
                            stream_err = Some(format!("{e}"));
                            break;
                        }
                    }
                }

                if ctx.stopped() {
                    return;
                }
                if let Some(err_text) = stream_err {
                    consecutive_errors += 1;
                    if consecutive_errors > MAX_SEGMENT_RETRIES {
                        if let Ok(mut g) = worker_error.lock() {
                            if g.is_none() {
                                *g = Some(format!(
                                    "Network dropped ({err_text}). Progress saved — tap Resume."
                                ));
                            }
                        }
                        return;
                    }
                    reconnecting_flag.store(true, Ordering::Relaxed);
                    sleep_interruptible(&ctx, (1000u64 << consecutive_errors.min(4)).min(15_000))
                        .await;
                }
            }
            Err(e) => {
                if ctx.stopped() {
                    return;
                }
                consecutive_errors += 1;
                if consecutive_errors > MAX_SEGMENT_RETRIES {
                    if let Ok(mut g) = worker_error.lock() {
                        if g.is_none() {
                            *g = Some(format!(
                                "Network unavailable ({e}). Progress saved — tap Resume."
                            ));
                        }
                    }
                    return;
                }
                reconnecting_flag.store(true, Ordering::Relaxed);
                sleep_interruptible(&ctx, (1000u64 << consecutive_errors.min(4)).min(15_000))
                    .await;
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
async fn download_single_stream(
    client: &reqwest::Client,
    probe: &ProbeResult,
    seg: &Arc<ActiveSegment>,
    part_path: &Path,
    total_received: &Arc<AtomicU64>,
    reconnecting_flag: &Arc<AtomicBool>,
    ctx: &RunCtx,
    worker_error: &Arc<Mutex<Option<String>>>,
) {
    let mut consecutive_errors: u32 = 0;

    while !ctx.stopped() {
        let existing = seg.downloaded.load(Ordering::Relaxed);
        if probe.total_bytes > 0 && existing >= probe.total_bytes {
            break;
        }
        let offset = if probe.accepts_ranges { existing } else { 0 };
        let mut req = client
            .get(&probe.final_url)
            .header("Accept-Encoding", "identity");
        if offset > 0 {
            req = req.header("Range", format!("bytes={offset}-"));
            if !probe.etag.is_empty() {
                req = req.header("If-Range", &probe.etag);
            }
        }

        match req.send().await {
            Ok(mut resp) => {
                let code = resp.status().as_u16();
                if code != 200 && code != 206 {
                    if let Ok(mut g) = worker_error.lock() {
                        *g = Some(format!("Update server returned HTTP {code}"));
                    }
                    return;
                }
                let append = code == 206 && offset > 0;
                if !append && offset > 0 {
                    seg.downloaded.store(0, Ordering::Relaxed);
                    total_received.store(0, Ordering::Relaxed);
                }

                let file_res = if append {
                    OpenOptions::new().create(true).append(true).open(part_path)
                } else {
                    File::create(part_path)
                };
                let mut writer = match file_res {
                    Ok(f) => BufWriter::with_capacity(256 * 1024, f),
                    Err(e) => {
                        if let Ok(mut g) = worker_error.lock() {
                            *g = Some(format!("Failed opening temp installer file: {e}"));
                        }
                        return;
                    }
                };

                reconnecting_flag.store(false, Ordering::Relaxed);
                let mut stream_err: Option<String> = None;

                while !ctx.stopped() {
                    match resp.chunk().await {
                        Ok(Some(chunk)) => {
                            if let Err(e) = writer.write_all(&chunk) {
                                if let Ok(mut g) = worker_error.lock() {
                                    *g = Some(format!("Failed writing installer bytes: {e}"));
                                }
                                return;
                            }
                            let n = chunk.len() as u64;
                            seg.downloaded.fetch_add(n, Ordering::Relaxed);
                            total_received.fetch_add(n, Ordering::Relaxed);
                            consecutive_errors = 0;
                        }
                        Ok(None) => break,
                        Err(e) => {
                            stream_err = Some(format!("{e}"));
                            break;
                        }
                    }
                }
                let _ = writer.flush();

                if ctx.stopped() {
                    return;
                }
                if let Some(err_text) = stream_err {
                    consecutive_errors += 1;
                    if consecutive_errors > MAX_SEGMENT_RETRIES {
                        if let Ok(mut g) = worker_error.lock() {
                            *g = Some(format!(
                                "Network dropped ({err_text}). Progress saved — tap Resume."
                            ));
                        }
                        return;
                    }
                    reconnecting_flag.store(true, Ordering::Relaxed);
                    sleep_interruptible(&ctx, (1000u64 << consecutive_errors.min(4)).min(15_000))
                        .await;
                    continue;
                }

                if probe.total_bytes == 0
                    || seg.downloaded.load(Ordering::Relaxed) >= probe.total_bytes
                {
                    break;
                }
            }
            Err(e) => {
                if ctx.stopped() {
                    return;
                }
                consecutive_errors += 1;
                if consecutive_errors > MAX_SEGMENT_RETRIES {
                    if let Ok(mut g) = worker_error.lock() {
                        *g = Some(format!(
                            "Connection error ({e}). Progress saved — tap Resume."
                        ));
                    }
                    return;
                }
                reconnecting_flag.store(true, Ordering::Relaxed);
                sleep_interruptible(&ctx, (1000u64 << consecutive_errors.min(4)).min(15_000))
                    .await;
            }
        }
    }
}
