use std::sync::Mutex;
#[allow(unused_imports)]
use tauri::{Emitter, Manager};

/// PDF'er, som macOS har bedt appen åbne (Finder: dobbeltklik, «Åbn med», træk til Dock-ikonet).
/// De lægges i kø, fordi de kan komme, før websiden er klar; siden henter dem med `take_opened_files`.
#[derive(Default)]
struct OpenQueue(Mutex<Vec<String>>);

#[tauri::command]
fn take_opened_files(queue: tauri::State<'_, OpenQueue>) -> Vec<String> {
    std::mem::take(&mut *queue.0.lock().unwrap())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(OpenQueue::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![take_opened_files])
        .setup(|app| {
            // Automatisk opdatering via GitHub Releases (kun desktop)
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            let _ = app;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Brandr Brandplan kunne ikke starte");

    app.run(|handle, event| {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        {
            if let tauri::RunEvent::Opened { urls } = &event {
                let paths: Vec<String> = urls
                    .iter()
                    .filter_map(|u| u.to_file_path().ok())
                    .map(|p| p.to_string_lossy().into_owned())
                    .collect();
                if !paths.is_empty() {
                    handle.state::<OpenQueue>().0.lock().unwrap().extend(paths);
                    let _ = handle.emit("brandr-open", ());
                    if let Some(w) = handle.get_webview_window("main") {
                        let _ = w.unminimize();
                        let _ = w.set_focus();
                    }
                }
            }
        }
        let _ = (handle, event);
    });
}
