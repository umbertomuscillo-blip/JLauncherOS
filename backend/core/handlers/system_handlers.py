"""Handler JSON-RPC del namespace `system.*` e Focus Mode."""

import time
from typing import Any, Dict, Literal, Optional, Union
from pydantic import BaseModel

from core.focus_manager import focus_manager
from modules.treemap_viewer.live_treemap import open_live_treemap
from .common import HandlerFn, parse_params


def _get_monitor() -> Any:
    """Lazy import per evitare circular import tra core e modules.system_telemetry."""
    from modules.system_telemetry.jarvis_node_monitor import jarvis_node_monitor

    return jarvis_node_monitor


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


class ControlAsusWorkerParams(BaseModel):
    """Parametri per system.controlAsusWorker."""

    action: Literal["pause", "resume", "unload_vram"]


class AskAsusPcParams(BaseModel):
    """Parametri per system.askAsusPc."""

    prompt: str


class LoginMiWifiParams(BaseModel):
    """Parametri per system.loginMiWifiRouter."""

    password: str


class AddAsusNightTaskParams(BaseModel):
    """Parametri per system.addAsusNightTask."""

    task: str
    priority: Literal["NORMAL", "HIGH"] = "HIGH"


class CallPhoneParams(BaseModel):
    """Parametri per system.triggerPhoneCall."""

    message: str
    reason: Optional[str] = "Chiamata Diretta JARVIS"
    phone_number: Optional[str] = ""


class DecideCalendarParams(BaseModel):
    """Parametri per system.decideCalendarProposal."""

    proposal_id: str
    decision: Literal["approve", "reject"]


class SaveShortcutParams(BaseModel):
    """Parametri per system.saveLearnedShortcut."""

    trigger: str
    description: Optional[str] = ""
    actions: list[Dict[str, Any]]


class DismissScreenshotParams(BaseModel):
    """Parametri per system.dismissHangingScreenshot."""

    path: str


class ExecuteShortcutParams(BaseModel):
    """Parametri per system.executeLearnedShortcut."""

    query: str


class TranscribeAudioParams(BaseModel):
    """Parametri per system.transcribeAudio."""

    file_path: Optional[str] = ""
    audio_base64: Optional[str] = ""
    filename: Optional[str] = "audio.webm"
    language: Optional[str] = "it"


class SetBrightnessParams(BaseModel):
    """Parametri per system.setBrightness."""

    brightness: int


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


async def handle_get_jarvis_telemetry(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Restituisce la telemetria combinata Mac M4, Rete/Modem e nodo ASUS."""
    return await _get_monitor().get_full_telemetry()


async def handle_control_asus_worker(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Controlla worker R&D e VRAM sul nodo ASUS."""
    p = parse_params(ControlAsusWorkerParams, raw_params)
    return await _get_monitor().control_asus_worker(p.action)


async def handle_ask_asus_pc(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Invia una domanda diretta al nodo ASUS da JLauncherOS."""
    p = parse_params(AskAsusPcParams, raw_params)
    return await _get_monitor().ask_asus_pc(p.prompt)


async def handle_open_modem_panel(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Apre il pannello web del router/modem locale."""
    return await _get_monitor().open_modem_panel()


async def handle_login_miwifi(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Esegue il login LuCI sul router Xiaomi R4AC."""
    p = parse_params(LoginMiWifiParams, raw_params)
    return await _get_monitor().login_miwifi_router(p.password)


async def handle_sync_context_to_asus(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Sincronizza UniHub ITPS e memorie SQLite FTS5 verso il server ASUS."""
    return await _get_monitor().sync_context_to_asus()


async def handle_get_asus_reports(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Restituisce Morning Report, Night Backlog e coda R&D dal server ASUS."""
    return await _get_monitor().get_asus_reports()


async def handle_add_asus_night_task(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Aggiunge un task al Night Backlog dell'ASUS."""
    p = parse_params(AddAsusNightTaskParams, raw_params)
    return await _get_monitor().add_asus_night_task(p.task, p.priority)


async def handle_open_presentation(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Apre la presentazione interattiva completa di JLauncherOS nel browser predefinito."""
    import os
    import subprocess
    from config.settings import settings

    pres_path = settings.PROJECT_ROOT / "docs" / "JLAUNCHEROS_PRESENTAZIONE.html"
    if not pres_path.exists():
        return {"status": "error", "error": f"File non trovato: {pres_path}"}
    if "PYTEST_CURRENT_TEST" not in os.environ:
        subprocess.Popen(["open", str(pres_path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"status": "opened", "path": str(pres_path)}


async def handle_get_secretary_hub(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return await _get_monitor().get_secretary_hub()


async def handle_trigger_phone_call(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(CallPhoneParams, raw_params)
    return await _get_monitor().trigger_phone_call(
        message=p.message,
        reason=p.reason or "Chiamata Diretta JARVIS",
        phone_number=p.phone_number or "",
    )


async def handle_decide_calendar_proposal(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(DecideCalendarParams, raw_params)
    return await _get_monitor().decide_calendar_proposal(p.proposal_id, p.decision)


async def handle_save_learned_shortcut(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SaveShortcutParams, raw_params)
    return await _get_monitor().save_learned_shortcut(p.trigger, p.description or "", p.actions)


async def handle_update_vip_config(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return await _get_monitor().update_vip_config(raw_params or {})


async def handle_get_hanging_screenshots(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return _get_monitor().get_hanging_screenshots(limit=3)


async def handle_dismiss_hanging_screenshot(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(DismissScreenshotParams, raw_params)
    return _get_monitor().dismiss_hanging_screenshot(p.path)


async def handle_execute_learned_shortcut(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(ExecuteShortcutParams, raw_params)
    return await _get_monitor().execute_learned_shortcut(p.query)


async def handle_transcribe_audio(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(TranscribeAudioParams, raw_params)
    return await _get_monitor().transcribe_audio(
        file_path=p.file_path or "",
        audio_base64=p.audio_base64 or "",
        filename=p.filename or "audio.webm",
        language=p.language or "it",
    )


async def handle_set_brightness(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SetBrightnessParams, raw_params)
    clamped = max(10, min(100, int(p.brightness)))
    return await _get_monitor().set_display_brightness(clamped)


async def handle_get_ai_quota_telemetry(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return await _get_monitor().get_ai_quota_telemetry()


SYSTEM_HANDLERS: Dict[str, HandlerFn] = {
    "system.setFocusMode": handle_set_focus_mode,
    "system.getFocusStatus": handle_get_focus_status,
    "system.ping": handle_ping,
    "system.openLiveTreemap": handle_open_live_treemap,
    "system.getJarvisNodeTelemetry": handle_get_jarvis_telemetry,
    "system.controlAsusWorker": handle_control_asus_worker,
    "system.askAsusPc": handle_ask_asus_pc,
    "system.openModemPanel": handle_open_modem_panel,
    "system.loginMiWifiRouter": handle_login_miwifi,
    "system.syncContextToAsus": handle_sync_context_to_asus,
    "system.getAsusReports": handle_get_asus_reports,
    "system.addAsusNightTask": handle_add_asus_night_task,
    "system.openPresentation": handle_open_presentation,
    "system.getSecretaryHub": handle_get_secretary_hub,
    "system.triggerPhoneCall": handle_trigger_phone_call,
    "system.decideCalendarProposal": handle_decide_calendar_proposal,
    "system.saveLearnedShortcut": handle_save_learned_shortcut,
    "system.updateVipConfig": handle_update_vip_config,
    "system.getHangingScreenshots": handle_get_hanging_screenshots,
    "system.dismissHangingScreenshot": handle_dismiss_hanging_screenshot,
    "system.executeLearnedShortcut": handle_execute_learned_shortcut,
    "system.transcribeAudio": handle_transcribe_audio,
    "system.setBrightness": handle_set_brightness,
    "system.getAiQuotaTelemetry": handle_get_ai_quota_telemetry,
}
