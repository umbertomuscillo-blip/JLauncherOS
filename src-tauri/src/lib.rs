#![deny(clippy::unwrap_used)]

pub mod app_config;
pub mod app_indexer;
pub mod calendar_sync;
pub mod clipboard_daemon;
pub mod file_ops_uninstaller;
pub mod gestures_hotkeys;
pub mod hardware_monitor;
pub mod ipc_client;
pub mod media_animated_artwork;
pub mod media_observer;
pub mod media_poller;
pub mod media_system_bridge;
pub mod notch_detector;
pub mod sidecar_manager;
pub mod window_manager;

use sidecar_manager::SidecarState;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{ActivationPolicy, Manager, RunEvent, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Hotkey globale di default (specchio di DEFAULT_LAUNCH_HOTKEY in launchme.ts).
const DEFAULT_LAUNCH_HOTKEY: &str = "CommandOrControl+4";

static PENDING_OPEN_VINYL: AtomicBool = AtomicBool::new(false);

pub fn mark_pending_open_vinyl() {
    PENDING_OPEN_VINYL.store(true, Ordering::Release);
}

#[tauri::command]
fn consume_pending_open_vinyl() -> bool {
    PENDING_OPEN_VINYL.swap(false, Ordering::AcqRel)
}

#[tauri::command]
fn get_ipc_secret(state: tauri::State<'_, SidecarState>) -> Result<String, String> {
    match state.get_ipc_secret() {
        Ok(Some(secret)) => Ok(secret),
        Ok(None) => Err("IPC Secret non ancora generato".to_string()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn open_app(app_path: String) -> Result<(), String> {
    log::info!("[lib] Avvio applicazione/percorso: {app_path}");
    let resolved_path = if app_path.starts_with("~/") {
        match std::env::var("HOME") {
            Ok(home) => app_path.replacen('~', &home, 1),
            Err(e) => {
                log::warn!("[lib] Impossibile recuperare $HOME per espandere '~': {e}");
                app_path
            }
        }
    } else {
        app_path
    };

    if resolved_path.ends_with(".sh") {
        if !std::path::Path::new(&resolved_path).is_file() {
            let msg = format!("Script non trovato: '{resolved_path}'");
            log::error!("[lib] {msg}");
            return Err(msg);
        }
        let log_dir = std::env::var("HOME")
            .map(|h| std::path::PathBuf::from(h).join("Library/Logs/JLauncherOS"))
            .unwrap_or_else(|_| std::env::temp_dir().join("jlauncheros-logs"));
        let _ = std::fs::create_dir_all(&log_dir);
        let log_file = log_dir.join("scripts.log");
        let log_path_str = log_file.to_string_lossy().to_string();

        std::process::Command::new("/bin/zsh")
            .args([
                "-c",
                "nohup \"$1\" >>\"$2\" 2>&1 &",
                "zsh",
                &resolved_path,
                &log_path_str,
            ])
            .spawn()
            .map_err(|e| {
                let msg = format!("Errore durante l'avvio dello script '{resolved_path}': {e}");
                log::error!("[lib] {msg}");
                msg
            })?;
        return Ok(());
    }

    std::process::Command::new("/usr/bin/open")
        .arg(&resolved_path)
        .spawn()
        .map_err(|e| {
            let msg = format!("Errore durante l'avvio di '{resolved_path}': {e}");
            log::error!("[lib] {msg}");
            msg
        })?;
    Ok(())
}

#[tauri::command]
fn open_vinyl_studio(app: tauri::AppHandle) -> Result<(), String> {
    mark_pending_open_vinyl();
    window_manager::set_launcher_visibility(app.clone(), true)?;
    tauri::Emitter::emit(&app, "launcher://open-vinyl-studio", true)
        .map_err(|e| format!("Emissione launcher://open-vinyl-studio fallita: {e}"))
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppleNoteReelLink {
    pub url: String,
    pub note_title: String,
    pub platform: String,
}

#[tauri::command]
async fn scan_apple_notes_reel_links() -> Result<Vec<AppleNoteReelLink>, String> {
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(|| {
            use std::collections::HashSet;
            use std::process::Command;

            let script = r#"tell application "Notes"
  set outText to ""
  set targetNotes to (every note whose name contains "Jlauncher" or name contains "jlauncher")
  if (count of targetNotes) is 0 then
    set targetNotes to every note
  end if
  repeat with n in targetNotes
    try
      set nTitle to name of n
      set nBody to plaintext of n
      if (nBody contains "tiktok.com") or (nBody contains "instagram.com/reel") or (nBody contains "instagr.am") or (nBody contains "youtube.com/shorts") or (nBody contains "youtu.be") then
        set outText to outText & "<<<NOTE>>>" & nTitle & "<<<BODY>>>" & nBody & linefeed
      end if
    end try
  end repeat
  return outText
end tell"#;

            let out = Command::new("/usr/bin/osascript")
                .arg("-e")
                .arg(script)
                .output()
                .map_err(|e| format!("Impossibile leggere Apple Note: {e}"))?;

            if !out.status.success() {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                log::error!("[notes_scanner] osascript Notes fallito: {err}");
                let lower = err.to_lowercase();
                if lower.contains("-1743")
                    || lower.contains("not authorized")
                    || lower.contains("non autorizzat")
                    || lower.contains("not permitted")
                {
                    return Err("TCC_NOTES_DENIED: Permesso Automazione per Apple Note negato.".to_string());
                }
                return Err(format!("Errore lettura Apple Note: {err}"));
            }

            let raw = String::from_utf8_lossy(&out.stdout);
            let mut results = Vec::new();
            let mut seen = HashSet::new();

            for chunk in raw.split("<<<NOTE>>>").skip(1) {
                let mut parts = chunk.splitn(2, "<<<BODY>>>");
                let note_title = parts.next().unwrap_or("Nota").trim().to_string();
                let body = parts.next().unwrap_or("");

                for token in body.split_whitespace() {
                    let clean = token
                        .trim_matches(|c: char| matches!(c, ',' | '.' | ')' | '(' | '"' | '\'' | '<' | '>'));
                    let lower = clean.to_lowercase();
                    if (lower.starts_with("http://") || lower.starts_with("https://"))
                        && (lower.contains("tiktok.com")
                            || lower.contains("instagram.com/reel")
                            || lower.contains("instagr.am")
                            || lower.contains("youtube.com/shorts")
                            || lower.contains("youtu.be"))
                        && seen.insert(clean.to_string())
                    {
                        let platform = if lower.contains("tiktok.com") {
                            "tiktok"
                        } else if lower.contains("youtube.com") || lower.contains("youtu.be") {
                            "youtube_shorts"
                        } else {
                            "instagram"
                        };
                        results.push(AppleNoteReelLink {
                            url: clean.to_string(),
                            note_title: note_title.clone(),
                            platform: platform.to_string(),
                        });
                    }
                }
            }

            Ok(results)
        })
        .await
        .map_err(|e| format!("Task scan_apple_notes_reel_links fallito: {e}"))?
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(Vec::new())
    }
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct FocusStatus {
    pub is_dnd_active: bool,
    pub mode_name: String,
    pub is_silenced: bool,
}

#[tauri::command]
async fn get_focus_status() -> Result<FocusStatus, String> {
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(|| {
            use std::process::Command;
            let output = Command::new("defaults")
                .args(["read", "com.apple.controlcenter", "NSStatusItem Visible DoNotDisturb"])
                .output();

            let is_dnd = if let Ok(out) = output {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                s == "1" || s == "true"
            } else {
                false
            };

            Ok(FocusStatus {
                is_dnd_active: is_dnd,
                mode_name: if is_dnd { "Full Immersion".to_string() } else { "Normale".to_string() },
                is_silenced: is_dnd,
            })
        })
        .await
        .map_err(|e| format!("Task get_focus_status fallito: {e}"))?
    }

    #[cfg(not(target_os = "macos"))]
    Ok(FocusStatus {
        is_dnd_active: false,
        mode_name: "Normale".to_string(),
        is_silenced: false,
    })
}

pub fn run() {
    #[cfg(unix)]
    let _instance_lock = {
        use std::os::unix::io::AsRawFd;
        let lock_path = std::env::temp_dir().join("jlauncheros.instance.lock");
        let file = std::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .open(&lock_path)
            .ok();
        if let Some(ref f) = file {
            let rc = unsafe { libc::flock(f.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) };
            if rc != 0 {
                eprintln!("[JLauncherOS] Un'altra istanza è già in esecuzione. Uscita pulita.");
                return;
            }
        }
        file
    };

    let sidecar_state = SidecarState::new();
    let sidecar_state_clone = sidecar_state.clone();
    let sidecar_state_run = sidecar_state.clone();

    let clipboard_state: clipboard_daemon::SharedClipboard =
        Arc::new(Mutex::new(clipboard_daemon::ClipboardState::default()));
    clipboard_daemon::start_clipboard_daemon(clipboard_state.clone());

    let hardware_state = hardware_monitor::HardwareState::default();
    let ipc_client_state = Arc::new(ipc_client::IpcClientState::default());
    let ipc_client_setup = ipc_client_state.clone();
    let ipc_client_exit = ipc_client_state.clone();

    let result = tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().build())
        .manage(sidecar_state.clone())
        .manage(clipboard_state)
        .manage(hardware_state)
        .manage(ipc_client_state)
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    // Solo su Pressed: su Released il launcher si richiuderebbe subito.
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    if let Err(e) = window_manager::toggle_launcher_window(app.clone()) {
                        log::error!("[hotkey] toggle_launcher_window fallito: {e}");
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            get_ipc_secret,
            window_manager::toggle_launcher_window,
            window_manager::set_launcher_visibility,
            window_manager::set_notch_expanded,
            window_manager::recalculate_notch_metrics,
            window_manager::set_desktop_dock_mode,
            app_indexer::scan_apps,
            app_indexer::get_app_icon,
            app_indexer::prefetch_app_icons,
            gestures_hotkeys::configure_gestures,
            open_app,
            file_ops_uninstaller::search_files,
            file_ops_uninstaller::quicklook_preview,
            file_ops_uninstaller::show_in_finder,
            file_ops_uninstaller::trash_file,
            file_ops_uninstaller::scan_app_leftovers,
            file_ops_uninstaller::move_to_trash_batch,
            clipboard_daemon::get_clipboard_history,
            clipboard_daemon::copy_to_clipboard,
            clipboard_daemon::clear_clipboard_history,
            clipboard_daemon::toggle_favorite_clipboard,
            media_system_bridge::get_media_status,
            media_system_bridge::media_play_pause,
            media_system_bridge::media_next_track,
            media_system_bridge::media_previous_track,
            media_system_bridge::media_seek,
            media_system_bridge::get_system_volume,
            media_system_bridge::set_system_volume,
            open_vinyl_studio,
            consume_pending_open_vinyl,
            hardware_monitor::get_hardware_stats,
            notch_detector::get_notch_metrics,
            get_focus_status,
            calendar_sync::get_unihub_upcoming_events,
            calendar_sync::get_unihub_study_tasks,
            calendar_sync::save_unihub_study_tasks,
            calendar_sync::sync_unihub_to_apple_calendar,
            scan_apple_notes_reel_links,
            media_poller::get_cached_media_status,
            media_animated_artwork::resolve_animated_artwork,
            app_config::get_preferences,
            app_config::patch_preferences,
            ipc_client::daemon_rpc_call,
            ipc_client::daemon_ipc_status,
            ipc_client::daemon_ipc_reconnect,
        ])
        .setup(move |app| {
            println!("[JLauncherOS Host] Inizializzazione applicazione Tauri v2...");
            if let Err(err) = sidecar_state_clone.spawn(&app.handle()) {
                eprintln!(
                    "[JLauncherOS Host] ERRORE durante lo spawn del sidecar Python: {}",
                    err
                );
            }

            #[cfg(target_os = "macos")]
            app.set_activation_policy(ActivationPolicy::Accessory);

            let handle = app.handle().clone();
            if let Err(e) = window_manager::setup_overlay_windows(&handle) {
                log::error!("[setup] configurazione overlay finestre fallita: {e}");
            }
            if let Err(e) = window_manager::position_notch_on_primary_monitor(&handle) {
                log::error!("[setup] posizionamento notch fallito: {e}");
            }
            app.global_shortcut().register(DEFAULT_LAUNCH_HOTKEY).map_err(|e| {
                log::error!("[setup] registrazione hotkey '{DEFAULT_LAUNCH_HOTKEY}' fallita: {e}");
                e
            })?;
            if let Err(e) = gestures_hotkeys::start(&handle) {
                log::error!("[setup] avvio gestures_hotkeys fallito: {e}");
            }
            media_observer::start();
            media_poller::start(&handle);
            ipc_client::start(&handle, ipc_client_setup.clone(), sidecar_state_clone.clone());

            // Tray Icon nella Menu Bar di macOS per controllo rapido e stato
            let toggle_i = tauri::menu::MenuItem::with_id(app, "toggle", "Apri / Chiudi JLauncherOS (⌘4)", true, None::<&str>)
                .map_err(|e| format!("{e}"))?;
            let quit_i = tauri::menu::MenuItem::with_id(app, "quit", "Esci da JLauncherOS", true, None::<&str>)
                .map_err(|e| format!("{e}"))?;
            let menu = tauri::menu::Menu::with_items(app, &[&toggle_i, &quit_i])
                .map_err(|e| format!("{e}"))?;

            let mut tray_builder = tauri::tray::TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::Click {
                        button: tauri::tray::MouseButton::Left,
                        button_state: tauri::tray::MouseButtonState::Up,
                        ..
                    } = event {
                        let app = tray.app_handle();
                        if let Err(e) = window_manager::toggle_launcher_window(app.clone()) {
                            log::error!("[tray] toggle fallito: {e}");
                        }
                    }
                })
                .on_menu_event(|app, event| {
                    match event.id.as_ref() {
                        "toggle" => {
                            if let Err(e) = window_manager::toggle_launcher_window(app.clone()) {
                                log::error!("[tray_menu] toggle fallito: {e}");
                            }
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            if let Err(e) = tray_builder.build(app) {
                log::error!("[setup] creazione tray icon fallita: {e}");
            }

            // Mostriamo il launcher all'avvio iniziale per feedback visivo immediato
            let handle_open = app.handle().clone();
            if let Err(e) = window_manager::set_launcher_visibility(handle_open, true) {
                log::error!("[setup] apertura launcher iniziale fallita: {e}");
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            // Launcher e Notch non vengono mai distrutti: la chiusura equivale a nasconderlo (launcher) o ignorarla (notch).
            if let WindowEvent::CloseRequested { api, .. } = event {
                match window.label() {
                    window_manager::LAUNCHER_LABEL => {
                        api.prevent_close();
                        if let Err(e) = window_manager::set_launcher_visibility(window.app_handle().clone(), false) {
                            log::error!("[window_event] hide su CloseRequested launcher fallito: {e}");
                        }
                    }
                    window_manager::NOTCH_LABEL => {
                        api.prevent_close();
                        log::warn!("[window_event] CloseRequested intercettato per finestra notch: chiusura prevenuta");
                    }
                    _ => {}
                }
            }
        })
        .build(tauri::generate_context!());

    match result {
        Ok(app) => app.run(move |handle, event| match event {
            // Shutdown pulito: rimuove monitor NSEvent, osservatori e device Multitouch.
            RunEvent::Exit => {
                media_observer::stop();
                media_poller::stop();
                ipc_client::stop(&ipc_client_exit);
                gestures_hotkeys::stop();
                if let Err(err) = sidecar_state_run.graceful_shutdown() {
                    eprintln!("[JLauncherOS Host] Errore graceful shutdown: {err}");
                }
            }
            // Quando l'utente clicca sull'app nel Finder/Dock/Spotlight mentre è già aperta
            RunEvent::Reopen { .. } => {
                if let Err(e) = window_manager::set_launcher_visibility(handle.clone(), true) {
                    log::error!("[run] apertura launcher su Reopen fallita: {e}");
                }
            }
            _ => {}
        }),
        Err(e) => {
            log::error!("[run] errore fatale dell'applicazione Tauri: {e}");
            eprintln!("[run] errore fatale dell'applicazione Tauri: {e}");
            std::process::exit(1);
        }
    }
}
