#![deny(clippy::unwrap_used)]

//! Observer event-driven nativo macOS su `NSDistributedNotificationCenter`.
//! Riceve push istantanei (<5ms) da Spotify (`com.spotify.client.PlaybackStateChanged`)
//! e Apple Music (`com.apple.Music.playerInfo` / `com.apple.iTunes.playerInfo`)
//! eliminando il polling `osascript` ad alta frequenza.

use crate::media_poller;
use crate::media_system_bridge::{current_epoch_ms, invalidate_media_cache, MediaTrackInfo};

#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, ProtocolObject};
    use objc2::{class, msg_send};
    use objc2_foundation::{
        NSDictionary, NSNotification, NSNotificationCenter, NSNumber, NSObjectProtocol, NSString,
    };
    use std::cell::RefCell;
    use std::ptr::NonNull;

    thread_local! {
        static OBSERVER_TOKENS: RefCell<Vec<Retained<ProtocolObject<dyn NSObjectProtocol>>>> =
            const { RefCell::new(Vec::new()) };
    }

    fn dict_string(dict: &NSDictionary<AnyObject, AnyObject>, key: &str) -> Option<String> {
        let ns_key = NSString::from_str(key);
        let obj = dict.objectForKey(&ns_key as &NSString as &AnyObject)?;
        if let Some(s) = obj.downcast_ref::<NSString>() {
            return Some(s.to_string());
        }
        None
    }

    fn dict_f64(dict: &NSDictionary<AnyObject, AnyObject>, key: &str) -> Option<f64> {
        let ns_key = NSString::from_str(key);
        let obj = dict.objectForKey(&ns_key as &NSString as &AnyObject)?;
        if let Some(num) = obj.downcast_ref::<NSNumber>() {
            return Some(num.doubleValue());
        }
        if let Some(s) = obj.downcast_ref::<NSString>() {
            return Some(crate::media_system_bridge::parse_locale_f64(&s.to_string()));
        }
        None
    }

    fn parse_notification_payload(
        player: &str,
        dict: &NSDictionary<AnyObject, AnyObject>,
    ) -> Option<MediaTrackInfo> {
        let raw_state = dict_string(dict, "Player State")
            .unwrap_or_else(|| "stopped".to_string())
            .to_lowercase();
        let state = match raw_state.as_str() {
            "playing" => "playing",
            "paused" => "paused",
            "stopped" => "stopped",
            other => other,
        }
        .to_string();

        let title = dict_string(dict, "Name").unwrap_or_default();
        let artist = dict_string(dict, "Artist").unwrap_or_default();
        let album = dict_string(dict, "Album").unwrap_or_default();

        // Spotify invia Duration in secondi o millisecondi a seconda della versione;
        // valori > 36_000 (10 ore) sono in millisecondi.
        let raw_dur = dict_f64(dict, "Duration")
            .or_else(|| dict_f64(dict, "Total Time"))
            .unwrap_or(0.0);
        let duration_secs = normalize_duration_secs(raw_dur);
        let position_secs = dict_f64(dict, "Playback Position").unwrap_or(0.0).max(0.0);

        if state == "stopped" && title.is_empty() {
            return None;
        }

        Some(MediaTrackInfo {
            player: player.to_string(),
            state,
            title,
            artist,
            album,
            artwork_url: None,
            duration_secs,
            position_secs,
            synced_at_ms: current_epoch_ms(),
        })
    }

    fn register_observer(center: &NSNotificationCenter, notif_name: &str, player: &'static str) {
        let ns_name = NSString::from_str(notif_name);
        let block = RcBlock::new(move |notif: NonNull<NSNotification>| {
            let notif_ref = unsafe { notif.as_ref() };
            invalidate_media_cache();
            let parsed = notif_ref
                .userInfo()
                .and_then(|dict| parse_notification_payload(player, &dict));
            media_poller::notify_from_observer(player, parsed);
        });

        let token = unsafe {
            center.addObserverForName_object_queue_usingBlock(
                Some(&ns_name),
                None,
                None,
                &block,
            )
        };
        OBSERVER_TOKENS.with(|tokens| tokens.borrow_mut().push(token));
    }

    pub fn start() {
        OBSERVER_TOKENS.with(|tokens| {
            if !tokens.borrow().is_empty() {
                return;
            }
            let center: Retained<NSNotificationCenter> =
                unsafe { msg_send![class!(NSDistributedNotificationCenter), defaultCenter] };

            register_observer(
                &center,
                "com.spotify.client.PlaybackStateChanged",
                "spotify",
            );
            register_observer(&center, "com.apple.Music.playerInfo", "apple_music");
            register_observer(&center, "com.apple.iTunes.playerInfo", "apple_music");
            log::info!("[media_observer] Observer NSDistributedNotificationCenter attivi");
        });
    }

    pub fn stop() {
        OBSERVER_TOKENS.with(|tokens| {
            let mut list = tokens.borrow_mut();
            if list.is_empty() {
                return;
            }
            let center: Retained<NSNotificationCenter> =
                unsafe { msg_send![class!(NSDistributedNotificationCenter), defaultCenter] };
            for token in list.drain(..) {
                let observer_obj: &AnyObject = token.as_ref();
                unsafe { center.removeObserver(observer_obj) };
            }
            log::info!("[media_observer] Observer NSDistributedNotificationCenter rimossi");
        });
    }
}

pub fn normalize_duration_secs(raw_dur: f64) -> f64 {
    if !raw_dur.is_finite() || raw_dur <= 0.0 {
        return 0.0;
    }
    if raw_dur > 36_000.0 {
        raw_dur / 1000.0
    } else {
        raw_dur
    }
}

pub fn start() {
    #[cfg(target_os = "macos")]
    macos::start();
}

pub fn stop() {
    #[cfg(target_os = "macos")]
    macos::stop();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_duration_secs_handles_ms_and_secs() {
        assert!((normalize_duration_secs(215.5) - 215.5).abs() < 1e-6);
        assert!((normalize_duration_secs(215_500.0) - 215.5).abs() < 1e-6);
        assert_eq!(normalize_duration_secs(-10.0), 0.0);
        assert_eq!(normalize_duration_secs(f64::NAN), 0.0);
    }
}
