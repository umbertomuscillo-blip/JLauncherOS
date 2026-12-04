# 🌳 MASTER ARCHITECTURE TREEMAP & ROADMAP — JLauncherOS + JARVIS
> **Progetto:** JLauncherOS & JARVIS Mark VII | **Target:** macOS Apple Silicon M4 | **Stato:** v2.4 vNext Sandbox (Sprint 1–3)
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
  - `1.1.E` **Notch-Integrated HUD:** il Notch si espande morbidamente verso il basso creando un canvas informativo per risposte, schede e grafici di JARVIS senza creare finestre terze disgiunte.
  - `1.1.F` **Display Primario Fisso:** all'attivazione con ⌘4, il Launcher si apre e rimane ancorato sempre sul monitor primario di macOS per garantire coerenza spaziale assoluta.
> 💬 **Commenti & Note Utente:**
> - **Display di Comparsa (1.1.F):** Sempre e solo sul monitor primario configurato in macOS.
> - **HUD di JARVIS (1.1.E):** Nessuna finestra fluttuante olografica separata; è il Notch stesso che scende ed espande un canvas verso il basso per proiettare schede, grafici e risposte visive di JARVIS.

---

### 📌 1.2 Hardware Notch Detector
- **File Principali:** `@src-tauri/src/notch_detector.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Interroga `NSScreen.safeAreaInsets` di AppKit con canale asincrono `tokio::sync::oneshot`; calcola millimetricamente la posizione dell'overlay e gestisce il fallback per Mac desktop senza notch.
- **Direttrici di Espansione:**
  - `1.2.E` **Floating Dynamic Island Fallback:** su monitor esterni desktop o display senza notch fisico (e con Menu Bar nascosta), l'overlay si trasforma in una Dynamic Island fluttuante staccata dai bordi con raccordi squircle morbidi a pillola.
> 💬 **Commenti & Note Utente:**
> - Su monitor esterni senza notch fisico o con Menu Bar a scomparsa automatica deve diventare una vera **Dynamic Island** fluttuante e staccata dai bordi, con design a pillola morbida.

---

### 📌 1.3 Parallel App Indexer & Treemap Live Web Viewer
- **File Principali:** `@src-tauri/src/app_indexer.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Scansione parallela con `rayon` (<80ms) di `/Applications`; estrazione dei bundle `.icns` $\to$ PNG 256px e cache persistente in `~/Library/Caches/com.jarvis.jlauncheros/icons`.
- **Direttrici di Espansione:**
  - `1.3.E` **Treemap Live Web Viewer & Project Visualizer:** bridge ultra-rapido con browser. Quando JARVIS deve illustrare l'architettura o discutere dello stato del progetto partendo da un file treemap base, genera o aggiorna al volo una visualizzazione grafica interattiva (HTML/SVG/Mermaid reattivo e leggero) visualizzabile e navigabile istantaneamente nel browser.
> 💬 **Commenti & Note Utente:**
> - Nessun percorso app non-standard necessario.
> - **Funzione Chiave richiesta:** Collegamento con browser affinché, quando JARVIS deve mostrare l'architettura o discutere del progetto visualizzando una treemap, partendo dal file base generi e aggiorni al volo una visualizzazione web interattiva (HTML/SVG ultra-rapido) apribile ed esplorabile nel browser.

---

### 📌 1.4 Gestures, Hotkeys & TCC Accessibility
- **File Principali:** `@src-tauri/src/gestures_hotkeys.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Hotkey globale ⌘4; supporto multitouch trackpad protetto da `std::panic::catch_unwind`; verifica permessi di accessibilità TCC `AXIsProcessTrustedWithOptions`.
- **Direttrici di Espansione:**
  - `1.4.E` **Multitouch 4-Dita, Notch Hover & Corner Player:** gesture a 4 dita per il Launcher; scorrimento del cursore mouse sul Notch in cima allo schermo per farlo discendere immediatamente; Hot Corner attivo su un angolo dedicato per richiamare al volo il super player musicale (Spotify/Vinyl).
> 💬 **Commenti & Note Utente:**
> - **Gesture Trackpad:** 4 dita per richiamare il Launcher.
> - **Notch Reveal:** Portando il cursore in alto a ridosso del Notch, l'isola scende ed esce automaticamente.
> - **Hot Corners:** Configurare un angolo dello schermo per lanciare istantaneamente il player musicale "superfigo" (Spotify / Apple Music / Vinyl).

---

### 📌 1.5 Sidecar Supervisor & PPID Watchdog
- **File Principali:** `@src-tauri/src/sidecar_manager.rs`, `@backend/main.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Avvio del daemon Python con thread di supervisione `python-sidecar-supervisor`, auto-restart in caso di crash e passaggio token effimero crittografico `JLAUNCHER_IPC_SECRET`.
- **Direttrici di Espansione:**
  - `1.5.E` **Widget Modulare Telemetria Daemon M4:** indicatore di stato modulare integrabile tra i widget del Notch o del Launcher (RAM allocata dal daemon, carico Neural Engine M4, stato socket `127.0.0.1:8765`, latenza IPC).
> 💬 **Commenti & Note Utente:**
> - La telemetria energetica e di memoria del daemon Python deve essere disponibile come **widget modulare**, posizionabile liberamente tra i widget del Notch o della TopBar.

---

### 📌 1.6 File Operations & Media System Bridge
- **File Principali:** `@src-tauri/src/file_ops_uninstaller.rs`, `@src-tauri/src/media_system_bridge.rs`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ricerca Spotlight (`mdfind`) e disinstallazione su thread pool `spawn_blocking`; cache della batteria (30s TTL) e stato Spotify/Apple Music (1.5s TTL).
- **Direttrici di Espansione:**
  - `1.6.E` Controllo avanzato dei player multimediali (seek temporale, volume fine e switch rapido sorgente Spotify/Vinyl).
> 💬 **Commenti & Note Utente:**
> - Sincronizzazione multimediale con controllo istantaneo e integrazione con il player dedicato richiamabile da Hot Corner o Notch.

---

# ⚛️ 2. LIVELLO 2: Presentazione & UX (React 18 + Tailwind v4 + 120 FPS)

### 📌 2.1 Dual-Window Presentation Engine
- **File Principali:** `@src/main.tsx`, `@src/AppLauncher.tsx`, `@src/AppNotch.tsx`, `@src/context/VisibilityPauseContext.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Smistamento finestre, gestione gerarchica del tasto Escape, arresto immediato dei loop di rendering quando la finestra è nascosta per garantire 0% carico GPU.
- **Direttrici di Espansione:**
  - `2.1.E` Sincronizzazione temi in tempo reale tra Launcher e Notch con rendering rigoroso a 120 FPS ProMotion.
> 💬 **Commenti & Note Utente:**
> - Zero flickering e conservazione energetica totale: quando il Launcher o il Notch non sono visibili a schermo, tutti i rami React e i canvas di disegno si congelano istantaneamente a 0% GPU.

---

### 📌 2.2 Universal Search Bar (5-in-1) & JARVIS Direct Line
- **File Principali:** `@src/components/search/UniversalSearchBar.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ricerca app (<1ms), calcolatrice matematica istantanea, ricerca file Spotlight, rilevamento reel/tiktok con Social Scout, emoji picker e storico appunti.
- **Direttrici di Espansione:**
  - `2.2.F` **Invocazione Vocale & Shortcut ⇧J (Shift+J):** JARVIS può essere richiamato vocalmente (Hotword) oppure aprendo istantaneamente la chat rapida con `⇧J` (`Shift+J`). 
  - `2.2.G` **Modalità Risposta Ibrida (Scheda / Voce + Overlay Trascrizione):** Se interpellato da tastiera, risponde con una scheda testuale espandibile elegante nella search bar; se interpellato a voce, risponde con audio sintetizzato fluido affiancato da una micro-finestra trasparente di testo con trascrizione in tempo reale (configurabile / disattivabile nelle impostazioni).
> 💬 **Commenti & Note Utente:**
> - **Invocazione:** Diretta a voce chiamandolo per nome, oppure rapida da tastiera premendo `⇧J` (`Shift + J`).
> - **Comportamento Risposta:**
>   - *Se chiamato/scritto da tastiera:* risponde con scheda a testo espandibile.
>   - *Se interpellato vocalmente:* risponde a voce e mostra contestualmente una piccola finestra/pannello di testo trasparente con la risposta scritta (opzionale e disattivabile).

---

### 📌 2.3 Dynamic Notch Island & Moduli Interattivi
- **File Principali:** `@src/components/notch/DynamicNotchOverlay.tsx`, `@src/components/notch/PocketShelf.tsx`, `@src/components/notch/PrecisionTimer.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Nastro esteso con raccordi hardware continui; Pocket Shelf per drag & drop immediato; timer di precisione WebAudio con auto-close; Color Sampling Hub; PixelPet.
- **Direttrici di Espansione:**
  - `2.3.E` **JARVIS Voice Waveform:** visualizzatore sinusoidale che pulsa nel Notch quando JARVIS parla.
  - `2.3.F` **Subagent Activity Avatars & Mascot:** ogni subagente possiede la propria icona o personaggio animato dedicato che compie attività specifiche (es. piccone per `SysAdmin`, foglio/calcoli per `UniStem`, codice per `CodeDev`, lente/reel per `SocialScout`), rendendo immediatamente comprensibile a colpo d'occhio chi è al lavoro e chi è in standby.
> 💬 **Commenti & Note Utente:**
> - Ogni subagente avrà la sua iconcina o il suo personaggio/mascotte animata nell'isola del Notch, che svolge azioni concrete per far capire all'istante se è attivo o in standby.

---

### 📌 2.4 Fluid Grid & Squircle Engine
- **File Principali:** `@src/components/grid/FreeLayoutGrid.tsx`, `@src/components/grid/GridCell.tsx`, `@src/components/grid/AppIcon.tsx`, `@src/styles/launchme.css`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Disposizione libera con raccordi `.lm-squircle`; navigazione 2D a frecce; isolamento rendering con `React.memo` a 120 FPS; opzione `disableGlassOnIconsForGpu`.
- **Direttrici di Espansione:**
  - `2.4.E` **Liquid Glass Refraction Shader (Reel DfppPIWo2aB):** effetto ottico di rifrazione e lenti speculari al passaggio del cursore sulle icone.
  - `2.4.F` **Omni-Layout Multi-Modalità:** supporto fluido e commutabile a tutte le visualizzazioni (griglia compatta auto-categorizzata, cartelle espandibili e modalità Free Canvas con posizionamento libero persistente).
> 💬 **Commenti & Note Utente:**
> - Il layout deve includere e supportare tutte le funzioni (vista ordinata per categorie + canvas libero con drag & drop persistente), integrando lo shader di rifrazione Liquid Glass a 120 FPS ProMotion.

---

### 📌 2.5 Spaces & Workflow Automation
- **File Principali:** `@src/components/spaces/SpaceSwitcherModal.tsx`, `@src/components/spaces/WorkflowBuilderModal.tsx`, `@src/components/folders/FolderModal.tsx`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Spazi di lavoro indipendenti (Studio, Dev, Focus, Progetti); Workflow 1-Click per apertura simultanea di app, siti e comandi terminale; cartelle ibride (App + Finder).
- **Direttrici di Espansione:**
  - `2.5.E` Sincronizzazione automatica degli Spaces con le modalità Focus di macOS.
> 💬 **Commenti & Note Utente:**
> - Mantenere profili Spaces dedicati (Studio, Sviluppo, Focus) con attivazione rapida contestuale.

---

### 📌 2.6 Idea Vault & Social Scout UI
- **File Principali:** `@src/components/ideas/IdeaVaultModal.tsx`, `@backend/modules/social_ingest/reel_harvester.py`, `@backend/core/router.py`
- **Stato Attuale:** ✅ **ATTIVO & ESPANSO**
- **Funzionalità:** Modale nativo integrato in JLauncherOS con visualizzazione di tutte le idee estratte da TikTok, Instagram Reels e Note; filtri per target (`Notch_UI`, `Frontend`, `Backend`), box inserimento rapido, striscia preview keyframes con `ffmpeg`, visualizzatore transcript locale M4 e pulsante **1-Click Trasforma in Task** con assegnazione diretta a `CodeDevAgent` o `SysAdminAgent`.
- **Direttrici di Espansione:**
  - `2.6.E` **Video Keyframe Strip & Timeline Fotogrammi:** ✅ Integrata con estrazione locale e mock SVG.
  - `2.6.F` **Neural Transcript & Semantic Summary:** ✅ Visualizzatore dropdown integrato nella card.
  - `2.6.G` **Subagent 1-Click Task Converter:** ✅ Azione nativa 1-click collegata a `social.createTaskFromIdea` con badge dinamico del ticket creato.
> 💬 **Commenti & Note Utente:**
> - Modulo espanso e cablato: preview fotogrammi, transcript M4 e conversione istantanea in ticket operativo per l'orchestratore subagenti.

---

### 📌 2.7 Vinyl Studio & Audio Experience
- **File Principali:** `@src/components/music/VinylTurntableStudio.tsx`, `@src/components/music/VoxelVerseStage.tsx`, `@src/components/music/lrclib.ts`, `@src/components/music/FloatingPlayerPill.tsx`
- **Stato Attuale:** ✅ **ATTIVO & POTENZIATO**
- **Funzionalità:** Giradischi con rotazione a 120 FPS guidata da `useRef` e delta-time a 33⅓ o 45 RPM; braccio fonografico; VoxelVerse Line-Sync Lyrics 120 FPS con tolleranza transizioni/crossfade LRCLIB; layer opzionale copertina album blurrata in split view `Vinile + Testo`; sfondo launcher sincronizzato allo stesso shader del Vinyl Studio.
- **Direttrici di Espansione:**
  - `2.7.D` **Acoustic Room Simulator (Reel DfUAGekJNzI):** simulatore di riverbero acustico WebAudio e filtri ambientali commutabili (*"Club / House dal bagno"*, *"Studio professionale"*, *"Vintage Lo-Fi"*).
  - `2.7.E` **DJ Deck Mode & Scratch Interattivo (Reel DfTZCwYJwo7):** slider di pitch control $\pm 8\%$, cue points, scratch interattivo a 120 FPS e supporto drag & drop di file audio locali (WAV, MP3, FLAC) direttamente sul piatto.

---

### 📌 2.8 AppDock, Chrome AMOLED Icons & NightLab V2 Edge LED
- **File Principali:** `@src/components/shelf/LaunchMeDock.tsx`, `@src/components/icons/chromeIconManifest.ts`, `@src/components/settings/NightLabV2Controller.tsx`, `@src/stores/useNightLabV2Store.ts`
- **Stato Attuale:** ✅ **ATTIVO (vNext Sandbox)**
- **Funzionalità:** Dock desktop con magnificazione ProMotion 120 FPS; supporto nativo ai 39 icon pack Dark Chrome Effect AMOLED (`public/assets/chrome-icons/`) + trattamento procedurale per il 100% delle app Mac; cornice LED perimetrale music-reactive (`ambilight`, `rainbow`, `dual_pulse`, `breathing`, `bass_strobe`) senza bordi rettangolari fissi; finestre `NSScreenSaverWindowLevel` sempre visibili anche sopra app Fullscreen macOS.

---

### 📌 2.9 Bento Widgets, Weather Solar Arc & Modal Hubs
- **File Principali:** `@src/components/widgets/SystemWidgets/ClockWidget.tsx`, `@src/components/widgets/SystemWidgets/CalendarWidget.tsx`, `@src/components/widgets/WeatherWidget.tsx`, `@src/components/widgets/music/VinylMusicWidget.tsx`, `@src/components/help_memoria/JarvisControlModal.tsx`, `@src/components/unihub/UniHubModal.tsx`, `@src/components/settings/WidgetShowcaseModal.tsx`
- **Stato Attuale:** ✅ **ATTIVO & VERIFICATO**
- **Funzionalità:** Orologio Mondaine SBB 60 FPS + Flip/Braun/World Clock per `1x1`/`2x1`/`2x2`; Calendario Dot Matrix & Segretaria senza troncamenti; Meteo con arco solare alba→tramonto reale e dot della temperatura odierna con margine ±3°C; Vinyl/FullCover/Minimal Music Widgets calibrati su tutte le taglie; Hub accademico ITPS e Control Modal JARVIS.
> 💬 **Commenti & Note Utente:**
> - Confermato pienamente: include sia i filtri ambientali dell'Acoustic Room Simulator sia la modalità DJ Deck completa (pitch control, scratch e caricamento tracce locali).

---

# 🐍 3. LIVELLO 3: Cervello Locale & Subagenti (Python 3.12 Daemon)

### 📌 3.1 Server IPC & Crypto Router
- **File Principali:** `@backend/core/server.py`, `@backend/core/router.py`, `@backend/config/settings.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** WebSocket server su `127.0.0.1:8765`; validazione rigorosa con schemi Pydantic v2; verifica token segreto effimero; PPID Watchdog anti-zombie.
- **Direttrici di Espansione:**
  - `3.1.E` Canale binario per streaming audio PCM a bassissima latenza per sintesi vocale e barge-in real-time.
> 💬 **Commenti & Note Utente:**
> - Priorità alla latenza minima per lo streaming audio e sicurezza IPC locale protetta da token effimero anti-intercettazione.

---

### 📌 3.2 Paperclip Multi-Agent Architecture & Ridefinizione Ruoli
- **File Principali:** `@backend/core/agent_org.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Organigramma agentico con smistamento deterministico a 0 token, gestione ticket e budget token controllato.
- **Direttrici di Espansione:**
  - `3.2.I` Collegamento ai tool di esecuzione reale (pulizia APFS, compilatore, trascrizione) al completamento del ticket.
  - `3.2.L` **Ridefinizione Architetturale Agenti vs UI:** L'ex modulo animazioni (`AmbientNotch`) viene formalmente riallocato nel core grafico nativo di JLauncherOS (Livello 2 - Presentation Engine). I **4 subagenti primari operativi a massima frequenza** sono:
    1. 🛠️ **`SysAdminAgent`:** storage APFS, uninstaller, monitoraggio RAM/CPU M4 e manutenzione macOS.
    2. 🎓 **`UniStemAgent`:** didattica universitaria ad altissima comprensione, dispense "Zero-Presunzioni", formule passo-passo e grafici SVG.
    3. 🎬 **`SocialScoutAgent`:** ingestione reel/tiktok, download locale, trascrizione M4 Whisper e categorizzazione idee.
    4. 💬 **`WZBusinessAgent`:** bridge WhatsApp Business & Telegram per notifiche, vocali e dispatching comandi mobili.
    *(Supportati da `CodeDevAgent` per auto-compilazione, test runner e self-healing del codice).*
> 💬 **Commenti & Note Utente:**
> - **Chiarimento Architetturale Fondamentale:** le animazioni e la grafica del Notch non sono un subagente, ma costituiscono la base visiva di JLauncherOS (UI nativa).
> - **Subagenti più utilizzati:** `SysAdminAgent` (1), `UniStemAgent` (2), `SocialScoutAgent` (4) e `WZBusinessAgent` (5).

---

### 📌 3.3 Social Ingest & Idea Vault Engine
- **File Principali:** `@backend/modules/social_ingest/reel_harvester.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Ingestione da URL (`yt-dlp`), importazione massiva da export JSON ufficiale e parser di note testuali grezze; archiviazione in `~/Library/Application Support/.../idea_vault/`.
- **Direttrici di Espansione:**
  - `3.3.F` Trascrizione automatica locale su Neural Engine M4 (`mlx-whisper`) ed estrazione fotogrammi con `ffmpeg`.
  - `3.3.G` Bridge diretto verso il nuovo modale frontend `IdeaVaultModal.tsx` con sincronizzazione in tempo reale.
> 💬 **Commenti & Note Utente:**
> - Ingestione video continua da TikTok e Instagram Reels con salvataggio locale dei file multimediali e generazione automatica di note pronte per l'esecuzione.

---

### 📌 3.4 WhatsApp Business Bridge (WZ) & Telegram Multi-Agent Chat
- **File Principali:** `@backend/modules/whatsapp_wz/wz_connector.py`, `@backend/core/agent_org.py`, `@backend/core/router.py`
- **Stato Attuale:** ✅ **ATTIVO & ESPANSO**
- **Funzionalità:** Supporto dual-mode (Meta Cloud API Webhook con bottoni interattivi + Baileys locale); intercettazione automatica di link multimediali inoltrati a JARVIS e smistamento a `SocialScoutAgent`; pipeline bidirezionale per note vocali WhatsApp/Telegram con sintesi audio Alice; Hub di collaborazione inter-agente visibile in stile TikTok con scambio dialogato tra subagenti.
- **Direttrici di Espansione:**
  - `3.4.F` **Bidirectional Voice Notes Pipeline:** ✅ Pipeline attiva con elaborazione vocale, dispatching e risposta audio (`.aiff`/`.ogg`).
  - `3.4.G` **Subagent Inter-Chat Collaboration (Ispirato a TikTok):** ✅ Metodo `collaborate_on_task` e RPC `agent.collaborate` con scambio dialogato strutturato tra subagenti prima del report all'utente.
  - `3.4.H` **Canale Telegram Attivo:** ✅ Supporto per invio testo e note vocali su Telegram (`telegram.sendText`, `telegram.sendVoice`).
> 💬 **Commenti & Note Utente:**
> - Funzioni vocali e collaborazione inter-agente cablate ed esposte su JSON-RPC, con piena copertura di test unitari.

---

### 📌 3.5 Voice Engine & Dual Barge-In
- **File Principali:** `@backend/core/voice_engine.py`, `@src/services/jarvisVoiceEngine.ts`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Coda audio asincrona producer-consumer; segmentazione fluida delle frasi; fallback locale nativo macOS (`say -v Alice`); soppressione automatica in modalità Full Immersion.
- **Direttrici di Espansione:**
  - `3.5.E` **Dual Barge-In Elettroacustico Ibrido:** interruzione istantanea del parlato di JARVIS sia mediante input fisico hardware (tasto `Spazio` o `Esc`), sia mediante interruzione acustica continua con Voice Activity Detection (VAD locale da microfono) nel momento esatto in cui l'utente inizia a parlare.
> 💬 **Commenti & Note Utente:**
> - **Doppio Barge-In attivo:** interruzione immediata da tasto fisico (Space/Esc) E interruzione vocale fluida tramite VAD su microfono.

---

### 📌 3.6 Focus & Immersion Manager
- **File Principali:** `@backend/core/focus_manager.py`
- **Stato Attuale:** ✅ **ATTIVO**
- **Funzionalità:** Tracciamento continuo degli stati mentali (`DEEP_WORK`, `STUDY`, `CHILL`), telemetria hardware M4 e silenziamento proattivo dei popup non urgenti.
- **Direttrici di Espansione:**
  - `3.6.E` Regolazione automatica della luminosità del wallpaper e dei widget in base allo stato di focus.
> 💬 **Commenti & Note Utente:**
> - Rispettare rigorosamente gli stati `DEEP_WORK` e `STUDY`: niente interruzioni non sollecitate durante le sessioni intensive di codice o studio.

---

# 📊 4. RIEPILOGO STATO & VOTI PRIORITÀ

| ID Ramo | Nome Componente | File `@` | Stato | Priorità Utente (1-5) | Note Architetturali |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **1.1** | Dual-Window Cocoa Manager | `@src-tauri/src/window_manager.rs` | ✅ Attivo | **5 / 5** | Comparsa fissa su display primario; HUD integrato nel Notch che scende. |
| **1.2** | Hardware Notch Detector | `@src-tauri/src/notch_detector.rs` | ✅ Attivo | **5 / 5** | Fallback a Dynamic Island a pillola fluttuante su monitor esterni. |
| **1.3** | Treemap Live Web Viewer | `@src-tauri/src/app_indexer.rs` | ✅ Attivo | **5 / 5** | Generazione rapida treemap HTML/SVG visualizzabile nel browser. |
| **1.4** | Gestures 4-Dita, Hover & Corner | `@src-tauri/src/gestures_hotkeys.rs` | ✅ Attivo | **5 / 5** | 4 dita per launcher, hover su notch per espansione, hot corner per player. |
| **1.5** | Python Daemon Supervisor | `@src-tauri/src/sidecar_manager.rs` | ✅ Attivo | **4 / 5** | Telemetria M4 modulare come widget integrabile nel Notch o TopBar. |
| **2.2** | Universal Search Bar & ⇧J / Voce | `@src/components/search/UniversalSearchBar.tsx` | ✅ Attivo | **5 / 5** | Hotkey `⇧J` o voce; risposta a scheda testuale o voce + overlay trasparente. |
| **2.3** | Dynamic Notch Island & Avatars | `@src/components/notch/DynamicNotchOverlay.tsx` | ✅ Attivo | **5 / 5** | Personaggi/icone animate per ciascun subagente che lavora. |
| **2.4** | Fluid Grid, Squircles & Glass | `@src/components/grid/AppIcon.tsx` | ✅ Attivo | **4 / 5** | Supporto a tutte le visualizzazioni (categorie + free canvas) + shader glass. |
| **2.6** | Idea Vault & Social Scout UI | `@src/components/ideas/IdeaVaultModal.tsx` | ✅ Attivo | **5 / 5** | **Oggetto di prossimo `/plan` dedicato:** keyframes, transcript, 1-click task. |
| **2.7** | Vinyl Studio & VoxelVerse Sync | `@src/components/music/VinylTurntableStudio.tsx` | ✅ Attivo | **5 / 5** | VoxelVerse lyrics + crossfade tolerance LRCLIB + layer copertina blurrata. |
| **2.8** | AppDock, Chrome AMOLED & Edge LED | `@src/components/settings/NightLabV2Controller.tsx` | ✅ Attivo | **5 / 5** | Chrome AMOLED 100% app coverage + striscia LED audio-reattiva a bordo schermo. |
| **2.9** | Widgets Bento, Weather & Hubs | `@src/components/widgets/WeatherWidget.tsx` | ✅ Attivo | **5 / 5** | Mondaine live, DotMatrix, Arco Solare & widget 1x1/2x1/2x2 recensiti. |
| **3.2** | Paperclip Multi-Agent Org | `@backend/core/agent_org.py` | ✅ Attivo | **5 / 5** | Focus su 4 agenti primari (SysAdmin, UniStem, SocialScout, WZBusiness); animazioni a UI. |
| **3.3** | Social Reel Harvester Engine | `@backend/modules/social_ingest/reel_harvester.py` | ✅ Attivo | **5 / 5** | Ingestione video con M4 Whisper ed estrazione fotogrammi con ffmpeg. |
| **3.4** | WhatsApp & Telegram Voice Notes | `@backend/modules/whatsapp_wz/wz_connector.py` | ✅ Attivo | **5 / 5** | Vocali bidirezionali + collaborazione inter-chat tra subagenti stile TikTok. |
| **3.5** | Voice Engine & Dual Barge-in | `@backend/core/voice_engine.py` | ✅ Attivo | **5 / 5** | Doppio barge-in: tasto hardware (Spazio/Esc) + microfono continuo (VAD). |
