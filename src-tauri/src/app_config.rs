#![deny(clippy::unwrap_used)]

//! Servizio centralizzato per le preferenze dell'utente su disco:
//! `~/Library/Application Support/JLauncherOS/preferences.json`
//! Sincronizza automaticamente tutte le finestre tramite `preferences://updated`.

use serde_json::{Map, Value};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

pub const PREFERENCES_UPDATED_EVENT: &str = "preferences://updated";

static PREFS_LOCK: Mutex<()> = Mutex::new(());

fn preferences_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "Impossibile risolvere la directory Application Support".to_string())?;
    Ok(base.join("JLauncherOS").join("preferences.json"))
}

fn read_prefs_map() -> Map<String, Value> {
    let Ok(path) = preferences_path() else {
        return Map::new();
    };
    if !path.is_file() {
        return Map::new();
    }
    match std::fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<Map<String, Value>>(&raw).unwrap_or_default(),
        Err(e) => {
            log::error!("[app_config] Errore lettura preferences.json: {e}");
            Map::new()
        }
    }
}

fn write_prefs_map(map: &Map<String, Value>) -> Result<(), String> {
    let path = preferences_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Impossibile creare directory config: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    let serialized = serde_json::to_string_pretty(map)
        .map_err(|e| format!("Serializzazione preferences.json fallita: {e}"))?;
    std::fs::write(&tmp, serialized)
        .map_err(|e| format!("Scrittura tmp preferences.json fallita: {e}"))?;
    std::fs::rename(&tmp, &path)
        .map_err(|e| format!("Rename atomico preferences.json fallito: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn get_preferences() -> Result<Value, String> {
    let _guard = PREFS_LOCK.lock().unwrap_or_else(|p| p.into_inner());
    Ok(Value::Object(read_prefs_map()))
}

#[tauri::command]
pub fn patch_preferences(app: AppHandle, patch: Value) -> Result<Value, String> {
    let patch_obj = patch
        .as_object()
        .ok_or_else(|| "La patch preferenze deve essere un oggetto JSON".to_string())?;

    let merged = {
        let _guard = PREFS_LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let mut current = read_prefs_map();
        for (k, v) in patch_obj {
            if v.is_null() {
                current.remove(k);
            } else {
                current.insert(k.clone(), v.clone());
            }
        }
        write_prefs_map(&current)?;
        Value::Object(current)
    };

    if let Err(e) = app.emit(PREFERENCES_UPDATED_EVENT, &merged) {
        log::error!("[app_config] Emit preferences://updated fallito: {e}");
    }
    Ok(merged)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preferences_path_ends_with_expected_filename() {
        let p = preferences_path().expect("config_dir disponibile");
        assert!(p.ends_with("JLauncherOS/preferences.json"));
    }
}
