#![deny(clippy::unwrap_used)]

//! Poller adattivo centralizzato per lo stato media (Spotify / Apple Music).
//! Esegue il diffing dello stato ed emette `media://state-updated` a tutte le finestre
//! solo quando i dati cambiano, eliminando i 19 setInterval paralleli del frontend.

use crate::media_system_bridge::{get_media_status, MediaTrackInfo};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

pub const MEDIA_UPDATED_EVENT: &str = "media://state-updated";

static POLLER_RUNNING: AtomicBool = AtomicBool::new(false);
static LAST_MEDIA: Mutex<Option<Option<MediaTrackInfo>>> = Mutex::new(None);
static WAKEUP_NOTIFY: OnceLock<Notify> = OnceLock::new();
static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

fn wakeup_notify() -> &'static Notify {
    WAKEUP_NOTIFY.get_or_init(Notify::new)
}

pub fn notify_from_observer(_player: &str, fast_hint: Option<MediaTrackInfo>) {
    if let Some(mut hint) = fast_hint {
        let mut emitted = false;
        if let Ok(mut guard) = LAST_MEDIA.lock() {
            let prev_opt = guard.as_ref().and_then(|o| o.as_ref());
            if let Some(prev) = prev_opt {
                if prev.title == hint.title && prev.artist == hint.artist {
                    hint.artwork_url = prev.artwork_url.clone();
                    if hint.duration_secs <= 0.0 {
                        hint.duration_secs = prev.duration_secs;
                    }
                    *guard = Some(Some(hint.clone()));
                    emitted = true;
                }
            }
        }
        if emitted {
            if let Some(handle) = APP_HANDLE.get() {
                if let Err(e) = handle.emit(MEDIA_UPDATED_EVENT, &Some(hint)) {
                    log::error!("[media_poller] Emit rapido observer fallito: {e}");
                }
            }
        }
    }
    wakeup_notify().notify_one();
}

fn track_changed(prev: &Option<MediaTrackInfo>, next: &Option<MediaTrackInfo>) -> bool {
    match (prev, next) {
        (None, None) => false,
        (Some(_), None) | (None, Some(_)) => true,
        (Some(a), Some(b)) => {
            a.player != b.player
                || a.state != b.state
                || a.title != b.title
                || a.artist != b.artist
                || a.album != b.album
                || a.artwork_url != b.artwork_url
                || (a.duration_secs - b.duration_secs).abs() > 0.5
                || (a.position_secs - b.position_secs).abs() > 0.75
        }
    }
}

pub fn start(app: &AppHandle) {
    if POLLER_RUNNING.swap(true, Ordering::AcqRel) {
        return;
    }
    let _ = APP_HANDLE.set(app.clone());
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        log::info!("[media_poller] Sync media event-driven avviato (safety net 12s)");
        while POLLER_RUNNING.load(Ordering::Acquire) {
            let current = match get_media_status().await {
                Ok(info) => info,
                Err(e) => {
                    log::debug!("[media_poller] Lettura media non riuscita: {e}");
                    None
                }
            };

            let is_playing = current
                .as_ref()
                .map(|m| m.state == "playing")
                .unwrap_or(false);

            let should_emit = {
                let mut guard = LAST_MEDIA.lock().unwrap_or_else(|p| p.into_inner());
                let changed = match &*guard {
                    None => true,
                    Some(prev) => track_changed(prev, &current),
                };
                if changed {
                    *guard = Some(current.clone());
                }
                changed
            };

            if should_emit {
                if let Err(e) = handle.emit(MEDIA_UPDATED_EVENT, &current) {
                    log::error!("[media_poller] Emit media://state-updated fallito: {e}");
                }
            }

            let delay_ms = if is_playing { 3_000 } else { 15_000 };
            tokio::select! {
                _ = wakeup_notify().notified() => {}
                _ = tokio::time::sleep(Duration::from_millis(delay_ms)) => {}
            }
        }
        log::info!("[media_poller] Sync media arrestato");
    });
}

pub fn stop() {
    POLLER_RUNNING.store(false, Ordering::Release);
    wakeup_notify().notify_one();
}

#[tauri::command]
pub async fn get_cached_media_status(
    force_fresh: Option<bool>,
) -> Result<Option<MediaTrackInfo>, String> {
    if !force_fresh.unwrap_or(false) {
        if let Ok(guard) = LAST_MEDIA.lock() {
            if let Some(cached_opt) = &*guard {
                let projected = cached_opt.as_ref().map(|m| {
                    let mut copy = m.clone();
                    if copy.state == "playing" && copy.synced_at_ms > 0 {
                        let now_ms = crate::media_system_bridge::current_epoch_ms();
                        let delta = now_ms.saturating_sub(copy.synced_at_ms) as f64 / 1000.0;
                        let next_pos = copy.position_secs + delta;
                        copy.position_secs = if copy.duration_secs > 0.0 {
                            next_pos.min(copy.duration_secs)
                        } else {
                            next_pos
                        };
                        copy.synced_at_ms = now_ms;
                    }
                    copy
                });
                return Ok(projected);
            }
        }
    }

    crate::media_system_bridge::invalidate_media_cache();
    let fresh = get_media_status().await?;
    if let Ok(mut guard) = LAST_MEDIA.lock() {
        *guard = Some(fresh.clone());
    }
    Ok(fresh)
}
