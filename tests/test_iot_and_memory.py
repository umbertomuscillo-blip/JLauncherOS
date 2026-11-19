"""Suite test per Fase 3: Bojia BLE 0x69 0x96, FFT 30-140Hz, SQLite WAL+FTS5, Connectors, Focus->LED, AmbientNotchAgent & Shutdown."""

import asyncio
import json
import math
import time
from pathlib import Path

import numpy as np
import pytest

from connectors.apple_calendar import apple_calendar
from connectors.esse3_client import esse3_client
from core.agent_org import AgentRole, agent_orchestrator
from core.audio_listener import audio_listener
from core.focus_manager import focus_manager
from core.memory_engine import MemoryEngine, memory_engine
from core.router import IPCRouter
from core.server import IPCWebSocketServer
from main import ordered_teardown
from modules.iot import (
    MIN_SAFE_DELAY_MS,
    BojiaLedStrip,
    BojiaProtocol,
    audio_sync_service,
    clamp_ble_delay_ms,
    led_service,
)


async def _rpc(router: IPCRouter, method: str, params=None, req_id: int = 1):
    payload = {"jsonrpc": "2.0", "id": req_id, "method": method, "params": params or {}}
    raw_resp, _ = await router.dispatch(json.dumps(payload), is_authenticated=True)
    assert raw_resp is not None
    parsed = json.loads(raw_resp)
    assert "error" not in parsed, f"RPC error for {method}: {parsed.get('error')}"
    return parsed["result"]


def test_bojia_protocol_frames_and_clamp():
    assert clamp_ble_delay_ms(5) == MIN_SAFE_DELAY_MS == 40
    assert clamp_ble_delay_ms(75) == 75

    power_on = BojiaProtocol.power_frame(True, variant="bj_led_m")
    assert list(power_on) == [0x69, 0x96, 0x02, 0x01, 0x01]

    power_off = BojiaProtocol.power_frame(False, variant="bj_led_m")
    assert list(power_off) == [0x69, 0x96, 0x02, 0x01, 0x00]

    rgb = BojiaProtocol.rgb_frame(255, 85, 0, variant="bj_led_m")
    assert list(rgb) == [0x69, 0x96, 0x05, 0x02, 255, 85, 0]

    wake = BojiaProtocol.wake_frame_bj()
    assert list(wake) == [0x69, 0x96, 0x06, 0x01, 0x01, 0xFF, 0xFF, 0xFF, 0x7F]


@pytest.mark.asyncio
async def test_bojia_strip_write_without_response():
    strip = BojiaLedStrip()
    assert strip._supports_write_no_resp is True
    await strip.set_color(10, 200, 255)
    assert strip._power is True
    assert len(strip._tx_history) >= 1
    frame_hex, use_response = strip._tx_history[-1]
    assert frame_hex.startswith("69:96:05:02")
    assert use_response is False


@pytest.mark.asyncio
async def test_iot_led_rpc_and_focus_sync():
    router = IPCRouter(expected_auth_token="")
    status = await _rpc(router, "iot.led.setPower", {"power": True}, req_id=1)
    assert status["power"] is True

    colored = await _rpc(router, "iot.led.setColor", {"r": 120, "g": 200, "b": 255, "brightness": 80}, req_id=2)
    assert colored["rgb"] == [120, 200, 255]
    assert colored["brightness"] == 80

    # Verifica Hook FocusManager -> LED (STUDY 4000K, DEEP_WORK 2200K)
    focus_manager.set_mode("STUDY", duration_minutes=45)
    assert led_service.get_status()["rgb"] == [255, 228, 196]
    focus_manager.set_mode("DEEP_WORK", duration_minutes=60)
    assert led_service.get_status()["rgb"] == [255, 160, 72]
    focus_manager.set_mode("NORMAL")

    # Audio sync start/stop via RPC
    sync_on = await _rpc(router, "iot.led.startAudioSync", {"mode": "bass_pulse"}, req_id=3)
    assert sync_on["audio_sync_active"] is True
    assert sync_on["audio_sync"]["running"] is True

    # Simulazione FFT sinusoide a 60Hz (banda 30-140Hz)
    t = np.linspace(0, 1024 / 22050, 1024, endpoint=False)
    bass_wave = (0.8 * np.sin(2 * math.pi * 60.0 * t)).astype(np.float32)
    rgb_out, vu, is_hit = audio_sync_service.compute_fft_rgb(bass_wave)
    assert is_hit is True
    assert 0.0 < vu <= 1.0
    assert len(rgb_out) == 3

    sync_off = await _rpc(router, "iot.led.stopAudioSync", {}, req_id=4)
    assert sync_off["audio_sync_active"] is False


@pytest.mark.asyncio
async def test_memory_engine_sqlite_wal_fts5_bm25(tmp_path: Path):
    engine = MemoryEngine(db_path=tmp_path / "test_memory.db")
    await engine.initialize()

    await engine.remember(
        title="Esame Reti G34",
        content="Consegna client-TCP_G34 e serverTCP_G34 entro 2 Dicembre 2026 con Novielli.",
        category="university",
        tags="reti g34 tcp",
    )
    await engine.remember(
        title="Esonero 2 Java Boffoli",
        content="Secondo esonero Programmazione II su ereditarietà e polimorfismo il 15 Gennaio 2027.",
        category="university",
        tags="java boffoli",
    )

    res = await engine.recall("Novielli G34", limit=5)
    assert res["count"] == 1
    assert res["items"][0]["title"] == "Esame Reti G34"
    assert isinstance(res["items"][0]["rank"], float)

    # Query complessa/vuota non deve lanciare SyntaxError FTS5
    safe_sym_res = await engine.recall("C++ --- ???", limit=5)
    assert isinstance(safe_sym_res["items"], list)
    fallback_res = await engine.recall("zxqv_nonexistent_token --- ???", limit=5)
    assert fallback_res["count"] == 0
    all_res = await engine.recall("", limit=5)
    assert all_res["count"] == 2

    await engine.close()


@pytest.mark.asyncio
async def test_memory_and_unihub_rpc_and_connectors():
    router = IPCRouter(expected_auth_token="")
    try:
        remembered = await _rpc(
            router,
            "memory.remember",
            {"title": "Analisi 1 Vaira", "content": "Ripassare i 15 teoremi obbligatori e Taylor.", "category": "study"},
            req_id=10,
        )
        assert remembered["id"] >= 1

        recalled = await _rpc(router, "memory.recall", {"query": "Taylor"}, req_id=11)
        assert recalled["count"] >= 1

        saved = await _rpc(
            router,
            "unihub.saveState",
            {"topicMastery": {"analisi_teoremi": "partial", "reti_tcp": "know"}},
            req_id=12,
        )
        assert saved["state"]["topicMastery"]["reti_tcp"] == "know"

        loaded = await _rpc(router, "unihub.getState", {}, req_id=13)
        assert loaded["career"]["year_1_cfu_passed"] == 21
        assert loaded["career"]["weighted_average"] == 28.8
        assert loaded["state"]["topicMastery"]["analisi_teoremi"] == "partial"

        session = await _rpc(
            router,
            "unihub.startStudySession",
            {"course": "Programmazione II Java", "topic": "Ereditarietà", "duration_minutes": 45, "mode": "STUDY"},
            req_id=14,
        )
        assert session["focus"]["active_mode"] == "STUDY"
        assert session["led"]["rgb"] == [255, 228, 196]
        focus_manager.set_mode("NORMAL")

        cal = await _rpc(router, "unihub.listCalendarEvents", {}, req_id=15)
        assert len(cal["apple_calendar_events"]) >= 1
        assert len(cal["itps_deadlines"]) >= 5
        ics = apple_calendar.export_ics(cal["itps_deadlines"][:2])
        assert "BEGIN:VCALENDAR" in ics and "BEGIN:VEVENT" in ics

        career = await esse3_client.get_career_summary()
        assert career["year_1_cfu_passed"] == 21
    finally:
        await memory_engine.close()


@pytest.mark.asyncio
async def test_ambient_notch_agent_and_ordered_teardown():
    ticket = await agent_orchestrator.dispatch("Attiva luci led neon e gira il vinile sul notch")
    assert ticket.assigned_to == AgentRole.AMBIENTNOTCH
    executed = await agent_orchestrator.execute_ticket(ticket.task_id)
    assert executed.status == "completed"
    assert executed.result["handled_by"] == AgentRole.AMBIENTNOTCH.value
    assert "led" in executed.result and "audio_sync" in executed.result

    server = IPCWebSocketServer()
    t0 = time.monotonic()
    await ordered_teardown(server)
    elapsed = time.monotonic() - t0
    assert elapsed < 2.2
    assert audio_listener.state.value == "idle"
