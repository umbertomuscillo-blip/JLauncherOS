"""Adapter HTTP privato per il bridge Jarvis (MVP via Tailscale).

Solo libreria standard, nessuna nuova dipendenza. L'adapter è pensato per
ascoltare esclusivamente su loopback (test) o su un indirizzo Tailscale
(100.64.0.0/10) del Mac: rifiuta bind su 0.0.0.0, LAN e indirizzi pubblici,
così un errore di configurazione non espone il bridge fuori dalla tailnet.

Rotte (tutte autenticate con Bearer token dedicato, diverso dal secret IPC):
- GET  /bridge/health        -> {"ok": true}
- GET  /bridge/capabilities  -> allowlist degli intenti
- POST /bridge/intents       -> JarvisBridge.submit()

Non esiste nessuna rotta generica verso il router JSON-RPC locale.
"""

from __future__ import annotations

import asyncio
import hmac
import ipaddress
import json
import logging
import time
from collections import deque
from typing import Any, Deque, Dict, Iterable, Optional

from bridge.jarvis_bridge import IntentError, JarvisBridge

logger = logging.getLogger("jlauncheros.jarvis_bridge.http")

MAX_BODY_BYTES = 128 * 1024
MAX_HEADER_BYTES = 16 * 1024
REQUEST_TIMEOUT_SECONDS = 10.0
RATE_LIMIT_PER_MINUTE = 60
MIN_SECRET_LENGTH = 32

_TAILSCALE_NET = ipaddress.ip_network("100.64.0.0/10")


def validate_bind_host(host: str) -> str:
    """Accetta solo loopback o indirizzi Tailscale; tutto il resto è un errore."""
    try:
        ip = ipaddress.ip_address(host)
    except ValueError as exc:
        raise ValueError(
            f"JLAUNCHER_BRIDGE_HOST deve essere un IP loopback o Tailscale, non {host!r}"
        ) from exc
    if ip.is_loopback or ip in _TAILSCALE_NET:
        return host
    raise ValueError(
        f"Refusing to bind bridge on {host}: only loopback or Tailscale "
        "(100.64.0.0/10) addresses are allowed"
    )


class BridgeHttpAdapter:
    """Server HTTP minimale (asyncio) davanti a JarvisBridge."""

    def __init__(
        self,
        bridge: JarvisBridge,
        *,
        host: str,
        port: int = 8876,
        secret: str,
        rate_limit_per_minute: int = RATE_LIMIT_PER_MINUTE,
        allowed_source_ips: Iterable[str] = (),
    ) -> None:
        self.host = validate_bind_host(host)
        if not (0 < port < 65536):
            raise ValueError(f"invalid bridge port: {port}")
        if len(secret) < MIN_SECRET_LENGTH:
            raise ValueError(
                "JLAUNCHER_BRIDGE_SECRET must be at least "
                f"{MIN_SECRET_LENGTH} characters (fail closed, no empty secret)"
            )
        self.bridge = bridge
        self.port = port
        self._secret = secret
        self._rate_limit = rate_limit_per_minute
        self._allowed_source_ips = frozenset(
            ip.strip() for ip in allowed_source_ips if ip.strip()
        )
        for ip in self._allowed_source_ips:
            parsed = ipaddress.ip_address(ip)
            if parsed not in _TAILSCALE_NET:
                raise ValueError(
                    f"allowed bridge source {ip} is not a Tailscale address"
                )
        self._request_times: Deque[float] = deque()
        self._server: Optional[asyncio.AbstractServer] = None

    async def start(self) -> None:
        self._server = await asyncio.start_server(
            self._handle, self.host, self.port
        )
        logger.info("Jarvis bridge HTTP in ascolto su %s:%s", self.host, self.port)

    async def stop(self) -> None:
        if self._server is not None:
            self._server.close()
            await self._server.wait_closed()
            self._server = None

    # -- internals ---------------------------------------------------------

    def _rate_limited(self) -> bool:
        now = time.monotonic()
        while self._request_times and now - self._request_times[0] > 60:
            self._request_times.popleft()
        if len(self._request_times) >= self._rate_limit:
            return True
        self._request_times.append(now)
        return False

    def _authorized(self, headers: Dict[str, str], peer_ip: str = "") -> bool:
        auth = headers.get("authorization", "")
        if auth.startswith("Bearer ") and hmac.compare_digest(
            auth[len("Bearer "):], self._secret
        ):
            return True
        # Identità di rete: nodo Tailscale allowlistato. Le Grants devono
        # comunque limitare quel nodo a questo Mac e a questa porta.
        return peer_ip in self._allowed_source_ips

    async def _handle(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter
    ) -> None:
        try:
            peer = writer.get_extra_info("peername") or ("", 0)
            peer_ip = str(peer[0]) if peer else ""
            status, payload = await asyncio.wait_for(
                self._dispatch(reader, peer_ip), timeout=REQUEST_TIMEOUT_SECONDS
            )
        except (asyncio.TimeoutError, ConnectionError, ValueError):
            status, payload = 400, {"error": "bad request"}
        except Exception:
            logger.exception("Bridge HTTP handler failed")
            status, payload = 500, {"error": "internal error"}
        try:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            writer.write(
                f"HTTP/1.1 {status} {_reason(status)}\r\n"
                "Content-Type: application/json\r\n"
                f"Content-Length: {len(body)}\r\n"
                "Connection: close\r\n\r\n".encode("ascii")
                + body
            )
            await writer.drain()
        except ConnectionError:
            pass
        finally:
            writer.close()

    async def _dispatch(
        self, reader: asyncio.StreamReader, peer_ip: str = ""
    ) -> tuple[int, Any]:
        raw_headers = await reader.readuntil(b"\r\n\r\n")
        if len(raw_headers) > MAX_HEADER_BYTES:
            return 431, {"error": "headers too large"}
        lines = raw_headers.decode("iso-8859-1").split("\r\n")
        parts = lines[0].split(" ")
        if len(parts) != 3:
            return 400, {"error": "bad request line"}
        method, path, _version = parts
        headers: Dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                key, value = line.split(":", 1)
                headers[key.strip().lower()] = value.strip()

        if self._rate_limited():
            return 429, {"error": "rate limited"}
        if not self._authorized(headers, peer_ip):
            return 401, {"error": "unauthorized"}

        if method == "GET" and path == "/bridge/health":
            return 200, {"ok": True}
        if method == "GET" and path == "/bridge/capabilities":
            return 200, JarvisBridge.capabilities()
        if method == "POST" and path == "/bridge/intents":
            return await self._submit_intent(reader, headers)
        return 404, {"error": "not found"}

    async def _submit_intent(
        self, reader: asyncio.StreamReader, headers: Dict[str, str]
    ) -> tuple[int, Any]:
        if "application/json" not in headers.get("content-type", ""):
            return 415, {"error": "content-type must be application/json"}
        try:
            length = int(headers.get("content-length", ""))
        except ValueError:
            return 411, {"error": "content-length required"}
        if length < 0 or length > MAX_BODY_BYTES:
            return 413, {"error": "body too large"}
        raw_body = await reader.readexactly(length)
        try:
            raw_intent = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return 400, {"error": "invalid json"}
        if not isinstance(raw_intent, dict):
            return 400, {"error": "intent must be an object"}
        try:
            return 200, await self.bridge.submit(raw_intent)
        except IntentError as exc:
            return 422, {"error": str(exc)}


def _reason(status: int) -> str:
    return {
        200: "OK",
        400: "Bad Request",
        401: "Unauthorized",
        404: "Not Found",
        411: "Length Required",
        413: "Payload Too Large",
        415: "Unsupported Media Type",
        422: "Unprocessable Entity",
        429: "Too Many Requests",
        431: "Request Header Fields Too Large",
        500: "Internal Server Error",
    }.get(status, "Error")
