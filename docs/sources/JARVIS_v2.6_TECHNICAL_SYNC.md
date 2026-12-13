# 📦 RELEASE SOURCE: JARVIS v2.6 — Sync Tecnico Completo & Snapshot UI (Dicembre 2026)
**Data Release:** 2026-12-09 | **Versione Precedente:** v2.5 | **Target:** Knowledge Base Gemini (Architettura + IPC + UI)

---

## 1. Architettura Multi-Processo & Tri-Window Tauri v2
JLauncherOS opera come ecosistema nativo Apple Silicon M4 composto da tre layer accoppiati a latenza sub-millisecondo:

1. **Layer Host & Windowing (`src-tauri/src/`):**
   - **Tri-Window AppKit (`window_manager.rs`, `notch_detector.rs`):** Finestre indipendenti `launcher` (`AppLauncher.tsx`), `notch` (`AppNotch.tsx`) e `dock` (`AppDock.tsx`), con rilevamento geometrico della notch hardware macOS e gestione focus/trasparenza.
   - **Media & Hardware Bridges:** `media_system_bridge.rs` + `media_animated_artwork.rs` per NowPlaying/Artwork animato, `hardware_monitor.rs` per telemetria M4, `app_indexer.rs` per estrazione icone `.icns -> PNG`, `gestures_hotkeys.rs` per shortcut globali (`Option+P`), `sidecar_manager.rs` per supervisione del demone Python.

2. **Layer Frontend (`src/`):**
   - **React 18 + TypeScript + Tailwind CSS v4 + Framer Motion:** Design system Apple iOS 27 Spatial Liquid Glass (`120 FPS ProMotion`).
   - **Cross-Window State:** `useShellSharedStore.ts` e `usePreferencesStore.ts` sincronizzano lo stato tra `launcher`, `notch` e `dock`; `VisibilityPauseContext` sospende il rendering pesante quando le finestre sono nascoste.
   - **3D & Audio:** `VinylStage3D` (Three.js / R3F v8 lazy-loaded) con shader GLSL e LRCLIB Karaoke.

3. **Layer Backend (`backend/` — Python 3.14 `asyncio`):**
   - **WebSocket JSON-RPC 2.0 (`127.0.0.1:8765`):** Server asincrono con `memory_engine.py` (SQLite WAL + FTS5 BM25), `agent_org.py` (orchestrazione Paperclip multi-agente) e handler modulari in `backend/core/handlers/`.
   - **Moduli Integrati:** `help_memoria` (APFS monitor, disk cleaner, `system_academic_hub.py`), `prompterrr` (AST + Architect-Critic), `iot` (Bojia BLE `0x69 0x96` + FFT 30–140 Hz), `social_ingest` (bridge ASUS R&D GTX 1650 `100.91.222.62:8765`), `system_telemetry` (Xiaomi R4AC LuCI + Scudo CampusX), `whatsapp_wz`, `shelf`, `spaces`, `treemap_viewer`.

---

## 2. Snapshot Visivi Aggiornati (Pronti per Upload Gemini)
Gli screenshot aggiornati delle tre viste principali sono stati catturati e salvati in `docs/screenshots/`:
- **Top Bar Notch (`?window=notch`):** `docs/screenshots/notch_topbar_latest.png`
- **Main Launcher (`/`):** `docs/screenshots/launcher_main_latest.png`
- **System / Disk Dashboard (`Mac Health Studio`):** `docs/screenshots/dashboard_system_latest.png`
