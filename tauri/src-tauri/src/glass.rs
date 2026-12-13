//! The real glass behind the window: the desktop/wallpaper shows through, blurred.
//! macOS 26+: Apple's Liquid Glass. Older macOS: classic frosted vibrancy.
//! Windows 11 (22H2+): Acrylic (system backdrop) with rounded corners.
//! Windows 10 and the first Windows 11 release: plain blur (their Acrylic lags when the window is dragged).

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Theme, WebviewWindow};

/// Set once at startup: did native glass get applied? The page uses this to
/// decide whether it can make its own background see-through.
pub static ACTIVE: AtomicBool = AtomicBool::new(false);

/// Same corner radius as the .app-wrapper in styles.css (macOS).
#[cfg(target_os = "macos")]
const RADIUS: f64 = 18.0;

#[cfg(target_os = "macos")]
pub fn apply(window: &WebviewWindow) {
    use window_vibrancy::{
        apply_liquid_glass, apply_vibrancy, LiquidGlassOptions, NSGlassEffectViewStyle,
        NSVisualEffectMaterial, NSVisualEffectState,
    };

    // Debug builds only: UTKU_GLASS=clear|vibrancy lets us compare looks side by side.
    let choice = if cfg!(debug_assertions) {
        std::env::var("UTKU_GLASS").unwrap_or_default()
    } else {
        String::new()
    };

    let liquid = match choice.as_str() {
        "vibrancy" => Err(()),
        "clear" => apply_liquid_glass(window, LiquidGlassOptions::new(NSGlassEffectViewStyle::Clear).radius(RADIUS)).map_err(|_| ()),
        // Default: "Regular" Liquid Glass (real blur + glass edge; readable over busy wallpapers).
        _ => apply_liquid_glass(window, LiquidGlassOptions::new(NSGlassEffectViewStyle::Regular).radius(RADIUS)).map_err(|_| ()),
    };
    if liquid.is_ok() {
        clip_liquid_glass(window);
    }
    let ok = liquid.is_ok()
        || apply_vibrancy(
            window,
            NSVisualEffectMaterial::HudWindow,
            Some(NSVisualEffectState::Active), // stay frosted even when the app isn't focused
            Some(RADIUS),
        )
        .is_ok();
    ACTIVE.store(ok, Ordering::Relaxed);
}

/// When the window is active, Liquid Glass draws a soft shadow around its rounded shape;
/// the square window edge cuts that shadow off, which showed as faint square corners.
/// Clipping the glass layer to its own rounded shape keeps everything inside the corners.
#[cfg(target_os = "macos")]
fn clip_liquid_glass(window: &WebviewWindow) {
    use objc2_app_kit::NSView;
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    /// Tag window-vibrancy gives its glass view (see window-vibrancy's liquid_glass.rs).
    const GLASS_VIEW_TAG: isize = 96945937;

    let Ok(handle) = window.window_handle() else { return };
    let RawWindowHandle::AppKit(h) = handle.as_raw() else { return };
    let content: &NSView = unsafe { h.ns_view.cast::<NSView>().as_ref() };
    if let Some(glass) = content.viewWithTag(GLASS_VIEW_TAG) {
        glass.setWantsLayer(true);
        if let Some(layer) = glass.layer() {
            layer.setCornerRadius(RADIUS);
            layer.setMasksToBounds(true);
        }
    }
}

#[cfg(target_os = "windows")]
pub fn apply(window: &WebviewWindow) {
    // On Windows 11 the system draws the blurred backdrop and rounds the corners
    // (its own fixed ~8px radius); the page matches that radius on Windows.
    let _ = window.set_shadow(true);
    round_corners(window);
    let modern = windows_build() >= MODERN_BACKDROP_BUILD;
    MODERN.store(modern, Ordering::Relaxed);
    let ok = apply_windows_glass(window, TINT_DARK);
    if ok && modern {
        keep_glass_when_inactive(window);
    }
    ACTIVE.store(ok, Ordering::Relaxed);
}

/// From this Windows build on, the system draws Acrylic itself (smooth while dragging).
/// Older builds (Windows 10, Windows 11 21H2) only have the old Acrylic, which lags badly
/// when the window moves, so they get the plain blur instead.
#[cfg(target_os = "windows")]
const MODERN_BACKDROP_BUILD: u32 = 22523;
#[cfg(target_os = "windows")]
static MODERN: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "windows")]
fn apply_windows_glass(window: &WebviewWindow, tint: (u8, u8, u8, u8)) -> bool {
    if MODERN.load(Ordering::Relaxed) {
        window_vibrancy::apply_acrylic(window, Some(tint)).is_ok()
    } else {
        window_vibrancy::apply_blur(window, Some(tint)).is_ok()
    }
}

/// The real Windows build number (e.g. 19045 = Windows 10 22H2, 26100 = Windows 11 24H2).
#[cfg(target_os = "windows")]
fn windows_build() -> u32 {
    #[repr(C)]
    struct OsVersionInfoW {
        size: u32,
        major: u32,
        minor: u32,
        build: u32,
        platform: u32,
        service_pack: [u16; 128],
    }
    #[link(name = "ntdll", kind = "raw-dylib")]
    extern "system" {
        fn RtlGetVersion(info: *mut OsVersionInfoW) -> i32;
    }
    let mut v = OsVersionInfoW {
        size: std::mem::size_of::<OsVersionInfoW>() as u32,
        major: 0,
        minor: 0,
        build: 0,
        platform: 0,
        service_pack: [0; 128],
    };
    if unsafe { RtlGetVersion(&mut v) } == 0 { v.build } else { 0 }
}

/// Windows 11 turns the blurred backdrop into a flat solid colour as soon as the window
/// isn't the one in front (that's how the system draws inactive windows). Windows decides
/// this from the "is my frame active?" message it sends the window, so we always answer
/// "yes, active": the glass stays see-through when you click the desktop or another app.
/// Only how the frame is painted changes; keyboard focus works exactly as before.
#[cfg(target_os = "windows")]
fn keep_glass_when_inactive(window: &WebviewWindow) {
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
    use windows::Win32::UI::WindowsAndMessaging::WM_NCACTIVATE;

    unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, _id: usize, _data: usize) -> LRESULT {
        if msg == WM_NCACTIVATE {
            return unsafe { DefSubclassProc(hwnd, msg, WPARAM(1), lparam) };
        }
        unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
    }

    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let _ = SetWindowSubclass(HWND(hwnd.0 as _), Some(proc), 0x5554_4B55, 0);
        }
    }
}

#[cfg(target_os = "windows")]
const TINT_DARK: (u8, u8, u8, u8) = (20, 22, 31, 90);
#[cfg(target_os = "windows")]
const TINT_LIGHT: (u8, u8, u8, u8) = (236, 240, 250, 90);

#[cfg(target_os = "windows")]
fn round_corners(window: &WebviewWindow) {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND};
    if let Ok(hwnd) = window.hwnd() {
        let pref = DWMWCP_ROUND;
        unsafe {
            let _ = DwmSetWindowAttribute(
                windows::Win32::Foundation::HWND(hwnd.0 as _),
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &pref as *const _ as *const _,
                std::mem::size_of_val(&pref) as u32,
            );
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub fn apply(_window: &WebviewWindow) {}

/// Keep the native glass in step with the app's own 🌙/☀️ toggle
/// (not the system setting). Returns whether native glass is active.
#[tauri::command]
pub fn set_glass_theme(window: WebviewWindow, dark: bool) -> bool {
    let _ = window.set_theme(Some(if dark { Theme::Dark } else { Theme::Light }));
    #[cfg(target_os = "windows")]
    if ACTIVE.load(Ordering::Relaxed) {
        // Older Windows uses the tint; Windows 11 follows the window's dark/light mode set above.
        let _ = apply_windows_glass(&window, if dark { TINT_DARK } else { TINT_LIGHT });
    }
    ACTIVE.load(Ordering::Relaxed)
}
