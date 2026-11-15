// Empirical Test for Notch Positioning & Offset Calculation on Non-Notch and Notch Screens
// Modeled directly on src-tauri/src/window_manager.rs:189-255.

use std::sync::RwLock;

static PRIMARY_NOTCH_OFFSET_PT: RwLock<Option<f64>> = RwLock::new(None);

#[derive(Debug, Clone)]
struct MockScreen {
    frame_y: f64,
    frame_h: f64,
    visible_y: f64,
    visible_h: f64,
    top_inset: f64,
}

impl MockScreen {
    fn new_hardware_notch() -> Self {
        // e.g. MacBook Pro 14" (frame: 1512x982, top_inset: 32.0, menuBar: 33.0)
        Self {
            frame_y: 0.0,
            frame_h: 982.0,
            visible_y: 0.0,
            visible_h: 949.0,
            top_inset: 32.0,
        }
    }

    fn new_desktop_standard() -> Self {
        // e.g. iMac 24" / Studio Display (frame: 2560x1440, top_inset: 0.0, standard Menu Bar: 25.0pt)
        Self {
            frame_y: 0.0,
            frame_h: 1440.0,
            visible_y: 0.0,
            visible_h: 1415.0,
            top_inset: 0.0,
        }
    }

    fn new_desktop_autohide_menu() -> Self {
        // e.g. Mac mini with Menu Bar set to "Automatically hide and show the menu bar"
        // visibleFrame reaches the top of screen: visible_y + visible_h == frame_y + frame_h
        Self {
            frame_y: 0.0,
            frame_h: 1080.0,
            visible_y: 0.0,
            visible_h: 1080.0,
            top_inset: 0.0,
        }
    }

    fn new_desktop_large_menu() -> Self {
        // e.g. macOS Sonoma/Sequoia with large menu bar scaling (38.0pt)
        Self {
            frame_y: 0.0,
            frame_h: 1440.0,
            visible_y: 0.0,
            visible_h: 1402.0,
            top_inset: 0.0,
        }
    }
}

fn calculate_offset_pt(screen: &MockScreen) -> f64 {
    let offset = if screen.top_inset > 0.0 {
        // MacBook con Notch hardware: la finestra si incastona nel notch fisico a y = 0
        0.0
    } else {
        // Desktop Mac / monitor esterno senza notch: posizioniamo l'isola sotto la Menu Bar
        let menu_bar_pt = (screen.frame_y + screen.frame_h) - (screen.visible_y + screen.visible_h);
        if menu_bar_pt > 0.0 {
            menu_bar_pt
        } else {
            25.0 // Altezza Menu Bar standard macOS (fallback difensivo)
        }
    };

    if let Ok(mut guard) = PRIMARY_NOTCH_OFFSET_PT.write() {
        *guard = Some(offset);
    }
    offset
}

fn calculate_notch_y(
    monitor_y: i32,
    offset_pt: f64,
    scale_factor: f64,
) -> (i32, i32) {
    let offset_px = (offset_pt * scale_factor).round() as i32;
    let y = monitor_y + offset_px;
    (offset_px, y)
}

fn calculate_notch_x(
    monitor_x: i32,
    monitor_width: u32,
    window_width: u32,
) -> i32 {
    monitor_x + (i32::try_from(monitor_width).unwrap_or(0) - i32::try_from(window_width).unwrap_or(0)) / 2
}

#[test]
fn test_hardware_notch_offset_is_zero() {
    let mbp = MockScreen::new_hardware_notch();
    let offset_pt = calculate_offset_pt(&mbp);
    assert_eq!(offset_pt, 0.0, "Hardware notch must have 0.0pt offset (flush at top)");
    let (offset_px, y) = calculate_notch_y(0, offset_pt, 2.0);
    assert_eq!(offset_px, 0);
    assert_eq!(y, 0);
}

#[test]
fn test_desktop_screen_offset_clears_menubar() {
    let desktop = MockScreen::new_desktop_standard();
    let offset_pt = calculate_offset_pt(&desktop);
    assert_eq!(offset_pt, 25.0);
    let (offset_px, y) = calculate_notch_y(0, offset_pt, 2.0);
    assert_eq!(offset_px, 50, "50px on 2x retina display");
    assert_eq!(y, 50);

    let (offset_px_1x, y_1x) = calculate_notch_y(0, offset_pt, 1.0);
    assert_eq!(offset_px_1x, 25, "25px on 1x display");
    assert_eq!(y_1x, 25);
}

#[test]
fn test_desktop_large_menubar_scaling() {
    let large_menu = MockScreen::new_desktop_large_menu();
    let offset_pt = calculate_offset_pt(&large_menu);
    assert_eq!(offset_pt, 38.0);
    let (offset_px, y) = calculate_notch_y(0, offset_pt, 2.0);
    assert_eq!(offset_px, 76);
    assert_eq!(y, 76);
}

#[test]
fn test_autohide_menubar_activates_defensive_fallback() {
    let autohide = MockScreen::new_desktop_autohide_menu();
    let offset_pt = calculate_offset_pt(&autohide);
    assert_eq!(offset_pt, 25.0, "Auto-hide menu bar should fall back to 25.0pt");
    let (offset_px, y) = calculate_notch_y(0, offset_pt, 2.0);
    assert_eq!(offset_px, 50);
    assert_eq!(y, 50);
}

#[test]
fn test_horizontal_centering_math() {
    let x_1080 = calculate_notch_x(0, 1920, 520);
    assert_eq!(x_1080, 700);

    let x_1440 = calculate_notch_x(0, 2560, 520);
    assert_eq!(x_1440, 1020);

    let x_multi = calculate_notch_x(1470, 1920, 520);
    assert_eq!(x_multi, 2170);
}
