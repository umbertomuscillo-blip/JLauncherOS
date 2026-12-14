"""Test del bridge Jarvis: allowlist, idempotenza e conferma locale."""

import asyncio
import sys
import time
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from bridge.jarvis_bridge import IntentError, JarvisBridge, parse_intent


class FakeRouter:
    def __init__(self) -> None:
        self.calls = []
        self.events = []
        self._handlers = {
            "system.getFocusStatus": self._focus_status,
            "system.setFocusMode": self._set_focus,
            "iot.led.getStatus": self._led_status,
            "memory.recall": self._recall,
            "memory.remember": self._remember,
            "unihub.getState": self._unihub,
        }

    async def _record(self, method, params, result):
        self.calls.append((method, params))
        return result

    async def _focus_status(self, _router, params):
        return await self._record(
            "system.getFocusStatus", params, {"active_mode": "NORMAL"}
        )

    async def _set_focus(self, _router, params):
        return await self._record(
            "system.setFocusMode", params, {"active_mode": params["mode"]}
        )

    async def _led_status(self, _router, params):
        return await self._record("iot.led.getStatus", params, {"power": True})

    async def _recall(self, _router, params):
        return await self._record("memory.recall", params, {"items": []})

    async def _remember(self, _router, params):
        return await self._record("memory.remember", params, {"stored": True})

    async def _unihub(self, _router, params):
        return await self._record(
            "unihub.getState",
            params,
            {
                "state_path": "/Users/example/University_ITPS/unihub_state.json",
                "state": {"student": {"name": "Test", "matricola": "000000"}},
            },
        )

    async def _emit_event(self, method, params):
        self.events.append((method, params))


def _intent(intent_type="focus.set", payload=None, **overrides):
    now = time.time()
    raw = {
        "id": overrides.pop("id", "intent-1"),
        "type": intent_type,
        "payload": payload if payload is not None else {"mode": "STUDY"},
        "created_at": now,
        "expires_at": now + 900,
        "source": "jarvis",
    }
    raw.update(overrides)
    return raw


def test_rejects_non_allowlisted_and_unknown_fields() -> None:
    with pytest.raises(IntentError, match="not allowlisted"):
        parse_intent(_intent("shell.exec", {"command": "rm -rf /"}))
    with pytest.raises(IntentError, match="unknown payload"):
        parse_intent(_intent(payload={"mode": "STUDY", "command": "x"}))


def test_notch_notify_accepts_work_moods_and_rejects_unknown() -> None:
    for mood in ("typing", "thinking", "focus"):
        intent = parse_intent(
            _intent("notch.notify", {"title": "Jarvis", "mood": mood})
        )
        assert intent.payload["mood"] == mood
    with pytest.raises(IntentError, match="mood non valido"):
        parse_intent(_intent("notch.notify", {"title": "Jarvis", "mood": "dancing"}))


def test_focus_intent_maps_to_existing_rpc_and_is_idempotent() -> None:
    router = FakeRouter()
    bridge = JarvisBridge(router)

    first = asyncio.run(bridge.submit(_intent()))
    second = asyncio.run(bridge.submit(_intent()))

    assert first["status"] == "done"
    assert first["result"]["active_mode"] == "STUDY"
    assert second == {
        "id": "intent-1",
        "status": "duplicate",
        "previous_status": "done",
    }
    assert router.calls == [("system.setFocusMode", {"mode": "STUDY"})]


def test_sensitive_intent_waits_for_local_confirmation() -> None:
    router = FakeRouter()
    bridge = JarvisBridge(router)
    raw = _intent(
        "memory.remember",
        {"content": "nota", "category": "test"},
        requires_confirmation=False,
    )

    pending = asyncio.run(bridge.submit(raw))
    assert pending["status"] == "pending_confirmation"
    assert router.calls == []
    assert router.events[0][0] == "event.bridge.confirmationRequested"

    done = asyncio.run(bridge.confirm("intent-1"))
    assert done["status"] == "done"
    assert router.calls[0][0] == "memory.remember"


def test_state_get_sanitizes_unihub_identifiers() -> None:
    router = FakeRouter()
    bridge = JarvisBridge(router)

    result = asyncio.run(
        bridge.submit(
            _intent(
                "state.get",
                {"include_unihub": True, "include_led": False},
            )
        )
    )

    unihub = result["result"]["unihub"]
    assert "state_path" not in unihub
    assert "matricola" not in unihub["state"]["student"]


def test_expired_intent_is_rejected() -> None:
    now = time.time()
    with pytest.raises(IntentError, match="expired"):
        parse_intent(
            _intent(created_at=now - 1000, expires_at=now - 1),
            now=now,
        )


def test_list_pending_and_default_db_path() -> None:
    from bridge.jarvis_bridge import default_bridge_db_path

    router = FakeRouter()
    bridge = JarvisBridge(router)
    asyncio.run(
        bridge.submit(_intent("memory.remember", {"content": "nota"}))
    )
    pending = asyncio.run(bridge.ledger.list_pending())
    assert [item["id"] for item in pending] == ["intent-1"]
    assert pending[0]["type"] == "memory.remember"

    path = default_bridge_db_path()
    assert path.name == "jarvis_bridge.db"
    assert "Application Support" in str(path)
    assert "JLauncherOS" in str(path)


def test_pet_profile_requires_confirmation_and_validates_palette() -> None:
    router = FakeRouter()
    bridge = JarvisBridge(router)
    pending = asyncio.run(
        bridge.submit(
            _intent(
                "pet.profile.set",
                {
                    "name": "Jarvis",
                    "species": "robot",
                    "palette": {"body": "#38BDF8", "accent": "#34D399"},
                    "accessory": "antenna",
                    "personality": "curious",
                    "default_mood": "happy",
                },
            )
        )
    )
    assert pending["status"] == "pending_confirmation"
    done = asyncio.run(bridge.confirm("intent-1"))
    assert done["status"] == "done"
    assert any(event[0] == "event.bridge.petProfile" for event in router.events)

    with pytest.raises(IntentError, match="palette"):
        parse_intent(
            _intent(
                "pet.profile.set",
                {"name": "Jarvis", "palette": {"body": "red;evil"}},
            )
        )


def test_pet_activity_broadcasts_and_rejects_unknown() -> None:
    router = FakeRouter()
    bridge = JarvisBridge(router)
    result = asyncio.run(
        bridge.submit(_intent("pet.activity.set", {"activity": "typing"}))
    )
    assert result["status"] == "done"
    assert router.events[-1][0] == "event.bridge.petActivity"
    with pytest.raises(IntentError, match="activity"):
        parse_intent(_intent("pet.activity.set", {"activity": "shell"}))


def test_pet_avatar_validates_image_and_hash() -> None:
    import base64
    import hashlib

    image = b"\xff\xd8\xff" + b"jarvis-avatar"
    payload = {
        "name": "Jarvis",
        "mime": "image/jpeg",
        "image_base64": base64.b64encode(image).decode(),
        "sha256": hashlib.sha256(image).hexdigest(),
    }
    intent = parse_intent(_intent("pet.avatar.set", payload))
    assert intent.requires_confirmation is True
    bad = dict(payload, sha256="0" * 64)
    with pytest.raises(IntentError, match="sha256"):
        parse_intent(_intent("pet.avatar.set", bad))


def test_pet_animation_validates_mp4_magic_hash_and_caches(tmp_path) -> None:
    import base64
    import hashlib

    video = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64
    sha = hashlib.sha256(video).hexdigest()
    payload = {
        "name": "Ross",
        "variant": "idle",
        "mime": "video/mp4",
        "chunk_base64": base64.b64encode(video).decode(),
        "chunk_index": 0,
        "total_chunks": 1,
        "sha256": sha,
    }
    router = FakeRouter()
    bridge = JarvisBridge(router)
    bridge._avatars_dir = tmp_path / "avatars"

    res = asyncio.run(bridge.submit(_intent("pet.animation.set", payload)))
    assert res["status"] == "done"
    assert res["result"]["cached"] is True
    assert any(e[0] == "event.bridge.petAnimation" for e in router.events)
    cached_files = list((tmp_path / "avatars" / "default").glob("idle_*.mp4"))
    assert len(cached_files) == 1

    bad = dict(payload, sha256="0" * 64)
    with pytest.raises(IntentError, match="sha256"):
        parse_intent(_intent("pet.animation.set", bad))


def test_pet_cache_persistence_and_hash_protection() -> None:
    import hashlib
    from bridge import pet_cache

    pet_cache.save_profile({"agent_id": "ross", "name": "Ross"})
    valid_clip = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
    valid_sha = hashlib.sha256(valid_clip).hexdigest()
    pet_cache.save_animation("idle", valid_clip, "video/mp4", valid_sha, "ross")

    with pytest.raises(ValueError, match="Hash mismatch"):
        pet_cache.save_animation("idle", b"corrupted", "video/mp4", valid_sha, "ross")

    cached = pet_cache.get_cached_state("ross")
    assert cached["profile"]["name"] == "Ross"
    assert "idle" in cached["animations"]
    assert cached["animations"]["idle"].startswith("data:video/mp4;base64,")
