fn main() {
    // Declaring the app's own commands here makes Tauri require an explicit
    // permission for each one (see capabilities/main.json). Anything not listed
    // there cannot be called from the page.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "minimize_window",
            "close_app",
            "resize_window",
            "start_drag",
            "set_glass_theme",
            "open_link",
            "read_clipboard",
            "show_alert",
            "notify_timer_done",
            "prepare_notifications",
            "export_settings",
            "import_settings",
            "confirm_dialog",
            "pick_app",
            "launch_app",
            "pick_image",
            "app_version",
        ]),
    ))
    .expect("failed to run tauri-build");
}
