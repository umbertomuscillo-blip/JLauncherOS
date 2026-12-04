#!/usr/bin/env python3
"""Sincronizza Calendar, Reminders, Obsidian Vault, README progetti e Skill personali verso JARVIS (ASUS)."""

import json
import os
import subprocess
import urllib.request
from pathlib import Path

JARVIS_INGEST_URL = os.environ.get("JARVIS_INGEST_URL", "http://100.91.222.62:8765/knowledge/ingest")
JARVIS_ADD_URL = os.environ.get("JARVIS_ADD_URL", "http://100.91.222.62:8765/knowledge/add")


def post_json(url: str, data: dict) -> dict:
    payload = json.dumps(data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def sync_skills_and_readmes() -> int:
    count = 0
    skills_dir = Path.home() / ".gemini" / "config" / "skills"
    if skills_dir.exists():
        skill_names = [p.parent.name for p in skills_dir.glob("*/SKILL.md")]
        if skill_names:
            fact = f"Umberto ha configurato le seguenti skill personali per il suo workflow di sviluppo: {', '.join(sorted(skill_names))}."
            post_json(JARVIS_ADD_URL, {"content": fact, "category": "progetti", "entity": "Skills Personali", "source": "mac_skills"})
            count += 1

    for root in (Path.home() / "Developer", Path.home() / "Downloads"):
        if not root.exists():
            continue
        for readme in root.glob("*/README.md"):
            proj = readme.parent.name
            text = readme.read_text(encoding="utf-8", errors="ignore")[:1500]
            if text.strip():
                post_json(JARVIS_INGEST_URL, {"text": f"PROGETTO {proj} (README.md):\n{text}", "source": f"readme:{proj}"})
                count += 1
    return count


def sync_obsidian() -> int:
    vault = Path.home() / "Developer" / "Obsidian_Vault"
    if not vault.exists():
        return 0
    count = 0
    for md in list(vault.rglob("*.md"))[:15]:
        text = md.read_text(encoding="utf-8", errors="ignore")[:1500]
        if text.strip():
            post_json(JARVIS_INGEST_URL, {"text": f"NOTA OBSIDIAN ({md.name}):\n{text}", "source": f"obsidian:{md.name}"})
            count += 1
    return count


def sync_reminders() -> int:
    script = 'tell application "Reminders" to get name of every reminder whose completed is false'
    try:
        res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=8)
        out = res.stdout.strip()
        if out:
            post_json(JARVIS_ADD_URL, {"content": f"Promemoria attivi di Umberto su Apple Reminders: {out[:600]}", "category": "abitudini", "entity": "Apple Reminders", "source": "mac_reminders"})
            return 1
    except Exception:
        pass
    return 0


def main() -> None:
    s = sync_skills_and_readmes()
    o = sync_obsidian()
    r = sync_reminders()
    print(f"Sync completata -> Skills/README: {s}, Obsidian: {o}, Reminders: {r}")


if __name__ == "__main__":
    main()
