# JLauncherOS — Workspace Rules & Linee Guida di Progetto

> [!IMPORTANT]
> **Stack Architetturale Consolidato (Ecosistema a 2 App):**
> - **Hardware & Windowing:** Tauri v2 (Rust) + Cocoa AppKit Dual-Window (`launcher` trasparente + `notch` overlay).
> - **Frontend (`JLauncherOS`):** React 18, TypeScript, Tailwind CSS v4, Lucide React, Framer Motion, Three.js / R3F v8 (lazy-loaded `VinylStage3D`) + Apple Design iOS 27 Spatial Liquid Glass.
> - **Backend Locale (`JLauncherOS`):** Python 3.14 `asyncio` Daemon (`backend/main.py`), WebSocket su `127.0.0.1:8765`, Virtualenv in `backend/venv/`, SQLite WAL + FTS5 BM25 (`memory_engine.py`), Prompterrr AST (`Option+P`), Bojia BLE `0x69 0x96` + FFT 30–140 Hz (`modules/iot/`).
> - **Studio Accademico (`UniHubITPS`):** App desktop web standalone in `/Users/umbertomuscillo/Developer/UniHubITPS` (`bin/launch_unihub.sh`) connessa a `~/University_ITPS/unihub_state.json` e al ponte Focus `ws://127.0.0.1:8765`.

---

## 1. Skill & Linee Guida Operative
1. **Attivazione Skill:** Quando operi in questo repository, applica automaticamente la skill `@~/.gemini/config/skills/jlauncher-engineer/SKILL.md` assieme a `frontend-expert` e `python-expert`.
2. **Catena Ufficiale Design Skill (Aggiornata vNext):** Per qualsiasi attività UI/UX, grafica o widget usa esclusivamente `taste-skill`, `ui-ux-pro-max-skill`, `impeccable`, `liquid-glass-ios27`, `apple-design`, `mobbin` e `figma-implement-motion`. La vecchia skill generica `uiux-designer` è archiviata e non va più usata.
3. **Roadmap di Riferimento:** Ogni richiesta di fase fa riferimento al documento `@master_roadmap_ingegneristica.md`. Prima di implementare, analizza i colli di bottiglia e previeni memory leak e cali di frame rate.
4. **Diff Chirurgiche:** Usa esclusivamente `read_file` (con `StartLine`/`EndLine`) ed `edit_file`. È severamente vietato sovrascrivere file interi con `write_file`.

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

## 5. Contesto Consolidato `Help Memoria`, Carriera Universitaria ITPS & Ecosistema Unificato (Fasi 0–5)
- **Fonte di verità consolidata:** `@docs/sources/JARVIS_v2.4_HELP_MEMORIA_AND_ACADEMIC_HUB_CONSOLIDATION.md`, `@backend/modules/help_memoria/system_academic_hub.py`, `@backend/connectors/esse3_client.py` e `/Users/umbertomuscillo/Developer/UniHubITPS`.
- **Moduli Satellite Fusione Completata:** I vecchi repository satellite (`VisualSpotify`, `AgentZeroFriction`, `jarvis-core`, `progetto gestione led camera`) sono stati interamente unificati in `JLauncherOS` (3D GLSL + LRCLIB Karaoke, Prompterrr AST `Option+P`, Memory WAL FTS5 + Connettori, Bojia BLE `0x69 0x96` + FFT, `AmbientNotchAgent`) e ritirati dal disco.
- **Storage & Thermal Rules:** Il disco APFS (`245.1 GB`) mantiene spazio sano grazie al purge di `com.spotify.client`, `.npm/_cacache`, `DerivedData` e `rust_cargo_target`. Il surriscaldamento CPU è monitorato contro il loop Chromium di `Spotify Helper (Renderer)`.
- **Hub Universitario ITPS (Canale L-Z):** La ex cartella `~/Downloads/Help Memoria` è stata interamente migrata e rimossa; l'unico archivio consolidato è `~/University_ITPS` con stato persistente `~/University_ITPS/unihub_state.json` (1° anno: 21/60 CFU superati con media 28.8, Colizzi Lun/Ven ore 14:00, Discreta L-Z, Linguaggi M-Z, Analisi Vaira 15 teoremi; 2° anno: Prog II Java Esonero 1 superato con 11/16 e 2° Esonero il 15/01/2027 con `8. Ereditarietà.pdf`, Reti Gruppo G34 `RetiCalc-2627-ITPSUniba-G34` pronto per la scadenza TCP 02/12/2026, Basi di Dati SQL01_2026 e Statistica Crismale con 32 PDF + 80 tracce).
