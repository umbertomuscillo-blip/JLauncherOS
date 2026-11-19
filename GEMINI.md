# JLauncherOS — Workspace Rules & Linee Guida di Progetto

> [!IMPORTANT]
> **Stack Architetturale:**
> - **Hardware & Windowing:** Tauri v2 (Rust) + Cocoa AppKit Dual-Window (`launcher` trasparente + `notch` overlay).
> - **Frontend:** React 18, TypeScript, Tailwind CSS v4, Lucide React, Framer Motion (Target: 60 FPS fluido).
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
1. **Zero Tell Sintetici & Benchmark UI Reali:** Vietati mock grafici finti o classi CSS inventate. Usa icone native estratte da macOS (`.icns` -> PNG) e raccordi fisici per il Notch. Consulta proattivamente `mobbin` per reference UX reali macOS/iOS e usa `figma-implement-motion` per estrarre curve di easing e keyframe fluidi.
2. **Zero Silent Failures:** Nel backend Python e nei comandi Rust, non silenziare mai eccezioni o errori I/O. Usa sempre `logger.error(..., exc_info=True)`.
3. **M4 Edge-First & Zero Leaks:** Tutto deve girare localmente su Apple Silicon senza chiamate cloud esterne. Sfrutta il profiling e `memory-leak-debugging` di Chrome DevTools per garantire assenza di leak e framerate stabile.

---

## 4. Protocollo Multi-Modello, Paperclip Agent Architecture & Token Economy
1. **Gerarchia Operativa Modelli:**
   - **Orchestrator (Argon):** Pianificazione sistemica (`/plan`), decisioni architetturali tra i 3 livelli (Rust, React, Python) e governance dei subagenti.
   - **Execution Models (Gemini 4 Hydrogen / Gemini 3.8 Flash):** Esecuzione chirurgica delle modifiche, implementazione delle diff, fix dei test ed eliminazione dei bug con budget token controllato.
2. **Architettura ad Agenti Specializzati (Paperclip Style):**
   - Vietata la centralizzazione di tutto in un unico mega-prompt o monolite.
   - Ogni dominio di task è isolato in un subagente specializzato con ruoli, tool espliciti e budget token:
     - `SysAdminAgent`: Monitoraggio APFS (`apfs_monitor`), pulizia cache (`spotify_cache`, `npm_cache`, `xcode_derived_data`), Thermal/CPU Watchdog (`Spotify Helper (Renderer)` runaway detector), uninstaller e windowing.
     - `UniStemAgent`: Pipeline didattica accademica ITPS (Canale L-Z, 1° e 2° anno, Gruppo G34 Reti, Kit Esami Colizzi/Boffoli/Vaira consolidati in `~/University_ITPS`) e sintesi "Zero-Presunzioni".
     - `CodeDevAgent`: Compilazione, self-healing e test runner M4.
     - `SocialScoutAgent`: Ingestione reel/tiktok, estrazione idee e transcript via M4/`yt-dlp`.
     - `WZBusinessAgent`: Bridge WhatsApp Business (Cloud API / Baileys) con messaggistica interattiva.
     - `AmbientNotchAgent`: Controllo Dynamic Island, Vinyl Studio e audio focus.
3. **Anti-Loop & Rigida Token Economy:**
   - Vietati cicli ciechi di retry. Se un comando/build fallisce 2 volte per la stessa ragione, fermarsi e diagnosticare la causa radice.
   - Usare sempre `read_file` con `StartLine` ed `EndLine` (massimo 120 righe) anziché scaricare file interi.
   - Priorità assoluta al routing deterministico locale M4 a costo 0 token prima di invocare chiamate LLM cloud.

---

## 5. Contesto Consolidato `Help Memoria` & Carriera Universitaria ITPS (`v2.4`)
- **Fonte di verità consolidata:** `@docs/sources/JARVIS_v2.4_HELP_MEMORIA_AND_ACADEMIC_HUB_CONSOLIDATION.md` e `@backend/modules/help_memoria/system_academic_hub.py`.
- **Storage & Thermal Rules:** Il disco APFS (`245.1 GB`) mantiene `~78 GB` liberi grazie al purge di `com.spotify.client`, `.npm/_cacache` e `DerivedData`. Il surriscaldamento CPU è monitorato contro il loop Chromium di `Spotify Helper (Renderer)`.
- **Hub Universitario ITPS (Canale L-Z):** La ex cartella `~/Downloads/Help Memoria` è stata interamente migrata e rimossa; l'unico archivio consolidato è `~/University_ITPS` (1° anno: 21/60 CFU superati con media 28.8, Colizzi Lun/Ven ore 14:00, Discreta L-Z, Linguaggi M-Z, Analisi Vaira; 2° anno: Prog II Java Esonero 1 superato con 11/16 e 2° Esonero il 15/01/2027 con `8. Ereditarietà.pdf`, Reti Gruppo G34 `RetiCalc-2627-ITPSUniba-G34` con codice C `client-TCP_G34`/`serverTCP_G34` pronto per la scadenza TCP 02/12/2026, Basi di Dati SQL01_2026 e Statistica Crismale con 32 PDF + 80 tracce).
