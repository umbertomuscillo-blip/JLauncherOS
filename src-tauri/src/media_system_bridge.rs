#![deny(clippy::unwrap_used)]

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaTrackInfo {
    pub player: String,
    pub state: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub artwork_url: Option<String>,
    pub duration_secs: f64,
    pub position_secs: f64,
    pub synced_at_ms: u64,
}

pub fn current_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

static RUNNING_PLAYERS_CACHE: Mutex<Option<(Instant, (bool, bool))>> = Mutex::new(None);
static MEDIA_STATUS_CACHE: Mutex<Option<(Instant, Option<MediaTrackInfo>)>> = Mutex::new(None);
static ARTWORK_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
const MEDIA_CACHE_TTL: Duration = Duration::from_millis(1800);

fn artwork_cache_path() -> Option<PathBuf> {
    dirs::cache_dir().map(|dir| dir.join("JLauncherOS").join("artwork_cache.json"))
}

fn load_artwork_cache() -> HashMap<String, Option<String>> {
    let Some(path) = artwork_cache_path() else {
        return HashMap::new();
    };
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return HashMap::new();
    };
    serde_json::from_str::<HashMap<String, Option<String>>>(&raw).unwrap_or_default()
}

fn persist_artwork_cache(map: &HashMap<String, Option<String>>) {
    let Some(path) = artwork_cache_path() else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string(map) {
        let _ = std::fs::write(path, json);
    }
}

pub fn parse_itunes_artwork_from_json(json_str: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(json_str).ok()?;
    let results = value.get("results")?.as_array()?;
    let first = results.first()?;
    let raw_url = first
        .get("artworkUrl100")
        .or_else(|| first.get("artworkUrl60"))
        .and_then(|v| v.as_str())?;
    Some(
        raw_url
            .replace("100x100bb", "1000x1000bb")
            .replace("60x60bb", "1000x1000bb"),
    )
}

pub fn resolve_artwork_hd(artist: &str, album: &str, title: &str) -> Option<String> {
    let clean_title = title.trim();
    let clean_artist = artist.trim();
    if clean_title.is_empty() && clean_artist.is_empty() {
        return None;
    }

    let key = format!(
        "{}::{}::{}",
        clean_artist.to_lowercase(),
        album.trim().to_lowercase(),
        clean_title.to_lowercase()
    );

    let cache_mutex = ARTWORK_CACHE.get_or_init(|| Mutex::new(load_artwork_cache()));
    if let Ok(guard) = cache_mutex.lock() {
        if let Some(hit) = guard.get(&key) {
            return hit.clone();
        }
    }

    let query = if !album.trim().is_empty() {
        format!("{clean_artist} {}", album.trim())
    } else {
        format!("{clean_artist} {clean_title}")
    };
    let encoded: String = query
        .trim()
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            b' ' => "+".to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();

    let url = format!("https://itunes.apple.com/search?term={encoded}&entity=song&limit=1");
    let resolved = Command::new("/usr/bin/curl")
        .args(["-sS", "--max-time", "3", &url])
        .output()
        .ok()
        .filter(|out| out.status.success())
        .and_then(|out| String::from_utf8(out.stdout).ok())
        .and_then(|body| parse_itunes_artwork_from_json(&body));

    if let Ok(mut guard) = cache_mutex.lock() {
        if guard.len() > 500 {
            guard.clear();
        }
        guard.insert(key, resolved.clone());
        persist_artwork_cache(&guard);
    }

    resolved
}

pub fn parse_locale_f64(raw: &str) -> f64 {
    let normalized = raw.trim().replace(',', ".");
    normalized
        .parse::<f64>()
        .ok()
        .filter(|v| v.is_finite() && *v >= 0.0)
        .unwrap_or(0.0)
}

pub fn invalidate_media_cache() {
    if let Ok(mut guard) = MEDIA_STATUS_CACHE.lock() {
        *guard = None;
    }
}

fn is_process_running_uncached(process_name: &str) -> bool {
    let output = Command::new("/usr/bin/pgrep")
        .arg("-x")
        .arg(process_name)
        .output();

    match output {
        Ok(out) => out.status.success(),
        Err(e) => {
            log::warn!("[media_bridge] Impossibile eseguire pgrep per '{process_name}': {e}");
            false
        }
    }
}

/// Controlla in modo cacheato (TTL 1.5s) per evitare fork loop ad alta frequenza.
fn is_process_running(process_name: &str) -> bool {
    if process_name == "Spotify" || process_name == "Music" {
        let now = Instant::now();
        if let Ok(mut guard) = RUNNING_PLAYERS_CACHE.lock() {
            if let Some((ts, (sp, mu))) = *guard {
                if now.duration_since(ts) < Duration::from_millis(1500) {
                    return if process_name == "Spotify" { sp } else { mu };
                }
            }
            let sp = is_process_running_uncached("Spotify");
            let mu = is_process_running_uncached("Music");
            *guard = Some((now, (sp, mu)));
            return if process_name == "Spotify" { sp } else { mu };
        }
    }
    is_process_running_uncached(process_name)
}

/// Esegue uno script AppleScript e restituisce l'output trimato in stringa.
fn run_applescript(script: &str) -> Result<String, String> {
    let output = Command::new("/usr/bin/osascript")
        .arg("-e")
        .arg(script)
        .output()
        .map_err(|e| format!("Errore esecuzione osascript: {e}"))?;

    if !output.status.success() {
        let err_msg = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!("osascript fallito: {err_msg}"));
    }

    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

/// Recupera le informazioni della traccia corrente da Spotify se in esecuzione.
fn query_spotify() -> Option<MediaTrackInfo> {
    if !is_process_running("Spotify") {
        return None;
    }

    let script = r#"
tell application "Spotify"
    try
        set pState to (player state as string)
        if pState is "stopped" then
            return "stopped|||||||||0|||0|||"
        end if
        set tName to (name of current track)
        set tArtist to (artist of current track)
        set tAlbum to (album of current track)
        set tDuration to ((duration of current track) / 1000)
        set tPosition to (player position)
        set tArtwork to ""
        try
            set tArtwork to (artwork url of current track)
        end try
        return pState & "|||" & tName & "|||" & tArtist & "|||" & tAlbum & "|||" & tDuration & "|||" & tPosition & "|||" & tArtwork
    on error
        return "idle|||||||||0|||0|||"
    end try
end tell
"#;

    match run_applescript(script) {
        Ok(raw) => {
            let parts: Vec<&str> = raw.split("|||").collect();
            if parts.len() < 6 {
                return None;
            }
            let state = parts.first().copied().unwrap_or("idle").to_string();
            let title = parts.get(1).copied().unwrap_or("").to_string();
            let artist = parts.get(2).copied().unwrap_or("").to_string();
            let album = parts.get(3).copied().unwrap_or("").to_string();
            let duration_secs = parse_locale_f64(parts.get(4).copied().unwrap_or("0"));
            let position_secs = parse_locale_f64(parts.get(5).copied().unwrap_or("0"));
            let artwork_url = parts
                .get(6)
                .and_then(|s| {
                    let trimmed = s.trim();
                    if trimmed.is_empty() {
                        None
                    } else {
                        Some(trimmed.to_string())
                    }
                })
                .or_else(|| resolve_artwork_hd(&artist, &album, &title));

            Some(MediaTrackInfo {
                player: "spotify".to_string(),
                state,
                title,
                artist,
                album,
                artwork_url,
                duration_secs,
                position_secs,
                synced_at_ms: current_epoch_ms(),
            })
        }
        Err(e) => {
            log::warn!("[media_bridge] Errore lettura Spotify: {e}");
            None
        }
    }
}

/// Recupera le informazioni della traccia corrente da Apple Music se in esecuzione.
fn query_apple_music() -> Option<MediaTrackInfo> {
    if !is_process_running("Music") {
        return None;
    }

    let script = r#"
tell application "Music"
    try
        set pState to (player state as string)
        if pState is "stopped" then
            return "stopped|||||||||0|||0"
        end if
        set tName to (name of current track)
        set tArtist to (artist of current track)
        set tAlbum to (album of current track)
        set tDuration to (duration of current track)
        set tPosition to (player position)
        return pState & "|||" & tName & "|||" & tArtist & "|||" & tAlbum & "|||" & tDuration & "|||" & tPosition
    on error
        return "idle|||||||||0|||0"
    end try
end tell
"#;

    match run_applescript(script) {
        Ok(raw) => {
            let parts: Vec<&str> = raw.split("|||").collect();
            if parts.len() < 6 {
                return None;
            }
            let state = parts.first().copied().unwrap_or("idle").to_string();
            let title = parts.get(1).copied().unwrap_or("").to_string();
            let artist = parts.get(2).copied().unwrap_or("").to_string();
            let album = parts.get(3).copied().unwrap_or("").to_string();
            let duration_secs = parse_locale_f64(parts.get(4).copied().unwrap_or("0"));
            let position_secs = parse_locale_f64(parts.get(5).copied().unwrap_or("0"));

            let artwork_url = resolve_artwork_hd(&artist, &album, &title);

            Some(MediaTrackInfo {
                player: "apple_music".to_string(),
                state,
                title,
                artist,
                album,
                artwork_url,
                duration_secs,
                position_secs,
                synced_at_ms: current_epoch_ms(),
            })
        }
        Err(e) => {
            log::warn!("[media_bridge] Errore lettura Apple Music: {e}");
            None
        }
    }
}

fn get_media_status_blocking() -> Result<Option<MediaTrackInfo>, String> {
    if let Ok(guard) = MEDIA_STATUS_CACHE.lock() {
        if let Some((ts, ref cached)) = *guard {
            if ts.elapsed() < MEDIA_CACHE_TTL {
                return Ok(cached.clone());
            }
        }
    }

    let spotify_info = query_spotify();
    let fresh = if let Some(ref info) = spotify_info {
        if info.state == "playing" {
            Some(info.clone())
        } else {
            let music_info = query_apple_music();
            if let Some(ref minfo) = music_info {
                if minfo.state == "playing" {
                    Some(minfo.clone())
                } else if !info.title.is_empty() {
                    Some(info.clone())
                } else if !minfo.title.is_empty() {
                    Some(minfo.clone())
                } else {
                    None
                }
            } else if !info.title.is_empty() {
                Some(info.clone())
            } else {
                None
            }
        }
    } else {
        let music_info = query_apple_music();
        music_info.filter(|info| info.state == "playing" || !info.title.is_empty())
    };

    if let Ok(mut guard) = MEDIA_STATUS_CACHE.lock() {
        *guard = Some((Instant::now(), fresh.clone()));
    }

    Ok(fresh)
}

/// Ritorna lo stato del player musicale attualmente attivo (Spotify priorità se in play, altrimenti Music).
#[tauri::command]
pub async fn get_media_status() -> Result<Option<MediaTrackInfo>, String> {
    tauri::async_runtime::spawn_blocking(get_media_status_blocking)
        .await
        .map_err(|e| format!("Task get_media_status fallito: {e}"))?
}

/// Toggle Play / Pause sul player attualmente attivo o in esecuzione.
#[tauri::command]
pub async fn media_play_pause() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| {
        if is_process_running("Spotify") {
            let script = r#"tell application "Spotify" to playpause"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        if is_process_running("Music") {
            let script = r#"tell application "Music" to playpause"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        invalidate_media_cache();
        Ok(false)
    })
    .await
    .map_err(|e| format!("Task media_play_pause fallito: {e}"))?
}

/// Passa alla traccia successiva sul player attivo.
#[tauri::command]
pub async fn media_next_track() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| {
        if is_process_running("Spotify") {
            let script = r#"tell application "Spotify" to next track"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        if is_process_running("Music") {
            let script = r#"tell application "Music" to next track"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        invalidate_media_cache();
        Ok(false)
    })
    .await
    .map_err(|e| format!("Task media_next_track fallito: {e}"))?
}

/// Ritorna alla traccia precedente sul player attivo.
#[tauri::command]
pub async fn media_previous_track() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| {
        if is_process_running("Spotify") {
            let script = r#"tell application "Spotify" to previous track"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        if is_process_running("Music") {
            let script = r#"tell application "Music" to previous track"#;
            if run_applescript(script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        invalidate_media_cache();
        Ok(false)
    })
    .await
    .map_err(|e| format!("Task media_previous_track fallito: {e}"))?
}

/// Esegue il seek temporale (in secondi) sulla traccia in riproduzione su Spotify o Apple Music.
#[tauri::command]
pub async fn media_seek(position_secs: f64) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let clamped = if position_secs.is_finite() {
            position_secs.max(0.0)
        } else {
            0.0
        };

        if is_process_running("Spotify") {
            let script = format!("tell application \"Spotify\" to set player position to {clamped:.3}");
            if run_applescript(&script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        if is_process_running("Music") {
            let script = format!("tell application \"Music\" to set player position to {clamped:.3}");
            if run_applescript(&script).is_ok() {
                invalidate_media_cache();
                return Ok(true);
            }
        }

        invalidate_media_cache();
        Ok(false)
    })
    .await
    .map_err(|e| format!("Task media_seek fallito: {e}"))?
}

static PENDING_VOLUME: AtomicU8 = AtomicU8::new(u8::MAX);
static VOLUME_WORKER_ACTIVE: AtomicBool = AtomicBool::new(false);
static LAST_VOLUME_CACHE: AtomicU8 = AtomicU8::new(u8::MAX);
static LAST_VOLUME_TS_MS: AtomicU64 = AtomicU64::new(0);

pub fn build_set_volume_script(volume: u8) -> String {
    let clamped = volume.min(100);
    if clamped == 0 {
        "set volume output volume 0 with output muted".to_string()
    } else {
        format!("set volume output volume {clamped} without output muted")
    }
}

/// Legge il volume di sistema macOS (0..=100), usando una cache breve (3s) per evitare stutter audio.
#[tauri::command]
pub async fn get_system_volume() -> Result<u8, String> {
    let now_ms = current_epoch_ms();
    let cached = LAST_VOLUME_CACHE.load(Ordering::Acquire);
    let cached_ts = LAST_VOLUME_TS_MS.load(Ordering::Acquire);
    if cached <= 100 && now_ms.saturating_sub(cached_ts) < 3000 {
        return Ok(cached);
    }

    tauri::async_runtime::spawn_blocking(move || {
        if let Some(vol) = coreaudio_volume::get_multi_output_physical_volume() {
            LAST_VOLUME_CACHE.store(vol, Ordering::Release);
            LAST_VOLUME_TS_MS.store(current_epoch_ms(), Ordering::Release);
            return Ok(vol);
        }
        let script = "set v to get volume settings\nif output muted of v then\nreturn \"0\"\nelse\nreturn (output volume of v) as string\nend if";
        let out = run_applescript(script)?;
        let vol = out.trim().parse::<u8>().unwrap_or(50).min(100);
        LAST_VOLUME_CACHE.store(vol, Ordering::Release);
        LAST_VOLUME_TS_MS.store(current_epoch_ms(), Ordering::Release);
        Ok(vol)
    })
    .await
    .map_err(|e| format!("Task get_system_volume fallito: {e}"))?
}

/// Imposta il volume di sistema macOS (0..=100) con coalescing single-flight (latest-wins).
#[tauri::command]
pub async fn set_system_volume(volume: u8) -> Result<(), String> {
    let clamped = volume.min(100);
    LAST_VOLUME_CACHE.store(clamped, Ordering::Release);
    LAST_VOLUME_TS_MS.store(current_epoch_ms(), Ordering::Release);
    PENDING_VOLUME.store(clamped, Ordering::SeqCst);

    if VOLUME_WORKER_ACTIVE
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return Ok(());
    }

    tauri::async_runtime::spawn_blocking(|| loop {
        let next = PENDING_VOLUME.swap(u8::MAX, Ordering::SeqCst);
        if next != u8::MAX {
            if !coreaudio_volume::set_multi_output_physical_volume(next) {
                let script = build_set_volume_script(next);
                if let Err(err) = run_applescript(&script) {
                    log::error!("[media_system_bridge] set_system_volume({next}) fallito: {err}");
                }
            }
            continue;
        }

        VOLUME_WORKER_ACTIVE.store(false, Ordering::Release);
        if PENDING_VOLUME.load(Ordering::SeqCst) == u8::MAX {
            break;
        }
        if VOLUME_WORKER_ACTIVE
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            break;
        }
    })
    .await
    .map_err(|e| format!("Task set_system_volume fallito: {e}"))?;

    Ok(())
}

mod coreaudio_volume {
    use std::ffi::{c_char, c_void};
    use std::ptr;

    type AudioObjectID = u32;
    type OSStatus = i32;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct AudioObjectPropertyAddress {
        m_selector: u32,
        m_scope: u32,
        m_element: u32,
    }

    const K_SYSTEM_OBJECT: AudioObjectID = 1;
    const K_PROP_DEFAULT_OUTPUT: u32 = u32::from_be_bytes(*b"dOut");
    const K_PROP_ACTIVE_SUB_DEVICES: u32 = u32::from_be_bytes(*b"agrp");
    const K_PROP_DEVICE_NAME_CF: u32 = u32::from_be_bytes(*b"lnam");
    const K_PROP_VIRTUAL_MAIN_VOL: u32 = u32::from_be_bytes(*b"vmvc");
    const K_SCOPE_GLOBAL: u32 = u32::from_be_bytes(*b"glob");
    const K_SCOPE_OUTPUT: u32 = u32::from_be_bytes(*b"outp");
    const K_ELEMENT_MAIN: u32 = 0;
    const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;

    #[link(name = "CoreAudio", kind = "framework")]
    extern "C" {
        fn AudioObjectHasProperty(in_id: AudioObjectID, in_addr: *const AudioObjectPropertyAddress) -> u8;
        fn AudioObjectGetPropertyDataSize(
            in_id: AudioObjectID,
            in_addr: *const AudioObjectPropertyAddress,
            in_qual_size: u32,
            in_qual: *const c_void,
            out_size: *mut u32,
        ) -> OSStatus;
        fn AudioObjectGetPropertyData(
            in_id: AudioObjectID,
            in_addr: *const AudioObjectPropertyAddress,
            in_qual_size: u32,
            in_qual: *const c_void,
            io_size: *mut u32,
            out_data: *mut c_void,
        ) -> OSStatus;
        fn AudioObjectSetPropertyData(
            in_id: AudioObjectID,
            in_addr: *const AudioObjectPropertyAddress,
            in_qual_size: u32,
            in_qual: *const c_void,
            in_size: u32,
            in_data: *const c_void,
        ) -> OSStatus;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringGetCString(
            the_string: *const c_void,
            buffer: *mut c_char,
            buffer_size: isize,
            encoding: u32,
        ) -> u8;
        fn CFRelease(cf: *const c_void);
    }

    fn get_default_output_device() -> Option<AudioObjectID> {
        let addr = AudioObjectPropertyAddress {
            m_selector: K_PROP_DEFAULT_OUTPUT,
            m_scope: K_SCOPE_GLOBAL,
            m_element: K_ELEMENT_MAIN,
        };
        let mut dev_id: AudioObjectID = 0;
        let mut size = std::mem::size_of::<AudioObjectID>() as u32;
        let st = unsafe {
            AudioObjectGetPropertyData(
                K_SYSTEM_OBJECT,
                &addr,
                0,
                ptr::null(),
                &mut size,
                (&mut dev_id as *mut AudioObjectID).cast(),
            )
        };
        if st == 0 && dev_id != 0 {
            Some(dev_id)
        } else {
            None
        }
    }

    fn get_active_sub_devices(dev_id: AudioObjectID) -> Option<Vec<AudioObjectID>> {
        let addr = AudioObjectPropertyAddress {
            m_selector: K_PROP_ACTIVE_SUB_DEVICES,
            m_scope: K_SCOPE_GLOBAL,
            m_element: K_ELEMENT_MAIN,
        };
        if unsafe { AudioObjectHasProperty(dev_id, &addr) } == 0 {
            return None;
        }
        let mut size: u32 = 0;
        let st = unsafe { AudioObjectGetPropertyDataSize(dev_id, &addr, 0, ptr::null(), &mut size) };
        if st != 0 || size == 0 {
            return None;
        }
        let count = size as usize / std::mem::size_of::<AudioObjectID>();
        let mut subs = vec![0u32; count];
        let st2 = unsafe {
            AudioObjectGetPropertyData(
                dev_id,
                &addr,
                0,
                ptr::null(),
                &mut size,
                subs.as_mut_ptr().cast(),
            )
        };
        if st2 == 0 && !subs.is_empty() {
            Some(subs)
        } else {
            None
        }
    }

    fn get_device_name(dev_id: AudioObjectID) -> String {
        let addr = AudioObjectPropertyAddress {
            m_selector: K_PROP_DEVICE_NAME_CF,
            m_scope: K_SCOPE_GLOBAL,
            m_element: K_ELEMENT_MAIN,
        };
        let mut cf_str: *const c_void = ptr::null();
        let mut size = std::mem::size_of::<*const c_void>() as u32;
        let st = unsafe {
            AudioObjectGetPropertyData(
                dev_id,
                &addr,
                0,
                ptr::null(),
                &mut size,
                (&mut cf_str as *mut *const c_void).cast(),
            )
        };
        if st != 0 || cf_str.is_null() {
            return String::new();
        }
        let mut buf = [0i8; 256];
        let ok = unsafe {
            CFStringGetCString(cf_str, buf.as_mut_ptr(), buf.len() as isize, K_CF_STRING_ENCODING_UTF8)
        };
        unsafe { CFRelease(cf_str) };
        if ok == 0 {
            return String::new();
        }
        unsafe { std::ffi::CStr::from_ptr(buf.as_ptr()) }
            .to_string_lossy()
            .into_owned()
    }

    fn is_virtual_loopback(name: &str) -> bool {
        let lower = name.to_lowercase();
        lower.contains("blackhole") || lower.contains("teams audio") || lower.contains("loopback")
    }

    fn get_virtual_volume(dev_id: AudioObjectID) -> Option<f32> {
        let addr = AudioObjectPropertyAddress {
            m_selector: K_PROP_VIRTUAL_MAIN_VOL,
            m_scope: K_SCOPE_OUTPUT,
            m_element: K_ELEMENT_MAIN,
        };
        if unsafe { AudioObjectHasProperty(dev_id, &addr) } == 0 {
            return None;
        }
        let mut vol: f32 = 0.0;
        let mut size = std::mem::size_of::<f32>() as u32;
        let st = unsafe {
            AudioObjectGetPropertyData(
                dev_id,
                &addr,
                0,
                ptr::null(),
                &mut size,
                (&mut vol as *mut f32).cast(),
            )
        };
        if st == 0 { Some(vol) } else { None }
    }

    fn set_virtual_volume(dev_id: AudioObjectID, vol: f32) -> bool {
        let addr = AudioObjectPropertyAddress {
            m_selector: K_PROP_VIRTUAL_MAIN_VOL,
            m_scope: K_SCOPE_OUTPUT,
            m_element: K_ELEMENT_MAIN,
        };
        if unsafe { AudioObjectHasProperty(dev_id, &addr) } == 0 {
            return false;
        }
        let clamped = vol.clamp(0.0, 1.0);
        let st = unsafe {
            AudioObjectSetPropertyData(
                dev_id,
                &addr,
                0,
                ptr::null(),
                std::mem::size_of::<f32>() as u32,
                (&clamped as *const f32).cast(),
            )
        };
        st == 0
    }

    /// Se il dispositivo predefinito è Multi-Output, legge il volume del primo sub-dispositivo fisico.
    pub fn get_multi_output_physical_volume() -> Option<u8> {
        let def = get_default_output_device()?;
        let subs = get_active_sub_devices(def)?;
        for sub in subs {
            let name = get_device_name(sub);
            if is_virtual_loopback(&name) {
                continue;
            }
            if let Some(vol) = get_virtual_volume(sub) {
                return Some((vol * 100.0).round().clamp(0.0, 100.0) as u8);
            }
        }
        None
    }

    /// Se il dispositivo predefinito è Multi-Output, imposta il volume dei sub-dispositivi fisici
    /// mantenendo i loopback virtuali (BlackHole) al 100% per il sync LED.
    pub fn set_multi_output_physical_volume(volume: u8) -> bool {
        let Some(def) = get_default_output_device() else {
            return false;
        };
        let Some(subs) = get_active_sub_devices(def) else {
            return false;
        };
        let target = (f32::from(volume.min(100))) / 100.0;
        let mut updated_physical = false;
        for sub in subs {
            let name = get_device_name(sub);
            if is_virtual_loopback(&name) {
                let _ = set_virtual_volume(sub, 1.0);
            } else if set_virtual_volume(sub, target) {
                updated_physical = true;
            }
        }
        updated_physical
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_itunes_artwork_upgrades_resolution() {
        let sample = r#"{
            "resultCount": 1,
            "results": [
                { "artworkUrl100": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/100x100bb.jpg" }
            ]
        }"#;
        let parsed = parse_itunes_artwork_from_json(sample);
        assert_eq!(
            parsed.as_deref(),
            Some("https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/1000x1000bb.jpg")
        );
    }

    #[test]
    fn test_parse_itunes_artwork_empty_results() {
        let sample = r#"{ "resultCount": 0, "results": [] }"#;
        assert_eq!(parse_itunes_artwork_from_json(sample), None);
    }

    #[test]
    fn test_current_epoch_ms_nonzero() {
        assert!(current_epoch_ms() > 1_700_000_000_000);
    }

    #[test]
    fn test_parse_locale_f64_handles_italian_comma_decimals() {
        assert!((parse_locale_f64("310,625") - 310.625).abs() < 1e-6);
        assert!((parse_locale_f64("43,541000366211") - 43.541000366211).abs() < 1e-6);
        assert!((parse_locale_f64("125.75") - 125.75).abs() < 1e-6);
        assert_eq!(parse_locale_f64(""), 0.0);
        assert_eq!(parse_locale_f64("-5,2"), 0.0);
    }

    #[test]
    fn test_build_set_volume_script_handles_mute_and_clamp() {
        assert_eq!(
            build_set_volume_script(0),
            "set volume output volume 0 with output muted"
        );
        assert_eq!(
            build_set_volume_script(42),
            "set volume output volume 42 without output muted"
        );
        assert_eq!(
            build_set_volume_script(180),
            "set volume output volume 100 without output muted"
        );
    }
}
