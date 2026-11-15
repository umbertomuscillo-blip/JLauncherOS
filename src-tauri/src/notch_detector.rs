//! Rilevamento metriche hardware del Notch di macOS tramite Cocoa (NSScreen safeAreaInsets).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NotchMetrics {
    pub has_notch: bool,
    pub top_inset: f64,
    pub menu_bar_height: f64,
    pub notch_x: f64,
    pub notch_width: f64,
    pub notch_height: f64,
    pub screen_width: f64,
    pub screen_height: f64,
}

impl NotchMetrics {
    #[must_use]
    pub fn fallback() -> Self {
        Self {
            has_notch: false,
            top_inset: 0.0,
            menu_bar_height: 25.0,
            notch_x: (1920.0 - 180.0) / 2.0,
            notch_width: 180.0,
            notch_height: 32.0,
            screen_width: 1920.0,
            screen_height: 1080.0,
        }
    }
}

#[cfg(target_os = "macos")]
static CACHED_METRICS: std::sync::RwLock<Option<NotchMetrics>> = std::sync::RwLock::new(None);

#[cfg(target_os = "macos")]
#[must_use]
pub fn get_notch_metrics_internal() -> NotchMetrics {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSScreen;

    let Some(mtm) = MainThreadMarker::new() else {
        if let Ok(guard) = CACHED_METRICS.read() {
            if let Some(cached) = guard.as_ref() {
                return cached.clone();
            }
        }
        log::warn!("[notch_detector] MainThreadMarker::new() ha restituito None, uso fallback");
        return NotchMetrics::fallback();
    };

    let screens = NSScreen::screens(mtm);
    if screens.is_empty() {
        return NotchMetrics::fallback();
    }

    // Valutiamo sempre le metriche dello schermo primario (index 0 in NSScreen::screens),
    // ovvero il monitor dove la finestra Notch è effettivamente ancorata,
    // anziché seguire la posizione fluttuante del cursore del mouse.
    let screen = match screens.iter().next() {
        Some(s) => s,
        None => return NotchMetrics::fallback(),
    };

    let insets = screen.safeAreaInsets();
    let frame = screen.frame();
    let visible = screen.visibleFrame();
    let screen_width = frame.size.width;
    let screen_height = frame.size.height;
    let menu_bar_height = ((frame.origin.y + frame.size.height)
        - (visible.origin.y + visible.size.height))
        .max(0.0);

    if insets.top > 0.0 {
        let top_left = screen.auxiliaryTopLeftArea();
        let top_right = screen.auxiliaryTopRightArea();

        let (notch_x, notch_width) = if top_right.size.width > 0.0 && top_left.size.width > 0.0 {
            let left_boundary = top_left.origin.x + top_left.size.width;
            let right_boundary = top_right.origin.x;
            let width = (right_boundary - left_boundary).max(0.0);
            let rel_x = (left_boundary - frame.origin.x).max(0.0);
            (rel_x, width)
        } else {
            // Larghezza di riferimento standard MacBook Pro / Air
            ((screen_width - 208.0) / 2.0, 208.0)
        };

        let notch_height = insets.top.max(menu_bar_height);

        let metrics = NotchMetrics {
            has_notch: true,
            top_inset: insets.top,
            menu_bar_height: if menu_bar_height > 0.0 { menu_bar_height } else { insets.top },
            notch_x,
            notch_width,
            notch_height,
            screen_width,
            screen_height,
        };
        if let Ok(mut guard) = CACHED_METRICS.write() {
            *guard = Some(metrics.clone());
        }
        metrics
    } else {
        let effective_bar = if menu_bar_height > 0.0 { menu_bar_height } else { 25.0 };
        let notch_width = 180.0;
        let metrics = NotchMetrics {
            has_notch: false,
            top_inset: 0.0,
            menu_bar_height: effective_bar,
            notch_x: (screen_width - notch_width) / 2.0,
            notch_width,
            notch_height: effective_bar,
            screen_width,
            screen_height,
        };
        if let Ok(mut guard) = CACHED_METRICS.write() {
            *guard = Some(metrics.clone());
        }
        metrics
    }
}

#[cfg(not(target_os = "macos"))]
#[must_use]
pub fn get_notch_metrics_internal() -> NotchMetrics {
    NotchMetrics::fallback()
}

/// Restituisce le metriche hardware del Notch per lo schermo attivo.
#[tauri::command]
pub async fn get_notch_metrics(app: tauri::AppHandle) -> Result<NotchMetrics, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let metrics = get_notch_metrics_internal();
        let _ = tx.send(metrics);
    })
    .map_err(|e| {
        let msg = format!("run_on_main_thread fallito per get_notch_metrics: {e}");
        log::error!("[notch_detector] {msg}");
        msg
    })?;

    rx.await.map_err(|e| {
        let msg = format!("Ricezione canale oneshot fallita per get_notch_metrics: {e}");
        log::error!("[notch_detector] {msg}");
        msg
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_notch_metrics_fallback() {
        let fallback = NotchMetrics::fallback();
        assert!(!fallback.has_notch);
        assert_eq!(fallback.top_inset, 0.0);
        assert_eq!(fallback.notch_width, 180.0);
        assert_eq!(fallback.notch_height, 32.0);
    }

    #[test]
    fn test_notch_metrics_json_serialization() {
        let metrics = NotchMetrics {
            has_notch: true,
            top_inset: 37.5,
            menu_bar_height: 37.5,
            notch_x: 751.0,
            notch_width: 208.0,
            notch_height: 37.5,
            screen_width: 1710.0,
            screen_height: 1112.0,
        };
        let json = serde_json::to_string(&metrics).unwrap_or_default();
        assert!(json.contains("\"hasNotch\":true"));
        assert!(json.contains("\"topInset\":37.5"));
        assert!(json.contains("\"notchWidth\":208.0"));
    }
}
