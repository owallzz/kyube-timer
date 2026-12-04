//! Tauri v2 desktop shell for Kyube Timer.
//!
//! The whole app is the Vite-built web frontend in `../dist`; this crate only
//! hosts it in the platform webview (WebView2 / WKWebView / WebKitGTK).

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Kyube Timer");
}
