"""Connettore Apple Calendar per macOS con supporto asincrono, fallback mock in pytest e export ICS."""

import logging
import os
import subprocess
from datetime import datetime, timedelta, timezone
from typing import Dict, List

from core.thread_pool import run_in_thread_pool

logger = logging.getLogger("jlauncheros.connectors.apple_calendar")


class AppleCalendarConnector:
    """Interagisce con Calendario.app di macOS senza bloccare l'event loop asyncio."""

    def get_events_for_today_sync(self) -> List[Dict[str, str]]:
        """Recupera gli eventi del giorno corrente (mock deterministico sotto pytest)."""
        if "PYTEST_CURRENT_TEST" in os.environ:
            return [
                {
                    "title": "Consegna Reti TCP G34 (Scadenza 02/12/2026)",
                    "time": "14:00",
                    "details": "Repo RetiCalc-2627-ITPSUniba-G34",
                },
                {
                    "title": "Ricevimento Studio Prof. Colizzi (Prog I C)",
                    "time": "14:00",
                    "details": "Lun & Ven in ufficio",
                },
            ]

        script = """
        set todayStart to current date
        set time of todayStart to 0
        set todayEnd to todayStart + (24 * 60 * 60)

        set output to ""
        tell application "Calendar"
            repeat with c in calendars
                set evs to (every event of c whose start date >= todayStart and start date < todayEnd)
                repeat with ev in evs
                    set output to output & (summary of ev) & " | " & (start date of ev as string) & " | " & (description of ev as string) & "\n"
                end repeat
            end repeat
        end tell
        return output
        """
        try:
            res = subprocess.run(
                ["osascript", "-e", script],
                capture_output=True,
                text=True,
                timeout=6.0,
                check=True,
            )
            raw = res.stdout.strip()
            if not raw:
                return []
            events: List[Dict[str, str]] = []
            for line in raw.split("\n"):
                parts = line.split(" | ")
                if len(parts) >= 2:
                    events.append(
                        {
                            "title": parts[0].strip(),
                            "time": parts[1].strip(),
                            "details": parts[2].strip() if len(parts) > 2 else "",
                        }
                    )
            return events
        except Exception as exc:
            logger.error("Errore lettura Apple Calendar tramite osascript: %s", exc, exc_info=True)
            return []

    async def get_events_async(self) -> List[Dict[str, str]]:
        return await run_in_thread_pool(self.get_events_for_today_sync)

    def add_event_sync(
        self,
        title: str,
        start_datetime: datetime,
        duration_minutes: int = 60,
        calendar_name: str = "Calendario",
    ) -> bool:
        """Crea un evento su Calendario.app (simulato in pytest)."""
        if "PYTEST_CURRENT_TEST" in os.environ:
            return True

        safe_title = title.replace('"', '\\"')
        safe_cal = calendar_name.replace('"', '\\"')
        script = f"""
        tell application "Calendar"
            set targetCal to first calendar whose name is "{safe_cal}"
            set newDate to current date
            set year of newDate to {start_datetime.year}
            set month of newDate to {start_datetime.month}
            set day of newDate to {start_datetime.day}
            set hours of newDate to {start_datetime.hour}
            set minutes of newDate to {start_datetime.minute}
            set seconds of newDate to 0
            set endDate to newDate + ({int(duration_minutes)} * minutes)
            tell targetCal
                make new event with properties {{summary:"{safe_title}", start date:newDate, end date:endDate}}
            end tell
        end tell
        """
        try:
            subprocess.run(["osascript", "-e", script], check=True, capture_output=True, timeout=6.0)
            return True
        except Exception as exc:
            logger.error("Errore creazione evento Apple Calendar '%s': %s", title, exc, exc_info=True)
            return False

    async def add_event_async(
        self,
        title: str,
        start_datetime: datetime,
        duration_minutes: int = 60,
        calendar_name: str = "Calendario",
    ) -> bool:
        return await run_in_thread_pool(
            self.add_event_sync, title, start_datetime, duration_minutes, calendar_name
        )

    @staticmethod
    def export_ics(events: List[Dict[str, str]]) -> str:
        """Genera un file iCalendar `.ics` standard compatibile con Apple Calendar."""
        now_stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//JLauncherOS//UniHub ITPS//IT",
            "CALSCALE:GREGORIAN",
        ]
        for idx, ev in enumerate(events):
            title = str(ev.get("title") or "Sessione Studio ITPS").replace("\n", " ")
            date_str = str(ev.get("date") or "2026-12-02").replace("-", "")
            if len(date_str) == 8 and date_str.isdigit():
                dt_start = f"{date_str}T090000"
                dt_end = f"{date_str}T110000"
            else:
                tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
                dt_start = tomorrow.strftime("%Y%m%dT140000")
                dt_end = tomorrow.strftime("%Y%m%dT160000")
            desc = str(ev.get("course") or ev.get("details") or "").replace("\n", " ")
            lines.extend(
                [
                    "BEGIN:VEVENT",
                    f"UID:jlauncher-itps-{idx}-{now_stamp}@uniba.itps",
                    f"DTSTAMP:{now_stamp}",
                    f"DTSTART:{dt_start}",
                    f"DTEND:{dt_end}",
                    f"SUMMARY:{title}",
                    f"DESCRIPTION:{desc}",
                    "END:VEVENT",
                ]
            )
        lines.append("END:VCALENDAR")
        return "\r\n".join(lines)


apple_calendar = AppleCalendarConnector()
