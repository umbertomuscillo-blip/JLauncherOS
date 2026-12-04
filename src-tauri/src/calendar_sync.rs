//! Lettura impegni accademici da ~/University_ITPS/unihub_state.json e sincronizzazione
//! con l'app nativa Calendario di macOS (Calendar.app) tramite AppleScript.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UniCalendarEvent {
    pub id: String,
    pub title: String,
    pub course: String,
    pub day_label: String,
    pub time_slot: String,
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub start_hour: u32,
    pub start_min: u32,
    pub end_hour: u32,
    pub end_min: u32,
}

#[derive(Debug, Deserialize)]
struct UniHubStateRaw {
    #[serde(rename = "plannedBlocks", default)]
    planned_blocks: Vec<PlannedBlockRaw>,
    #[serde(default)]
    deadlines: Vec<DeadlineRaw>,
}

#[derive(Debug, Deserialize)]
struct PlannedBlockRaw {
    id: String,
    day: String,
    #[serde(rename = "timeSlot")]
    time_slot: String,
    course: String,
    title: String,
}

#[derive(Debug, Deserialize)]
struct DeadlineRaw {
    id: Option<String>,
    title: String,
    course: String,
    date: String,
    #[serde(rename = "timeSlot")]
    time_slot: Option<String>,
}

fn unihub_state_path() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|h| PathBuf::from(h).join("University_ITPS").join("unihub_state.json"))
}

fn parse_time_slot(slot: &str) -> (u32, u32, u32, u32) {
    let parts: Vec<&str> = slot.split('-').map(|s| s.trim()).collect();
    let parse_hm = |s: &str, def_h: u32, def_m: u32| -> (u32, u32) {
        let mut it = s.split(':');
        let h = it.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(def_h);
        let m = it.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(def_m);
        (h.min(23), m.min(59))
    };
    let (sh, sm) = parts.first().map_or((9, 0), |s| parse_hm(s, 9, 0));
    let (eh, em) = match parts.get(1) {
        Some(s) if !s.is_empty() => parse_hm(s, (sh + 2).min(23), sm),
        _ => {
            if sh >= 22 {
                (23, 59)
            } else {
                (sh + 2, sm)
            }
        }
    };
    if (eh, em) < (sh, sm) {
        (sh, sm, 23, 59)
    } else {
        (sh, sm, eh, em)
    }
}

fn weekday_italian_to_num(day: &str) -> Option<u32> {
    let lower = day.trim().to_lowercase();
    if lower.starts_with("lun") {
        Some(1)
    } else if lower.starts_with("mar") {
        Some(2)
    } else if lower.starts_with("mer") {
        Some(3)
    } else if lower.starts_with("gio") {
        Some(4)
    } else if lower.starts_with("ven") {
        Some(5)
    } else if lower.starts_with("sab") {
        Some(6)
    } else if lower.starts_with("dom") {
        Some(0)
    } else {
        None
    }
}

/// Calcola la prossima data (anno, mese 1-12, giorno 1-31) per un giorno della settimana (0=Dom..6=Sab)
/// interamente in-process tramite `libc::localtime_r` (zero spawn di `/bin/date`).
fn next_date_for_weekday(target_wday: u32) -> (i32, u32, u32) {
    // SAFETY: `libc::time` e `libc::localtime_r` operano su buffer locali sullo stack.
    unsafe {
        let now = libc::time(std::ptr::null_mut());
        let mut tm_now: libc::tm = std::mem::zeroed();
        if libc::localtime_r(&now, &mut tm_now).is_null() {
            return (2026, 11, 20);
        }
        let cur_wday = u32::try_from(tm_now.tm_wday).unwrap_or(1);
        let delta_days = i64::from((target_wday + 7 - cur_wday) % 7);
        let target_ts = now + delta_days * 86_400;
        let mut tm_target: libc::tm = std::mem::zeroed();
        if libc::localtime_r(&target_ts, &mut tm_target).is_null() {
            return (2026, 11, 20);
        }
        let year = tm_target.tm_year + 1900;
        let month = u32::try_from(tm_target.tm_mon + 1).unwrap_or(1);
        let day = u32::try_from(tm_target.tm_mday).unwrap_or(1);
        (year, month, day)
    }
}

fn parse_iso_date(date_str: &str) -> Option<(i32, u32, u32)> {
    let parts: Vec<&str> = date_str.trim().split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let y = parts[0].parse::<i32>().ok()?;
    let m = parts[1].parse::<u32>().ok()?;
    let d = parts[2].parse::<u32>().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some((y, m, d))
}

fn collect_unihub_events() -> Vec<UniCalendarEvent> {
    let mut events = Vec::new();
    let mut has_json_deadlines = false;

    if let Some(path) = unihub_state_path() {
        if let Ok(raw) = std::fs::read_to_string(&path) {
            if let Ok(state) = serde_json::from_str::<UniHubStateRaw>(&raw) {
                for block in state.planned_blocks {
                    let (sh, sm, eh, em) = parse_time_slot(&block.time_slot);
                    let wday = weekday_italian_to_num(&block.day).unwrap_or(1);
                    let (year, month, day) = next_date_for_weekday(wday);
                    events.push(UniCalendarEvent {
                        id: block.id,
                        title: block.title,
                        course: block.course,
                        day_label: block.day,
                        time_slot: block.time_slot,
                        year,
                        month,
                        day,
                        start_hour: sh,
                        start_min: sm,
                        end_hour: eh,
                        end_min: em,
                    });
                }

                for (idx, dl) in state.deadlines.into_iter().enumerate() {
                    if let Some((year, month, day)) = parse_iso_date(&dl.date) {
                        has_json_deadlines = true;
                        let slot = dl.time_slot.unwrap_or_else(|| "09:00 - 11:00".to_string());
                        let (sh, sm, eh, em) = parse_time_slot(&slot);
                        events.push(UniCalendarEvent {
                            id: dl.id.unwrap_or_else(|| format!("unihub-dl-{idx}")),
                            title: dl.title,
                            course: dl.course,
                            day_label: format!("{day:02}/{month:02}"),
                            time_slot: slot,
                            year,
                            month,
                            day,
                            start_hour: sh,
                            start_min: sm,
                            end_hour: eh,
                            end_min: em,
                        });
                    }
                }
            }
        }
    }

    if !has_json_deadlines {
        // Fallback scadenze consolidate ITPS se non ancora esplicitate in unihub_state.json
        events.push(UniCalendarEvent {
            id: "itps-reti-g34-tcp".into(),
            title: "Scadenza TCP RetiCalc-2627 Gruppo G34".into(),
            course: "Reti di Calcolatori".into(),
            day_label: "02 Dic".into(),
            time_slot: "09:00 - 11:00".into(),
            year: 2026,
            month: 12,
            day: 2,
            start_hour: 9,
            start_min: 0,
            end_hour: 11,
            end_min: 0,
        });
        events.push(UniCalendarEvent {
            id: "itps-prog2-esonero2".into(),
            title: "2° Esonero Programmazione II (Java)".into(),
            course: "Programmazione II".into(),
            day_label: "15 Gen".into(),
            time_slot: "09:00 - 12:00".into(),
            year: 2027,
            month: 1,
            day: 15,
            start_hour: 9,
            start_min: 0,
            end_hour: 12,
            end_min: 0,
        });
    }

    events.sort_by_key(|e| (e.year, e.month, e.day, e.start_hour, e.start_min));
    events
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UniStudyTask {
    pub id: String,
    pub course: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
    #[serde(default)]
    pub done: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
}

#[tauri::command]
pub fn get_unihub_study_tasks() -> Result<Vec<UniStudyTask>, String> {
    let Some(path) = unihub_state_path() else {
        return Ok(Vec::new());
    };
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return Ok(Vec::new());
    };
    let val: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let Some(arr) = val.get("studyTasks") else {
        return Ok(Vec::new());
    };
    serde_json::from_value::<Vec<UniStudyTask>>(arr.clone()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_unihub_study_tasks(tasks: Vec<UniStudyTask>) -> Result<Vec<UniStudyTask>, String> {
    let path = unihub_state_path().ok_or_else(|| "HOME non impostato".to_string())?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let mut root = match std::fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<serde_json::Value>(&raw).unwrap_or_else(|_| serde_json::json!({})),
        Err(_) => serde_json::json!({}),
    };
    let tasks_val = serde_json::to_value(&tasks).map_err(|e| e.to_string())?;
    if let Some(obj) = root.as_object_mut() {
        obj.insert("studyTasks".to_string(), tasks_val);
    }
    let serialized = serde_json::to_string_pretty(&root).map_err(|e| e.to_string())?;
    let tmp_path = path.with_extension("json.tmp");
    std::fs::write(&tmp_path, serialized).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp_path, &path).map_err(|e| e.to_string())?;
    Ok(tasks)
}

#[tauri::command]
pub fn get_unihub_upcoming_events() -> Result<Vec<UniCalendarEvent>, String> {
    Ok(collect_unihub_events())
}

fn escape_applescript(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

#[tauri::command]
pub async fn sync_unihub_to_apple_calendar() -> Result<u32, String> {
    let events = collect_unihub_events();
    tauri::async_runtime::spawn_blocking(move || {
        let mut script = String::from(
            r#"tell application "Calendar"
  if not (exists calendar "UniBa ITPS") then
    make new calendar with properties {name:"UniBa ITPS"}
  end if
  set targetCal to calendar "UniBa ITPS"
  set addedCount to 0
"#,
        );

        for ev in events {
            let summary = escape_applescript(&format!("[{}] {}", ev.course, ev.title));
            let desc = escape_applescript(&format!("Sincronizzato da JLauncherOS · UniHub ITPS ({})", ev.time_slot));
            script.push_str(&format!(
                r#"
  set evStart to current date
  set year of evStart to {year}
  set month of evStart to {month}
  set day of evStart to {day}
  set hours of evStart to {sh}
  set minutes of evStart to {sm}
  set seconds of evStart to 0
  set evEnd to current date
  set year of evEnd to {year}
  set month of evEnd to {month}
  set day of evEnd to {day}
  set hours of evEnd to {eh}
  set minutes of evEnd to {em}
  set seconds of evEnd to 0
  set dayStart to evStart - (hours of evStart) * hours - (minutes of evStart) * minutes
  set dayEnd to dayStart + 1 * days
  set existingEvs to (every event of targetCal whose summary is "{summary}" and start date ≥ dayStart and start date < dayEnd)
  if (count of existingEvs) is 0 then
    make new event at end of events of targetCal with properties {{summary:"{summary}", start date:evStart, end date:evEnd, description:"{desc}"}}
    set addedCount to addedCount + 1
  end if
"#,
                year = ev.year,
                month = ev.month,
                day = ev.day,
                sh = ev.start_hour,
                sm = ev.start_min,
                eh = ev.end_hour,
                em = ev.end_min,
                summary = summary,
                desc = desc,
            ));
        }

        script.push_str("  return addedCount\nend tell\n");

        let out = Command::new("/usr/bin/osascript")
            .arg("-e")
            .arg(&script)
            .output()
            .map_err(|e| format!("Impossibile eseguire osascript: {e}"))?;

        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            log::error!("[calendar_sync] osascript fallito: {err}");
            return Err(format!("Errore sincronizzazione Calendario Apple: {err}"));
        }

        let count_str = String::from_utf8_lossy(&out.stdout);
        Ok(count_str.trim().parse::<u32>().unwrap_or(0))
    })
    .await
    .map_err(|e| format!("Task sync calendario fallito: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_time_slot_clamps_late_evening_without_overflow() {
        assert_eq!(parse_time_slot("14:00 - 16:00"), (14, 0, 16, 0));
        assert_eq!(parse_time_slot("22:00"), (22, 0, 23, 59));
        assert_eq!(parse_time_slot("23:30 - 25:99"), (23, 30, 23, 59));
        assert_eq!(parse_time_slot("18:00 - 17:00"), (18, 0, 23, 59));
    }

    #[test]
    fn parse_iso_date_validates_bounds() {
        assert_eq!(parse_iso_date("2026-12-02"), Some((2026, 12, 2)));
        assert_eq!(parse_iso_date("2026-13-02"), None);
        assert_eq!(parse_iso_date("invalid"), None);
    }

    #[test]
    fn next_date_for_weekday_returns_valid_calendar_tuple() {
        let (y, m, d) = next_date_for_weekday(1);
        assert!(y >= 2024);
        assert!((1..=12).contains(&m));
        assert!((1..=31).contains(&d));
    }
}
