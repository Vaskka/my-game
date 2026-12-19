mod steam;

use steam::SteamBridge;
use std::sync::Mutex;
use tauri::{Manager, State, WebviewWindow};

struct AppState {
    steam: Mutex<SteamBridge>,
}

#[tauri::command]
fn unlock_steam_achievement(state: State<'_, AppState>, achievement_id: String) -> Result<bool, String> {
    let bridge = state.steam.lock().map_err(|e| e.to_string())?;
    Ok(bridge.unlock_achievement(&achievement_id))
}

#[tauri::command]
fn steam_cloud_read(state: State<'_, AppState>, file_name: String) -> Result<Option<String>, String> {
    let bridge = state.steam.lock().map_err(|e| e.to_string())?;
    Ok(bridge.cloud_read(&file_name))
}

#[tauri::command]
fn steam_cloud_write(
    state: State<'_, AppState>,
    file_name: String,
    content: String,
) -> Result<bool, String> {
    let bridge = state.steam.lock().map_err(|e| e.to_string())?;
    Ok(bridge.cloud_write(&file_name, &content))
}

#[tauri::command]
fn open_wishlist_page(state: State<'_, AppState>, app_id: String) -> Result<(), String> {
    let bridge = state.steam.lock().map_err(|e| e.to_string())?;
    bridge.open_store_page(&app_id);
    Ok(())
}

#[tauri::command]
fn toggle_fullscreen(window: WebviewWindow) -> Result<bool, String> {
    let current = window.is_fullscreen().map_err(|e| e.to_string())?;
    let next = !current;
    window.set_fullscreen(next).map_err(|e| e.to_string())?;
    Ok(next)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Shared save folder between Demo and Full Edition so saves carry over automatically!
            let fallback_dir = app
                .path()
                .app_data_dir()
                .ok()
                .and_then(|p| p.parent().map(|parent| parent.join("hex-core-overclock-saves")));
            let bridge = SteamBridge::init(fallback_dir);
            app.manage(AppState {
                steam: Mutex::new(bridge),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            unlock_steam_achievement,
            steam_cloud_read,
            steam_cloud_write,
            open_wishlist_page,
            toggle_fullscreen
        ])
        .run(tauri::generate_context!())
        .expect("error while running HEX-CORE: OVERCLOCK");
}
