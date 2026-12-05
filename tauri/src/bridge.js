// Connects the page to the native (Rust) side, like preload.js did in the Electron version.
// Every command is checked again on the Rust side (links, paths, sizes), so the page can't
// make the native side do anything it shouldn't. Outside the app (plain browser preview)
// the native buttons just log, so the page can still be looked at and clicked through.
(function () {
    const tauri = window.__TAURI__;
    const invoke = (cmd, args) => tauri
        ? tauri.core.invoke(cmd, args).catch((e) => { console.warn(cmd, e); return null; })
        : (console.info('[preview] native action skipped:', cmd), Promise.resolve(null));

    window.api = {
        // window
        minimizeApp: () => invoke('minimize_window'),
        closeApp: () => invoke('close_app'),
        resizeWindow: (width, height) => invoke('resize_window', { width, height }),
        startDrag: () => invoke('start_drag'),
        setGlassTheme: (dark) => invoke('set_glass_theme', { dark }), // -> true if native glass is on
        appVersion: () => invoke('app_version'),       // -> "2.1.0" (null in a plain browser)

        // tiles
        pickApp: () => invoke('pick_app'),            // -> { path, icon } or null
        launchApp: (path) => invoke('launch_app', { path }),
        openExternal: (url) => invoke('open_link', { url }),
        readClipboard: () => invoke('read_clipboard'),

        // timer end, settings file, yes/no question
        notifyTimerDone: () => invoke('notify_timer_done'),
        prepareNotifications: () => invoke('prepare_notifications'),   // macOS asks 'Allow notifications?' once
        exportSettings: (contents) => invoke('export_settings', { contents }),      // -> true if saved
        importSettings: () => tauri                                                 // -> file text or null
            ? tauri.core.invoke('import_settings').catch((e) => { alert(String(e)); return null; })
            : Promise.resolve(null),
        confirm: (message, okLabel) => invoke('confirm_dialog', { message, okLabel }), // -> true / false

        // pictures (tile image + avatar) -> a ready-to-show image, or null if cancelled
        pickImage: () => tauri
            ? tauri.core.invoke('pick_image').catch((e) => { alert(String(e)); return null; })
            : Promise.resolve(null),
    };

    // WebKit (macOS) silently ignores alert(), so show the page's messages as a native dialog.
    if (tauri) window.alert = (message) => { invoke('show_alert', { message: String(message) }); };
})();
