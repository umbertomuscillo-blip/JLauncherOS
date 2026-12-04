# 📦 RELEASE SOURCE: JARVIS v2.5 — Unificazione Ecosistema Mac M4 ⇄ Server ASUS GTX 1650 (24/7) ⇄ Router Xiaomi R4AC (Sala LAN)
**Data Release:** 2026-11-26 | **Versione Precedente:** v2.4 | **Stato Test Suite:** [45/45 Pytest PASSED] + [112/112 Vitest PASSED] + [TypeScript Build 0 Errors] + [Cargo Check PASSED]

## 📊 Matrice di Stato Globale dei 6 Pilastri (Cumulativa)
| Pilastro | Documento Madre | Versione Attuale | Stato Wiring Reale (`@main.py` / `@lib.rs`) | File `@` Principali Toccati in questa v2.X |
| :--- | :--- | :--- | :--- | :--- |
| 1. Core & Runtime | `@01_core_and_runtime.md` | v2.5 | ATTIVO | `@src-tauri/src/ipc_client.rs`, `@backend/core/handlers/system_handlers.py`, `~/jarvis-server/ai_bridge.py` |
| 2. Voice Engine & Audio | `@02_voice_engine_and_audio.md` | v2.5 | ATTIVO | `~/jarvis-server/ai_bridge.py` (`faster-whisper` CUDA + VRAM release), `~/jarvis-server/telegram_bridge.py` |
| 3. Second Brain & Memory | `@03_memory_and_knowledge_graph.md` | v2.5 | ATTIVO | `@backend/modules/system_telemetry/jarvis_node_monitor.py` (`sync_context_to_asus`), `@backend/core/memory_engine.py` |
| 4. Connectors & Vision | `@04_connectors_and_integrations.md` | v2.5 | ATTIVO | `~/jarvis-server/rnd_worker.py` (`moondream` 14 frame `[N|N+1]`), `@backend/modules/social_ingest/reel_harvester.py` |
| 5. Proactivity & Agents | `@05_proactivity_and_subagents.md` | v2.5 | ATTIVO | `@backend/core/agent_org.py`, `@backend/modules/prompterrr/pipeline.py` (Co-processore ASUS) |
| 6. Generative UI & App | `@06_generative_ui_and_packaging.md` | v2.5 | ATTIVO | `@src/components/help_memoria/JarvisControlModal.tsx`, `@src/components/ideas/IdeaVaultModal.tsx` |

---

## 1. Sintesi Esecutiva dei 5 Ponti Implementati

1. **Ponte 1 — Blindatura VRAM 4 GB (GTX 1650) & Pipeline Video R&D 2.0 (`~/jarvis-server/ai_bridge.py` & `rnd_worker.py`):**
   - Rilascio immediato della VRAM CUDA di `faster-whisper` (`release_whisper_cuda()`) dopo ogni trascrizione utente e uso di Whisper CPU `int8` (4 thread i7, `0 MiB VRAM`) per i job R&D in background.
   - Scaricamento esplicito (`keep_alive: 0`) di `qwen2.5:3b` prima di caricare `moondream` e viceversa, garantendo l'impossibilità di Out-Of-Memory sui 4096 MiB della GTX 1650.
   - Campionamento adattivo di **14 keyframe** lungo l'intera durata del video con timestamp sovraimpressi (`F1 (0.0s)` -> `F2 (2.4s)`) nelle coppie affiancate `[Frame N | Frame N+1]`.

2. **Ponte 2 — Ciclo Chiuso Bidirezionale `Apple Notes / Telegram` ⇄ `ASUS R&D` ⇄ `IdeaVaultModal.tsx`:**
   - `~/jarvis-server/telegram_bridge.py` intercetta automaticamente qualsiasi URL TikTok / Instagram Reel / YouTube Shorts inviato a `@UmbertoJarvis_bot` e lo accoda a `POST /ingest-media`.
   - `@backend/modules/social_ingest/reel_harvester.py` (`pull_ideas_from_asus`) e `@backend/core/handlers/agent_social_wz_handlers.py` (`social.pullIdeasFromAsus` + auto-pull in `social.listIdeas`) importano automaticamente le schede R&D elaborate dall'ASUS dentro l'`IdeaVaultModal.tsx` del Mac, complete di **Sequenza Animazioni Frame `[N | N+1]`**, **Top Commenti** e **Trascrizione Whisper**.
   - Aggiunti in `@src/components/ideas/IdeaVaultModal.tsx` i pulsanti **"Invia tutti su ASUS R&D (0 Token)"**, **"ASUS R&D"** per singolo link e **"Sync da ASUS"**.

3. **Ponte 3 — Second Brain Condiviso (`unihub_state.json` + SQLite FTS5 Memory ⇄ Server ASUS):**
   - Nuovo endpoint `POST /sync-context` e `GET /context` su `ai_bridge.py` (`100.91.222.62:8765`) collegato a `system.syncContextToAsus` in `@backend/modules/system_telemetry/jarvis_node_monitor.py`.
   - Tutte le risposte `/ask` (da Telegram e dal Mac) iniettano automaticamente nel System Prompt di `qwen2.5:3b` lo stato aggiornato degli esami ITPS Canale L-Z (Reti G34 `02/12/2026`, Java 2° Esonero `15/01/2027`, Colizzi Lun/Ven 14:00, Discreta, Analisi Vaira) e le memorie recenti FTS5.
   - Nuovi comandi Telegram `/uni` e `/report` attivi su `@UmbertoJarvis_bot`.

4. **Ponte 4 — Integrazione Nativa Router `Xiaomi Mi 4A (R4AC)` & Scudo CampusX:**
   - Integrato il client LuCI API (`_miwifi_login_sync`, `_get_miwifi_snapshot_sync`) e lo Scudo CampusX (`_get_campus_shield_sync`: verifica isolamento NAT `192.168.31.0/24` anti-Port Security, sonda Captive Portal HTTP `302` e benchmark Ping/Jitter `1.1.1.1`) in `@backend/modules/system_telemetry/jarvis_node_monitor.py`.
   - Esposti nella **Tab 2 (`Modem Xiaomi, Wi-Fi & Sala LAN`)** di `@src/components/help_memoria/JarvisControlModal.tsx` con login LuCI opzionale e lista dei dispositivi connessi in Sala LAN.

5. **Ponte 5 — Co-Processore AI per Paperclip/Prompterrr & Tab 3 `Night Office & Morning Report`:**
   - `@backend/core/agent_org.py` e `@backend/modules/prompterrr/pipeline.py` utilizzano il nodo ASUS come co-processore locale a 0 token cloud quando online, con fallback trasparente su M4.
   - Aggiunta la nuova **Tab 3 (`Night Office & Morning Report`)** in `@src/components/help_memoria/JarvisControlModal.tsx` per leggere il `MORNING_REPORT.md`, gestire il `NIGHT_BACKLOG.md` e monitorare la coda `rnd_queue.json`.
