"""Test suite per le funzionalità LaunchMe nel backend Python (Pocket Shelf e Spaces/Workflows)
e per il router JSON-RPC modulare di JLauncherOS (Single Source of Truth Rust vs Python).
"""

import pytest

from core.focus_manager import focus_manager
from core.router import IPCRouter
from modules.shelf import shelf_manager
from modules.spaces import spaces_manager


@pytest.mark.asyncio
async def test_focus_manager_get_status_and_silence():
    """Verifica focus_manager.get_status e coerenza is_silenced."""
    res = focus_manager.set_mode("STUDY", duration_minutes=45)
    assert res["active_mode"] == "STUDY"
    status = focus_manager.get_status()
    assert status["active_mode"] == "STUDY"
    assert status["is_silenced"] is True
    assert status["expires_at"] != ""

    focus_manager.set_mode("NORMAL")
    normal_status = focus_manager.get_status()
    assert normal_status["active_mode"] == "NORMAL"
    assert normal_status["is_silenced"] is False


@pytest.mark.asyncio
async def test_shelf_and_airdrop():
    """Verifica le operazioni sulla Pocket Shelf del Notch."""
    # Aggiunta file
    new_item = shelf_manager.add_file(name="MockDesign.sketch", size_bytes=1048576)
    assert new_item["name"] == "MockDesign.sketch"
    assert new_item["file_type"] == "file"

    items = shelf_manager.get_items()
    assert any(i["item_id"] == new_item["item_id"] for i in items)

    # Test trigger AirDrop
    air_res = await shelf_manager.airdrop_file_async(new_item["item_id"])
    assert air_res["status"] == "airdrop_invoked"

    # Rimozione
    removed = shelf_manager.remove_item(new_item["item_id"])
    assert removed is True


@pytest.mark.asyncio
async def test_spaces_and_workflows():
    """Verifica la commutazione degli Spaces e l'import/export .launchmespaces."""
    all_spaces = spaces_manager.get_all_spaces()
    assert len(all_spaces["spaces"]) >= 4

    switched = spaces_manager.switch_space("space_design")
    assert switched is not None
    assert switched["id"] == "space_design"

    exported = spaces_manager.export_space("space_design")
    assert exported["format"] == "launchmespaces"
    assert exported["space"]["name"] == "Design & 3D Studio"

    launch_res = await spaces_manager.batch_launch_workflow_async("space_design")
    assert launch_res["success"] is True


@pytest.mark.asyncio
async def test_router_dispatch_new_methods():
    """Verifica il routing modulare JSON-RPC e la registrazione dinamica di namespace."""
    router = IPCRouter(expected_auth_token="TEST_SECRET")
    assert set(router.list_namespaces()) >= {"system", "memory", "prompterrr", "voice_shelf_spaces", "agent_social_wz"}

    # 1. Handshake
    hs_req = '{"jsonrpc": "2.0", "id": 1, "method": "system.handshake", "params": {"auth_token": "TEST_SECRET"}}'
    hs_resp, is_auth = await router.dispatch(hs_req, False)
    assert is_auth is True

    # 2. shelf.getFiles
    sh_req = '{"jsonrpc": "2.0", "id": 2, "method": "shelf.getFiles", "params": {}}'
    sh_resp, _ = await router.dispatch(sh_req, True)
    assert '"count":' in sh_resp

    # 3. system.getFocusStatus
    f_req = '{"jsonrpc": "2.0", "id": 3, "method": "system.getFocusStatus", "params": {}}'
    f_resp, _ = await router.dispatch(f_req, True)
    assert '"active_mode":' in f_resp

    # 4. spaces.getSpaces
    sp_req = '{"jsonrpc": "2.0", "id": 4, "method": "spaces.getSpaces", "params": {}}'
    sp_resp, _ = await router.dispatch(sp_req, True)
    assert '"space_coding"' in sp_resp

    # 5. Registrazione dinamica custom handler
    async def custom_echo(_r, p):
        return {"echo": p.get("msg")}

    router.register_handler("custom.echo", custom_echo)
    c_resp, _ = await router.dispatch('{"jsonrpc": "2.0", "id": 5, "method": "custom.echo", "params": {"msg": "ok"}}', True)
    assert '"echo":"ok"' in c_resp or '"echo": "ok"' in c_resp


@pytest.mark.asyncio
async def test_storage_migration_and_persistence():
    """Verifica la migrazione e la persistenza dei percorsi Application Support standard."""
    import json
    import os

    # 1. Verifica percorsi standard in ~/Library/Application Support/com.jarvis.jlauncheros
    assert "Library/Application Support/com.jarvis.jlauncheros/shelf" in shelf_manager.SHELF_DIR
    assert "Library/Application Support/com.jarvis.jlauncheros/spaces.json" in spaces_manager.SPACES_STORAGE_PATH

    # 2. Verifica assenza di percorsi sviluppatore hardcodati nei default
    all_spaces = spaces_manager.get_all_spaces()
    for space in all_spaces["spaces"]:
        for folder in space.get("folders", []):
            assert "/Users/umbertomuscillo/" not in folder or os.path.expanduser("~") in folder

    # 3. Test persistenza su disco e ripristino
    test_space = {
        "id": "space_test_persist",
        "name": "Persistence Verification Space",
        "accent_color": "#ff007f",
        "theme": "neon",
        "apps": [],
        "folders": [],
    }
    spaces_manager.save_space(test_space)

    assert os.path.exists(spaces_manager.SPACES_STORAGE_PATH)
    with open(spaces_manager.SPACES_STORAGE_PATH, "r", encoding="utf-8") as fp:
        disk_data = json.load(fp)
    assert "space_test_persist" in disk_data["spaces"]
    assert disk_data["spaces"]["space_test_persist"]["name"] == "Persistence Verification Space"

    # Pulizia
    spaces_manager.delete_space("space_test_persist")
