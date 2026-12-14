"""Handler JSON-RPC per namespace `iot.led.*`, `memory.*` (FTS5) e `unihub.*` (ITPS Bridge)."""

import datetime
import json
import logging
import os
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

from connectors.apple_calendar import apple_calendar
from connectors.esse3_client import esse3_client
from core.focus_manager import focus_manager
from core.memory_engine import memory_engine
from core.thread_pool import run_in_thread_pool
from modules.help_memoria.system_academic_hub import academic_hub
from modules.iot import audio_sync_service, led_service
from .common import HandlerFn, parse_params

logger = logging.getLogger("jlauncheros.handlers.iot")

_TEST_UNIHUB_STATE_PATH: Optional[Path] = None


def get_unihub_state_path() -> Path:
    """Ritorna il path di `unihub_state.json` (isolato su tmp durante pytest)."""
    global _TEST_UNIHUB_STATE_PATH
    if "PYTEST_CURRENT_TEST" in os.environ:
        if _TEST_UNIHUB_STATE_PATH is None:
            tmp_dir = Path(tempfile.mkdtemp(prefix="jlauncher_unihub_test_"))
            _TEST_UNIHUB_STATE_PATH = tmp_dir / "unihub_state.json"
        return _TEST_UNIHUB_STATE_PATH
    return Path.home() / "University_ITPS" / "unihub_state.json"


def _default_unihub_state() -> Dict[str, Any]:
    return {
        "schemaVersion": 1,
        "student": {
            "name": "Donato Umberto Muscillo",
            "matricola": "852562",
            "channel": "L-Z / M-Z",
        },
        "topicMastery": {},
        "plannedBlocks": [],
        "sessions": [],
        "studyTasks": [],
        "activeSession": None,
        "updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }


def _read_unihub_state_sync() -> Dict[str, Any]:
    path = get_unihub_state_path()
    if not path.exists():
        return _default_unihub_state()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        base = _default_unihub_state()
        if isinstance(data, dict):
            base.update(data)
        return base
    except Exception as exc:
        logger.error("Errore lettura unihub_state.json (%s): %s", path, exc, exc_info=True)
        return _default_unihub_state()


def _write_unihub_state_sync(state: Dict[str, Any]) -> Dict[str, Any]:
    path = get_unihub_state_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    merged = _read_unihub_state_sync()
    merged.update(state)
    merged["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    tmp_path = path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(merged, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp_path.replace(path)
    return merged


# ---------- Pydantic Input Schemas ----------

class LedPowerParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    power: bool


class LedColorParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    r: int = Field(ge=0, le=255)
    g: int = Field(ge=0, le=255)
    b: int = Field(ge=0, le=255)
    brightness: Optional[int] = Field(default=None, ge=1, le=100)
    raw: bool = False


class LedModeParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    mode: int = Field(ge=0, le=255)
    speed: int = Field(default=5, ge=0, le=100)


class StartAudioSyncParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    mode: Literal["white_flash", "bass_pulse", "neon_jump", "rgb_spectrum", "bass_strobe"] = "bass_pulse"
    sensitivity: float = Field(default=1.1, ge=0.4, le=2.5)
    base_color: Optional[List[int]] = None


class MemoryRememberParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    content: str = Field(min_length=1)
    category: str = "general"
    title: str = ""
    tags: str = ""


class MemoryRecallParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    query: str = ""
    limit: int = Field(default=8, ge=1, le=50)
    category: Optional[str] = None


class SaveUniHubStateParams(BaseModel):
    model_config = ConfigDict(extra="allow")
    topicMastery: Optional[Dict[str, str]] = None
    plannedBlocks: Optional[List[Dict[str, Any]]] = None
    sessions: Optional[List[Dict[str, Any]]] = None
    studyTasks: Optional[List[Dict[str, Any]]] = None
    activeSession: Optional[Dict[str, Any]] = None


class StartStudySessionParams(BaseModel):
    model_config = ConfigDict(extra="ignore")
    course: str = "Sessione Studio ITPS"
    topic: str = ""
    duration_minutes: int = Field(default=50, ge=5, le=240)
    mode: Literal["STUDY", "DEEP_WORK"] = "STUDY"


# ---------- IoT Handlers ----------

async def handle_led_get_status(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return {
        **led_service.get_status(),
        "audio_sync": audio_sync_service.get_status(),
    }


async def handle_led_set_power(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(LedPowerParams, raw_params)
    status = await led_service.set_power(p.power)
    router.schedule_event("event.iot.ledUpdated", status)
    return status


async def handle_led_set_color(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(LedColorParams, raw_params)
    if audio_sync_service.running and not p.raw:
        audio_sync_service.base_color = (p.r, p.g, p.b)
        if p.brightness is not None:
            led_service.strip._brightness = max(1, min(100, int(p.brightness)))
        led_service.strip._current_rgb = (p.r, p.g, p.b)
        status = led_service.get_status()
    else:
        status = await led_service.set_color(p.r, p.g, p.b, brightness=p.brightness, raw=p.raw)
    router.schedule_event("event.iot.ledUpdated", status)
    return {**status, "audio_sync": audio_sync_service.get_status()}


async def handle_led_reload_calibration(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    cal = led_service.reload_calibration()
    return {"calibration": cal, "status": led_service.get_status()}


async def handle_led_set_mode(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(LedModeParams, raw_params)
    status = await led_service.set_mode(p.mode, speed=p.speed)
    router.schedule_event("event.iot.ledUpdated", status)
    return status


async def handle_led_start_audio_sync(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(StartAudioSyncParams, raw_params)
    color_tuple = None
    if p.base_color and len(p.base_color) == 3:
        color_tuple = (int(p.base_color[0]), int(p.base_color[1]), int(p.base_color[2]))
    sync_status = await audio_sync_service.start(
        mode=p.mode,
        base_color=color_tuple,
        sensitivity=p.sensitivity,
    )
    led_status = led_service.get_status()
    router.schedule_event("event.iot.ledUpdated", led_status)
    return {**led_status, "audio_sync": sync_status}


async def handle_led_stop_audio_sync(router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    sync_status = await audio_sync_service.stop()
    led_status = led_service.get_status()
    router.schedule_event("event.iot.ledUpdated", led_status)
    return {**led_status, "audio_sync": sync_status}


# ---------- FTS5 Memory Handlers ----------

async def handle_memory_remember(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(MemoryRememberParams, raw_params)
    return await memory_engine.remember(
        content=p.content,
        category=p.category,
        title=p.title,
        tags=p.tags,
    )


async def handle_memory_recall(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(MemoryRecallParams, raw_params)
    return await memory_engine.recall(
        query=p.query,
        limit=p.limit,
        category=p.category,
    )


# ---------- UniHub ITPS Handlers ----------

async def handle_unihub_get_state(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    state = await run_in_thread_pool(_read_unihub_state_sync)
    career = await esse3_client.get_career_summary()
    return {
        "state_path": str(get_unihub_state_path()),
        "state": state,
        "career": career,
        "academic_overview": academic_hub.get_academic_overview(),
    }


async def handle_unihub_save_state(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    parse_params(SaveUniHubStateParams, raw_params)
    payload = {k: v for k, v in raw_params.items() if v is not None}
    saved = await run_in_thread_pool(_write_unihub_state_sync, payload)
    router.schedule_event("event.unihub.stateUpdated", {"state": saved})
    return {
        "state_path": str(get_unihub_state_path()),
        "state": saved,
    }


async def handle_unihub_start_study_session(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(StartStudySessionParams, raw_params)
    focus_res = focus_manager.set_mode(
        p.mode,
        duration_minutes=p.duration_minutes,
        silence_audio=True,
    )
    router.active_focus_mode = focus_manager.active_mode

    session_entry = {
        "course": p.course,
        "topic": p.topic,
        "mode": p.mode,
        "duration_minutes": p.duration_minutes,
        "started_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }
    saved = await run_in_thread_pool(
        _write_unihub_state_sync,
        {"activeSession": session_entry},
    )

    router.schedule_event("event.system.focusChanged", focus_manager.get_status())
    router.schedule_event("event.iot.ledUpdated", led_service.get_status())
    router.schedule_event("event.unihub.studySessionStarted", session_entry)

    return {
        "focus": focus_res,
        "led": led_service.get_status(),
        "session": session_entry,
        "state": saved,
    }


async def handle_unihub_list_calendar_events(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    cal_events = await apple_calendar.get_events_async()
    overview = academic_hub.get_academic_overview()
    return {
        "apple_calendar_events": cal_events,
        "itps_deadlines": overview.get("deadlines", []),
        "weekly_schedule": overview.get("weekly_schedule", []),
    }


# ---------- Ross Local Request Queue ----------

_ROSS_REQUEST_QUEUE: List[Dict[str, Any]] = []
_ROSS_ALLOWED_REQUEST_TYPES = frozenset({
    "ross.ask",
    "ross.briefing.request",
    "ross.reminder.create",
})
_ROSS_REQUEST_TTL_SECONDS = 900.0


def _prune_ross_requests(now_ts: float) -> None:
    for item in _ROSS_REQUEST_QUEUE:
        if item["status"] == "pending" and now_ts >= item["expires_at"]:
            item["status"] = "expired"
    if len(_ROSS_REQUEST_QUEUE) > 20:
        del _ROSS_REQUEST_QUEUE[:-20]


async def handle_ross_enqueue_request(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    import time
    import uuid

    req_type = str(raw_params.get("type") or "").strip()
    if req_type not in _ROSS_ALLOWED_REQUEST_TYPES:
        raise ValueError(f"Tipo richiesta Ross non valido: {req_type}")
    raw_text = raw_params.get("text")
    text = str(raw_text).strip()[:160] if isinstance(raw_text, str) and raw_text.strip() else None
    now_ts = time.time()
    _prune_ross_requests(now_ts)
    entry: Dict[str, Any] = {
        "id": uuid.uuid4().hex[:12],
        "type": req_type,
        "text": text,
        "created_at": round(now_ts, 3),
        "expires_at": round(now_ts + _ROSS_REQUEST_TTL_SECONDS, 3),
        "status": "pending",
    }
    _ROSS_REQUEST_QUEUE.append(entry)
    return {"request": entry}


async def handle_ross_get_pending_requests(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    import time

    now_ts = time.time()
    _prune_ross_requests(now_ts)
    pending = [dict(item) for item in _ROSS_REQUEST_QUEUE if item["status"] == "pending"]
    return {"requests": pending}


async def handle_pet_get_cached_state(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    from bridge import pet_cache

    agent_id = raw_params.get("agent_id")
    return await run_in_thread_pool(pet_cache.get_cached_state, str(agent_id) if agent_id else None)


async def handle_dev_notch_preview(params: Dict[str, Any], ctx: Dict[str, Any]) -> Dict[str, Any]:
    """Dev-only local IPC trigger to preview notch states for automated screenshots."""
    broadcaster = ctx.get("broadcaster")
    if callable(broadcaster):
        await broadcaster("event.dev.notchPreview", dict(params or {}))
    return {"ok": True}


IOT_HANDLERS: Dict[str, HandlerFn] = {
    "dev.notchPreview": handle_dev_notch_preview,
    "iot.led.getStatus": handle_led_get_status,
    "iot.led.setPower": handle_led_set_power,
    "iot.led.setColor": handle_led_set_color,
    "iot.led.setMode": handle_led_set_mode,
    "iot.led.startAudioSync": handle_led_start_audio_sync,
    "iot.led.stopAudioSync": handle_led_stop_audio_sync,
    "iot.led.reloadCalibration": handle_led_reload_calibration,
    "memory.remember": handle_memory_remember,
    "memory.recall": handle_memory_recall,
    "unihub.getState": handle_unihub_get_state,
    "unihub.saveState": handle_unihub_save_state,
    "unihub.startStudySession": handle_unihub_start_study_session,
    "unihub.listCalendarEvents": handle_unihub_list_calendar_events,
    "ross.enqueueRequest": handle_ross_enqueue_request,
    "ross.getPendingRequests": handle_ross_get_pending_requests,
    "pet.getCachedState": handle_pet_get_cached_state,
}
