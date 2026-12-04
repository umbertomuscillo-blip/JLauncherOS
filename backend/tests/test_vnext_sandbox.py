"""Test unitari per le feature JLauncherOS vNext in sandbox (Sprint 1-3)."""

import asyncio
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from core.memory_engine import MemoryEngine
from core.router import IPCRouter
from modules.shelf.shelf_manager import ShelfManager


def _rpc(router: IPCRouter, method: str, params: dict | None = None) -> dict:
    payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})
    raw_resp, _ = asyncio.run(router.dispatch(payload, is_authenticated=True))
    assert raw_resp is not None
    return json.loads(raw_resp)


def test_shelf_phone_inbox_and_ocr_stub(tmp_path: Path) -> None:
    mgr = ShelfManager()
    mgr.phone_inbox_dir = str(tmp_path / "phone_inbox")
    added = mgr.add_phone_inbox_item(name="appunti_reti.pdf", sender="iPhone-Tailscale", size_bytes=2048)
    assert added["name"] == "appunti_reti.pdf"
    inbox = mgr.get_phone_inbox()
    assert any(item["name"] == "appunti_reti.pdf" for item in inbox)

    ocr_res = asyncio.run(mgr.ocr_screenshot_async("/tmp/fake_shot.png"))
    assert ocr_res["success"] is True
    assert "OCR Mock Test" in ocr_res["text"]


def test_memory_search_university(tmp_path: Path) -> None:
    uni_dir = tmp_path / "University_ITPS" / "Reti_Calcolatori"
    uni_dir.mkdir(parents=True)
    (uni_dir / "Appunti_TCP_G34.pdf").write_text("tcp slides", encoding="utf-8")
    (uni_dir / "Altro_Esame.md").write_text("altro", encoding="utf-8")

    eng = MemoryEngine(db_path=tmp_path / "mem.db")
    res = asyncio.run(eng.search_university("TCP G34", limit=5, base_dir=tmp_path / "University_ITPS"))
    assert res["count"] == 1
    assert res["items"][0]["name"] == "Appunti_TCP_G34.pdf"
    assert res["items"][0]["course"] == "Reti_Calcolatori"
    asyncio.run(eng.close())


def test_vnext_router_endpoints() -> None:
    router = IPCRouter(expected_auth_token="test-secret")

    bright = _rpc(router, "system.setBrightness", {"brightness": 75})
    assert bright["result"]["brightness"] == 75
    assert bright["result"]["applied"] is True

    quota = _rpc(router, "system.getAiQuotaTelemetry")
    assert quota["result"]["m4_edge"]["fallback_ready"] is True
    assert len(quota["result"]["quotas"]) >= 2

    approval = _rpc(router, "agent.resolveApproval", {"task_id": "t-demo-1", "decision": "reject"})
    assert approval["result"]["status"] == "rejected"

    phone_inbox = _rpc(router, "shelf.getPhoneInbox")
    assert "items" in phone_inbox["result"]


def test_live_treemap_generation() -> None:
    from modules.treemap_viewer.live_treemap import generate_html_treemap

    out_path = generate_html_treemap()
    assert out_path.exists()
    content = out_path.read_text(encoding="utf-8")
    assert "<!doctype html>" in content
    assert '<details class="card"' in content
    assert "<table>" in content
    assert "Chrome AMOLED" in content
    assert "VoxelVerse" in content
    assert "#bf5af2" not in content
