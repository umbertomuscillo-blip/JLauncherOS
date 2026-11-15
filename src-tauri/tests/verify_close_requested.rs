// Empirical Test for WindowEvent::CloseRequested handling
// Modeled directly on src-tauri/src/lib.rs:231-248.

use std::sync::atomic::{AtomicBool, Ordering};

pub const LAUNCHER_LABEL: &str = "launcher";
pub const NOTCH_LABEL: &str = "notch";

#[derive(Default)]
struct MockCloseRequestApi {
    prevent_close_called: AtomicBool,
}

impl MockCloseRequestApi {
    fn prevent_close(&self) {
        self.prevent_close_called.store(true, Ordering::SeqCst);
    }

    fn is_prevented(&self) -> bool {
        self.prevent_close_called.load(Ordering::SeqCst)
    }
}

enum MockWindowEvent<'a> {
    CloseRequested { api: &'a MockCloseRequestApi },
}

struct MockWindow<'a> {
    label: &'a str,
    launcher_hidden_count: &'a mut usize,
    log_messages: &'a mut Vec<String>,
}

fn handle_window_event(window: &mut MockWindow, event: MockWindowEvent) {
    let MockWindowEvent::CloseRequested { api } = event;
    match window.label {
            LAUNCHER_LABEL => {
                api.prevent_close();
                *window.launcher_hidden_count += 1;
                window.log_messages.push("Hiding launcher on CloseRequested".to_string());
            }
            NOTCH_LABEL => {
                api.prevent_close();
                window.log_messages.push("[window_event] CloseRequested intercettato per finestra notch: chiusura prevenuta".to_string());
            }
            _ => {
                window.log_messages.push(format!("Unhandled close request for {}", window.label));
            }
        }
}

#[test]
fn test_notch_close_requested_prevent_close_called() {
    let api_notch = MockCloseRequestApi::default();
    let mut launcher_hides = 0;
    let mut logs = Vec::new();

    {
        let mut window = MockWindow {
            label: NOTCH_LABEL,
            launcher_hidden_count: &mut launcher_hides,
            log_messages: &mut logs,
        };

        handle_window_event(&mut window, MockWindowEvent::CloseRequested { api: &api_notch });
    }

    assert!(api_notch.is_prevented(), "CRITICAL: api.prevent_close() was NOT called for NOTCH_LABEL!");
    assert_eq!(launcher_hides, 0, "Launcher hide should not be called for notch");
    assert!(logs.iter().any(|msg| msg.contains("CloseRequested intercettato per finestra notch")));
}

#[test]
fn test_launcher_close_requested_hides_window() {
    let api_launcher = MockCloseRequestApi::default();
    let mut launcher_hides = 0;
    let mut logs = Vec::new();

    {
        let mut window = MockWindow {
            label: LAUNCHER_LABEL,
            launcher_hidden_count: &mut launcher_hides,
            log_messages: &mut logs,
        };

        handle_window_event(&mut window, MockWindowEvent::CloseRequested { api: &api_launcher });
    }

    assert!(api_launcher.is_prevented(), "api.prevent_close() was NOT called for LAUNCHER_LABEL!");
    assert_eq!(launcher_hides, 1, "Launcher hide SHOULD be called for launcher window");
}

#[test]
fn test_other_window_close_requested_not_intercepted() {
    let api_other = MockCloseRequestApi::default();
    let mut launcher_hides = 0;
    let mut logs = Vec::new();

    {
        let mut window = MockWindow {
            label: "settings_dialog",
            launcher_hidden_count: &mut launcher_hides,
            log_messages: &mut logs,
        };

        handle_window_event(&mut window, MockWindowEvent::CloseRequested { api: &api_other });
    }

    assert!(!api_other.is_prevented(), "Other window should not have prevent_close called");
}
