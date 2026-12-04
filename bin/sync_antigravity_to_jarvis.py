#!/usr/bin/env python3
"""Invia le conversazioni Antigravity della giornata a JARVIS (ASUS via Tailscale)."""

import json
import os
import urllib.request
from datetime import datetime, date
from pathlib import Path

JARVIS_INGEST_URL = os.environ.get("JARVIS_INGEST_URL", "http://100.91.222.62:8765/knowledge/ingest")
BRAIN_DIR = Path.home() / ".gemini" / "antigravity" / "brain"
STATE_FILE = Path.home() / ".gemini" / "antigravity" / "jarvis_sync_state.json"


def load_synced() -> set[str]:
    if STATE_FILE.exists():
        try:
            return set(json.loads(STATE_FILE.read_text(encoding="utf-8")).get("synced", []))
        except Exception:
            pass
    return set()


def save_synced(synced: set[str]) -> None:
    STATE_FILE.write_text(json.dumps({"synced": sorted(synced)}, indent=2), encoding="utf-8")


def main() -> None:
    if not BRAIN_DIR.exists():
        print("Brain dir non trovata:", BRAIN_DIR)
        return

    today = date.today()
    synced = load_synced()
    new_synced = set(synced)
    sent_count = 0

    for transcript in BRAIN_DIR.glob("*/.system_generated/logs/transcript.jsonl"):
        conv_id = transcript.parents[2].name
        mtime = datetime.fromtimestamp(transcript.stat().st_mtime).date()
        key = f"{conv_id}:{mtime.isoformat()}"
        if mtime != today or key in synced:
            continue

        lines = []
        for raw in transcript.read_text(encoding="utf-8", errors="ignore").splitlines():
            try:
                ev = json.loads(raw)
            except Exception:
                continue
            role = ev.get("role") or ev.get("author") or ""
            text = ev.get("text") or ev.get("content") or ""
            if isinstance(text, str) and text.strip() and role in ("user", "model", "assistant"):
                lines.append(f"{role}: {text.strip()[:500]}")

        if not lines:
            continue

        payload = json.dumps({"text": "\n".join(lines[-40:]), "source": "antigravity"}).encode("utf-8")
        req = urllib.request.Request(
            JARVIS_INGEST_URL,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                print(conv_id, resp.read().decode("utf-8"))
                new_synced.add(key)
                sent_count += 1
        except Exception as exc:
            print(f"Errore invio {conv_id}: {exc}")

    save_synced(new_synced)
    print(f"Sincronizzate {sent_count} conversazioni Antigravity.")


if __name__ == "__main__":
    main()
