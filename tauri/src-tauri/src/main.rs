// Hide the extra console window on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod glass;
mod icons;
mod notify;
mod images;

use std::path::{Path, PathBuf};
use tauri::{AppHandle, LogicalSize, Manager, WebviewWindow};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_opener::OpenerExt;

/// Longest link or file path we accept from the page.
const MAX_INPUT_LEN: usize = 4096;

/// Which files count as an "app" on each platform.
#[cfg(target_os = "macos")]
const APP_EXTENSIONS: &[&str] = &["app"];
#[cfg(not(target_os = "macos"))]
const APP_EXTENSIONS: &[&str] = &["exe", "lnk", "bat", "cmd"];

const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "gif", "ico", "webp", "bmp"];

// ---------- window ----------

/// The "—" button.
/// The app's version (from tauri.conf.json), shown at the bottom of the main menu.
#[tauri::command]
fn app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn minimize_window(window: WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

/// The "X" button: quits the whole app (same as the Electron version).
#[tauri::command]
fn close_app(app: AppHandle) {
    app.exit(0);
}

/// Auto-fit the window to the page. Sizes are clamped so a bad value
/// can never create a giant or zero-size window (same limits as main.js).
#[tauri::command]
fn resize_window(window: WebviewWindow, width: f64, height: f64) -> Result<f64, String> {
    if !width.is_finite() || !height.is_finite() {
        return Err("invalid size".into());
    }
    let w = width.round().clamp(200.0, 1200.0);
    let mut h = height.round().clamp(200.0, 2000.0);

    // Keep the whole window on screen: never taller than the usable screen area
    // (menu bar / Dock / taskbar excluded; the page scrolls if it must), and if the
    // bottom would run past it, move the window up.
    let monitor = window.current_monitor().ok().flatten();
    let scale = window.scale_factor().unwrap_or(1.0);
    if let Some(m) = &monitor {
        let area = m.work_area();
        let avail = area.size.height as f64 / scale;
        h = h.min(avail.floor());
    }
    window
        .set_size(LogicalSize::new(w, h))
        .map_err(|e| e.to_string())?;
    if let (Some(m), Ok(pos)) = (&monitor, window.outer_position()) {
        let area = m.work_area();
        let bottom_limit = area.position.y + area.size.height as i32;
        let height_px = (h * scale).round() as i32;
        if pos.y + height_px > bottom_limit {
            let y = (bottom_limit - height_px).max(area.position.y);
            let _ = window.set_position(tauri::PhysicalPosition::new(pos.x, y));
        }
    }
    Ok(h) // the height actually used (smaller than asked only on a very short screen)
}

/// Drag the window from any empty area. The OS moves the window itself.
#[tauri::command]
fn start_drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

// ---------- links & clipboard ----------

/// Open a web link in the default browser. Only http:// and https:// are
/// ever handed to the OS (blocks file:, javascript:, custom app schemes…).
#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    if url.len() > MAX_INPUT_LEN {
        return Err("link too long".into());
    }
    let parsed = tauri::Url::parse(url.trim()).map_err(|_| "not a valid link".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("only http and https links are allowed".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Text currently on the clipboard (for the 🔗 "add link" menu item).
#[tauri::command]
fn read_clipboard(app: AppHandle) -> String {
    let text = app.clipboard().read_text().unwrap_or_default();
    text.chars().take(MAX_INPUT_LEN).collect()
}

/// The page's alert() messages (e.g. "No web link found on the clipboard").
/// WebKit on macOS ignores alert(), so the page sends them here and we show a
/// native dialog instead. Fixed title, plain text only, length-limited.
#[tauri::command]
async fn show_alert(message: String) {
    let text: String = message.chars().take(500).collect();
    rfd::AsyncMessageDialog::new()
        .set_level(rfd::MessageLevel::Info)
        .set_title("Utku Dashboard")
        .set_description(text)
        .show()
        .await;
}

// ---------- export / import ----------

const MAX_SETTINGS_BYTES: usize = 5 * 1024 * 1024;

/// Save the settings the page prepared (JSON) to a file the user picks.
#[tauri::command]
async fn export_settings(contents: String) -> Result<bool, String> {
    if contents.len() > MAX_SETTINGS_BYTES {
        return Err("settings too large".into());
    }
    serde_json::from_str::<serde_json::Value>(&contents).map_err(|_| "not valid settings".to_string())?;
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Export Utku Dashboard settings")
        .set_file_name("Utku Dashboard settings.json")
        .add_filter("Settings", &["json"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    std::fs::write(file.path(), contents).map_err(|e| e.to_string())?;
    Ok(true)
}

/// Let the user pick a settings file; returns its text (the page checks every field).
#[tauri::command]
async fn import_settings() -> Result<Option<String>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title("Import Utku Dashboard settings")
        .add_filter("Settings", &["json"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let meta = std::fs::metadata(file.path()).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() as usize > MAX_SETTINGS_BYTES {
        return Err("This file is too large to be a settings file.".into());
    }
    let text = std::fs::read_to_string(file.path()).map_err(|_| "Could not read that file.".to_string())?;
    serde_json::from_str::<serde_json::Value>(&text).map_err(|_| "That file isn't a settings file.".to_string())?;
    Ok(Some(text))
}

/// Yes/No question as a native dialog (fixed title, length-limited text).
#[tauri::command]
async fn confirm_dialog(message: String, ok_label: String) -> bool {
    let text: String = message.chars().take(600).collect();
    let ok: String = ok_label.chars().take(20).collect();
    let result = rfd::AsyncMessageDialog::new()
        .set_level(rfd::MessageLevel::Info)
        .set_title("Utku Dashboard")
        .set_description(text)
        .set_buttons(rfd::MessageButtons::OkCancelCustom(ok.clone(), "Cancel".into()))
        .show()
        .await;
    matches!(result, rfd::MessageDialogResult::Custom(ref s) if *s == ok) || matches!(result, rfd::MessageDialogResult::Ok)
}

// ---------- apps ----------

#[derive(serde::Serialize)]
struct PickedApp {
    path: String,
    icon: Option<String>,
}

/// ⚙️ "Assign app": native file picker for apps, then the app's real icon.
#[tauri::command]
async fn pick_app(window: WebviewWindow) -> Option<PickedApp> {
    let dialog = rfd::AsyncFileDialog::new()
        .set_title("Choose an app")
        .add_filter("Applications", APP_EXTENSIONS);
    #[cfg(target_os = "macos")]
    let dialog = dialog.set_directory("/Applications");
    #[cfg(target_os = "windows")]
    let dialog = dialog.set_parent(&window);
    #[cfg(not(target_os = "windows"))]
    let _ = &window;

    let file = dialog.pick_file().await?;
    let path = file.path().to_path_buf();
    if !is_app_path(&path) {
        return None;
    }
    let icon = icons::app_icon_png(&path).map(|png| images::png_to_data_url(&png));
    Some(PickedApp {
        path: path.to_string_lossy().into_owned(),
        icon,
    })
}

/// Left-click on an app tile. The path must still exist and must be an app
/// (.app on macOS; .exe/.lnk/.bat/.cmd on Windows) before anything is opened.
#[tauri::command]
async fn launch_app(app: AppHandle, path: String) -> Result<(), String> {
    if path.trim().is_empty() || path.len() > MAX_INPUT_LEN {
        return Err("invalid path".into());
    }
    let p = PathBuf::from(&path);
    if !p.exists() {
        rfd::AsyncMessageDialog::new()
            .set_level(rfd::MessageLevel::Warning)
            .set_title("App not found")
            .set_description(format!("Could not find:\n{path}"))
            .show()
            .await;
        return Err("app not found".into());
    }
    if !is_app_path(&p) {
        return Err("not an app".into());
    }
    app.opener()
        .open_path(p.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

fn is_app_path(p: &Path) -> bool {
    let ext_ok = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| APP_EXTENSIONS.iter().any(|a| a.eq_ignore_ascii_case(e)))
        .unwrap_or(false);
    // A macOS app is a folder ("bundle"); a Windows app is a file.
    let kind_ok = if cfg!(target_os = "macos") { p.is_dir() } else { p.is_file() };
    ext_ok && kind_ok
}

// ---------- pictures ----------

/// 🖼️ custom tile image and the avatar: native picker for pictures. The picture
/// is shrunk and kept inside the app's own storage (returned as an image the page can show).
#[tauri::command]
async fn pick_image(window: WebviewWindow) -> Result<Option<String>, String> {
    let dialog = rfd::AsyncFileDialog::new()
        .set_title("Choose an image")
        .add_filter("Images", IMAGE_EXTENSIONS);
    #[cfg(target_os = "windows")]
    let dialog = dialog.set_parent(&window);
    #[cfg(not(target_os = "windows"))]
    let _ = &window;

    let Some(file) = dialog.pick_file().await else {
        return Ok(None);
    };
    let path = file.path().to_path_buf();
    // Decoding/resizing can take a moment for big photos: do it off the UI thread.
    tauri::async_runtime::spawn_blocking(move || images::picture_to_data_url(&path))
        .await
        .map_err(|e| e.to_string())?
        .map(Some)
}

/// Sample content for design screenshots (debug builds only; not saved).
const DEMO_JS: &str = r#"
(function () {
  const fav = (d) => ({ path: 'https://' + d, isLink: true, icon: 'https://www.google.com/s2/favicons?domain=' + d + '&sz=128' });
  apps = [fav('github.com'), fav('youtube.com'), fav('figma.com'), fav('spotify.com'), fav('notion.so'),
          fav('mail.google.com'), fav('calendar.google.com'), null, null, null, null, null, null, null, null];
  renderApps();
  todos = [{ text: 'Review glass design', checked: true }, { text: 'Export icons for Windows', checked: false }];
  renderTodos();
})();
"#;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        // Security: the window may only ever show the app itself (no navigating to websites).
        .plugin(
            tauri::plugin::Builder::<tauri::Wry, ()>::new("nav-guard")
                .on_navigation(|_webview, url| {
                    matches!(
                        (url.scheme(), url.host_str()),
                        ("tauri", Some("localhost")) | ("http", Some("tauri.localhost")) | ("https", Some("tauri.localhost"))
                    ) || url.scheme() == "about"
                })
                .build(),
        )
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                glass::apply(&window);
            }
            notify::install();
            Ok(())
        })
        .on_page_load(|webview, payload| {
            // Debug builds only, for before/after screenshots:
            //   UTKU_DEMO=1  shows sample tiles + to-dos (shown only, never saved)
            if cfg!(debug_assertions) && payload.event() == tauri::webview::PageLoadEvent::Finished {
                {
                    if std::env::var("UTKU_DEMO").as_deref() != Ok("1") { return; }
                    let _ = webview.eval(DEMO_JS);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            glass::set_glass_theme,
            app_version,
            minimize_window,
            close_app,
            resize_window,
            start_drag,
            open_link,
            read_clipboard,
            show_alert,
            notify::notify_timer_done,
            notify::prepare_notifications,
            export_settings,
            import_settings,
            confirm_dialog,
            pick_app,
            launch_app,
            pick_image
        ])
        .run(tauri::generate_context!())
        .expect("error while running Utku Dashboard");
}
