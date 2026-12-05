//! Tauri v2 desktop shell for Kyube Timer.
//!
//! The whole app is the Vite-built web frontend in `../dist`; this crate only
//! hosts it in the platform webview (WebView2 / WKWebView / WebKitGTK),
//! provides the auto-updater (checked from `src/lib/desktopUpdater.ts`) and
//! creates the main window with a custom title bar (`src/components/TitleBar.tsx`).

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
            #[cfg(desktop)]
            {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                app.handle().plugin(tauri_plugin_process::init())?;
                create_main_window(app)?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Kyube Timer");
}

/// The "main" window is declared in tauri.conf.json with `create: false` and
/// built here so each platform gets the right frame for the custom title bar:
/// - macOS keeps the native traffic lights over a transparent, overlay title bar.
/// - Windows and Linux drop the native frame; the web UI draws the window controls.
#[cfg(desktop)]
fn create_main_window(app: &mut tauri::App) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "main")
        .cloned()
        .expect("tauri.conf.json must declare the \"main\" window");

    let builder = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;

    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        // Inset that centres the traffic lights in the 36px web title bar.
        .traffic_light_position(tauri::LogicalPosition::new(14.0, 12.0));

    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);

    builder.build()?;
    Ok(())
}
