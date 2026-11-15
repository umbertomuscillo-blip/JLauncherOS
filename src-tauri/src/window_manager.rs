//! Window Manager nativo: Launcher fullscreen multi-monitor + Notch in alto al centro.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, WebviewWindow};

pub const LAUNCHER_LABEL: &str = "launcher";
pub const NOTCH_LABEL: &str = "notch";
pub const VISIBILITY_EVENT: &str = "launcher://visibility-changed";

const NOTCH_WIDTH: f64 = 520.0;
const NOTCH_COMPACT_HEIGHT: f64 = 64.0;
const NOTCH_EXPANDED_HEIGHT: f64 = 200.0;

const TOGGLE_COOLDOWN: Duration = Duration::from_millis(200);

static IS_TRANSITIONING: AtomicBool = AtomicBool::new(false);
static LAST_TOGGLE: Mutex<Option<Instant>> = Mutex::new(None);

struct TransitionGuard;

impl Drop for TransitionGuard {
    fn drop(&mut self) {
        IS_TRANSITIONING.store(false, Ordering::Release);
    }
}

/// Logga l'errore e lo converte in `String` per il ritorno ai comandi Tauri.
fn fail<E: std::fmt::Display>(context: &str) -> impl FnOnce(E) -> String + '_ {
    move |e| {
        let msg = format!("{context}: {e}");
        log::error!("[window_manager] {msg}");
        msg
    }
}

fn get_window(app: &AppHandle, label: &str) -> Result<WebviewWindow, String> {
    app.get_webview_window(label).ok_or_else(|| {
        let msg = format!("finestra '{label}' non trovata");
        log::error!("[window_manager] {msg}");
        msg
    })
}

/// Recupera sempre il monitor primario del Mac (display principale con il Notch/webcam).
fn primary_mac_monitor(app: &AppHandle) -> Result<Monitor, String> {
    app.primary_monitor()
        .map_err(fail("lettura monitor primario"))?
        .ok_or_else(|| {
            let msg = "nessun monitor primario disponibile".to_string();
            log::error!("[window_manager] {msg}");
            msg
        })
}

/// Configura la NSWindow come overlay non bloccante sopra Spaces e app fullscreen.
#[cfg(target_os = "macos")]
pub fn apply_overlay_behavior(window: &WebviewWindow) -> Result<(), String> {
    use objc2_app_kit::{NSPopUpMenuWindowLevel, NSWindow, NSWindowCollectionBehavior};

    let win = window.clone();
    window
        .run_on_main_thread(move || {
            let ptr = match win.ns_window() {
                Ok(p) => p,
                Err(e) => {
                    log::error!("[window_manager] ns_window() fallito: {e}");
                    return;
                }
            };
            if ptr.is_null() {
                log::error!("[window_manager] ns_window() ha restituito un puntatore nullo");
                return;
            }
            // SAFETY: il puntatore proviene da Tauri, è non nullo ed è usato sul main thread.
            let ns_window: &NSWindow = unsafe { &*ptr.cast::<NSWindow>() };
            ns_window.setLevel(NSPopUpMenuWindowLevel);
            ns_window.setCollectionBehavior(
                NSWindowCollectionBehavior::CanJoinAllSpaces
                    | NSWindowCollectionBehavior::FullScreenAuxiliary
                    | NSWindowCollectionBehavior::Stationary
                    | NSWindowCollectionBehavior::IgnoresCycle,
            );
            ns_window.setHasShadow(false);
            ns_window.setOpaque(false);
        })
        .map_err(fail("run_on_main_thread(apply_overlay_behavior)"))
}

#[cfg(not(target_os = "macos"))]
pub fn apply_overlay_behavior(_window: &WebviewWindow) -> Result<(), String> {
    Ok(())
}

/// Inizializza i comportamenti di overlay (level, collectionBehavior, no-shadow, trasparenza)
/// una sola volta all'avvio per launcher e notch, evitando flicker visivi su show().
pub fn setup_overlay_windows(app: &AppHandle) -> Result<(), String> {
    let launcher = get_window(app, LAUNCHER_LABEL)?;
    apply_overlay_behavior(&launcher)?;
    let notch = get_window(app, NOTCH_LABEL)?;
    apply_overlay_behavior(&notch)?;
    Ok(())
}

fn emit_visibility(app: &AppHandle, visible: bool) -> Result<(), String> {
    app.emit(VISIBILITY_EVENT, visible)
        .map_err(fail("emissione launcher://visibility-changed"))
}

fn show_launcher(app: &AppHandle) -> Result<(), String> {
    let window = get_window(app, LAUNCHER_LABEL)?;
    let monitor = primary_mac_monitor(app)?;
    window
        .set_position(*monitor.position())
        .map_err(fail("set_position launcher"))?;
    window
        .set_size(*monitor.size())
        .map_err(fail("set_size launcher"))?;
    window.show().map_err(fail("show launcher"))?;
    window.set_focus().map_err(fail("set_focus launcher"))?;
    emit_visibility(app, true)
}

fn hide_launcher(app: &AppHandle) -> Result<(), String> {
    let window = get_window(app, LAUNCHER_LABEL)?;
    window.hide().map_err(fail("hide launcher"))?;
    emit_visibility(app, false)
}

/// Apre/chiude il launcher sul monitor del cursore con lock atomico di transizione
/// e cooldown (~200ms) per neutralizzare race condition da spam rapido (es. ⌘4).
#[tauri::command]
pub fn toggle_launcher_window(app: AppHandle) -> Result<bool, String> {
    let now = Instant::now();
    {
        let mut last = match LAST_TOGGLE.lock() {
            Ok(g) => g,
            Err(poisoned) => {
                log::warn!("[window_manager] lock LAST_TOGGLE avvelenato, recupero stato");
                poisoned.into_inner()
            }
        };
        if let Some(prev) = *last {
            if now.duration_since(prev) < TOGGLE_COOLDOWN {
                log::debug!(
                    "[window_manager] toggle_launcher_window scartato: cooldown attivo ({:?} trascorso)",
                    now.duration_since(prev)
                );
                let window = get_window(&app, LAUNCHER_LABEL)?;
                return window.is_visible().map_err(fail("is_visible launcher"));
            }
        }
        *last = Some(now);
    }

    if IS_TRANSITIONING
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        log::debug!("[window_manager] toggle_launcher_window scartato: transizione già in corso");
        let window = get_window(&app, LAUNCHER_LABEL)?;
        return window.is_visible().map_err(fail("is_visible launcher"));
    }

    let _guard = TransitionGuard;

    let window = get_window(&app, LAUNCHER_LABEL)?;
    let visible = window.is_visible().map_err(fail("is_visible launcher"))?;
    if visible {
        hide_launcher(&app)?;
        Ok(false)
    } else {
        show_launcher(&app)?;
        Ok(true)
    }
}

/// Mostra o nasconde esplicitamente il launcher, emettendo l'evento di visibilità.
#[tauri::command]
pub fn set_launcher_visibility(app: AppHandle, visible: bool) -> Result<(), String> {
    if visible {
        show_launcher(&app)
    } else {
        hide_launcher(&app)
    }
}

#[cfg(target_os = "macos")]
/// Distanza di fallback dal bordo superiore (pt) su display senza notch fisico (sotto la Menu Bar).
#[cfg(target_os = "macos")]
const FLOATING_ISLAND_TOP_PT: f64 = 28.0;

static PRIMARY_NOTCH_OFFSET_PT: std::sync::RwLock<Option<f64>> = std::sync::RwLock::new(None);

/// Calcola l'offset verticale in punti per il Notch: 0 per Mac con notch hardware,
/// oppure l'altezza della Menu Bar (~25pt) per Mac desktop senza notch.
#[cfg(target_os = "macos")]
fn get_primary_notch_offset_pt() -> f64 {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSScreen;

    if let Some(mtm) = MainThreadMarker::new() {
        let screens = NSScreen::screens(mtm);
        if let Some(screen) = screens.iter().next() {
            let insets = screen.safeAreaInsets();
            let offset = if insets.top > 0.0 {
                // MacBook con Notch hardware: la finestra si incastona nel notch fisico a y = 0
                0.0
            } else {
                // Senza notch fisico: Dynamic Island fluttuante subito sotto la Menu Bar (1.2.E).
                let frame = screen.frame();
                let visible = screen.visibleFrame();
                let menu_bar_pt = (frame.origin.y + frame.size.height)
                    - (visible.origin.y + visible.size.height);
                if menu_bar_pt > 0.0 {
                    menu_bar_pt + 2.0
                } else {
                    FLOATING_ISLAND_TOP_PT
                }
            };

            if let Ok(mut guard) = PRIMARY_NOTCH_OFFSET_PT.write() {
                *guard = Some(offset);
            }
            return offset;
        }
    }

    if let Ok(guard) = PRIMARY_NOTCH_OFFSET_PT.read() {
        if let Some(cached) = *guard {
            return cached;
        }
    }

    25.0
}

#[cfg(not(target_os = "macos"))]
fn get_primary_notch_offset_pt() -> f64 {
    0.0
}

/// Posiziona il notch esattamente allineato alle metriche fisiche rilevate da Cocoa (NSScreen).
pub fn position_notch_on_primary_monitor(app: &AppHandle) -> Result<(), String> {
    let window = get_window(app, NOTCH_LABEL)?;
    let monitor = primary_mac_monitor(app)?;
    let metrics = crate::notch_detector::get_notch_metrics_internal();
    let (mp, ms) = (monitor.position(), monitor.size());
    let scale = monitor.scale_factor();
    let width_px = (NOTCH_WIDTH * scale).round() as i32;

    let x = if metrics.has_notch && metrics.notch_width > 0.0 {
        let notch_center_pt = metrics.notch_x + metrics.notch_width / 2.0;
        let notch_center_px = (notch_center_pt * scale).round() as i32;
        mp.x + notch_center_px - width_px / 2
    } else {
        mp.x + (i32::try_from(ms.width).unwrap_or(0) - width_px) / 2
    };

    let offset_pt = if metrics.has_notch {
        0.0
    } else {
        get_primary_notch_offset_pt()
    };
    let offset_px = (offset_pt * scale).round() as i32;
    let y = mp.y + offset_px;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(fail("set_position notch"))?;
    Ok(())
}

/// Ridimensiona la finestra notch (compatta/espansa) mantenendola centrata in alto.
#[tauri::command]
pub fn set_notch_expanded(app: AppHandle, expanded: bool) -> Result<(), String> {
    let window = get_window(&app, NOTCH_LABEL)?;
    let height = if expanded { NOTCH_EXPANDED_HEIGHT } else { NOTCH_COMPACT_HEIGHT };
    window
        .set_size(LogicalSize::new(NOTCH_WIDTH, height))
        .map_err(fail("set_size notch"))?;
    position_notch_on_primary_monitor(&app)
}
