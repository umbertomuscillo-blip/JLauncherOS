#![deny(clippy::unwrap_used)]

//! Risolutore asincrono e cachato per Apple Music Motion Art (`.m3u8`).
//! Totalmente disaccoppiato da `media_poller.rs` per non bloccare mai
//! gli aggiornamenti di riproduzione locale (Spotify / Apple Music).

use crate::media_system_bridge::current_epoch_ms;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

const HIT_TTL_MS: u64 = 24 * 60 * 60 * 1000; // 24 ore
const MISS_TTL_MS: u64 = 7 * 24 * 60 * 60 * 1000; // 7 giorni
const MAX_CACHE_ENTRIES: usize = 512;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnimatedArtworkResult {
    pub animated_url: Option<String>,
    pub source: Option<String>,
    pub cached: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CacheEntry {
    animated_url: Option<String>,
    source: Option<String>,
    expires_at_ms: u64,
}

static ANIMATED_CACHE: OnceLock<Mutex<HashMap<String, CacheEntry>>> = OnceLock::new();

fn cache_file_path() -> Option<PathBuf> {
    dirs::cache_dir().map(|dir| dir.join("JLauncherOS").join("animated_artwork_cache.json"))
}

fn load_cache() -> HashMap<String, CacheEntry> {
    let Some(path) = cache_file_path() else {
        return HashMap::new();
    };
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return HashMap::new();
    };
    serde_json::from_str::<HashMap<String, CacheEntry>>(&raw).unwrap_or_default()
}

fn persist_cache(map: &HashMap<String, CacheEntry>) {
    let Some(path) = cache_file_path() else {
        return;
    };
    if let Some(parent) = path.parent() {
        if let Err(e) = std::fs::create_dir_all(parent) {
            log::error!("[media_animated_artwork] Impossibile creare cache dir: {e}");
            return;
        }
    }
    match serde_json::to_string(map) {
        Ok(json) => {
            if let Err(e) = std::fs::write(&path, json) {
                log::error!("[media_animated_artwork] Scrittura cache fallita: {e}");
            }
        }
        Err(e) => {
            log::error!("[media_animated_artwork] Serializzazione cache fallita: {e}");
        }
    }
}

fn prune_cache_if_needed(map: &mut HashMap<String, CacheEntry>, now_ms: u64) {
    map.retain(|_, entry| entry.expires_at_ms > now_ms);
    if map.len() > MAX_CACHE_ENTRIES {
        let mut keys_by_expiry: Vec<(String, u64)> = map
            .iter()
            .map(|(k, v)| (k.clone(), v.expires_at_ms))
            .collect();
        keys_by_expiry.sort_by_key(|(_, exp)| *exp);
        let to_remove = map.len().saturating_sub(MAX_CACHE_ENTRIES);
        for (k, _) in keys_by_expiry.into_iter().take(to_remove) {
            map.remove(&k);
        }
    }
}

pub fn encode_query_component(input: &str) -> String {
    input
        .trim()
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            b' ' => "+".to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// Valida che l'URL animato appartenga all'allowlist Apple/CDN e sia un asset HLS/MP4 sicuro.
pub fn is_allowed_animated_url(url: &str) -> bool {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") {
        return false;
    }
    if trimmed.chars().any(|c| c.is_whitespace() || c == '"' || c == '\'' || c == '<' || c == '>') {
        return false;
    }
    let without_scheme = &trimmed["https://".len()..];
    let Some(slash_idx) = without_scheme.find('/') else {
        return false;
    };
    let host = without_scheme[..slash_idx].to_ascii_lowercase();
    let host_ok = host == "mvod.itunes.apple.com"
        || host.ends_with(".apple.com")
        || host.ends_with(".mzstatic.com");
    if !host_ok {
        return false;
    }
    let path_and_query = &without_scheme[slash_idx..];
    let path_only = path_and_query
        .split(['?', '#'])
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    path_only.ends_with(".m3u8") || path_only.ends_with(".mp4")
}

/// Estrae `collectionViewUrl` dalla risposta JSON di iTunes Search API.
pub fn extract_apple_album_url_from_itunes_json(json_str: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(json_str).ok()?;
    let results = value.get("results")?.as_array()?;
    for item in results {
        if let Some(url) = item.get("collectionViewUrl").and_then(|v| v.as_str()) {
            if url.starts_with("https://music.apple.com/") {
                return Some(url.to_string());
            }
        }
    }
    None
}

fn extract_first_https_media_url(slice: &str) -> Option<String> {
    let mut search_from = 0usize;
    while let Some(rel) = slice[search_from..].find("https://") {
        let start = search_from + rel;
        let rest = &slice[start..];
        let end_rel = rest
            .find(|c: char| {
                c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | '\\' | ')' | '}' | ']')
            })
            .unwrap_or(rest.len());
        let candidate = &rest[..end_rel];
        if is_allowed_animated_url(candidate) {
            return Some(candidate.to_string());
        }
        search_from = start + "https://".len();
    }
    None
}

/// Estrae l'URL HLS `.m3u8` dalla pagina HTML di un album Apple Music,
/// dando priorità assoluta alle varianti quadrate (1x1) rispetto a quelle verticali (tall/9:16).
pub fn extract_apple_motion_m3u8(html: &str) -> Option<String> {
    // Normalizza gli slash escaped comuni nei JSON embedded di Apple Music.
    let normalized = html
        .replace("\\/", "/")
        .replace("\\u002F", "/")
        .replace("\\u002f", "/");

    // 1. Priorità alta: chiavi esplicite per copertine quadrate 1:1
    let square_markers = [
        "motionDetailSquare",
        "motionSquareVideo1x1",
        "motionDetailSquare1x1",
        "squareVideo",
        "1x1",
    ];
    for marker in square_markers {
        let mut offset = 0usize;
        while let Some(rel) = normalized[offset..].find(marker) {
            let pos = offset + rel;
            let window_end = (pos + 900).min(normalized.len());
            // Assicuriamoci di tagliare su char boundary valido
            let mut safe_end = window_end;
            while safe_end < normalized.len() && !normalized.is_char_boundary(safe_end) {
                safe_end += 1;
            }
            if let Some(url) = extract_first_https_media_url(&normalized[pos..safe_end]) {
                return Some(url);
            }
            offset = pos + marker.len();
        }
    }

    // 2. Fallback: raccogli tutti gli URL mvod.itunes.apple.com validi,
    //    preferendo quelli non marcati come "tall" / "3x4" / "9x16".
    let mut fallback_tall: Option<String> = None;
    let mut offset = 0usize;
    while let Some(rel) = normalized[offset..].find("https://mvod.itunes.apple.com/") {
        let start = offset + rel;
        let rest = &normalized[start..];
        let end_rel = rest
            .find(|c: char| {
                c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | '\\' | ')' | '}' | ']')
            })
            .unwrap_or(rest.len());
        let candidate = &rest[..end_rel];
        if is_allowed_animated_url(candidate) {
            let lower = candidate.to_ascii_lowercase();
            let is_tall =
                lower.contains("tall") || lower.contains("3x4") || lower.contains("9x16");
            if !is_tall {
                return Some(candidate.to_string());
            }
            if fallback_tall.is_none() {
                fallback_tall = Some(candidate.to_string());
            }
        }
        offset = start + "https://mvod.itunes.apple.com/".len();
    }

    fallback_tall
}

fn fetch_url_text(url: &str, timeout_secs: &str) -> Result<String, String> {
    let output = Command::new("/usr/bin/curl")
        .args([
            "-sSL",
            "--compressed",
            "--max-time",
            timeout_secs,
            "-A",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
            url,
        ])
        .output()
        .map_err(|e| format!("Esecuzione curl fallita per {url}: {e}"))?;

    if !output.status.success() {
        return Err(format!(
            "curl exited with status {} for {url}",
            output.status
        ));
    }

    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

fn resolve_animated_artwork_blocking(
    artist: &str,
    album: &str,
    title: &str,
) -> AnimatedArtworkResult {
    let clean_artist = artist.trim();
    let clean_album = album.trim();
    let clean_title = title.trim();

    if clean_artist.is_empty() && clean_album.is_empty() && clean_title.is_empty() {
        return AnimatedArtworkResult {
            animated_url: None,
            source: None,
            cached: false,
        };
    }

    // Chiave basata su artista + album (o titolo se album manca) per riutilizzare
    // la stessa cover animata per tutte le tracce dello stesso album.
    let key = if !clean_album.is_empty() {
        format!(
            "{}::{}",
            clean_artist.to_ascii_lowercase(),
            clean_album.to_ascii_lowercase()
        )
    } else {
        format!(
            "{}::track::{}",
            clean_artist.to_ascii_lowercase(),
            clean_title.to_ascii_lowercase()
        )
    };

    let now_ms = current_epoch_ms();
    let cache_mutex = ANIMATED_CACHE.get_or_init(|| Mutex::new(load_cache()));

    if let Ok(guard) = cache_mutex.lock() {
        if let Some(entry) = guard.get(&key) {
            if entry.expires_at_ms > now_ms {
                return AnimatedArtworkResult {
                    animated_url: entry.animated_url.clone(),
                    source: entry.source.clone(),
                    cached: true,
                };
            }
        }
    }

    // Step 1: Cerca l'album su iTunes Search API per ottenere collectionViewUrl
    let query = if !clean_album.is_empty() {
        format!("{clean_artist} {clean_album}")
    } else {
        format!("{clean_artist} {clean_title}")
    };
    let encoded = encode_query_component(&query);
    let entity = if !clean_album.is_empty() {
        "album"
    } else {
        "song"
    };
    let itunes_url = format!(
        "https://itunes.apple.com/search?term={encoded}&entity={entity}&limit=3&country=IT"
    );

    let album_page_url = match fetch_url_text(&itunes_url, "3") {
        Ok(body) => extract_apple_album_url_from_itunes_json(&body),
        Err(err) => {
            log::error!("[media_animated_artwork] iTunes Search fallita: {err}");
            None
        }
    };

    // Step 2: Scarica la pagina pubblica Apple Music ed estrai lo stream .m3u8
    let animated_url = match album_page_url {
        Some(page_url) => match fetch_url_text(&page_url, "4") {
            Ok(html) => extract_apple_motion_m3u8(&html),
            Err(err) => {
                log::error!("[media_animated_artwork] Fetch pagina Apple Music fallita: {err}");
                None
            }
        },
        None => None,
    };

    let source = animated_url.as_ref().map(|_| "apple_music".to_string());
    let ttl = if animated_url.is_some() {
        HIT_TTL_MS
    } else {
        MISS_TTL_MS
    };

    if let Ok(mut guard) = cache_mutex.lock() {
        guard.insert(
            key,
            CacheEntry {
                animated_url: animated_url.clone(),
                source: source.clone(),
                expires_at_ms: now_ms.saturating_add(ttl),
            },
        );
        prune_cache_if_needed(&mut guard, now_ms);
        persist_cache(&guard);
    }

    AnimatedArtworkResult {
        animated_url,
        source,
        cached: false,
    }
}

#[tauri::command]
pub async fn resolve_animated_artwork(
    artist: String,
    album: String,
    title: String,
) -> Result<AnimatedArtworkResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        resolve_animated_artwork_blocking(&artist, &album, &title)
    })
    .await
    .map_err(|e| {
        log::error!("[media_animated_artwork] Task spawn_blocking fallito: {e}");
        format!("Errore interno risoluzione cover animata: {e}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_allowed_apple_urls_strictly() {
        assert!(is_allowed_animated_url(
            "https://mvod.itunes.apple.com/itunes-assets/HLSMusic126/v4/aa/bb/playlist.m3u8"
        ));
        assert!(is_allowed_animated_url(
            "https://is1-ssl.mzstatic.com/video/1234/loop.mp4?token=abc"
        ));
        assert!(!is_allowed_animated_url(
            "http://mvod.itunes.apple.com/playlist.m3u8"
        ));
        assert!(!is_allowed_animated_url(
            "https://evil.example.com/playlist.m3u8"
        ));
        assert!(!is_allowed_animated_url(
            "https://mvod.itunes.apple.com/cover.jpg"
        ));
    }

    #[test]
    fn extracts_collection_view_url_from_itunes_json() {
        let json = r#"{
            "resultCount": 1,
            "results": [
                {
                    "collectionName": "After Hours",
                    "collectionViewUrl": "https://music.apple.com/it/album/after-hours/1499378108?uo=4"
                }
            ]
        }"#;
        let url = extract_apple_album_url_from_itunes_json(json);
        assert_eq!(
            url.as_deref(),
            Some("https://music.apple.com/it/album/after-hours/1499378108?uo=4")
        );
    }

    #[test]
    fn prefers_square_motion_video_over_tall_variant() {
        let html = r#"
            <script type="application/json" id="serialized-server-data">
            {
              "editorialVideo": {
                "motionDetailTall": {
                  "video": "https:\/\/mvod.itunes.apple.com\/itunes-assets\/HLSMusic\/tall_3x4.m3u8"
                },
                "motionDetailSquare": {
                  "video": "https:\/\/mvod.itunes.apple.com\/itunes-assets\/HLSMusic\/square_1x1.m3u8"
                }
              }
            }
            </script>
        "#;
        let extracted = extract_apple_motion_m3u8(html);
        assert_eq!(
            extracted.as_deref(),
            Some("https://mvod.itunes.apple.com/itunes-assets/HLSMusic/square_1x1.m3u8")
        );
    }

    #[test]
    fn falls_back_to_non_tall_mvod_url_when_no_square_key() {
        let html = r#"
            <amp-ambient-video src="https://mvod.itunes.apple.com/itunes-assets/HLSMusic211/v4/11/22/P123_tall.m3u8"></amp-ambient-video>
            <amp-ambient-video src="https://mvod.itunes.apple.com/itunes-assets/HLSMusic211/v4/33/44/P456_playlist.m3u8"></amp-ambient-video>
        "#;
        let extracted = extract_apple_motion_m3u8(html);
        assert_eq!(
            extracted.as_deref(),
            Some("https://mvod.itunes.apple.com/itunes-assets/HLSMusic211/v4/33/44/P456_playlist.m3u8")
        );
    }

    #[test]
    fn returns_none_when_no_valid_motion_url_present() {
        let html = r#"<html><body><img src="https://is1-ssl.mzstatic.com/cover.jpg" /></body></html>"#;
        assert_eq!(extract_apple_motion_m3u8(html), None);
    }
}
