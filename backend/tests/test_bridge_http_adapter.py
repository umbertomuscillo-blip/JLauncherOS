"""Test dell'adapter HTTP privato del bridge Jarvis (solo loopback)."""

import asyncio
import json
import sys
import time
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from bridge.http_adapter import BridgeHttpAdapter, validate_bind_host
from bridge.jarvis_bridge import JarvisBridge

SECRET = "x" * 40


class FakeRouter:
    def __init__(self) -> None:
        self.calls = []
        self._handlers = {"system.getFocusStatus": self._focus}

    async def _focus(self, _router, params):
        self.calls.append(params)
        return {"active_mode": "NORMAL"}

    async def _emit_event(self, method, params):
        pass


def _with_adapter(check):
    async def _run():
        import socket

        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        adapter = BridgeHttpAdapter(
            JarvisBridge(FakeRouter()), host="127.0.0.1", port=port, secret=SECRET
        )
        await adapter.start()
        try:
            await check(port)
        finally:
            await adapter.stop()

    asyncio.run(_run())


async def _raw(port: int, raw: bytes) -> tuple[int, dict]:
    reader, writer = await asyncio.open_connection("127.0.0.1", port)
    writer.write(raw)
    await writer.drain()
    data = await reader.read()
    writer.close()
    head, _, body = data.partition(b"\r\n\r\n")
    return int(head.split(b" ")[1]), json.loads(body)


def test_bind_host_only_loopback_or_tailscale() -> None:
    assert validate_bind_host("127.0.0.1") == "127.0.0.1"
    assert validate_bind_host("100.101.102.103") == "100.101.102.103"
    for bad in ("0.0.0.0", "192.168.1.10", "8.8.8.8", "localhost"):
        with pytest.raises(ValueError):
            validate_bind_host(bad)


def test_short_secret_fails_closed() -> None:
    with pytest.raises(ValueError, match="at least"):
        BridgeHttpAdapter(
            JarvisBridge(FakeRouter()), host="127.0.0.1", port=8876, secret=""
        )


def test_auth_and_intent_roundtrip() -> None:
    async def check(port: int) -> None:
        status, _ = await _raw(port, b"GET /bridge/health HTTP/1.1\r\nHost: x\r\n\r\n")
        assert status == 401

        now = time.time()
        intent = json.dumps(
            {
                "id": "http-1",
                "type": "focus.status",
                "payload": {},
                "created_at": now,
                "expires_at": now + 600,
                "source": "jarvis",
            }
        ).encode()
        status, body = await _raw(
            port,
            b"POST /bridge/intents HTTP/1.1\r\nHost: x\r\n"
            + f"Authorization: Bearer {SECRET}\r\n".encode()
            + b"Content-Type: application/json\r\n"
            + f"Content-Length: {len(intent)}\r\n\r\n".encode()
            + intent,
        )
        assert status == 200
        assert body["status"] == "done"
        assert body["result"]["active_mode"] == "NORMAL"

        # Nessuna rotta generica verso il router locale.
        status, _ = await _raw(
            port,
            b"POST /rpc HTTP/1.1\r\nHost: x\r\n"
            + f"Authorization: Bearer {SECRET}\r\n\r\n".encode(),
        )
        assert status == 404

    _with_adapter(check)


def test_non_allowlisted_intent_is_422() -> None:
    async def check(port: int) -> None:
        now = time.time()
        intent = json.dumps(
            {
                "id": "http-2",
                "type": "shell.exec",
                "payload": {"command": "id"},
                "created_at": now,
                "expires_at": now + 600,
            }
        ).encode()
        status, body = await _raw(
            port,
            b"POST /bridge/intents HTTP/1.1\r\nHost: x\r\n"
            + f"Authorization: Bearer {SECRET}\r\n".encode()
            + b"Content-Type: application/json\r\n"
            + f"Content-Length: {len(intent)}\r\n\r\n".encode()
            + intent,
        )
        assert status == 422
        assert "not allowlisted" in body["error"]

    _with_adapter(check)


def test_allowlisted_tailscale_source_ip_authorizes() -> None:
    adapter = BridgeHttpAdapter(
        JarvisBridge(FakeRouter()),
        host="127.0.0.1",
        port=8876,
        secret=SECRET,
        allowed_source_ips=["100.98.61.126"],
    )
    assert adapter._authorized({}, "100.98.61.126") is True
    assert adapter._authorized({}, "100.67.104.76") is False
    assert adapter._authorized({"authorization": f"Bearer {SECRET}"}, "") is True
    with pytest.raises(ValueError, match="not a Tailscale"):
        BridgeHttpAdapter(
            JarvisBridge(FakeRouter()),
            host="127.0.0.1",
            port=8876,
            secret=SECRET,
            allowed_source_ips=["192.168.1.10"],
        )
