"""Handler JSON-RPC del namespace `system.*` e Focus Mode."""

import time
from typing import Any, Dict, Literal, Optional, Union
from pydantic import BaseModel

from core.focus_manager import focus_manager
from modules.treemap_viewer.live_treemap import open_live_treemap
from .common import HandlerFn, parse_params


class SetFocusModeParams(BaseModel):
    """Parametri per il metodo system.setFocusMode."""

    mode: Literal["NORMAL", "DEEP_WORK", "STUDY"]
    duration_minutes: Optional[int] = 50
    silence_audio: Optional[bool] = True


class PingParams(BaseModel):
    """Parametri opzionali per il metodo system.ping."""

    timestamp: Optional[Union[int, float]] = None


class OpenLiveTreemapParams(BaseModel):
    """Parametri per system.openLiveTreemap."""

    open_browser: bool = True


async def handle_set_focus_mode(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Aggiorna FocusManager e notifica in modo asincrono tutti i client connessi."""
    p = parse_params(SetFocusModeParams, raw_params)
    res = focus_manager.set_mode(
        p.mode,
        duration_minutes=p.duration_minutes or 50,
        silence_audio=p.silence_audio if p.silence_audio is not None else True,
    )
    router.active_focus_mode = focus_manager.active_mode
    router.schedule_event("event.system.focusChanged", focus_manager.get_status())
    return res


async def handle_get_focus_status(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Restituisce lo stato corrente del FocusManager."""
    return focus_manager.get_status()


async def handle_ping(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Risponde al ping di telemetria RTT."""
    p = parse_params(PingParams, raw_params)
    return {
        "pong": True,
        "echo_timestamp": p.timestamp,
        "server_time": int(time.time() * 1000),
    }


async def handle_open_live_treemap(_router: Any, raw_params: Dict[str, Any]) -> Any:
    """Genera/apre il viewer interattivo della mappa architetturale."""
    p = parse_params(OpenLiveTreemapParams, raw_params)
    return open_live_treemap(open_browser=p.open_browser)


SYSTEM_HANDLERS: Dict[str, HandlerFn] = {
    "system.setFocusMode": handle_set_focus_mode,
    "system.getFocusStatus": handle_get_focus_status,
    "system.ping": handle_ping,
    "system.openLiveTreemap": handle_open_live_treemap,
}
