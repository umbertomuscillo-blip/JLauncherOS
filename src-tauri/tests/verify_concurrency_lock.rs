// Empirical Stress Test for toggle_launcher_window Atomic Transition Lock & Cooldown
// Modeled directly on src-tauri/src/window_manager.rs:16-27, 133-177.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Barrier, Mutex};
use std::time::{Duration, Instant};

const TOGGLE_COOLDOWN: Duration = Duration::from_millis(200);

struct MockWindowManager {
    is_transitioning: AtomicBool,
    last_toggle: Mutex<Option<Instant>>,
    is_visible: AtomicBool,
    transitions_executed: AtomicUsize,
    cooldown_drops: AtomicUsize,
    transition_drops: AtomicUsize,
}

struct TransitionGuard<'a> {
    lock: &'a AtomicBool,
}

impl<'a> Drop for TransitionGuard<'a> {
    fn drop(&mut self) {
        self.lock.store(false, Ordering::Release);
    }
}

impl MockWindowManager {
    fn new(initial_visibility: bool) -> Self {
        Self {
            is_transitioning: AtomicBool::new(false),
            last_toggle: Mutex::new(None),
            is_visible: AtomicBool::new(initial_visibility),
            transitions_executed: AtomicUsize::new(0),
            cooldown_drops: AtomicUsize::new(0),
            transition_drops: AtomicUsize::new(0),
        }
    }

    fn toggle_launcher_window(&self, simulate_transition_duration: Duration) -> Result<bool, String> {
        let now = Instant::now();
        {
            let mut last = match self.last_toggle.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            if let Some(prev) = *last {
                if now.duration_since(prev) < TOGGLE_COOLDOWN {
                    self.cooldown_drops.fetch_add(1, Ordering::Relaxed);
                    return Ok(self.is_visible.load(Ordering::Acquire));
                }
            }
            *last = Some(now);
        }

        if self.is_transitioning
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            self.transition_drops.fetch_add(1, Ordering::Relaxed);
            return Ok(self.is_visible.load(Ordering::Acquire));
        }

        let _guard = TransitionGuard { lock: &self.is_transitioning };

        // Simulate show/hide transition
        if simulate_transition_duration > Duration::ZERO {
            std::thread::sleep(simulate_transition_duration);
        }

        let current = self.is_visible.load(Ordering::Acquire);
        let new_state = !current;
        self.is_visible.store(new_state, Ordering::Release);
        self.transitions_executed.fetch_add(1, Ordering::Relaxed);

        Ok(new_state)
    }
}

#[test]
fn test_concurrent_50_threads_burst_drops_reentrant() {
    let mgr = Arc::new(MockWindowManager::new(false));
    let barrier = Arc::new(Barrier::new(51));
    let mut handles = Vec::new();

    for _ in 0..50 {
        let m = Arc::clone(&mgr);
        let b = Arc::clone(&barrier);
        handles.push(std::thread::spawn(move || {
            b.wait();
            m.toggle_launcher_window(Duration::from_millis(5)).unwrap()
        }));
    }

    barrier.wait(); // Release all 50 threads simultaneously

    for h in handles {
        let _ = h.join().unwrap();
    }

    let executed = mgr.transitions_executed.load(Ordering::SeqCst);
    let cooldown_dropped = mgr.cooldown_drops.load(Ordering::SeqCst);
    let transition_dropped = mgr.transition_drops.load(Ordering::SeqCst);
    assert_eq!(executed, 1, "Expected exactly 1 transition in burst");
    assert_eq!(cooldown_dropped + transition_dropped, 49, "Expected 49 dropped calls");
    assert!(mgr.is_visible.load(Ordering::SeqCst), "Window should now be visible");
}

#[test]
fn test_rapid_toggle_spam_strictly_within_cooldown() {
    let mgr = MockWindowManager::new(false);
    let t_start = Instant::now();
    let t1 = mgr.toggle_launcher_window(Duration::ZERO).unwrap();
    assert_eq!(t1, true);
    assert_eq!(mgr.transitions_executed.load(Ordering::SeqCst), 1);

    let mut dropped_count = 0;
    while t_start.elapsed() < Duration::from_millis(170) {
        std::thread::sleep(Duration::from_millis(20));
        if t_start.elapsed() < Duration::from_millis(180) {
            let res = mgr.toggle_launcher_window(Duration::ZERO).unwrap();
            assert_eq!(res, true, "Cooldown failure: call within 200ms toggled state!");
            dropped_count += 1;
        }
    }
    assert!(dropped_count >= 5, "Expected >=5 dropped calls");
    assert_eq!(mgr.transitions_executed.load(Ordering::SeqCst), 1);
}

#[test]
fn test_toggle_accepted_after_cooldown_expires() {
    let mgr = MockWindowManager::new(false);
    let t1 = mgr.toggle_launcher_window(Duration::ZERO).unwrap();
    assert_eq!(t1, true);

    std::thread::sleep(Duration::from_millis(220));
    let t2 = mgr.toggle_launcher_window(Duration::ZERO).unwrap();
    assert_eq!(t2, false, "Toggle after 220ms failed to transition to false");
    assert_eq!(mgr.transitions_executed.load(Ordering::SeqCst), 2);
}

#[test]
fn test_transition_guard_raii_drop_safety() {
    let is_trans = AtomicBool::new(false);
    {
        is_trans.store(true, Ordering::SeqCst);
        let _g = TransitionGuard { lock: &is_trans };
        assert!(is_trans.load(Ordering::SeqCst));
    }
    assert!(!is_trans.load(Ordering::SeqCst), "TransitionGuard failed to release on scope exit");
}

#[test]
fn test_poisoned_mutex_recovery() {
    let last_mut = Mutex::new(Some(Instant::now()));
    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let _guard = last_mut.lock().unwrap();
        panic!("Simulated worker thread panic while holding LAST_TOGGLE");
    }));
    assert!(last_mut.is_poisoned(), "Mutex should be poisoned");
    let recovered = match last_mut.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };
    assert!(recovered.is_some(), "Recovered value should be Some");
}
