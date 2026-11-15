# 📦 RELEASE SOURCE: JARVIS v2.3 — Paperclip Multi-Agent Architecture, Social Reel Harvester & WhatsApp Business Fusion
**Data Release:** 2026-11-15 | **Versione Precedente:** v2.2 | **Stato Test Suite:** [31/31 Pytest PASSED] + [106/106 Vitest PASSED] + [Cargo Check PASSED]

## 📊 Matrice di Stato Globale dei 6 Pilastri (Cumulativa)
| Pilastro | Documento Madre | Versione Attuale | Stato Wiring Reale (`@main.py` / `@lib.rs`) | File `@` Principali Toccati in questa v2.X |
| :--- | :--- | :--- | :--- | :--- |
| 1. Core & Runtime | `@01_core_and_runtime.md` | v2.3 | ATTIVO | `@backend/core/agent_org.py`, `@backend/core/router.py`, `@backend/main.py` |
| 2. Voice Engine & Audio | `@02_voice_engine_and_audio.md` | v2.3 | ATTIVO | `@backend/core/voice_engine.py`, `@src/services/jarvisVoiceEngine.ts` |
| 3. Second Brain & Memory | `@03_memory_and_knowledge_graph.md` | v2.3 | ATTIVO | `@backend/modules/social_ingest/reel_harvester.py`, `@docs/idea_vault/` |
| 4. Connectors & Vision | `@04_connectors_and_integrations.md` | v2.3 | ATTIVO | `@backend/modules/whatsapp_wz/wz_connector.py`, `@src-tauri/src/gestures_hotkeys.rs` |
| 5. Proactivity & Agents | `@05_proactivity_and_subagents.md` | v2.3 | ATTIVO | `@backend/core/agent_org.py` (6 Subagenti Paperclip) |
| 6. Generative UI & App | `@06_generative_ui_and_packaging.md` | v2.3 | ATTIVO | `@src/components/ideas/IdeaVaultModal.tsx`, `@src/components/search/UniversalSearchBar.tsx` |

---

## 1. Sintesi Esecutiva della Release v2.3
La **Release v2.3** porta a compimento tre innovazioni strutturali decisive per l'ecosistema JLauncherOS e JARVIS Mark VII su Apple Silicon M4:

1. **Passaggio all'Architettura Multi-Agente "Paperclip" (`agent_org.py`):**
   - Superamento definitivo del vecchio paradigma a "singolo agente monolitico".
   - Introduzione di un organigramma a **6 subagenti specializzati**, ciascuno dotato di ruolo circoscritto, strumenti consentiti, budget token prefissato e modello di esecuzione preferenziale:
     - `SysAdminAgent`: Monitoraggio e diagnostica APFS, uninstaller pulito, gestione finestre Cocoa.
     - `UniStemAgent`: Pipeline accademica universitaria, sintesi dispense e calcoli senza salti algebrici ("Zero-Presunzioni").
     - `CodeDevAgent`: Compilazione Rust/Vite, test runner automatico e self-healing del codice M4.
     - `SocialScoutAgent`: Ingestione di video brevi, estrazione transcript e catalogazione idee nel vault locale.
     - `WZBusinessAgent`: Gestione messaggistica WhatsApp Business con webhook Meta Cloud e comandi remoti.
     - `AmbientNotchAgent`: Controllo della Dynamic Island, Vinyl Studio, orologi fisici e Focus Mode.
   - **Classificatore di Intenti Deterministico Locale a 0 Token:** Classifica l'intento dell'utente sul processore M4 tramite pattern regex ad alta efficienza prima di invocare qualsiasi chiamata LLM cloud, azzerando lo spreco di token.

2. **Integrazione Nativa di Social Idea Scout & Reel Harvester in JLauncherOS:**
   - La capacità di leggere e catalogare Instagram Reels, TikTok e YouTube Shorts è ora una **funzione nativa interna di JLauncherOS**.
   - **Motore Backend (`reel_harvester.py`):** Ingestione via `yt-dlp` (con cookie browser), parsing di export JSON massivi e la nuova funzione `ingest_raw_notes()` capace di analizzare elenchi di note grezze (URL + descrizione personale dell'utente).
   - **Interfaccia Utente React:**
     - `UniversalSearchBar.tsx`: Rileva automaticamente se il testo incollato è un link TikTok/Reel e presenta l'opzione 1-click / Invio *"Social Idea Scout: Salva Reel / TikTok nell'Idea Vault"*.
     - `LauncherTopBar.tsx`: Aggiunta della pillola interattiva con accento Liquid Glass `✨ Idee`.
     - `IdeaVaultModal.tsx`: Dashboard completa per consultare, filtrare per sottosistema (`Notch_UI`, `Frontend`, `Backend`), copiare le schede idea e incollare nuove note al volo.

3. **Bridge WhatsApp Business ("WZ Connector"):**
   - Modulo `@backend/modules/whatsapp_wz/wz_connector.py` configurabile in modalità Meta Cloud API (Webhook ufficiale con bottoni interattivi) o bridge locale Baileys.
   - Routing automatico: inoltrando un link Reel/TikTok dal telefono a JARVIS su WhatsApp, il connettore lo invia istantaneamente a `SocialScoutAgent`, scarica i metadati e salva la scheda idea nel vault di JLauncherOS sul Mac.

---

## 2. Modifiche ai File & Cablaggio IPC

### 2.1 Backend Python (`@backend/`)
- `@backend/core/agent_org.py`: [NUOVO] Motore centrale Paperclip; definizione di `AgentSpec`, `TaskTicket`, `AgentOrchestrator` e bus di eventi asincroni (`event.agent.ticketCreated`, `event.agent.ticketCompleted`).
- `@backend/modules/social_ingest/reel_harvester.py`: [NUOVO] Scanner video e note; salvataggio persistente in `~/Library/Application Support/com.jarvis.jlauncheros/idea_vault/ideas_index.json` e generazione automatica di `REEL_IDEAS_ROADMAP.md`.
- `@backend/modules/whatsapp_wz/wz_connector.py`: [NUOVO] Connettore WhatsApp Business bidirezionale con coda messaggi e messaggi interattivi con bottoni.
- `@backend/core/router.py`: Registrazione di 12 nuovi metodi JSON-RPC:
  - `agent.getOrgChart`, `agent.dispatchTask`, `agent.executeTicket`, `agent.listTickets`, `agent.getTicket`
  - `social.ingestUrl`, `social.listIdeas`, `social.exportReport`, `social.ingestExportJson`, `social.ingestRawNotes`
  - `wz.sendText`, `wz.sendButtons`, `wz.getOutboundQueue`
- `@pytest.ini`: Configurazione automatica di `pythonpath = backend` per esecuzione unificata della test suite.

### 2.2 Frontend React (`@src/`)
- `@src/components/ideas/IdeaVaultModal.tsx`: [NUOVO] Modale completo per la gestione delle idee social con filtri, box di ingestione e link sorgente.
- `@src/components/search/UniversalSearchBar.tsx`: Supporto all'ingestione social in tempo reale con toast feedback `ingestNotice`.
- `@src/components/grid/LauncherTopBar.tsx`: Pulsante rapido `✨ Idee` per apertura immediata del vault.
- `@src/context/LauncherStateContext.tsx`: Estensione dello stato globale con `isIdeaVaultModalOpen` e action `SET_IDEA_VAULT_MODAL_OPEN`.
- `@src/AppLauncher.tsx`: Montaggio condizionale con `AnimatePresence` e gestione gerarchica del tasto Escape.

---

## 3. Risultati dei Test & Verifica Empirica
Tutte le suite di verifica superano i controlli con esito impeccabile:
- **Pytest Backend:** **31 passed in 3.04s** (`tests/test_agent_org_and_social.py`, IPC server, launchme features, ppid watchdog, settings).
- **Vitest Frontend:** **18 test files, 106 passed in 1.20s**.
- **TypeScript & Vite Build:** **0 errori** (compilazione completata in 1.17s).
- **Cargo Rust Check:** **Finished `dev` profile clean** senza warning bloccanti.
