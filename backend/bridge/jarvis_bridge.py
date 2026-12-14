"""Bridge sicuro tra Jarvis (agente esterno) e il daemon JLauncherOS.

Questo modulo NON è un trasporto e NON va esposto sul WebSocket IPC locale:
il secret IPC dà accesso all'intero router JSON-RPC, mentre Jarvis deve poter
inviare solo intenti tipizzati e allowlistati.

Un futuro adapter di trasporto (HTTP su Tailscale oppure polling HTTPS
outbound dal Mac) autentica il chiamante con una credenziale separata e poi
invoca ``JarvisBridge.submit()``. Il bridge valida l'intento, applica
idempotenza/audit e traduce l'intento in una chiamata agli handler già
esistenti nel router. Le azioni sensibili vengono parcheggiate finché la UI
locale non le conferma esplicitamente.
"""

from __future__ import annotations

import asyncio
import base64
import copy
import hashlib
import inspect
import json
import re
import logging
import sqlite3
import threading
import time
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, FrozenSet, Optional

from bridge import dev_queue, pet_cache

logger = logging.getLogger("jlauncheros.jarvis_bridge")


class Permission(str, Enum):
    READ = "read"
    REVERSIBLE = "reversible"
    SENSITIVE = "sensitive"


@dataclass(frozen=True)
class IntentSpec:
    permission: Permission
    required: FrozenSet[str]
    optional: FrozenSet[str]
    rpc_method: Optional[str] = None


# Allowlist volutamente piccola. Ogni nuovo intento va aggiunto qui, con i
# suoi campi espliciti: niente metodi RPC liberi e niente payload arbitrari.
ALLOWLIST: Dict[str, IntentSpec] = {
    "state.get": IntentSpec(
        Permission.READ,
        frozenset(),
        frozenset({"include_unihub", "include_led", "include_dev_queue"}),
    ),
    "dev.prompt.enqueue": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"title", "prompt"}),
        frozenset({"parent_id", "idempotency_key", "requires_confirmation", "ttl_seconds"}),
    ),
    "dev.prompt.confirm": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"job_id"}),
        frozenset(),
    ),
    "dev.screenshot.get_chunk": IntentSpec(
        Permission.READ,
        frozenset({"filename", "chunk_index"}),
        frozenset({"chunk_size"}),
    ),
    "focus.status": IntentSpec(
        Permission.READ, frozenset(), frozenset(), "system.getFocusStatus"
    ),
    "focus.set": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"mode"}),
        frozenset({"duration_minutes", "silence_audio"}),
        "system.setFocusMode",
    ),
    "focus.plan_ready": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"date", "blocks"}),
        frozenset({"summary"}),
    ),
    "notch.notify": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"title"}),
        frozenset({"body", "level", "mood"}),
    ),
    # Profilo mascotte dichiarativo: tratti allowlistati, nessun codice remoto.
    # Sensibile: l'utente conferma in notch prima che il profilo venga salvato.
    "pet.profile.set": IntentSpec(
        Permission.SENSITIVE,
        frozenset({"name"}),
        frozenset({"species", "palette", "accessory", "personality", "default_mood"}),
    ),
    # Avatar reale scelto dall'utente in Muse: immagine raster piccola,
    # validata per mime, magic bytes, dimensione e hash. Mai SVG/codice.
    "pet.avatar.set": IntentSpec(
        Permission.SENSITIVE,
        frozenset({"name", "mime", "image_base64", "sha256"}),
        frozenset(),
    ),
    # Varianti video animate (idle/working/thinking/grooving) in chunk base64
    # fino a 48 KiB/chunk (max 256 KiB totali), salvate in Application Support.
    "pet.animation.set": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"name", "variant", "mime", "chunk_base64", "chunk_index", "total_chunks", "sha256"}),
        frozenset({"agent_id"}),
    ),
    "pet.activity.set": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"activity"}),
        frozenset({"label"}),
    ),
    "memory.search": IntentSpec(
        Permission.READ,
        frozenset({"query"}),
        frozenset({"limit", "category"}),
        "memory.recall",
    ),
    "memory.remember": IntentSpec(
        Permission.SENSITIVE,
        frozenset({"content"}),
        frozenset({"category", "title", "tags"}),
        "memory.remember",
    ),
    "unihub.state.get": IntentSpec(
        Permission.READ, frozenset(), frozenset(), "unihub.getState"
    ),
    "unihub.study.start": IntentSpec(
        Permission.SENSITIVE,
        frozenset(),
        frozenset({"course", "topic", "duration_minutes", "mode"}),
        "unihub.startStudySession",
    ),
    "led.status": IntentSpec(
        Permission.READ, frozenset(), frozenset(), "iot.led.getStatus"
    ),
    "led.power": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"power"}),
        frozenset(),
        "iot.led.setPower",
    ),
    "led.color": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"r", "g", "b"}),
        frozenset({"brightness"}),
        "iot.led.setColor",
    ),
    "led.mode": IntentSpec(
        Permission.REVERSIBLE,
        frozenset({"mode"}),
        frozenset({"speed"}),
        "iot.led.setMode",
    ),
    "led.audio_sync.start": IntentSpec(
        Permission.REVERSIBLE,
        frozenset(),
        frozenset({"mode", "sensitivity", "base_color"}),
        "iot.led.startAudioSync",
    ),
    "led.audio_sync.stop": IntentSpec(
        Permission.REVERSIBLE,
        frozenset(),
        frozenset(),
        "iot.led.stopAudioSync",
    ),
    "system.telemetry": IntentSpec(Permission.READ, frozenset(), frozenset()),
    # Solo proposta: il bridge non esegue mai pulizie o kill di processi.
    "system.cleanup.propose": IntentSpec(
        Permission.SENSITIVE,
        frozenset({"proposal_id", "summary"}),
        frozenset({"estimated_bytes", "items"}),
    ),
}

MAX_INTENT_LIFETIME_SECONDS = 3600
MAX_PAYLOAD_BYTES = 96 * 1024
MAX_ANIMATION_BYTES = 256 * 1024
ALLOWED_ANIMATION_VARIANTS = frozenset({
    "idle", "working", "thinking", "grooving",
    "happy", "curious", "alert", "sleepy",
})


class IntentError(ValueError):
    """Intento rifiutato, con motivo registrabile nell'audit log."""


@dataclass(frozen=True)
class Intent:
    id: str
    type: str
    payload: Dict[str, Any]
    created_at: float
    expires_at: float
    source: str
    requires_confirmation: bool
    permission: Permission

    def as_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "type": self.type,
            "payload": self.payload,
            "created_at": self.created_at,
            "expires_at": self.expires_at,
            "source": self.source,
            "requires_confirmation": self.requires_confirmation,
            "permission": self.permission.value,
        }


def _validate_payload(intent_type: str, payload: Dict[str, Any]) -> None:
    """Validazione semantica minima prima degli handler Pydantic esistenti."""
    if intent_type == "focus.set" and payload["mode"] not in {
        "NORMAL",
        "DEEP_WORK",
        "STUDY",
    }:
        raise IntentError("focus.set mode non valido")
    if intent_type == "focus.plan_ready" and not isinstance(payload["blocks"], list):
        raise IntentError("focus.plan_ready blocks deve essere una lista")
    if intent_type == "notch.notify" and payload.get("level", "info") not in {
        "info",
        "warning",
        "critical",
    }:
        raise IntentError("notch.notify level non valido")
    if intent_type == "notch.notify" and payload.get("mood", "happy") not in {
        "happy",
        "curious",
        "alert",
        "sleepy",
        "grooving",
        "typing",
        "thinking",
        "focus",
    }:
        raise IntentError("notch.notify mood non valido")
    if intent_type == "pet.profile.set":
        name = payload["name"]
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 32:
            raise IntentError("pet.profile.set name non valido")
        if payload.get("species", "robot") not in {"robot", "owl", "cat", "orb"}:
            raise IntentError("pet.profile.set species non valida")
        if payload.get("accessory", "antenna") not in {
            "antenna", "headphones", "cap", "glasses", "none"
        }:
            raise IntentError("pet.profile.set accessory non valido")
        if payload.get("personality", "curious") not in {
            "curious", "calm", "playful", "focused"
        }:
            raise IntentError("pet.profile.set personality non valida")
        if payload.get("default_mood", "happy") not in {
            "happy", "curious", "alert", "sleepy", "grooving",
            "typing", "thinking", "focus",
        }:
            raise IntentError("pet.profile.set default_mood non valido")
        palette = payload.get("palette", {})
        if not isinstance(palette, dict) or set(palette) - {"body", "accent", "visor"}:
            raise IntentError("pet.profile.set palette non valida")
        for value in palette.values():
            if not isinstance(value, str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", value):
                raise IntentError("pet.profile.set palette deve contenere colori hex")
    if intent_type == "pet.avatar.set":
        if payload["mime"] not in {"image/jpeg", "image/png", "image/webp"}:
            raise IntentError("pet.avatar.set mime non valido")
        try:
            image = base64.b64decode(payload["image_base64"], validate=True)
        except Exception as exc:
            raise IntentError("pet.avatar.set base64 non valido") from exc
        if not 1 <= len(image) <= 48 * 1024:
            raise IntentError("pet.avatar.set immagine troppo grande")
        magic_ok = (
            (payload["mime"] == "image/jpeg" and image.startswith(b"\xff\xd8\xff"))
            or (payload["mime"] == "image/png" and image.startswith(b"\x89PNG\r\n\x1a\n"))
            or (payload["mime"] == "image/webp" and image[:4] == b"RIFF" and image[8:12] == b"WEBP")
        )
        if not magic_ok:
            raise IntentError("pet.avatar.set magic bytes non validi")
        if hashlib.sha256(image).hexdigest() != payload["sha256"]:
            raise IntentError("pet.avatar.set sha256 non corrispondente")
    if intent_type == "pet.animation.set":
        if payload["variant"] not in ALLOWED_ANIMATION_VARIANTS:
            raise IntentError("pet.animation.set variant non valida")
        if payload["mime"] not in {"video/mp4", "video/webm"}:
            raise IntentError("pet.animation.set mime non valido")
        idx = payload["chunk_index"]
        total = payload["total_chunks"]
        if not isinstance(idx, int) or not isinstance(total, int) or not (1 <= total <= 8) or not (0 <= idx < total):
            raise IntentError("pet.animation.set chunk_index/total_chunks non validi")
        if not isinstance(payload["sha256"], str) or not re.fullmatch(r"[0-9a-fA-F]{64}", payload["sha256"]):
            raise IntentError("pet.animation.set sha256 non valido")
        try:
            chunk = base64.b64decode(payload["chunk_base64"], validate=True)
        except Exception as exc:
            raise IntentError("pet.animation.set base64 non valido") from exc
        if not 1 <= len(chunk) <= 48 * 1024:
            raise IntentError("pet.animation.set chunk troppo grande")
        if total == 1:
            magic_ok = (
                (payload["mime"] == "video/mp4" and b"ftyp" in chunk[4:12])
                or (payload["mime"] == "video/webm" and chunk.startswith(b"\x1a\x45\xdf\xa3"))
            )
            if not magic_ok:
                raise IntentError("pet.animation.set magic bytes non validi")
            if hashlib.sha256(chunk).hexdigest() != payload["sha256"].lower():
                raise IntentError("pet.animation.set sha256 non corrispondente")
    if intent_type == "pet.activity.set" and payload["activity"] not in {
        "idle", "typing", "thinking", "focus", "happy",
        "curious", "alert", "sleepy", "grooving",
    }:
        raise IntentError("pet.activity.set activity non valida")
    if intent_type == "memory.search":
        limit = payload.get("limit", 8)
        if not isinstance(limit, int) or not 1 <= limit <= 50:
            raise IntentError("memory.search limit deve essere tra 1 e 50")


def parse_intent(raw: Dict[str, Any], *, now: Optional[float] = None) -> Intent:
    now = time.time() if now is None else now
    if not isinstance(raw, dict):
        raise IntentError("intent must be an object")
    for key in ("id", "type", "payload", "created_at", "expires_at"):
        if key not in raw:
            raise IntentError(f"missing field: {key}")

    intent_type = raw["type"]
    spec = ALLOWLIST.get(intent_type)
    if spec is None:
        raise IntentError(f"intent not allowlisted: {intent_type!r}")

    payload = raw["payload"]
    if not isinstance(payload, dict):
        raise IntentError("payload must be an object")
    if len(json.dumps(payload, ensure_ascii=False).encode("utf-8")) > MAX_PAYLOAD_BYTES:
        raise IntentError("payload too large")

    missing = spec.required - payload.keys()
    if missing:
        raise IntentError(f"{intent_type} missing payload keys: {sorted(missing)}")
    unknown = payload.keys() - spec.required - spec.optional
    if unknown:
        raise IntentError(f"{intent_type} unknown payload keys: {sorted(unknown)}")
    _validate_payload(intent_type, payload)

    created_at = float(raw["created_at"])
    expires_at = float(raw["expires_at"])
    if expires_at <= now:
        raise IntentError(f"intent expired: {raw['id']}")
    if expires_at - created_at > MAX_INTENT_LIFETIME_SECONDS:
        raise IntentError("intent lifetime over 1h; refuse long-lived commands")
    if created_at > now + 300:
        raise IntentError("intent created_at too far in the future")

    # Gli intenti sensibili non possono rinunciare alla conferma locale.
    requires_confirmation = bool(raw.get("requires_confirmation")) or (
        spec.permission is Permission.SENSITIVE
    )
    return Intent(
        id=str(raw["id"]),
        type=intent_type,
        payload=copy.deepcopy(payload),
        created_at=created_at,
        expires_at=expires_at,
        source=str(raw.get("source", "jarvis")),
        requires_confirmation=requires_confirmation,
        permission=spec.permission,
    )


def default_bridge_db_path(app_support_dir: str | Path | None = None) -> Path:
    """DB del bridge fuori dal sorgente: Application Support su macOS."""
    base = (
        Path(app_support_dir).expanduser()
        if app_support_dir is not None
        else Path.home() / "Library" / "Application Support" / "JLauncherOS"
    )
    return base / "jarvis_bridge.db"


class IntentLedger:
    """Audit + idempotenza su SQLite. ``:memory:`` è utile nei test."""

    def __init__(self, db_path: str | Path = ":memory:") -> None:
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).expanduser().parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS bridge_intents (
                id TEXT PRIMARY KEY,
                type TEXT NOT NULL,
                source TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                expires_at REAL NOT NULL,
                received_at REAL NOT NULL,
                status TEXT NOT NULL,
                detail TEXT
            )
            """
        )
        self._conn.commit()
        self._lock = threading.Lock()

    async def reserve(self, intent: Intent) -> Optional[str]:
        """Inserisce l'intento; ritorna lo status esistente se è un replay."""
        return await asyncio.to_thread(self._reserve_sync, intent)

    def _reserve_sync(self, intent: Intent) -> Optional[str]:
        with self._lock:
            row = self._conn.execute(
                "SELECT status FROM bridge_intents WHERE id = ?", (intent.id,)
            ).fetchone()
            if row is not None:
                return str(row["status"])
            self._conn.execute(
                """
                INSERT INTO bridge_intents
                    (id, type, source, payload_json, expires_at, received_at, status)
                VALUES (?, ?, ?, ?, ?, ?, 'received')
                """,
                (
                    intent.id,
                    intent.type,
                    intent.source,
                    json.dumps(intent.payload, ensure_ascii=False),
                    intent.expires_at,
                    time.time(),
                ),
            )
            self._conn.commit()
            return None

    async def set_status(self, intent_id: str, status: str, detail: str = "") -> None:
        await asyncio.to_thread(self._set_status_sync, intent_id, status, detail)

    def _set_status_sync(self, intent_id: str, status: str, detail: str = "") -> None:
        with self._lock:
            self._conn.execute(
                "UPDATE bridge_intents SET status = ?, detail = ? WHERE id = ?",
                (status, detail[:1000], intent_id),
            )
            self._conn.commit()

    async def get_pending(self, intent_id: str) -> Optional[Dict[str, Any]]:
        return await asyncio.to_thread(self._get_pending_sync, intent_id)

    def _get_pending_sync(self, intent_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM bridge_intents WHERE id = ?", (intent_id,)
            ).fetchone()
            if row is None or row["status"] != "pending_confirmation":
                return None
            return {
                "id": row["id"],
                "type": row["type"],
                "source": row["source"],
                "payload": json.loads(row["payload_json"]),
                "created_at": row["received_at"],
                "expires_at": row["expires_at"],
                "requires_confirmation": True,
            }

    async def list_pending(self) -> list[Dict[str, Any]]:
        return await asyncio.to_thread(self._list_pending_sync)

    def _list_pending_sync(self) -> list[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, type, source, payload_json, expires_at, received_at
                FROM bridge_intents
                WHERE status = 'pending_confirmation' AND expires_at > ?
                ORDER BY received_at ASC
                """,
                (time.time(),),
            ).fetchall()
            return [
                {
                    "id": row["id"],
                    "type": row["type"],
                    "source": row["source"],
                    "payload": json.loads(row["payload_json"]),
                    "expires_at": row["expires_at"],
                    "received_at": row["received_at"],
                }
                for row in rows
            ]

    def close(self) -> None:
        self._conn.close()


def _sanitize_unihub_result(result: Any) -> Any:
    """Non far uscire dal Mac identificativi e path locali non necessari."""
    if not isinstance(result, dict):
        return result
    clean = copy.deepcopy(result)
    clean.pop("state_path", None)
    state = clean.get("state")
    if isinstance(state, dict):
        student = state.get("student")
        if isinstance(student, dict):
            student.pop("matricola", None)
    return clean


class JarvisBridge:
    """Traduce intenti validati in handler esistenti del router locale."""

    def __init__(self, router: Any, ledger: Optional[IntentLedger] = None) -> None:
        self.router = router
        self.ledger = ledger or IntentLedger()
        self._animation_chunks: Dict[tuple[str, str, str], Dict[int, bytes]] = {}
        self._avatars_dir = Path.home() / "Library" / "Application Support" / "JLauncherOS" / "avatars"

    async def _call_rpc(self, method: str, params: Dict[str, Any]) -> Any:
        handlers = getattr(self.router, "_handlers", {})
        handler: Optional[Callable[..., Awaitable[Any]]] = handlers.get(method)
        if handler is None:
            raise IntentError(f"local RPC handler missing: {method}")
        result = handler(self.router, params)
        if inspect.isawaitable(result):
            result = await result
        if method == "unihub.getState":
            result = _sanitize_unihub_result(result)
        return result

    async def _broadcast(self, method: str, params: Dict[str, Any]) -> None:
        emit = getattr(self.router, "_emit_event", None)
        if emit is not None:
            await emit(method, params)

    async def _execute(self, intent: Intent) -> Any:
        spec = ALLOWLIST[intent.type]
        if spec.rpc_method:
            return await self._call_rpc(spec.rpc_method, intent.payload)

        if intent.type == "state.get":
            result: Dict[str, Any] = {
                "focus": await self._call_rpc("system.getFocusStatus", {}),
            }
            if intent.payload.get("include_led", True):
                result["led"] = await self._call_rpc("iot.led.getStatus", {})
            if intent.payload.get("include_unihub", False):
                result["unihub"] = await self._call_rpc("unihub.getState", {})
            if (
                intent.payload.get("include_ross_requests", True)
                and "ross.getPendingRequests" in getattr(self.router, "_handlers", {})
            ):
                result["ross_requests"] = await self._call_rpc("ross.getPendingRequests", {})
            if intent.payload.get("include_dev_queue", True):
                result["dev_queue"] = await asyncio.to_thread(dev_queue.get_queue_summary)
            return result

        if intent.type == "dev.prompt.enqueue":
            try:
                return await asyncio.to_thread(
                    dev_queue.enqueue_prompt,
                    title=intent.payload["title"],
                    prompt=intent.payload["prompt"],
                    parent_id=intent.payload.get("parent_id"),
                    idempotency_key=intent.payload.get("idempotency_key"),
                    requires_confirmation=bool(intent.payload.get("requires_confirmation", False)),
                    ttl_seconds=int(intent.payload.get("ttl_seconds", dev_queue.DEFAULT_TTL_SECONDS)),
                )
            except dev_queue.DevQueueError as exc:
                raise IntentError(str(exc)) from exc

        if intent.type == "dev.prompt.confirm":
            try:
                job = await asyncio.to_thread(dev_queue.confirm_job, intent.payload["job_id"])
                return {"confirmed": True, "job": job}
            except dev_queue.DevQueueError as exc:
                raise IntentError(str(exc)) from exc

        if intent.type == "dev.screenshot.get_chunk":
            return await asyncio.to_thread(self._read_screenshot_chunk, intent.payload)

        if intent.type == "system.telemetry":
            return {
                "storage": await self._call_rpc("memory.getStorageTelemetry", {}),
                "thermal": await self._call_rpc("memory.getThermalTelemetry", {}),
            }

        if intent.type == "notch.notify":
            await self._broadcast("event.bridge.notification", intent.payload)
            return {"delivered": True}

        if intent.type == "pet.profile.set":
            await asyncio.to_thread(pet_cache.save_profile, intent.payload)
            await self._broadcast("event.bridge.petProfile", intent.payload)
            return {"delivered": True, "profile": intent.payload}

        if intent.type == "pet.avatar.set":
            await asyncio.to_thread(pet_cache.save_avatar, intent.payload)
            await self._broadcast("event.bridge.petAvatar", intent.payload)
            return {"delivered": True, "name": intent.payload["name"]}

        if intent.type == "pet.animation.set":
            return await self._handle_pet_animation(intent.payload)

        if intent.type == "pet.activity.set":
            await self._broadcast("event.bridge.petActivity", intent.payload)
            return {"delivered": True, "activity": intent.payload["activity"]}

        if intent.type == "focus.plan_ready":
            # Proposta, non scrittura diretta in unihub_state.json.
            await self._broadcast("event.bridge.focusPlanReady", intent.payload)
            return {"accepted_as_proposal": True}

        if intent.type == "system.cleanup.propose":
            await self._broadcast(
                "event.bridge.cleanupProposal", intent.payload
            )
            return {"accepted_as_proposal": True, "executed": False}

        raise IntentError(f"intent has no executor: {intent.type}")

    async def submit(self, raw: Dict[str, Any]) -> Dict[str, Any]:
        intent = parse_intent(raw)
        previous_status = await self.ledger.reserve(intent)
        if previous_status is not None:
            return {
                "id": intent.id,
                "status": "duplicate",
                "previous_status": previous_status,
            }

        if intent.requires_confirmation:
            await self.ledger.set_status(intent.id, "pending_confirmation")
            await self._broadcast(
                "event.bridge.confirmationRequested",
                {
                    "id": intent.id,
                    "type": intent.type,
                    "payload": intent.payload,
                    "expires_at": intent.expires_at,
                },
            )
            return {"id": intent.id, "status": "pending_confirmation"}

        return await self._execute_reserved(intent)

    async def _execute_reserved(self, intent: Intent) -> Dict[str, Any]:
        try:
            result = await self._execute(intent)
        except Exception as exc:
            await self.ledger.set_status(intent.id, "failed", str(exc))
            logger.exception("Bridge intent %s (%s) failed", intent.id, intent.type)
            raise
        await self.ledger.set_status(intent.id, "done")
        return {"id": intent.id, "status": "done", "result": result}

    async def confirm(self, intent_id: str) -> Dict[str, Any]:
        """Da chiamare solo dopo conferma esplicita nella UI locale."""
        raw = await self.ledger.get_pending(intent_id)
        if raw is None:
            raise IntentError(f"intent not pending confirmation: {intent_id}")
        intent = parse_intent(raw)
        return await self._execute_reserved(intent)

    async def reject(self, intent_id: str) -> Dict[str, Any]:
        raw = await self.ledger.get_pending(intent_id)
        if raw is None:
            raise IntentError(f"intent not pending confirmation: {intent_id}")
        await self.ledger.set_status(intent_id, "rejected")
        return {"id": intent_id, "status": "rejected"}

    async def _handle_pet_animation(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        agent_id = re.sub(r"[^a-zA-Z0-9_-]", "_", str(payload.get("agent_id") or "default"))[:48]
        variant = str(payload["variant"])
        mime = str(payload["mime"])
        sha256 = str(payload["sha256"]).lower()
        idx = int(payload["chunk_index"])
        total = int(payload["total_chunks"])
        chunk = base64.b64decode(payload["chunk_base64"], validate=True)

        key = (agent_id, variant, sha256)
        bucket = self._animation_chunks.setdefault(key, {})
        bucket[idx] = chunk

        if len(bucket) < total:
            return {"delivered": False, "received_chunks": len(bucket), "total_chunks": total}

        data = b"".join(bucket[i] for i in range(total))
        self._animation_chunks.pop(key, None)

        if len(data) > MAX_ANIMATION_BYTES:
            raise IntentError("pet.animation.set video totale troppo grande")
        magic_ok = (
            (mime == "video/mp4" and b"ftyp" in data[4:12])
            or (mime == "video/webm" and data.startswith(b"\x1a\x45\xdf\xa3"))
        )
        if not magic_ok:
            raise IntentError("pet.animation.set magic bytes video non validi")
        if hashlib.sha256(data).hexdigest() != sha256:
            raise IntentError("pet.animation.set sha256 video non corrispondente")

        ext = "mp4" if mime == "video/mp4" else "webm"
        dest_dir = self._avatars_dir / agent_id
        dest_path = dest_dir / f"{variant}_{sha256[:12]}.{ext}"

        def _write_cache() -> None:
            dest_dir.mkdir(parents=True, exist_ok=True)
            tmp_path = dest_path.with_suffix(f".{ext}.tmp")
            tmp_path.write_bytes(data)
            tmp_path.replace(dest_path)

        await asyncio.to_thread(_write_cache)
        await asyncio.to_thread(pet_cache.save_animation, variant, data, mime, sha256, agent_id)
        data_url = f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
        await self._broadcast(
            "event.bridge.petAnimation",
            {
                "name": payload["name"],
                "agent_id": agent_id,
                "variant": variant,
                "mime": mime,
                "sha256": sha256,
                "bytes": len(data),
                "data_url": data_url,
            },
        )
        return {
            "delivered": True,
            "variant": variant,
            "sha256": sha256,
            "bytes": len(data),
            "cached": True,
        }

    @staticmethod
    def _read_screenshot_chunk(payload: Dict[str, Any]) -> Dict[str, Any]:
        filename = str(payload.get("filename") or "").strip()
        if (
            not filename
            or "/" in filename
            or "\\" in filename
            or ".." in filename
            or not re.fullmatch(r"[A-Za-z0-9._-]+\.(png|jpe?g|webp)", filename, re.IGNORECASE)
        ):
            raise IntentError("filename non valido: solo nomi file immagine in notch-screens/")

        chunk_index = int(payload.get("chunk_index", 0))
        chunk_size = int(payload.get("chunk_size", 32_768))
        if chunk_index < 0 or not (1024 <= chunk_size <= 49_152):
            raise IntentError("chunk_index o chunk_size fuori range (1024..49152)")

        screens_dir = (Path(__file__).resolve().parents[2] / "notch-screens").resolve()
        target = (screens_dir / filename).resolve()
        if target.parent != screens_dir or not target.is_file():
            raise IntentError(f"screenshot non trovato: {filename}")

        data = target.read_bytes()
        if len(data) > 5 * 1024 * 1024:
            raise IntentError("screenshot supera il limite massimo di 5 MiB")

        total_chunks = max(1, (len(data) + chunk_size - 1) // chunk_size)
        if chunk_index >= total_chunks:
            raise IntentError(f"chunk_index {chunk_index} >= total_chunks {total_chunks}")

        start = chunk_index * chunk_size
        chunk = data[start : start + chunk_size]
        ext = target.suffix.lower()
        mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
        return {
            "filename": filename,
            "mime": mime,
            "chunk_index": chunk_index,
            "total_chunks": total_chunks,
            "total_bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "chunk_base64": base64.b64encode(chunk).decode("ascii"),
        }

    @staticmethod
    def capabilities() -> Dict[str, Any]:
        return {
            "intents": {
                name: {
                    "permission": spec.permission.value,
                    "required": sorted(spec.required),
                    "optional": sorted(spec.optional),
                }
                for name, spec in sorted(ALLOWLIST.items())
            }
        }
