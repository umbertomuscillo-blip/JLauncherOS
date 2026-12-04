"""Test unitari per JarvisNodeMonitor e pipeline reel_harvester."""

import asyncio
from modules.system_telemetry.jarvis_node_monitor import JarvisNodeMonitor
from modules.social_ingest.reel_harvester import ReelHarvester


def test_jarvis_node_monitor_full_telemetry_mock(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test_jarvis_node_monitor")
    monitor = JarvisNodeMonitor()
    data = asyncio.run(monitor.get_full_telemetry())

    assert "mac" in data
    assert "network" in data
    assert "asus" in data
    assert data["network"]["wifi_band"] == "5 GHz"
    assert data["network"]["gateway_ip"] == "192.168.31.1"
    assert data["network"]["campus_shield"]["nat_isolated"] is True
    assert data["network"]["miwifi"]["authenticated"] is True
    assert len(data["network"]["lan_devices"]) >= 2
    assert data["asus"]["status"] == "ok"
    assert data["asus"]["gpu"]["memory_total_mb"] == 4096


def test_jarvis_node_monitor_control_mock(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test_jarvis_node_monitor")
    monitor = JarvisNodeMonitor()
    res = asyncio.run(monitor.control_asus_worker("pause"))
    assert res["status"] == "ok"


def test_jarvis_node_monitor_sync_context_and_reports_mock(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test_jarvis_node_monitor")
    monitor = JarvisNodeMonitor()
    sync_res = asyncio.run(monitor.sync_context_to_asus())
    assert sync_res["status"] == "synced"

    rep_res = asyncio.run(monitor.get_asus_reports())
    assert rep_res["status"] == "ok"
    assert "Morning Report" in rep_res["morning_report"]

    login_res = asyncio.run(monitor.login_miwifi_router("admin_test"))
    assert login_res["authenticated"] is True


def test_reel_harvester_forward_and_pull_asus_mock(tmp_path, monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test_reel_harvester")
    harvester = ReelHarvester(vault_dir=tmp_path)
    res = asyncio.run(
        harvester.forward_links_to_asus_rnd(
            [{"url": "https://www.instagram.com/reel/abc/", "note_title": "Jlauncher"}]
        )
    )
    assert res["status"] == "queued_mock"
    assert res["count"] == 1

    pull_res = asyncio.run(harvester.pull_ideas_from_asus())
    assert pull_res["status"] == "pulled_mock"


def test_safe_urlopen_blocks_non_http_schemes():
    import pytest
    from core.net_utils import safe_urlopen

    with pytest.raises(ValueError):
        safe_urlopen("file:///etc/passwd")


def test_sync_calendar_proposal_to_unihub(tmp_path):
    import json

    unihub_file = tmp_path / "unihub_state.json"
    unihub_file.write_text(
        json.dumps({"schemaVersion": 1, "studyTasks": [], "plannedBlocks": []}),
        encoding="utf-8",
    )
    monitor = JarvisNodeMonitor()
    ok = monitor._sync_proposal_to_unihub(
        {
            "id": "prop-g34",
            "title": "Consegna Reti G34",
            "date_label": "02/12",
            "time_label": "18:00",
            "sender": "Collega",
            "chat_name": "Gruppo G34",
            "raw_text": "Ricordati TCP domani alle 18",
        },
        unihub_path=unihub_file,
    )
    assert ok is True
    saved = json.loads(unihub_file.read_text(encoding="utf-8"))
    assert len(saved["studyTasks"]) == 1
    assert saved["studyTasks"][0]["id"] == "cal-prop-g34"
    assert saved["studyTasks"][0]["course"] == "Reti di Calcolatori (G34)"


def test_execute_learned_shortcut_and_transcribe_mock(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "test_jarvis_node_monitor")
    monitor = JarvisNodeMonitor()

    async def fake_hub():
        return {
            "learned_shortcuts": [
                {
                    "id": "sc-colizzi",
                    "trigger": "modalità colizzi",
                    "description": "Apre UniHub + Timer 45m + Focus STUDY",
                    "actions": [
                        {"type": "open_modal", "target": "unihub"},
                        {"type": "start_timer", "minutes": 45},
                        {"type": "focus_mode", "mode": "STUDY"},
                    ],
                }
            ]
        }

    monkeypatch.setattr(monitor, "get_secretary_hub", fake_hub)
    sc_res = asyncio.run(monitor.execute_learned_shortcut("Hey Jarvis modalità colizzi"))
    assert sc_res["matched"] is True
    assert "focus_mode:STUDY" in sc_res["executed_backend"]
    assert any(a.get("type") == "open_modal" for a in sc_res["frontend_actions"])

    tr_res = asyncio.run(monitor.transcribe_audio(filename="lezione.m4a", audio_base64="YWJj"))
    assert tr_res["status"] == "ok"
    assert "lezione.m4a" in tr_res["text"]
