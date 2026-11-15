# JLauncherOS — Workspace Rules & Linee Guida di Progetto

> [!IMPORTANT]
> **Stack Architetturale:**
> - **Hardware & Windowing:** Tauri v2 (Rust) + Cocoa AppKit Dual-Window (`launcher` trasparente + `notch` overlay).
> - **Frontend:** React 18, TypeScript, Tailwind CSS v4, Lucide React, Framer Motion (Target: 120 FPS ProMotion).
> - **Backend Locale:** Python 3.12 `asyncio` Daemon (`backend/main.py`), WebSocket su `127.0.0.1:8765`, Virtualenv in `backend/venv/`.

---

## 1. Skill & Linee Guida Operative
1. **Attivazione Skill:** Quando operi in questo repository, applica automaticamente la skill `@~/.gemini/config/skills/jlauncher-engineer/SKILL.md` assieme a `frontend-expert` e `python-expert`.
2. **Roadmap di Riferimento:** Ogni richiesta di fase fa riferimento al documento `@master_roadmap_ingegneristica.md`. Prima di implementare, analizza i colli di bottiglia e previeni memory leak e cali di frame rate.
3. **Diff Chirurgiche:** Usa esclusivamente `read_file` (con `StartLine`/`EndLine`) ed `edit_file`. È severamente vietato sovrascrivere file interi con `write_file`.

---

## 2. Comandi di Esecuzione & Test
- **Avvio Sviluppo Unificato:** `./bin/dev.sh` (gestisce venv Python e Tauri dev).
- **Verifica Compilazione Frontend:** `npm run build` (deve completarsi senza errori di tipizzazione TypeScript).
- **Test Backend:** `./backend/venv/bin/pytest tests/`.
- **Prevenzione Conflitti:** Prima di testare nuove finestre o comandi Tauri, assicurati che non vi siano istanze obsolete in background (`pkill -f jlauncheros 2>/dev/null || true`).

---

## 3. Regole Tecniche di Implementazione
1. **Zero Tell Sintetici & Benchmark UI Reali:** Vietati mock grafici finti o classi CSS inventate. Usa icone native estratte da macOS (`.icns` -> PNG) e raccordi fisici per il Notch. Consulta proattivamente `mobbin` per reference UX reali macOS/iOS e usa `figma-implement-motion` per estrarre curve di easing e keyframe a 120 FPS.
2. **Zero Silent Failures:** Nel backend Python e nei comandi Rust, non silenziare mai eccezioni o errori I/O. Usa sempre `logger.error(..., exc_info=True)`.
3. **M4 Edge-First & Zero Leaks:** Tutto deve girare localmente su Apple Silicon senza chiamate cloud esterne. Sfrutta il profiling e `memory-leak-debugging` di Chrome DevTools per garantire assenza di leak e framerate stabile.
