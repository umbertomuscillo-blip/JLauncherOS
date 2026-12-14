"""Cache locale persistente per profilo, avatar e animazioni Ross/Muse."""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import tempfile
import time
from pathlib import Path
from typing import Any, Dict, Optional

logger = logging.getLogger("jlauncheros.pet_cache")

_TEST_PET_CACHE_DIR: Optional[Path] = None


def get_pet_cache_root() -> Path:
    """Ritorna la directory root della cache pet (isolata su tmp durante pytest)."""
    global _TEST_PET_CACHE_DIR
    if os.environ.get("PYTEST_CURRENT_TEST"):
        if _TEST_PET_CACHE_DIR is None:
            _TEST_PET_CACHE_DIR = Path(tempfile.mkdtemp(prefix="jlauncheros_pet_cache_"))
        return _TEST_PET_CACHE_DIR
    return Path.home() / "Library" / "Application Support" / "com.jarvis.jlauncheros" / "pet_cache"


def _sanitize_agent_id(agent_id: Optional[str]) -> str:
    raw = str(agent_id or "ross").strip().lower()
    cleaned = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in raw)
    return cleaned or "ross"


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _atomic_write_json(path: Path, payload: Dict[str, Any]) -> None:
    encoded = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    _atomic_write_bytes(path, encoded)


def _read_manifest(agent_dir: Path, agent_id: str) -> Dict[str, Any]:
    manifest_path = agent_dir / "manifest.json"
    if manifest_path.exists():
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("agent_id", agent_id)
                data.setdefault("version", 1)
                data.setdefault("animations", {})
                return data
        except Exception as exc:
            logger.error("Errore lettura manifest pet_cache (%s): %s", manifest_path, exc, exc_info=True)
    return {
        "agent_id": agent_id,
        "version": 1,
        "updated_at": time.time(),
        "profile": None,
        "avatar_file": None,
        "animations": {},
    }


def _decode_data_url_or_b64(raw: str) -> tuple[bytes, str]:
    text = raw.strip()
    mime = "application/octet-stream"
    if text.startswith("data:") and "," in text:
        header, b64_part = text.split(",", 1)
        if ";" in header:
            mime = header[5:].split(";", 1)[0] or mime
        return base64.b64decode(b64_part, validate=True), mime
    return base64.b64decode(text, validate=True), mime


def _encode_data_url(data: bytes, mime: str) -> str:
    b64 = base64.b64encode(data).decode("ascii")
    return f"data:{mime};base64,{b64}"


def save_profile(payload: Dict[str, Any]) -> Dict[str, Any]:
    agent_id = _sanitize_agent_id(payload.get("agent_id") or payload.get("name"))
    agent_dir = get_pet_cache_root() / agent_id
    manifest = _read_manifest(agent_dir, agent_id)
    profile_copy = dict(payload)
    manifest["profile"] = profile_copy
    manifest["updated_at"] = time.time()
    avatar_url = payload.get("avatar_data_url")
    if isinstance(avatar_url, str) and avatar_url.strip():
        try:
            raw_bytes, mime = _decode_data_url_or_b64(avatar_url)
            ext = "png" if "png" in mime else "webp" if "webp" in mime else "jpg"
            avatar_name = f"avatar.{ext}"
            _atomic_write_bytes(agent_dir / avatar_name, raw_bytes)
            manifest["avatar_file"] = avatar_name
            manifest["avatar_mime"] = mime
            manifest["avatar_sha256"] = hashlib.sha256(raw_bytes).hexdigest()
        except Exception as exc:
            logger.error("Errore salvataggio avatar da profile (%s): %s", agent_id, exc, exc_info=True)
    _atomic_write_json(agent_dir / "manifest.json", manifest)
    _atomic_write_json(get_pet_cache_root() / "active.json", {"agent_id": agent_id, "updated_at": time.time()})
    return manifest


def save_avatar(payload: Dict[str, Any]) -> Dict[str, Any]:
    agent_id = _sanitize_agent_id(payload.get("agent_id") or payload.get("name"))
    agent_dir = get_pet_cache_root() / agent_id
    manifest = _read_manifest(agent_dir, agent_id)
    avatar_url = payload.get("avatar_data_url") or payload.get("data_url")
    if isinstance(avatar_url, str) and avatar_url.strip():
        raw_bytes, mime = _decode_data_url_or_b64(avatar_url)
        ext = "png" if "png" in mime else "webp" if "webp" in mime else "jpg"
        avatar_name = f"avatar.{ext}"
        _atomic_write_bytes(agent_dir / avatar_name, raw_bytes)
        manifest["avatar_file"] = avatar_name
        manifest["avatar_mime"] = mime
        manifest["avatar_sha256"] = hashlib.sha256(raw_bytes).hexdigest()
    if isinstance(manifest.get("profile"), dict):
        manifest["profile"]["name"] = payload.get("name", manifest["profile"].get("name"))
    else:
        manifest["profile"] = {"name": payload.get("name", "Ross")}
    manifest["updated_at"] = time.time()
    _atomic_write_json(agent_dir / "manifest.json", manifest)
    _atomic_write_json(get_pet_cache_root() / "active.json", {"agent_id": agent_id, "updated_at": time.time()})
    return manifest


def save_animation(
    state: str,
    raw_bytes: bytes,
    mime: str = "video/mp4",
    expected_sha256: Optional[str] = None,
    agent_id: Optional[str] = None,
) -> Dict[str, Any]:
    safe_agent = _sanitize_agent_id(agent_id)
    agent_dir = get_pet_cache_root() / safe_agent
    manifest = _read_manifest(agent_dir, safe_agent)
    actual_sha256 = hashlib.sha256(raw_bytes).hexdigest()
    if expected_sha256 and actual_sha256 != expected_sha256.lower():
        raise ValueError(f"Hash mismatch per animazione {state}: atteso {expected_sha256}, ottenuto {actual_sha256}")
    ext = "webm" if "webm" in mime else "mp4"
    filename = f"anim_{state}.{ext}"
    _atomic_write_bytes(agent_dir / filename, raw_bytes)
    animations = manifest.setdefault("animations", {})
    prev = animations.get(state) if isinstance(animations.get(state), dict) else {}
    version = int(prev.get("version", 0)) + 1
    animations[state] = {
        "file": filename,
        "mime": mime,
        "sha256": actual_sha256,
        "version": version,
        "updated_at": time.time(),
    }
    manifest["updated_at"] = time.time()
    _atomic_write_json(agent_dir / "manifest.json", manifest)
    _atomic_write_json(get_pet_cache_root() / "active.json", {"agent_id": safe_agent, "updated_at": time.time()})
    return manifest


def get_cached_state(agent_id: Optional[str] = None) -> Dict[str, Any]:
    root = get_pet_cache_root()
    if not agent_id:
        active_path = root / "active.json"
        if active_path.exists():
            try:
                active_data = json.loads(active_path.read_text(encoding="utf-8"))
                agent_id = active_data.get("agent_id")
            except Exception:
                agent_id = None
    safe_agent = _sanitize_agent_id(agent_id)
    agent_dir = root / safe_agent
    if not (agent_dir / "manifest.json").exists():
        if not os.environ.get("PYTEST_CURRENT_TEST"):
            legacy_dir = Path.home() / "Library" / "Application Support" / "JLauncherOS" / "avatars" / "default"
            if legacy_dir.is_dir():
                legacy_anims: Dict[str, str] = {}
                mp4s = sorted(legacy_dir.glob("*.mp4"), key=lambda p: p.stat().st_mtime)
                for fpath in mp4s:
                    variant = fpath.stem.split("_", 1)[0].lower()
                    if variant:
                        try:
                            legacy_anims[variant] = _encode_data_url(fpath.read_bytes(), "video/mp4")
                        except Exception as exc:
                            logger.error("Errore lettura legacy avatar (%s): %s", fpath, exc, exc_info=True)
                if legacy_anims:
                    return {
                        "agent_id": safe_agent,
                        "profile": {"name": "Ross"},
                        "animations": legacy_anims,
                        "version": 1,
                    }
        return {"agent_id": safe_agent, "profile": None, "animations": {}}
    manifest = _read_manifest(agent_dir, safe_agent)
    profile = dict(manifest["profile"]) if isinstance(manifest.get("profile"), dict) else None
    avatar_file = manifest.get("avatar_file")
    if isinstance(avatar_file, str) and (agent_dir / avatar_file).exists():
        try:
            avatar_bytes = (agent_dir / avatar_file).read_bytes()
            avatar_url = _encode_data_url(avatar_bytes, manifest.get("avatar_mime") or "image/png")
            if profile is None:
                profile = {"name": "Ross"}
            profile["avatar_data_url"] = avatar_url
        except Exception as exc:
            logger.error("Errore lettura avatar cached (%s): %s", safe_agent, exc, exc_info=True)
    animations_out: Dict[str, str] = {}
    raw_anims = manifest.get("animations")
    if isinstance(raw_anims, dict):
        for state, meta in raw_anims.items():
            if not isinstance(meta, dict):
                continue
            fname = meta.get("file")
            if not isinstance(fname, str):
                continue
            fpath = agent_dir / fname
            if not fpath.exists():
                continue
            try:
                clip_bytes = fpath.read_bytes()
                expected = meta.get("sha256")
                if isinstance(expected, str) and hashlib.sha256(clip_bytes).hexdigest() != expected:
                    logger.error("Hash corrotto in cache per %s/%s", safe_agent, state)
                    continue
                animations_out[state] = _encode_data_url(clip_bytes, meta.get("mime") or "video/mp4")
            except Exception as exc:
                logger.error("Errore lettura animazione cached (%s/%s): %s", safe_agent, state, exc, exc_info=True)
    return {
        "agent_id": safe_agent,
        "profile": profile,
        "animations": animations_out,
        "version": manifest.get("version", 1),
    }
