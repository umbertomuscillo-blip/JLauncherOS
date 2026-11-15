# 🌳 MASTER ARCHITECTURE TREEMAP & ROADMAP — JLauncherOS + JARVIS
> **Progetto:** JLauncherOS & JARVIS Mark VII | **Target:** macOS Apple Silicon M4 | **Stato:** v2.3 Native Hybrid  
> **Istruzioni:** Questo documento è il registro interattivo dell'architettura. Per ciascun ramo puoi scrivere liberamente le tue note, vincoli o idee sotto la voce `💬 Commenti & Note Utente:`.

---

## 🧭 Navigazione Rapida
- [1. LIVELLO 1: Hardware & Windowing (Rust / Tauri v2 & Cocoa)](#-1-livello-1-hardware--windowing-rust--tauri-v2--cocoa)
- [2. LIVELLO 2: Presentazione & UX (React 18 + Tailwind v4 + 120 FPS)](#-2-livello-2-presentazione--ux-react-18--tailwind-v4--120-fps)
- [3. LIVELLO 3: Cervello Locale & Subagenti (Python 3.12 Daemon)](#-3-livello-3-cervello-locale--subagenti-python-312-daemon)
- [4. RIEPILOGO STATO & VOTI PRIORITÀ](#-4-riepilogo-stato--voti-priorità)

---

# 🦀 1. LIVELLO 1: Hardware & Windowing (Rust / Tauri v2 & Cocoa)

### 📌 1.1 Dual-Window Manager & Lifecycle
- **File Principali:** `@src-tauri/src/window_manager.rs`, `@src-tauri/src/lib.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Mantiene le 2 finestre Cocoa native trasparenti (`launcher` full-screen e `notch` overlay); gestisce il cursore del mouse tra display multipli e il lock atomico anti-spam per la hotkey ⌘4.
- **Direttrici di Espansione:**
  - `1.1.E` Finestra olografica leggera JARVIS HUD (per grafici e risposte vocali senza oscurare lo schermo).
  - `1.1.F` Transizione fisica fluida tra display Retina e monitor esterni UltraWide.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note o preferenze per la gestione delle finestre...)*

---

### 📌 1.2 Hardware Notch Detector
- **File Principali:** `@src-tauri/src/notch_detector.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Interroga `NSScreen.safeAreaInsets` di AppKit con canale asincrono `tokio::sync::oneshot`; calcola millimetricamente la posizione dell'overlay e gestisce il fallback per Mac desktop senza notch.
- **Direttrici di Espansione:**
  - `1.2.E` Rilevamento dinamico dell'auto-hide della Menu Bar di macOS con adattamento in tempo reale.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sul posizionamento del Notch...)*

---

### 📌 1.3 Parallel App Indexer & Cache Rayon
- **File Principali:** `@src-tauri/src/app_indexer.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Scansione parallela con `rayon` (<80ms) di `/Applications`; estrazione dei bundle `.icns` $\to$ PNG 256px e cache persistente in `~/Library/Caches/com.jarvis.jlauncheros/icons`.
- **Direttrici di Espansione:**
  - `1.3.E` Watcher FSEvents (`notify`) per aggiornare la griglia istantaneamente all'installazione di una nuova app.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sull'indicizzazione delle app...)*

---

### 📌 1.4 Gestures, Hotkeys & TCC Accessibility
- **File Principali:** `@src-tauri/src/gestures_hotkeys.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Hotkey globale ⌘4; supporto multitouch trackpad protetto da `std::panic::catch_unwind`; verifica permessi di accessibilità TCC `AXIsProcessTrustedWithOptions`.
- **Direttrici di Espansione:**
  - `1.4.E` Hot Corners fisici per aprire Launcher o Notch sfiorando gli angoli dello schermo.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note su gesture e tasti rapidi...)*

---

### 📌 1.5 Sidecar Supervisor & PPID Watchdog
- **File Principali:** `@src-tauri/src/sidecar_manager.rs`, `@backend/main.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Avvio del daemon Python con thread di supervisione `python-sidecar-supervisor`, auto-restart in caso di crash e passaggio token effimero crittografico `JLAUNCHER_IPC_SECRET`.
- **Direttrici di Espansione:**
  - `1.5.E` Telemetria energetica M4: invio metriche RAM/CPU del processo daemon direttamente al widget del Notch.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sulla gestione del processo backend...)*

---

### 📌 1.6 File Operations & Media System Bridge
- **File Principali:** `@src-tauri/src/file_ops_uninstaller.rs`, `@src-tauri/src/media_system_bridge.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ricerca Spotlight (`mdfind`) e disinstallazione su thread pool `spawn_blocking`; cache della batteria (30s TTL) e stato Spotify/Apple Music (1.5s TTL).
- **Direttrici di Espansione:**
  - `1.6.E` Controllo avanzato dei player multimediali (seek temporale e volume fine).
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sulle operazioni file e audio...)*

---

# ⚛️ 2. LIVELLO 2: Presentazione & UX (React 18 + Tailwind v4 + 120 FPS)

### 📌 2.1 Dual-Window Presentation Engine
- **File Principali:** `@src/main.tsx`, `@src/AppLauncher.tsx`, `@src/AppNotch.tsx`, `@src/context/VisibilityPauseContext.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Smistamento finestre, gestione gerarchica del tasto Escape, arresto immediato dei loop di rendering quando la finestra è nascosta per garantire 0% carico GPU.
- **Direttrici di Espansione:**
  - `2.1.E` Sincronizzazione temi in tempo reale tra Launcher e Notch.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sul comportamento delle finestre...)*

---

### 📌 2.2 Universal Search Bar (5-in-1) & JARVIS Direct Line
- **File Principali:** `@src/components/search/UniversalSearchBar.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ricerca app (<1ms), calcolatrice matematica istantanea, ricerca file Spotlight, rilevamento reel/tiktok con Social Scout, emoji picker e storico appunti.
- **Direttrici di Espansione:**
  - `2.2.F` **Prompt Diretto a JARVIS:** riga speciale *"Chiedi a JARVIS"* con sintesi vocale immediata per domande, comandi di sistema o riassunti.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui cosa vorresti poter chiedere o fare dalla barra di ricerca...)*

---

### 📌 2.3 Dynamic Notch Island & Moduli Interattivi
- **File Principali:** `@src/components/notch/DynamicNotchOverlay.tsx`, `@src/components/notch/PocketShelf.tsx`, `@src/components/notch/PrecisionTimer.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Nastro esteso con raccordi hardware continui; Pocket Shelf per drag & drop immediato; timer di precisione WebAudio con auto-close; Color Sampling Hub; PixelPet.
- **Direttrici di Espansione:**
  - `2.3.E` **JARVIS Voice Waveform:** visualizzatore sinusoidale che pulsa nel Notch quando JARVIS parla.
  - `2.3.F` **Subagent Status Indicator:** mini pillola che mostra l'agente attivo in background (es. *SysAdmin*, *SocialScout*).
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue idee per l'isola dinamica del Notch...)*

---

### 📌 2.4 Fluid Grid & Squircle Engine
- **File Principali:** `@src/components/grid/FreeLayoutGrid.tsx`, `@src/components/grid/GridCell.tsx`, `@src/components/grid/AppIcon.tsx`, `@src/styles/launchme.css`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Disposizione libera con raccordi `.lm-squircle`; navigazione 2D a frecce; isolamento rendering con `React.memo` a 120 FPS; opzione `disableGlassOnIconsForGpu`.
- **Direttrici di Espansione:**
  - `2.4.E` **Liquid Glass Refraction Shader (Reel DfppPIWo2aB):** effetto ottico di rifrazione e lenti speculari al passaggio del cursore sulle icone.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue preferenze grafiche su griglia e icone...)*

---

### 📌 2.5 Spaces & Workflow Automation
- **File Principali:** `@src/components/spaces/SpaceSwitcherModal.tsx`, `@src/components/spaces/WorkflowBuilderModal.tsx`, `@src/components/folders/FolderModal.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Spazi di lavoro indipendenti (Studio, Dev, Focus, Progetti); Workflow 1-Click per apertura simultanea di app, siti e comandi terminale; cartelle ibride (App + Finder).
- **Direttrici di Espansione:**
  - `2.5.E` Sincronizzazione automatica degli Spaces con le modalità Focus di macOS.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui come organizzi i tuoi Spaces e cartelle...)*

---

### 📌 2.6 Idea Vault & Social Scout UI (Nuovo)
- **File Principali:** `@src/components/ideas/IdeaVaultModal.tsx`, `@src/components/grid/LauncherTopBar.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Modale nativo integrato in JLauncherOS con visualizzazione di tutte le idee estratte da TikTok, Instagram Reels e Note; filtri per target (`Notch_UI`, `Frontend`, `Backend`), box inserimento rapido e apertura link originale.
- **Direttrici di Espansione:**
  - `2.6.E` Visualizzazione thumbnail dei keyframe estratti dal video.
  - `2.6.F` Pulsante 1-Click *"Trasforma in Task per JARVIS"*.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue note sul vault delle idee...)*

---

### 📌 2.7 Vinyl Studio & Audio Experience
- **File Principali:** `@src/components/music/VinylTurntableStudio.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Giradischi con rotazione a 120 FPS guidata da `useRef` e delta-time a 33⅓ o 45 RPM; braccio fonografico con fisica di tracciamento.
- **Direttrici di Espansione:**
  - `2.7.D` **Acoustic Room Simulator (Reel DfUAGekJNzI):** simulatore di riverbero e filtri ambientali (*"Club / House dal bagno"*, *"Studio professionale"*, *"Vintage Lo-Fi"*).
  - `2.7.E` **DJ Deck Mode (Reel DfTZCwYJwo7):** slider di pitch control $\pm 8\%$, cue points e scratch.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue idee per il giradischi e la musica...)*

---

# 🐍 3. LIVELLO 3: Cervello Locale & Subagenti (Python 3.12 Daemon)

### 📌 3.1 Server IPC & Crypto Router
- **File Principali:** `@backend/core/server.py`, `@backend/core/router.py`, `@backend/config/settings.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** WebSocket server su `127.0.0.1:8765`; validazione rigorosa con schemi Pydantic v2; verifica token segreto effimero; PPID Watchdog anti-zombie.
- **Direttrici di Espansione:**
  - `3.1.E` Canale binario per streaming audio PCM a bassissima latenza.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui note su sicurezza o protocolli di comunicazione...)*

---

### 📌 3.2 Paperclip Multi-Agent Architecture
- **File Principali:** `@backend/core/agent_org.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Organigramma con 6 subagenti (`SysAdmin`, `UniStem`, `CodeDev`, `SocialScout`, `WZBusiness`, `AmbientNotch`); classificatore intenti deterministico a 0 token; gestione ticket e budget token.
- **Direttrici di Espansione:**
  - `3.2.I` Collegamento ai tool di esecuzione reale (pulizia APFS, compilatore, trascrizione) al completamento del ticket.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui idee sui compiti che vorresti assegnare ai singoli subagenti...)*

---

### 📌 3.3 Social Ingest & Idea Vault Engine
- **File Principali:** `@backend/modules/social_ingest/reel_harvester.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ingestione da URL (`yt-dlp`), importazione massiva da export JSON ufficiale e parser di note testuali grezze; archiviazione in `~/Library/Application Support/.../idea_vault/`.
- **Direttrici di Espansione:**
  - `3.3.F` Trascrizione automatica locale su Neural Engine M4 (`mlx-whisper`) ed estrazione fotogrammi con `ffmpeg`.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui se hai altre piattaforme o fonti di note da supportare...)*

---

### 📌 3.4 WhatsApp Business Bridge (WZ)
- **File Principali:** `@backend/modules/whatsapp_wz/wz_connector.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Supporto dual-mode (Meta Cloud API Webhook con bottoni interattivi + Baileys locale); intercettazione automatica di link multimediali inoltrati a JARVIS e smistamento a `SocialScoutAgent`.
- **Direttrici di Espansione:**
  - `3.4.F` Server webhook HTTP asincrono integrato nel daemon per ricezione notifiche in tempo reale.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui le tue preferenze su WhatsApp e interazione da mobile...)*

---

### 📌 3.5 Voice Engine & Audio Focus
- **File Principali:** `@backend/core/voice_engine.py`, `@src/services/jarvisVoiceEngine.ts`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Coda audio asincrona producer-consumer; segmentazione fluida delle frasi; fallback locale nativo macOS (`say -v Alice`); soppressione automatica in modalità Full Immersion.
- **Direttrici di Espansione:**
  - `3.5.E` Barge-In elettroacustico: interruzione istantanea del parlato alla pressione di un tasto o al rilevamento della voce utente.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui note sul tono di voce di JARVIS o sul parlato...)*

---

### 📌 3.6 Focus & Immersion Manager
- **File Principali:** `@backend/core/focus_manager.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Tracciamento continuo degli stati mentali (`DEEP_WORK`, `STUDY`, `CHILL`), telemetria hardware M4 e silenziamento proattivo dei popup non urgenti.
- **Direttrici di Espansione:**
  - `3.6.E` Regolazione automatica della luminosità del wallpaper e dei widget in base allo stato di focus.
> 💬 **Commenti & Note Utente:**
> *(Scrivi qui come vorresti che JARVIS si comporti quando studi o lavori...)*

---

# 📊 4. RIEPILOGO STATO & VOTI PRIORITÀ

| ID Ramo | Nome Componente | File `@` | Stato | Tua Priorità (1-5) |
| :--- | :--- | :--- | :---: | :---: |
| **1.1** | Dual-Window Cocoa Manager | `@src-tauri/src/window_manager.rs` | ✅ Attivo | [ ] |
| **1.2** | Hardware Notch Detector | `@src-tauri/src/notch_detector.rs` | ✅ Attivo | [ ] |
| **1.3** | Rayon Parallel App Indexer | `@src-tauri/src/app_indexer.rs` | ✅ Attivo | [ ] |
| **1.4** | Gestures, Hotkeys ⌘4 & TCC | `@src-tauri/src/gestures_hotkeys.rs` | ✅ Attivo | [ ] |
| **1.5** | Python Daemon Supervisor | `@src-tauri/src/sidecar_manager.rs` | ✅ Attivo | [ ] |
| **2.2** | Universal Search Bar 5-in-1 | `@src/components/search/UniversalSearchBar.tsx` | ✅ Attivo | [ ] |
| **2.3** | Dynamic Notch Island | `@src/components/notch/DynamicNotchOverlay.tsx` | ✅ Attivo | [ ] |
| **2.4** | Fluid Grid & Squircles | `@src/components/grid/AppIcon.tsx` | ✅ Attivo | [ ] |
| **2.6** | Idea Vault & Social Scout | `@src/components/ideas/IdeaVaultModal.tsx` | ✅ Attivo | [ ] |
| **2.7** | Vinyl Studio Turntable | `@src/components/music/VinylTurntableStudio.tsx` | ✅ Attivo | [ ] |
| **3.2** | Paperclip Multi-Agent Org | `@backend/core/agent_org.py` | ✅ Attivo | [ ] |
| **3.3** | Social Reel Harvester Engine | `@backend/modules/social_ingest/reel_harvester.py` | ✅ Attivo | [ ] |
| **3.4** | WhatsApp Business Bridge | `@backend/modules/whatsapp_wz/wz_connector.py` | ✅ Attivo | [ ] |
| **3.5** | Voice Engine & Barge-in | `@backend/core/voice_engine.py` | ✅ Attivo | [ ] |
