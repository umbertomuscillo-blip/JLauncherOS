//! Window Manager nativo: Launcher fullscreen multi-monitor + Notch in alto al centro.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, WebviewWindow};

pub const LAUNCHER_LABEL: &str = "launcher";
pub const NOTCH_LABEL: &str = "notch";
pub const DOCK_LABEL: &str = "dock";
pub const VISIBILITY_EVENT: &str = "launcher://visibility-changed";
pub const NOTCH_METRICS_CHANGED_EVENT: &str = "notch://metrics-changed";

const NOTCH_WIDTH: f64 = 720.0;
const NOTCH_COMPACT_HEIGHT: f64 = 100.0;
const NOTCH_EXPANDED_HEIGHT: f64 = 260.0;
const DOCK_WIDTH: f64 = 920.0;
const DOCK_HEIGHT: f64 = 112.0;

const TOGGLE_COOLDOWN: Duration = Duration::from_millis(200);

static IS_TRANSITIONING: AtomicBool = AtomicBool::new(false);
static LAST_TOGGLE: Mutex<Option<Instant>> = Mutex::new(None);
static CURRENT_NOTCH_WIDTH_PT: Mutex<f64> = Mutex::new(NOTCH_WIDTH);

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

/// Configura la NSWindow come overlay non bloccante.
/// La finestra `dock` usa `NSFloatingWindowLevel` senza `FullScreenAuxiliary` per sparire
/// automaticamente davanti alle app/video in fullscreen nativo e restare sotto al Launcher.
#[cfg(target_os = "macos")]
pub fn apply_overlay_behavior(window: &WebviewWindow) -> Result<(), String> {
    use objc2_app_kit::{
        NSFloatingWindowLevel, NSScreenSaverWindowLevel, NSWindow, NSWindowCollectionBehavior,
    };

    let is_dock = window.label() == DOCK_LABEL;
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
            if is_dock {
                ns_window.setLevel(NSFloatingWindowLevel);
                ns_window.setCollectionBehavior(
                    NSWindowCollectionBehavior::CanJoinAllSpaces
                        | NSWindowCollectionBehavior::Stationary
                        | NSWindowCollectionBehavior::IgnoresCycle,
                );
            } else {
                // Livello ScreenSaver sopra gli Space Fullscreen nativi di macOS (#16)
                ns_window.setLevel(NSScreenSaverWindowLevel);
                ns_window.setCollectionBehavior(
                    NSWindowCollectionBehavior::CanJoinAllSpaces
                        | NSWindowCollectionBehavior::FullScreenAuxiliary
                        | NSWindowCollectionBehavior::Stationary
                        | NSWindowCollectionBehavior::IgnoresCycle,
                );
            }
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
    if let Ok(dock) = get_window(app, DOCK_LABEL) {
        apply_overlay_behavior(&dock)?;
        let _ = position_dock_on_primary_monitor(app);
    }
    Ok(())
}

fn emit_visibility(app: &AppHandle, visible: bool) -> Result<(), String> {
    app.emit(VISIBILITY_EVENT, visible)
        .map_err(fail("emissione launcher://visibility-changed"))
}

fn show_launcher(app: &AppHandle) -> Result<(), String> {
    let window = get_window(app, LAUNCHER_LABEL)?;
    let monitor = primary_mac_monitor(app)?;
    let _ = apply_overlay_behavior(&window);
    window
        .set_position(*monitor.position())
        .map_err(fail("set_position launcher"))?;
    window
        .set_size(*monitor.size())
        .map_err(fail("set_size launcher"))?;
    window.show().map_err(fail("show launcher"))?;
    #[cfg(target_os = "macos")]
    {
        let win_clone = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(ptr) = win_clone.ns_window() {
                if !ptr.is_null() {
                    let ns_window: &objc2_app_kit::NSWindow = unsafe { &*ptr.cast::<objc2_app_kit::NSWindow>() };
                    ns_window.orderFrontRegardless();
                }
            }
        });
    }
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

/// Posiziona il notch centrato orizzontalmente rispetto al notch fisico (o allo schermo).
fn position_notch_on_primary_monitor_with_width(app: &AppHandle, width_pt: f64) -> Result<(), String> {
    let window = get_window(app, NOTCH_LABEL)?;
    let monitor = primary_mac_monitor(app)?;
    let metrics = crate::notch_detector::get_notch_metrics_internal();
    let (mp, ms) = (monitor.position(), monitor.size());
    let scale = monitor.scale_factor();
    let width_px = (width_pt * scale).round() as i32;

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

/// Posiziona il notch esattamente allineato alle metriche fisiche rilevate da Cocoa (NSScreen).
pub fn position_notch_on_primary_monitor(app: &AppHandle) -> Result<(), String> {
    let width = CURRENT_NOTCH_WIDTH_PT
        .lock()
        .map(|g| *g)
        .unwrap_or(NOTCH_WIDTH);
    position_notch_on_primary_monitor_with_width(app, width)
}

/// Aggiorna le metriche hardware del notch, riposiziona `notch` e `dock` sul monitor primario
/// e notifica il frontend al cambio di risoluzione o scaling macOS.
pub fn handle_screen_parameters_changed(app: &AppHandle) {
    let metrics = crate::notch_detector::get_notch_metrics_internal();
    let _ = get_primary_notch_offset_pt();

    if let Err(e) = position_notch_on_primary_monitor(app) {
        log::error!("[window_manager] riposizionamento notch dopo cambio schermo fallito: {e}");
    }
    if get_window(app, DOCK_LABEL).is_ok() {
        if let Err(e) = position_dock_on_primary_monitor(app) {
            log::error!("[window_manager] riposizionamento dock dopo cambio schermo fallito: {e}");
        }
    }
    if let Err(e) = app.emit(NOTCH_METRICS_CHANGED_EVENT, &metrics) {
        log::error!("[window_manager] emissione {NOTCH_METRICS_CHANGED_EVENT} fallita: {e}");
    } else {
        log::info!(
            "[window_manager] display aggiornato ({}x{}, notch {}x{} @ x={}): notch riposizionato",
            metrics.screen_width,
            metrics.screen_height,
            metrics.notch_width,
            metrics.notch_height,
            metrics.notch_x
        );
    }
}

/// Ridimensiona la finestra notch (compatta/espansa) mantenendola centrata in alto.
#[tauri::command]
pub fn set_notch_expanded(
    app: AppHandle,
    expanded: bool,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<(), String> {
    let window = get_window(&app, NOTCH_LABEL)?;
    let target_width = if expanded {
        width.unwrap_or(NOTCH_WIDTH).clamp(NOTCH_WIDTH, 1100.0)
    } else {
        width.unwrap_or(NOTCH_WIDTH).clamp(160.0, 480.0)
    };
    let target_height = if expanded {
        height.unwrap_or(NOTCH_EXPANDED_HEIGHT).clamp(NOTCH_EXPANDED_HEIGHT, 420.0)
    } else {
        height.unwrap_or(NOTCH_COMPACT_HEIGHT).clamp(28.0, 120.0)
    };
    if let Ok(mut guard) = CURRENT_NOTCH_WIDTH_PT.lock() {
        *guard = target_width;
    }
    window
        .set_size(LogicalSize::new(target_width, target_height))
        .map_err(fail("set_size notch"))?;
    position_notch_on_primary_monitor_with_width(&app, target_width)
}

/// Forza il ricalcolo locale delle metriche NSScreen e riposiziona notch/dock.
#[tauri::command]
pub fn recalculate_notch_metrics(app: AppHandle) -> Result<(), String> {
    handle_screen_parameters_changed(&app);
    Ok(())
}

/// Posiziona la finestra dock al centro in basso dello schermo principale.
pub fn position_dock_on_primary_monitor(app: &AppHandle) -> Result<(), String> {
    let window = get_window(app, DOCK_LABEL)?;
    let monitor = primary_mac_monitor(app)?;
    let (mp, ms) = (monitor.position(), monitor.size());
    let scale = monitor.scale_factor();
    let width_px = (DOCK_WIDTH * scale).round() as i32;
    let height_px = (DOCK_HEIGHT * scale).round() as i32;
    let margin_bottom_px = (8.0 * scale).round() as i32;
    let x = mp.x + (i32::try_from(ms.width).unwrap_or(0) - width_px) / 2;
    let y = mp.y + i32::try_from(ms.height).unwrap_or(0) - height_px - margin_bottom_px;
    window
        .set_size(LogicalSize::new(DOCK_WIDTH, DOCK_HEIGHT))
        .map_err(fail("set_size dock"))?;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(fail("set_position dock"))?;
    Ok(())
}

pub fn set_dock_window_visible(app: &AppHandle, visible: bool) -> Result<(), String> {
    let window = get_window(app, DOCK_LABEL)?;
    if visible {
        position_dock_on_primary_monitor(app)?;
        window.show().map_err(fail("show dock"))?;
    } else {
        window.hide().map_err(fail("hide dock"))?;
    }
    Ok(())
}

fn set_macos_dock_autohide(autohide: bool) {
    #[cfg(target_os = "macos")]
    {
        let current_is_autohide = std::process::Command::new("/usr/bin/defaults")
            .args(["read", "com.apple.dock", "autohide"])
            .output()
            .ok()
            .map(|o| {
                let s = String::from_utf8_lossy(&o.stdout).trim().to_lowercase();
                s == "1" || s == "true"
            })
            .unwrap_or(false);

        if current_is_autohide == autohide {
            return;
        }

        let val = if autohide { "true" } else { "false" };
        if let Err(e) = std::process::Command::new("/usr/bin/defaults")
            .args(["write", "com.apple.dock", "autohide", "-bool", val])
            .status()
        {
            log::error!("[window_manager] defaults write com.apple.dock autohide fallito: {e}");
            return;
        }
        if let Err(e) = std::process::Command::new("/usr/bin/killall")
            .arg("Dock")
            .status()
        {
            log::error!("[window_manager] killall Dock fallito: {e}");
        }
    }
}

/// Configura la Dock Liquid Glass sulla Scrivania reale (`off` | `always` | `autohide`)
/// e gestisce la visibilità automatica della Dock nativa di macOS.
#[tauri::command]
pub async fn set_desktop_dock_mode(
    app: AppHandle,
    mode: String,
    hide_macos_dock: bool,
) -> Result<(), String> {
    let mode_code: u8 = match mode.as_str() {
        "always" => 1,
        "autohide" => 2,
        _ => 0,
    };
    crate::gestures_hotkeys::set_desktop_dock_mode_flag(mode_code);

    if mode_code == 1 {
        set_dock_window_visible(&app, true)?;
    } else {
        set_dock_window_visible(&app, false)?;
    }

    let should_hide_native = mode_code != 0 && hide_macos_dock;
    tauri::async_runtime::spawn_blocking(move || {
        set_macos_dock_autohide(should_hide_native);
    })
    .await
    .map_err(|e| format!("Task autohide Dock macOS fallito: {e}"))?;

    Ok(())
}
