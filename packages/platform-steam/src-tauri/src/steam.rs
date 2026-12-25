use std::fs;
use std::path::PathBuf;
use std::process::Command;
#[cfg(feature = "steamworks")]
use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc, Arc,
};
#[cfg(feature = "steamworks")]
use std::thread;
#[cfg(feature = "steamworks")]
use std::time::Duration;

/// Maps all 20 canonical @my-game/core ACHIEVEMENT_CATALOG IDs to Steamworks API Achievement Keys.
pub fn map_to_steam_api_key(id: &str) -> &'static str {
    match id {
        "first_merge" => "ACH_FIRST_MERGE",
        "tier3_forge" => "ACH_TIER3_FORGE",
        "mythic_lv4" => "ACH_MYTHIC_LV4",
        "boss_w4" => "ACH_BOSS_W4",
        "boss_w8" => "ACH_BOSS_W8",
        "campaign_clear" => "ACH_CAMPAIGN_CLEAR",
        "flawless_clear" => "ACH_FLAWLESS_CLEAR",
        "endless_16" => "ACH_ENDLESS_16",
        "endless_20" => "ACH_ENDLESS_20",
        "ascension_1" => "ACH_ASCENSION_1",
        "ascension_2" => "ACH_ASCENSION_2",
        "ascension_3" => "ACH_ASCENSION_3",
        "ascension_4" => "ACH_ASCENSION_4",
        "dps_1000" => "ACH_DPS_1000",
        "dps_5000" => "ACH_DPS_5000",
        "synergy_web" => "ACH_SYNERGY_WEB",
        "rich_50" => "ACH_RICH_50",
        "overload_gambler" => "ACH_OVERLOAD_GAMBLER",
        "daily_clear" => "ACH_DAILY_CLEAR",
        "tech_maxed" => "ACH_TECH_MAXED",
        _ => "ACH_UNKNOWN",
    }
}

/// Safe filename sanitizer preventing path traversal on cloud/disk saves.
fn sanitize_filename(raw: &str) -> Option<String> {
    if raw.is_empty() || raw.len() > 96 {
        return None;
    }
    if raw
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
        && !raw.contains("..")
    {
        Some(raw.to_string())
    } else {
        None
    }
}

/// Steamworks SDK bridge with dedicated SingleClient callback pump thread
/// and graceful offline / no-Steam-client fallback.
pub struct SteamBridge {
    #[cfg(feature = "steamworks")]
    client: Option<steamworks::Client>,
    #[cfg(feature = "steamworks")]
    shutdown: Arc<AtomicBool>,
    fallback_save_dir: Option<PathBuf>,
}

impl SteamBridge {
    pub fn init(fallback_save_dir: Option<PathBuf>) -> Self {
        if let Some(ref dir) = fallback_save_dir {
            let _ = fs::create_dir_all(dir);
        }

        #[cfg(feature = "steamworks")]
        let (client, shutdown) = {
            let shutdown_flag = Arc::new(AtomicBool::new(false));
            let shutdown_worker = Arc::clone(&shutdown_flag);
            let (tx, rx) = mpsc::sync_channel::<Option<steamworks::Client>>(1);

            let _ = thread::Builder::new()
                .name("hexcore-steam-callbacks".to_string())
                .spawn(move || {
                    let configured_app_id = option_env!("STEAM_APP_ID")
                        .and_then(|s| s.trim().parse::<u32>().ok())
                        .filter(|&id| id > 0);

                    let init_res = match configured_app_id {
                        Some(app_id) => steamworks::Client::init_app(steamworks::AppId(app_id)),
                        None => steamworks::Client::init(),
                    };

                    match init_res {
                        Ok((c, single)) => {
                            let _ = tx.send(Some(c));
                            // Keep SingleClient alive on its owning thread and pump Steam callbacks at 20Hz
                            while !shutdown_worker.load(Ordering::Relaxed) {
                                single.run_callbacks();
                                thread::sleep(Duration::from_millis(50));
                            }
                        }
                        Err(_) => {
                            // Graceful degradation when Steam client is closed or running standalone
                            let _ = tx.send(None);
                        }
                    }
                });

            let resolved_client = rx.recv_timeout(Duration::from_secs(3)).ok().flatten();
            (resolved_client, shutdown_flag)
        };

        Self {
            #[cfg(feature = "steamworks")]
            client,
            #[cfg(feature = "steamworks")]
            shutdown,
            fallback_save_dir,
        }
    }

    pub fn unlock_achievement(&self, internal_id: &str) -> bool {
        let api_key = map_to_steam_api_key(internal_id);
        if api_key == "ACH_UNKNOWN" {
            return false;
        }

        #[cfg(feature = "steamworks")]
        if let Some(ref client) = self.client {
            let stats = client.user_stats();
            if stats.achievement(api_key).set().is_ok() {
                let _ = stats.store_stats();
                return true;
            }
        }

        // Offline / non-Steamworks build: acknowledge cleanly without failing gameplay
        false
    }

    pub fn cloud_read(&self, file_name: &str) -> Option<String> {
        let safe = sanitize_filename(file_name)?;

        #[cfg(feature = "steamworks")]
        if let Some(ref client) = self.client {
            let remote = client.remote_storage();
            let file = remote.file(&safe);
            if file.exists() {
                use std::io::Read;
                let mut buf = String::new();
                if file.read().read_to_string(&mut buf).is_ok() && !buf.is_empty() {
                    return Some(buf);
                }
            }
        }

        if let Some(ref dir) = self.fallback_save_dir {
            let path = dir.join(&safe);
            if let Ok(content) = fs::read_to_string(path) {
                if !content.is_empty() {
                    return Some(content);
                }
            }
        }
        None
    }

    pub fn cloud_write(&self, file_name: &str, content: &str) -> bool {
        let Some(safe) = sanitize_filename(file_name) else {
            return false;
        };

        let mut wrote = false;

        #[cfg(feature = "steamworks")]
        if let Some(ref client) = self.client {
            use std::io::Write;
            let remote = client.remote_storage();
            let file = remote.file(&safe);
            if file.write().write_all(content.as_bytes()).is_ok() {
                wrote = true;
            }
        }

        if let Some(ref dir) = self.fallback_save_dir {
            let path = dir.join(&safe);
            if fs::write(path, content).is_ok() {
                wrote = true;
            }
        }
        wrote
    }

    pub fn open_store_page(&self, app_id: &str) {
        let clean_id: String = app_id.chars().filter(|c| c.is_ascii_digit()).collect();
        let target_id = if clean_id.is_empty() { "480" } else { &clean_id };

        #[cfg(feature = "steamworks")]
        if let Some(ref client) = self.client {
            if let Ok(parsed) = target_id.parse::<u32>() {
                client.friends().activate_game_overlay_to_store(
                    steamworks::AppId(parsed),
                    steamworks::OverlayToStoreFlag::None,
                );
                return;
            }
        }

        // Open Steam Store page via OS default URL handler
        let url = format!("https://store.steampowered.com/app/{}/", target_id);
        #[cfg(target_os = "macos")]
        {
            let _ = Command::new("open").arg(&url).spawn();
        }
        #[cfg(target_os = "windows")]
        {
            let _ = Command::new("cmd").args(["/C", "start", "", &url]).spawn();
        }
        #[cfg(target_os = "linux")]
        {
            let _ = Command::new("xdg-open").arg(&url).spawn();
        }
    }
}

impl Drop for SteamBridge {
    fn drop(&mut self) {
        #[cfg(feature = "steamworks")]
        self.shutdown.store(true, Ordering::Relaxed);
    }
}
