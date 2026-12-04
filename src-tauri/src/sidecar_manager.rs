//! 🧟‍♂️ sidecar_manager.rs - Zero Zombie Sidecar Supervisor
//!
//! Gestione del ciclo di vita del demone Python (JARVIS) con Two-Phase Graceful Shutdown:
//! 1. Invio formale di SIGTERM tramite libc::kill.
//! 2. Polling non bloccante per 3.0 secondi.
//! 3. Se ancora attivo, invio forzato di SIGKILL via libc::kill e child.kill().
//!
//! REGOLE FERREE: Zero .unwrap() o .expect() nel codice di produzione.

use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager};
use thiserror::Error;

#[derive(Error, Debug)]
#[allow(dead_code)]
pub enum SidecarError {
    #[error("Il processo sidecar è già in esecuzione")]
    AlreadyRunning,

    #[error("Nessun processo sidecar attualmente attivo")]
    NotRunning,

    #[error("Impossibile acquisire il lock del mutex: {0}")]
    LockError(String),

    #[error("Interprete Python non trovato nei percorsi cercati")]
    PythonNotFound,

    #[error("Entrypoint del demone non trovato al percorso: {0}")]
    ScriptNotFound(String),

    #[error("Fallimento durante lo spawn del processo: {0}")]
    IoError(#[from] std::io::Error),

    #[error("Errore nell'invio del segnale di sistema: {0}")]
    SignalError(String),
}

/// Stato gestito del processo sidecar
#[derive(Clone)]
pub struct SidecarState {
    child: Arc<Mutex<Option<Child>>>,
    ipc_secret: Arc<Mutex<Option<String>>>,
    shutdown_requested: Arc<AtomicBool>,
}

impl Default for SidecarState {
    fn default() -> Self {
        Self::new()
    }
}

impl SidecarState {
    /// Inizializza una nuova istanza di SidecarState
    pub fn new() -> Self {
        Self {
            child: Arc::new(Mutex::new(None)),
            ipc_secret: Arc::new(Mutex::new(None)),
            shutdown_requested: Arc::new(AtomicBool::new(false)),
        }
    }

    /// Ritorna il token effimero di sessione generato per la connessione IPC
    #[allow(dead_code)]
    pub fn get_ipc_secret(&self) -> Result<Option<String>, SidecarError> {
        let lock = self
            .ipc_secret
            .lock()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        Ok(lock.clone())
    }

    /// Risolve il percorso dell'interprete Python dando priorità all'ambiente virtuale del progetto o bundled
    fn resolve_python_path(
        &self,
        project_root: &Path,
        resource_dir: Option<&Path>,
    ) -> Result<PathBuf, SidecarError> {
        let mut candidates = Vec::new();

        if let Some(res) = resource_dir {
            candidates.push(res.join("backend").join("venv").join("bin").join("python"));
            candidates.push(res.join("backend").join("venv").join("bin").join("python3"));
            candidates.push(res.join("_up_").join("backend").join("venv").join("bin").join("python"));
            candidates.push(res.join("_up_").join("backend").join("venv").join("bin").join("python3"));
        }

        // Risoluzione ambiente relativo a current_exe (Contents/Resources/...)
        if let Ok(exe_path) = std::env::current_exe() {
            if let Some(contents_dir) = exe_path.parent().and_then(|p| p.parent()) {
                candidates.push(contents_dir.join("Resources").join("backend").join("venv").join("bin").join("python"));
                candidates.push(contents_dir.join("Resources").join("backend").join("venv").join("bin").join("python3"));
                candidates.push(contents_dir.join("Resources").join("_up_").join("backend").join("venv").join("bin").join("python"));
                candidates.push(contents_dir.join("Resources").join("_up_").join("backend").join("venv").join("bin").join("python3"));
            }
        }

        candidates.extend([
            project_root.join("backend").join("venv").join("bin").join("python"),
            project_root.join("backend").join("venv").join("bin").join("python3"),
            project_root.join("venv").join("bin").join("python3"),
            PathBuf::from("/opt/homebrew/bin/python3"),
            PathBuf::from("/usr/local/bin/python3"),
            PathBuf::from("/usr/bin/python3"),
        ]);

        for candidate in &candidates {
            if candidate.exists() {
                return Ok(candidate.clone());
            }
        }

        // Fallback su PATH di sistema
        Ok(PathBuf::from("python3"))
    }

    /// Risolve il percorso dell'entrypoint backend/main.py con supporto per Contents/Resources e Tauri _up_ alias
    fn resolve_script_path(
        &self,
        project_root: &Path,
        resource_dir: Option<&Path>,
    ) -> Result<PathBuf, SidecarError> {
        let mut candidates = Vec::new();

        // In modalità sviluppo privilegia il sorgente live in project_root rispetto alle copie in target/debug/_up_
        #[cfg(debug_assertions)]
        {
            candidates.push(project_root.join("backend").join("main.py"));
        }

        // 1. Bundle Resources passati dall'AppHandle
        if let Some(res) = resource_dir {
            candidates.push(res.join("backend").join("main.py"));
            candidates.push(res.join("_up_").join("backend").join("main.py"));
        }

        // 2. Risoluzione bundle macOS relativa a current_exe (Contents/MacOS/.. -> Contents/Resources)
        if let Ok(exe_path) = std::env::current_exe() {
            if let Some(contents_dir) = exe_path.parent().and_then(|p| p.parent()) {
                candidates.push(contents_dir.join("Resources").join("backend").join("main.py"));
                candidates.push(contents_dir.join("Resources").join("_up_").join("backend").join("main.py"));
            }
        }

        // 3. Fallback locale
        #[cfg(not(debug_assertions))]
        {
            candidates.push(project_root.join("backend").join("main.py"));
        }
        candidates.push(PathBuf::from("backend").join("main.py"));

        for candidate in &candidates {
            if candidate.exists() {
                return Ok(candidate.clone());
            }
        }

        let fallback_err = resource_dir
            .map(|r| r.join("backend/main.py"))
            .unwrap_or_else(|| project_root.join("backend/main.py"));
        Err(SidecarError::ScriptNotFound(fallback_err.to_string_lossy().to_string()))
    }

    /// Avvia il demone Python registrando il child process e la chiave effimera
    pub fn spawn(&self, app_handle: &AppHandle) -> Result<(), SidecarError> {
        let mut child_lock = self
            .child
            .lock()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        if child_lock.is_some() {
            return Err(SidecarError::AlreadyRunning);
        }

        // Risoluzione directory base di lavoro
        let resource_dir = match app_handle.path().resource_dir() {
            Ok(path) => path,
            Err(_) => PathBuf::from("."),
        };

        let current_dir = match std::env::current_dir() {
            Ok(dir) => dir,
            Err(_) => resource_dir.clone(),
        };

        // Trova root del progetto
        let project_root = if current_dir.join("backend").exists() {
            current_dir.clone()
        } else if let Some(parent) = current_dir.parent() {
            if parent.join("backend").exists() {
                parent.to_path_buf()
            } else {
                current_dir.clone()
            }
        } else {
            current_dir.clone()
        };

        let python_bin = self.resolve_python_path(&project_root, Some(&resource_dir))?;
        let script_path = self.resolve_script_path(&project_root, Some(&resource_dir))?;

        // Imposta la working directory del demone Python sulla cartella contenente main.py
        let backend_cwd = script_path.parent().unwrap_or(&project_root);

        // Generazione token di sicurezza effimero UUIDv4
        let session_secret = uuid::Uuid::new_v4().to_string();

        let mut cmd = Command::new(&python_bin);
        cmd.arg(&script_path);
        cmd.current_dir(backend_cwd);
        cmd.env("PYTHONPATH", backend_cwd);
        cmd.env("JLAUNCHER_IPC_SECRET", &session_secret);
        cmd.env("PYTHONUNBUFFERED", "1");

        println!(
            "[SidecarManager] Avvio demone Python: {:?} {:?} (CWD: {:?})",
            python_bin, script_path, backend_cwd
        );

        let child = cmd.spawn()?;
        let child_pid = child.id();
        println!(
            "[SidecarManager] Demone Python avviato con successo. PID: {}",
            child_pid
        );

        // Memorizza il token di sessione
        let mut secret_lock = self
            .ipc_secret
            .lock()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;
        *secret_lock = Some(session_secret);

        *child_lock = Some(child);
        self.shutdown_requested.store(false, Ordering::SeqCst);

        // Avvio thread di supervisione per garantire zero-zombie e auto-restart in caso di crash
        let supervisor_child = self.child.clone();
        let supervisor_shutdown = self.shutdown_requested.clone();
        let supervisor_py_bin = python_bin.clone();
        let supervisor_script = script_path.clone();
        let supervisor_cwd = backend_cwd.to_path_buf();
        let supervisor_secret = self.ipc_secret.clone();

        std::thread::Builder::new()
            .name("python-sidecar-supervisor".into())
            .spawn(move || {
                let mut consecutive_crashes: u32 = 0;
                let mut last_spawn = std::time::Instant::now();

                loop {
                    std::thread::sleep(Duration::from_millis(1500));
                    if supervisor_shutdown.load(Ordering::SeqCst) {
                        break;
                    }

                    let mut child_guard = match supervisor_child.lock() {
                        Ok(g) => g,
                        Err(_) => continue,
                    };

                    let exit_status = match child_guard.as_mut() {
                        Some(child_ref) => match child_ref.try_wait() {
                            Ok(Some(status)) => Some(status),
                            Ok(None) => None,
                            Err(err) => {
                                log::error!("[SidecarSupervisor] Errore try_wait: {}", err);
                                None
                            }
                        },
                        None => None,
                    };

                    let Some(status) = exit_status else {
                        continue;
                    };

                    if supervisor_shutdown.load(Ordering::SeqCst) {
                        break;
                    }

                    if last_spawn.elapsed() > Duration::from_secs(30) {
                        consecutive_crashes = 0;
                    }
                    consecutive_crashes = consecutive_crashes.saturating_add(1);

                    if consecutive_crashes >= 5 {
                        log::error!(
                            "[SidecarSupervisor] Circuit breaker attivo dopo {} crash consecutivi ({:?}). Arresto riavvii automatici.",
                            consecutive_crashes,
                            status
                        );
                        *child_guard = None;
                        break;
                    }

                    let backoff_ms = (1500u64 * (1u64 << (consecutive_crashes - 1).min(4))).min(30_000);
                    log::warn!(
                        "[SidecarSupervisor] Demone Python terminato inaspettatamente ({:?}, crash #{}). Riavvio tra {} ms...",
                        status,
                        consecutive_crashes,
                        backoff_ms
                    );
                    *child_guard = None;
                    drop(child_guard);

                    let mut slept = 0u64;
                    while slept < backoff_ms {
                        if supervisor_shutdown.load(Ordering::SeqCst) {
                            return;
                        }
                        let step = (backoff_ms - slept).min(250);
                        std::thread::sleep(Duration::from_millis(step));
                        slept += step;
                    }

                    if supervisor_shutdown.load(Ordering::SeqCst) {
                        break;
                    }

                    let mut child_guard = match supervisor_child.lock() {
                        Ok(g) => g,
                        Err(_) => continue,
                    };
                    if supervisor_shutdown.load(Ordering::SeqCst) || child_guard.is_some() {
                        continue;
                    }

                    let secret = supervisor_secret
                        .lock()
                        .ok()
                        .and_then(|s| s.clone())
                        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

                    let mut restart_cmd = Command::new(&supervisor_py_bin);
                    restart_cmd.arg(&supervisor_script);
                    restart_cmd.current_dir(&supervisor_cwd);
                    restart_cmd.env("PYTHONPATH", &supervisor_cwd);
                    restart_cmd.env("JLAUNCHER_IPC_SECRET", &secret);
                    restart_cmd.env("PYTHONUNBUFFERED", "1");

                    last_spawn = std::time::Instant::now();
                    match restart_cmd.spawn() {
                        Ok(new_child) => {
                            let new_pid = new_child.id();
                            log::info!(
                                "[SidecarSupervisor] Demone Python riavviato con successo. PID: {}",
                                new_pid
                            );
                            *child_guard = Some(new_child);
                        }
                        Err(err) => {
                            log::error!(
                                "[SidecarSupervisor] Riavvio del demone Python fallito: {}",
                                err
                            );
                            *child_guard = None;
                        }
                    }
                }
            })
            .map_err(|e| SidecarError::IoError(e))?;

        Ok(())
    }

    /// Esegue il Graceful Shutdown a due fasi (SIGTERM -> 3s timeout -> SIGKILL)
    pub fn graceful_shutdown(&self) -> Result<(), SidecarError> {
        self.shutdown_requested.store(true, Ordering::SeqCst);
        let mut child_lock = self
            .child
            .lock()
            .map_err(|e| SidecarError::LockError(e.to_string()))?;

        let child_process = match child_lock.as_mut() {
            Some(c) => c,
            None => {
                println!("[SidecarManager] Nessun processo child attivo da arrestare.");
                return Ok(());
            }
        };

        let pid = child_process.id() as libc::pid_t;
        println!(
            "[SidecarManager] [Fase 1] Invio SIGTERM al demone Python (PID: {})...",
            pid
        );

        // Verifica preliminare se il processo è già terminato
        match child_process.try_wait() {
            Ok(Some(status)) => {
                println!(
                    "[SidecarManager] Il processo PID {} è già terminato con stato: {:?}",
                    pid, status
                );
                *child_lock = None;
                return Ok(());
            }
            Ok(None) => {}
            Err(e) => {
                eprintln!(
                    "[SidecarManager] Errore durante try_wait preliminare: {}",
                    e
                );
            }
        }

        // Invia formalmente SIGTERM via libc
        let kill_res = unsafe { libc::kill(pid, libc::SIGTERM) };
        if kill_res != 0 {
            eprintln!(
                "[SidecarManager] libc::kill SIGTERM ha restituito codice di errore: {}",
                kill_res
            );
        }

        // Polling non bloccante per un massimo di 3.0 secondi (30 intervalli da 100ms)
        let mut exited = false;
        for _ in 0..30 {
            std::thread::sleep(Duration::from_millis(100));
            match child_process.try_wait() {
                Ok(Some(status)) => {
                    println!(
                        "[SidecarManager] Demone Python (PID: {}) terminato elegantemente con stato: {:?}",
                        pid, status
                    );
                    exited = true;
                    break;
                }
                Ok(None) => continue,
                Err(err) => {
                    eprintln!(
                        "[SidecarManager] Errore durante try_wait nel loop: {}",
                        err
                    );
                    break;
                }
            }
        }

        // Se non è uscito entro 3 secondi, esegue SIGKILL forzato
        if !exited {
            eprintln!(
                "[SidecarManager] [Fase 2] Timeout di 3.0s superato per PID {}. Invio forzato di SIGKILL...",
                pid
            );
            let kill9_res = unsafe { libc::kill(pid, libc::SIGKILL) };
            if kill9_res != 0 {
                eprintln!(
                    "[SidecarManager] libc::kill SIGKILL ha restituito codice: {}",
                    kill9_res
                );
            }
            let _ = child_process.kill();
            let _ = child_process.wait();
            println!("[SidecarManager] Processo PID {} terminato forzatamente via SIGKILL.", pid);
        }

        *child_lock = None;
        println!("[SidecarManager] Graceful Shutdown completato. Zero zombie garantito.");
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sidecar_state_initialization() {
        let state = SidecarState::new();
        let secret = state.get_ipc_secret();
        assert!(secret.is_ok());
        assert_eq!(secret.unwrap(), None);
    }

    #[test]
    fn test_sidecar_shutdown_when_not_running() {
        let state = SidecarState::new();
        let shutdown_res = state.graceful_shutdown();
        assert!(shutdown_res.is_ok());
    }

    #[test]
    fn test_path_resolution() {
        let state = SidecarState::new();
        let current_dir = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
        let root = if current_dir.join("backend").exists() {
            current_dir
        } else if let Some(parent) = current_dir.parent() {
            parent.to_path_buf()
        } else {
            current_dir
        };

        let py = state.resolve_python_path(&root, None);
        assert!(py.is_ok());
        let script = state.resolve_script_path(&root, None);
        assert!(script.is_ok());

        // Test con resource_dir fornita
        let py_res = state.resolve_python_path(&root, Some(&root));
        assert!(py_res.is_ok());
        let script_res = state.resolve_script_path(&root, Some(&root));
        assert!(script_res.is_ok());
    }

    #[test]
    fn test_bundle_resource_resolution() {
        let state = SidecarState::new();
        let temp_dir = std::env::temp_dir().join(format!("jlauncher_test_{}", uuid::Uuid::new_v4()));
        let bundle_res = temp_dir.join("Contents").join("Resources");
        let up_backend = bundle_res.join("_up_").join("backend");
        std::fs::create_dir_all(&up_backend).expect("create test dirs");

        let dummy_main = up_backend.join("main.py");
        std::fs::write(&dummy_main, b"# dummy main").expect("write dummy main");

        let resolved = state.resolve_script_path(&temp_dir, Some(&bundle_res));
        assert!(resolved.is_ok());
        assert_eq!(resolved.unwrap(), dummy_main);

        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}

