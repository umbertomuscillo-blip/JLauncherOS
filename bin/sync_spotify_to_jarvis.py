#!/usr/bin/env python3
"""Legge lo stato corrente di Spotify su macOS e invia gusti/artisti a JARVIS (ASUS)."""

import json
import os
import subprocess
import urllib.request

JARVIS_ADD_URL = os.environ.get("JARVIS_ADD_URL", "http://100.91.222.62:8765/knowledge/add")


def get_spotify_current() -> dict | None:
    script = '''
    if application "Spotify" is running then
        tell application "Spotify"
            set trackName to name of current track
            set artistName to artist of current track
            set albumName to album of current track
            return trackName & "|||" & artistName & "|||" & albumName
        end tell
    else
        return "NOT_RUNNING"
    end if
    '''
    res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=5)
    out = res.stdout.strip()
    if not out or out == "NOT_RUNNING" or "|||" not in out:
        return None
    track, artist, album = out.split("|||", 2)
    return {"track": track.strip(), "artist": artist.strip(), "album": album.strip()}


def send_fact(content: str, entity: str, category: str = "interessi", source: str = "spotify") -> dict:
    payload = json.dumps({
        "content": content,
        "category": category,
        "entity": entity,
        "source": source,
    }).encode("utf-8")
    req = urllib.request.Request(
        JARVIS_ADD_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> None:
    info = get_spotify_current()
    if not info:
        print("Spotify non è aperto al momento. Apri Spotify e riprova.")
        return
    fact = f"Umberto ascolta su Spotify {info['artist']} (brano: {info['track']}, album: {info['album']})."
    res = send_fact(fact, entity=info["artist"])
    print("Sincronizzato con JARVIS:", fact, res)


if __name__ == "__main__":
    main()
