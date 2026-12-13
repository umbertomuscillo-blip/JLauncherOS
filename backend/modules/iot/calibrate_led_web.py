#!/usr/bin/env python3
"""Server locale interattivo per calibrare i colori RGB della striscia LED Bojia."""

import asyncio
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

import websockets

BACKEND_DIR = Path(__file__).resolve().parents[2]
CALIBRATION_FILE = Path(__file__).resolve().parent / ".bojia_calibration.json"
TOKEN_FILE = Path.home() / "Library" / "Application Support" / "JLauncherOS" / "ipc_token"
WS_URL = "ws://127.0.0.1:8765"
PORT = 8787


import subprocess


def _read_ipc_token() -> str:
    env_tok = os.environ.get("JLAUNCHER_IPC_SECRET", "").strip()
    if env_tok:
        return env_tok
    if TOKEN_FILE.exists():
        return TOKEN_FILE.read_text(encoding="utf-8").strip()
    try:
        pids = subprocess.check_output(["pgrep", "-f", "backend/main.py"], text=True).strip().splitlines()
        if pids:
            env_out = subprocess.check_output(["ps", "eww", "-p", pids[0]], text=True)
            for part in env_out.split():
                if part.startswith("JLAUNCHER_IPC_SECRET="):
                    return part.split("=", 1)[1].strip()
    except Exception:
        pass
    return ""


async def _rpc_call(method: str, params: Dict[str, Any] | None = None) -> Dict[str, Any]:
    token = _read_ipc_token()
    async with websockets.connect(WS_URL, open_timeout=3) as ws:
        await ws.send(
            json.dumps(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "system.handshake",
                    "params": {"auth_token": token, "client_version": "calibrator-1.0"},
                }
            )
        )
        auth_raw = await ws.recv()
        auth_res = json.loads(auth_raw)
        if "error" in auth_res:
            raise RuntimeError(f"Handshake fallito: {auth_res['error']}")
        await ws.send(json.dumps({"jsonrpc": "2.0", "id": 2, "method": method, "params": params or {}}))
        raw = await ws.recv()
        return json.loads(raw)


def rpc_sync(method: str, params: Dict[str, Any] | None = None) -> Dict[str, Any]:
    return asyncio.run(_rpc_call(method, params))


HTML_PAGE = """<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Calibrazione Colore LED Bojia · JLauncherOS</title>
<style>
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif; }
  body { margin: 0; background: #090b10; color: #f5f5f7; display: grid; grid-template-columns: 1.15fr 1fr; min-height: 100vh; }
  .preview { display: flex; flex-direction: column; justify-content: space-between; padding: 36px; transition: background-color 0.2s ease; }
  .badge { display: inline-flex; align-items: center; gap: 8px; background: rgba(0,0,0,0.45); backdrop-filter: blur(12px); padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; width: fit-content; }
  .target-title { font-size: 42px; font-weight: 800; text-shadow: 0 2px 18px rgba(0,0,0,0.45); margin: 0; }
  .target-hex { font-size: 18px; opacity: 0.9; font-variant-numeric: tabular-nums; text-shadow: 0 1px 10px rgba(0,0,0,0.45); }
  .panel { padding: 32px; display: flex; flex-direction: column; gap: 20px; border-left: 1px solid rgba(255,255,255,0.1); overflow-y: auto; }
  h2 { margin: 0; font-size: 20px; font-weight: 700; }
  p.sub { margin: 4px 0 0; font-size: 13px; color: rgba(255,255,255,0.65); line-height: 1.45; }
  .slider-group { display: flex; flex-direction: column; gap: 14px; background: rgba(255,255,255,0.04); padding: 18px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08); }
  .row { display: grid; grid-template-columns: 32px 1fr 48px; align-items: center; gap: 12px; }
  .lbl { font-weight: 700; font-size: 14px; }
  .val { text-align: right; font-variant-numeric: tabular-nums; font-size: 14px; font-weight: 600; }
  input[type=range] { width: 100%; height: 8px; cursor: pointer; }
  #r { accent-color: #ff3b30; }
  #g { accent-color: #34c759; }
  #b { accent-color: #0a84ff; }
  .btns { display: flex; gap: 10px; flex-wrap: wrap; }
  button { border: 0; border-radius: 12px; padding: 11px 16px; font-size: 13px; font-weight: 700; cursor: pointer; transition: transform 0.1s, opacity 0.15s; }
  button:active { transform: scale(0.97); }
  .primary { background: #ffd60a; color: #000; }
  .secondary { background: rgba(255,255,255,0.12); color: #fff; }
  .success { background: #30d158; color: #000; width: 100%; padding: 14px; font-size: 15px; }
  .swatches { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
  .swatch { border-radius: 10px; padding: 10px 6px; font-size: 11px; font-weight: 700; text-align: center; cursor: pointer; border: 2px solid transparent; background: rgba(255,255,255,0.06); color: #fff; }
  .swatch.active { border-color: #fff; }
  .swatch.done::after { content: " ✓"; color: #30d158; }
  .dot { width: 16px; height: 16px; border-radius: 999px; margin: 0 auto 6px; border: 1px solid rgba(255,255,255,0.35); }
  .status { font-size: 12.5px; color: #ffd60a; min-height: 18px; }
</style>
</head>
<body>
  <div id="preview" class="preview">
    <div class="badge" id="stepBadge">Colore 1 / 10</div>
    <div>
      <h1 class="target-title" id="targetName">Rosso Puro</h1>
      <div class="target-hex" id="targetHex">#FF0000 · RGB(255, 0, 0)</div>
    </div>
    <div class="badge">Guarda la striscia LED e muovi R/G/B a destra finché combacia con questo schermo</div>
  </div>

  <div class="panel">
    <div>
      <h2>Calibrazione LED Bojia</h2>
      <p class="sub">Audio Sync è messo in pausa durante il test. Ogni valore che imposti viene mandato in RAW (senza filtri) direttamente alla striscia LED.</p>
    </div>

    <div class="swatches" id="swatches"></div>

    <div class="slider-group">
      <div class="row"><span class="lbl" style="color:#ff453a">R</span><input id="r" type="range" min="0" max="255" value="255"><span class="val" id="rv">255</span></div>
      <div class="row"><span class="lbl" style="color:#30d158">G</span><input id="g" type="range" min="0" max="255" value="0"><span class="val" id="gv">0</span></div>
      <div class="row"><span class="lbl" style="color:#0a84ff">B</span><input id="b" type="range" min="0" max="255" value="0"><span class="val" id="bv">0</span></div>
    </div>

    <div class="btns">
      <button class="secondary" onclick="resetToTarget()">Copia RGB schermo</button>
      <button class="primary" onclick="saveCurrentAndNext()">Salva campione e vai avanti →</button>
    </div>

    <div class="status" id="status">Pronto.</div>

    <button class="success" onclick="applyAll()">Applica Calibrazione su JLauncherOS</button>
  </div>

<script>
const TARGETS = [
  { name: "Rosso Puro", rgb: [255, 0, 0] },
  { name: "Arancione", rgb: [255, 85, 0] },
  { name: "Giallo", rgb: [255, 255, 0] },
  { name: "Verde Puro", rgb: [0, 255, 0] },
  { name: "Ciano", rgb: [0, 240, 255] },
  { name: "Blu Elettrico", rgb: [10, 132, 255] },
  { name: "Blu Puro", rgb: [0, 0, 255] },
  { name: "Viola Neon", rgb: [191, 90, 242] },
  { name: "Rosa / Fucsia", rgb: [255, 40, 120] },
  { name: "Bianco", rgb: [255, 255, 255] },
];

let idx = 0;
const saved = {};
let sendTimer = null;

const rEl = document.getElementById("r");
const gEl = document.getElementById("g");
const bEl = document.getElementById("b");
const rvEl = document.getElementById("rv");
const gvEl = document.getElementById("gv");
const bvEl = document.getElementById("bv");
const statusEl = document.getElementById("status");

function toHex(rgb) {
  return "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function renderSwatches() {
  const wrap = document.getElementById("swatches");
  wrap.innerHTML = "";
  TARGETS.forEach((t, i) => {
    const btn = document.createElement("button");
    btn.className = "swatch" + (i === idx ? " active" : "") + (saved[i] ? " done" : "");
    btn.innerHTML = `<div class="dot" style="background:${toHex(t.rgb)}"></div>${t.name.split(" ")[0]}`;
    btn.onclick = () => selectTarget(i);
    wrap.appendChild(btn);
  });
}

function pushRawToLed() {
  const r = Number(rEl.value), g = Number(gEl.value), b = Number(bEl.value);
  rvEl.textContent = r; gvEl.textContent = g; bvEl.textContent = b;
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = setTimeout(() => {
    fetch("/api/raw", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ r, g, b }),
    }).catch(() => {});
  }, 55);
}

function selectTarget(i) {
  idx = i;
  const t = TARGETS[idx];
  const hex = toHex(t.rgb);
  document.getElementById("preview").style.backgroundColor = hex;
  document.getElementById("stepBadge").textContent = `Colore ${idx + 1} / ${TARGETS.length}`;
  document.getElementById("targetName").textContent = t.name;
  document.getElementById("targetHex").textContent = `${hex} · RGB(${t.rgb.join(", ")})`;
  const cur = saved[idx] || t.rgb;
  rEl.value = cur[0]; gEl.value = cur[1]; bEl.value = cur[2];
  renderSwatches();
  pushRawToLed();
}

function resetToTarget() {
  const t = TARGETS[idx].rgb;
  rEl.value = t[0]; gEl.value = t[1]; bEl.value = t[2];
  pushRawToLed();
}

function saveCurrentAndNext() {
  saved[idx] = [Number(rEl.value), Number(gEl.value), Number(bEl.value)];
  statusEl.textContent = `Salvato ${TARGETS[idx].name}: LED(${saved[idx].join(", ")})`;
  if (idx < TARGETS.length - 1) {
    selectTarget(idx + 1);
  } else {
    renderSwatches();
    statusEl.textContent = "Tutti i campioni completati! Clicca 'Applica Calibrazione su JLauncherOS'.";
  }
}

async function applyAll() {
  saved[idx] = [Number(rEl.value), Number(gEl.value), Number(bEl.value)];
  const samples = Object.entries(saved).map(([i, led]) => ({
    name: TARGETS[Number(i)].name,
    target: TARGETS[Number(i)].rgb,
    led,
  }));
  statusEl.textContent = "Salvataggio calibrazione...";
  const res = await fetch("/api/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ samples }),
  });
  const data = await res.json();
  if (data.ok) {
    statusEl.textContent = `✅ Calibrazione salvata (${samples.length} campioni) e caricata subito su JLauncherOS!`;
  } else {
    statusEl.textContent = "❌ Errore salvataggio: " + (data.error || "sconosciuto");
  }
}

[rEl, gEl, bEl].forEach(el => el.addEventListener("input", pushRawToLed));
fetch("/api/prepare", { method: "POST" }).finally(() => selectTarget(0));
</script>
</body>
</html>
"""


class CalibrationHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_json(self, code: int, data: Dict[str, Any]) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        body = HTML_PAGE.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw_body.decode("utf-8") or "{}")
        except Exception:
            payload = {}

        try:
            if self.path == "/api/prepare":
                rpc_sync("iot.led.stopAudioSync", {})
                rpc_sync("iot.led.setPower", {"power": True})
                self._send_json(200, {"ok": True})
            elif self.path == "/api/raw":
                r = int(payload.get("r", 0))
                g = int(payload.get("g", 0))
                b = int(payload.get("b", 0))
                rpc_sync("iot.led.setColor", {"r": r, "g": g, "b": b, "raw": True})
                self._send_json(200, {"ok": True})
            elif self.path == "/api/save":
                samples = payload.get("samples", [])
                CALIBRATION_FILE.write_text(
                    json.dumps({"samples": samples, "gains": [1.0, 0.72, 0.80], "gamma": [1.0, 1.0, 1.0]}, indent=2),
                    encoding="utf-8",
                )
                rpc_sync("iot.led.reloadCalibration", {})
                self._send_json(200, {"ok": True, "count": len(samples)})
            else:
                self._send_json(404, {"ok": False, "error": "not found"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), CalibrationHandler)
    print(f"Calibrazione LED Bojia attiva su http://127.0.0.1:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
