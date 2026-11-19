"""Focus Manager per il controllo degli stati cognitivi in JLauncherOS.

Gestisce la transizione atomica tra NORMAL, DEEP_WORK e STUDY.
Nelle modalità DEEP_WORK e STUDY, sopprime notifiche sonore e pop-up invasivi.
"""

import datetime
import logging
from typing import Callable, List, Literal, Optional

logger = logging.getLogger("jlauncheros.focus_manager")

FocusModeType = Literal["NORMAL", "DEEP_WORK", "STUDY"]


def _default_led_focus_sync(_previous: FocusModeType, active: FocusModeType) -> None:
    """Sincronizza la striscia LED Bojia BLE quando cambia il Focus Mode."""
    from modules.iot.led_controller import led_service

    led_service.apply_focus_mode_sync(active)


class FocusManager:
    """Gestore centralizzato dello stato di concentrazione e focus."""

    def __init__(self) -> None:
        self.active_mode: FocusModeType = "NORMAL"
        self.expires_at: Optional[datetime.datetime] = None
        self._listeners: List[Callable[[FocusModeType, FocusModeType], None]] = [_default_led_focus_sync]

    def set_mode(
        self,
        mode: FocusModeType,
        duration_minutes: int = 50,
        silence_audio: bool = True,
    ) -> dict:
        """Imposta la modalità di focus corrente registrando l'orario di scadenza."""
        previous = self.active_mode
        self.active_mode = mode

        if mode != "NORMAL":
            self.expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(
                minutes=duration_minutes
            )
        else:
            self.expires_at = None

        logger.info(
            "Transizione Focus Mode: %s -> %s (Durata: %d min, Silenzioso: %s)",
            previous,
            self.active_mode,
            duration_minutes,
            silence_audio,
        )

        for listener in self._listeners:
            try:
                listener(previous, self.active_mode)
            except Exception as exc:
                logger.error("Errore nel listener di FocusManager: %s", exc, exc_info=True)

        return {
            "previous_mode": previous,
            "active_mode": self.active_mode,
            "expires_at": self.expires_at.isoformat() if self.expires_at else "",
        }

    def is_silenced(self) -> bool:
        """Ritorna True se la modalità corrente richiede silenzio assoluto."""
        return self.active_mode in ("DEEP_WORK", "STUDY")

    def get_status(self) -> dict:
        """Ritorna lo snapshot completo dello stato Focus corrente."""
        return {
            "active_mode": self.active_mode,
            "is_silenced": self.is_silenced(),
            "expires_at": self.expires_at.isoformat() if self.expires_at else "",
        }

    def register_listener(self, callback: Callable[[FocusModeType, FocusModeType], None]) -> None:
        """Registra un callback invocato ad ogni cambio di stato."""
        self._listeners.append(callback)


# Istanza singleton globale
focus_manager = FocusManager()
