"""Coordinatore leggero Barge-In / Wake-Word M4 per `voice_engine` (fallback sicuro se openwakeword assente)."""

import logging
from enum import Enum
from typing import Any, Callable, Dict, Optional

from core.focus_manager import focus_manager

logger = logging.getLogger("jlauncheros.core.audio_listener")


class AudioState(str, Enum):
    IDLE = "idle"
    LISTENING_PASSIVE = "listening_passive"
    LISTENING_ACTIVE = "listening_active"
    SPEAKING = "speaking"


class AudioListener:
    """Gestisce lo stato d'ascolto e Barge-In rispettando il FocusManager."""

    def __init__(
        self,
        wake_model_name: str = "hey_jarvis",
        on_command_callback: Optional[Callable[[str], Any]] = None,
        interrupt_callback: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.wake_model_name = wake_model_name
        self.on_command = on_command_callback
        self.interrupt_callback = interrupt_callback
        self.state: AudioState = AudioState.IDLE
        self.oww_available: bool = self._probe_openwakeword()
        self.running: bool = False

    def _probe_openwakeword(self) -> bool:
        try:
            import openwakeword  # noqa: F401
            return True
        except ImportError:
            return False

    def trigger_barge_in(self) -> bool:
        """Interrompe immediatamente l'audio TTS corrente se attivo."""
        if self.interrupt_callback is not None:
            try:
                self.interrupt_callback()
            except Exception as exc:
                logger.error("Errore esecuzione interrupt_callback: %s", exc, exc_info=True)
        self.state = AudioState.LISTENING_ACTIVE if self.running else AudioState.IDLE
        return True

    def can_interrupt_user(self) -> bool:
        """Inibisce avvisi vocali non urgenti durante STUDY o DEEP_WORK."""
        return not focus_manager.is_silenced()

    def stop(self) -> None:
        self.running = False
        self.state = AudioState.IDLE

    def get_status(self) -> Dict[str, Any]:
        return {
            "state": self.state.value,
            "running": self.running,
            "wake_model": self.wake_model_name,
            "openwakeword_available": self.oww_available,
            "focus_silenced": focus_manager.is_silenced(),
        }


audio_listener = AudioListener()
