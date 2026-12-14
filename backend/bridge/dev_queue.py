"""Coda locale atomica e tipizzata per la comunicazione Ross <-> Antigravity.

Salva i prompt in ~/Library/Application Support/JLauncherOS/dev_queue/queue.json
con file lock (fcntl.flock) e scrittura atomica (tmp -> fsync -> os.replace).
"""

from __future__ import annotations

import fcntl
import json
import os
import re
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

MAX_JOBS = 50
MAX_TITLE_LEN = 160
MAX_PROMPT_LEN = 16_000
DEFAULT_TTL_SECONDS = 86_400  # 24 ore
STALE_RUNNING_SECONDS = 1_800  # 30 minuti senza heartbeat
DEDUP_WINDOW_SECONDS = 300  # 5 minuti

SECRET_PATTERNS = (
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\b(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z\-_]{20,})\b"),
    re.compile(r"\b(JLAUNCHER_BRIDGE_SECRET|JLAUNCHER_IPC_SECRET)\s*=\s*\S+"),
)


class DevQueueError(ValueError):
    """Errore di validazione o stato della coda dev."""


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


def _parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def _default_queue_dir() -> Path:
    override = os.environ.get("JLAUNCHER_DEV_QUEUE_DIR")
    if override:
        return Path(override).expanduser()
    return Path.home() / "Library" / "Application Support" / "JLauncherOS" / "dev_queue"


def _contains_secret(text: str) -> bool:
    return any(pat.search(text) for pat in SECRET_PATTERNS)


def _sanitize_text(text: str, max_len: int) -> str:
    cleaned = text.strip()
    for pat in SECRET_PATTERNS:
        cleaned = pat.sub("[REDACTED]", cleaned)
    if len(cleaned) > max_len:
        return cleaned[: max_len - 3] + "..."
    return cleaned


def _sanitize_report(report: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "summary": _sanitize_text(str(report.get("summary") or ""), 2000),
        "files_modified": [str(x)[:260] for x in (report.get("files_modified") or [])[:50]],
        "tests": _sanitize_text(str(report.get("tests") or ""), 300),
        "build": _sanitize_text(str(report.get("build") or ""), 300),
        "screenshots": [str(x)[:300] for x in (report.get("screenshots") or [])[:10]],
        "verified": [_sanitize_text(str(x), 300) for x in (report.get("verified") or [])[:20]],
        "hypotheses": [_sanitize_text(str(x), 300) for x in (report.get("hypotheses") or [])[:10]],
        "questions": [_sanitize_text(str(x), 400) for x in (report.get("questions") or [])[:10]],
        "commit_hash": str(report["commit_hash"])[:64] if report.get("commit_hash") else None,
        "error_message": _sanitize_text(str(report["error_message"]), 500)
        if report.get("error_message")
        else None,
    }


@contextmanager
def _locked_queue(queue_dir: Optional[Path] = None) -> Iterator[Dict[str, Any]]:
    qdir = queue_dir or _default_queue_dir()
    qdir.mkdir(parents=True, exist_ok=True)
    lock_path = qdir / "queue.lock"
    data_path = qdir / "queue.json"
    tmp_path = qdir / "queue.json.tmp"

    with open(lock_path, "a+", encoding="utf-8") as lock_file:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        try:
            if data_path.exists():
                try:
                    state = json.loads(data_path.read_text(encoding="utf-8"))
                    if not isinstance(state, dict) or not isinstance(state.get("jobs"), list):
                        state = {"version": 1, "jobs": []}
                except json.JSONDecodeError:
                    state = {"version": 1, "jobs": []}
            else:
                state = {"version": 1, "jobs": []}

            yield state

            payload = json.dumps(state, ensure_ascii=False, indent=2)
            with open(tmp_path, "w", encoding="utf-8") as tmp_file:
                tmp_file.write(payload)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            os.replace(tmp_path, data_path)
        finally:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def _recover_and_expire(jobs: List[Dict[str, Any]], now: datetime) -> None:
    for job in jobs:
        status = job.get("status")
        if status == "running":
            updated = _parse_iso(job.get("updated_at"))
            if updated and (now - updated).total_seconds() > STALE_RUNNING_SECONDS:
                if int(job.get("attempt", 0)) < int(job.get("max_attempts", 2)):
                    job["status"] = "pending"
                    job["updated_at"] = _iso(now)
                else:
                    job["status"] = "error"
                    job["updated_at"] = _iso(now)
                    job.setdefault("report", {})["error_message"] = (
                        "Timeout/crash durante esecuzione (nessun heartbeat > 30 min)"
                    )
        elif status in {"pending", "blocked"}:
            expires = _parse_iso(job.get("expires_at"))
            if expires and now > expires:
                job["status"] = "expired"
                job["updated_at"] = _iso(now)


def _prune_jobs(jobs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    if len(jobs) <= MAX_JOBS:
        return jobs
    active = [j for j in jobs if j.get("status") in {"pending", "running", "blocked", "needs_input"}]
    terminal = [j for j in jobs if j not in active]
    keep_terminal = max(0, MAX_JOBS - len(active))
    return active + terminal[-keep_terminal:]


def enqueue_prompt(
    *,
    title: str,
    prompt: str,
    parent_id: Optional[str] = None,
    idempotency_key: Optional[str] = None,
    requires_confirmation: bool = False,
    ttl_seconds: int = DEFAULT_TTL_SECONDS,
    queue_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    clean_title = (title or "").strip()
    clean_prompt = (prompt or "").strip()
    if not clean_title or len(clean_title) > MAX_TITLE_LEN:
        raise DevQueueError(f"title obbligatorio (max {MAX_TITLE_LEN} caratteri)")
    if not clean_prompt or len(clean_prompt) > MAX_PROMPT_LEN:
        raise DevQueueError(f"prompt obbligatorio (max {MAX_PROMPT_LEN} caratteri)")
    if _contains_secret(clean_title) or _contains_secret(clean_prompt):
        raise DevQueueError("prompt rifiutato: contiene possibili secret")
    if not (60 <= int(ttl_seconds) <= 7 * 86_400):
        raise DevQueueError("ttl_seconds fuori range (60..604800)")

    now = _now()
    with _locked_queue(queue_dir) as state:
        jobs: List[Dict[str, Any]] = state["jobs"]
        _recover_and_expire(jobs, now)

        for existing in jobs:
            if idempotency_key and existing.get("idempotency_key") == idempotency_key:
                if existing.get("status") in {"pending", "running", "blocked", "needs_input"}:
                    return {"job": existing, "deduplicated": True}
            if (
                existing.get("title") == clean_title
                and existing.get("prompt") == clean_prompt
                and existing.get("status") in {"pending", "running", "blocked"}
            ):
                created = _parse_iso(existing.get("created_at"))
                if created and (now - created).total_seconds() <= DEDUP_WINDOW_SECONDS:
                    return {"job": existing, "deduplicated": True}

        if parent_id:
            parent = next((j for j in jobs if j.get("id") == parent_id), None)
            if not parent:
                raise DevQueueError(f"parent_id non trovato: {parent_id}")
            if parent.get("status") == "needs_input":
                parent["status"] = "resumed"
                parent["updated_at"] = _iso(now)

        job = {
            "id": str(uuid.uuid4()),
            "parent_id": parent_id,
            "idempotency_key": idempotency_key,
            "title": clean_title,
            "prompt": clean_prompt,
            "requires_confirmation": bool(requires_confirmation),
            "confirmed": not bool(requires_confirmation),
            "status": "blocked" if requires_confirmation else "pending",
            "attempt": 0,
            "max_attempts": 2,
            "created_at": _iso(now),
            "updated_at": _iso(now),
            "expires_at": _iso(now + timedelta(seconds=int(ttl_seconds))),
            "report": None,
        }
        jobs.append(job)
        state["jobs"] = _prune_jobs(jobs)
        return {"job": job, "deduplicated": False}


def confirm_job(job_id: str, queue_dir: Optional[Path] = None) -> Dict[str, Any]:
    now = _now()
    with _locked_queue(queue_dir) as state:
        jobs: List[Dict[str, Any]] = state["jobs"]
        _recover_and_expire(jobs, now)
        job = next((j for j in jobs if j.get("id") == job_id), None)
        if not job:
            raise DevQueueError(f"job non trovato: {job_id}")
        if job.get("status") != "blocked":
            raise DevQueueError(f"job {job_id} non è in stato blocked (stato: {job.get('status')})")
        job["confirmed"] = True
        job["status"] = "pending"
        job["updated_at"] = _iso(now)
        return job


def claim_next_job(queue_dir: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    now = _now()
    with _locked_queue(queue_dir) as state:
        jobs: List[Dict[str, Any]] = state["jobs"]
        _recover_and_expire(jobs, now)
        if any(j.get("status") == "running" for j in jobs):
            return None
        for job in jobs:
            if job.get("status") == "pending":
                job["status"] = "running"
                job["attempt"] = int(job.get("attempt", 0)) + 1
                job["updated_at"] = _iso(now)
                return job
        return None


def heartbeat_job(job_id: str, queue_dir: Optional[Path] = None) -> bool:
    now = _now()
    with _locked_queue(queue_dir) as state:
        for job in state["jobs"]:
            if job.get("id") == job_id and job.get("status") == "running":
                job["updated_at"] = _iso(now)
                return True
        return False


def complete_job(
    job_id: str,
    *,
    status: str,
    report: Dict[str, Any],
    queue_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    if status not in {"done", "needs_input", "error"}:
        raise DevQueueError(f"stato finale non valido: {status}")
    now = _now()
    sanitized = _sanitize_report(report)
    with _locked_queue(queue_dir) as state:
        jobs: List[Dict[str, Any]] = state["jobs"]
        job = next((j for j in jobs if j.get("id") == job_id), None)
        if not job:
            raise DevQueueError(f"job non trovato: {job_id}")
        job["status"] = status
        job["updated_at"] = _iso(now)
        job["report"] = sanitized

        parent_id = job.get("parent_id")
        if parent_id:
            parent = next((j for j in jobs if j.get("id") == parent_id), None)
            if parent and parent.get("status") in {"needs_input", "resumed", "running"}:
                parent["status"] = status
                parent["updated_at"] = _iso(now)
        return job


def get_queue_summary(limit: int = 10, queue_dir: Optional[Path] = None) -> Dict[str, Any]:
    now = _now()
    with _locked_queue(queue_dir) as state:
        jobs: List[Dict[str, Any]] = state["jobs"]
        _recover_and_expire(jobs, now)
        counts: Dict[str, int] = {}
        for j in jobs:
            st = str(j.get("status", "unknown"))
            counts[st] = counts.get(st, 0) + 1
        recent = [
            {
                "id": j.get("id"),
                "parent_id": j.get("parent_id"),
                "title": j.get("title"),
                "status": j.get("status"),
                "attempt": j.get("attempt"),
                "requires_confirmation": j.get("requires_confirmation"),
                "created_at": j.get("created_at"),
                "updated_at": j.get("updated_at"),
                "report": j.get("report"),
            }
            for j in jobs[-max(1, min(limit, 20)) :]
        ]
        return {"counts": counts, "recent": list(reversed(recent))}
