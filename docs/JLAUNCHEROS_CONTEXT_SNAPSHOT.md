# JLauncherOS — Context Snapshot (Verificato sul Codice Reale)

> **Scopo:** Fotografia tecnica unica e verificata dello stato attuale del repository `JLauncherOS` (architettura tri-window attiva, dimensioni reali delle finestre e del Notch, mappa dei file/moduli, porte IPC e design token). Distingue nettamente ciò che è **attivo nel codice ora** da eventuali riferimenti storici di versioni precedenti (es. vecchie bozze `220×34px` / `380×44px` della sola `DynamicNotch`).

---

## 1. Finestre Tauri, Dimensioni & Geometria (Stato Attivo)

### 1.1 Configurazione Finestre (`src-tauri/tauri.conf.json` & `src-tauri/src/window_manager.rs`)
L'app utilizza **3 finestre Tauri** (`decorations: false`, `transparent: true`, `alwaysOnTop: true`, `skipTaskbar: true`, `shadow: false`, `resizable: false`):

| Label | Titolo | Visibile all'avvio | Dimensioni `tauri.conf.json` | Costanti / Comportamento `window_manager.rs` |
| :--- | :--- | :--- | :--- | :--- |
| `launcher` | `JLauncherOS` | `false` | Non fissate in `tauri.conf.json` (fullscreen/monitor primario) | Fullscreen multi-monitor sul monitor primario |
| `notch` | `JLauncherOS Notch` | `true` (`focus: false`) | `520 × 64` | `NOTCH_WIDTH = 720.0`, `NOTCH_COMPACT_HEIGHT = 100.0`, `NOTCH_EXPANDED_HEIGHT = 260.0` (ridimensionamento dinamico) |
| `dock` | `JLauncherOS Dock` | `false` (`focus: false`) | `920 × 112` | `DOCK_WIDTH = 920.0`, `DOCK_HEIGHT = 112.0`, `NSFloatingWindowLevel` (`CanJoinAllSpaces \| Stationary`) |

### 1.2 Routing Frontend per Finestra (`src/main.tsx`)
`resolveWindowLabel()` legge `getWindowLabel()` (Tauri) oppure la query string `?window=notch` / `?window=dock` (browser preview su `:1420`):
- `launcher` (default) → `<IPCBridgeProvider>` + `<VisibilityPauseProvider>` + `<LauncherStateProvider>` + `<AppLauncher />`
- `notch` → `<IPCBridgeProvider>` + `<VisibilityPauseProvider>` + `<AppNotch />`
- `dock` → `<VisibilityPauseProvider>` + `<AppDock />`

### 1.3 Geometria Dinamica del Notch (`src/components/notch/notchGeometry.ts` & `src-tauri/src/notch_detector.rs`)
Le dimensioni del Notch non sono più statiche: `computeNotchDimensions(visualState, notchMetrics, activeTab, bentoWidgets, hasActiveTimer, calendarSize)` le calcola a runtime in base a `NotchMetrics` rilevato da Cocoa (`NSScreen.safeAreaInsets()`, `auxiliaryTopLeftArea()`, `auxiliaryTopRightArea()`).

- **Fallback `NotchMetrics` (`notch_detector.rs`):** `hasNotch: false`, `menuBarHeight: 25.0`, `notchWidth: 180.0`, `notchHeight: 32.0`, `screenWidth: 1920.0`, `screenHeight: 1080.0`.
- **Mac con Notch hardware (`insets.top > 0`):** larghezza di riferimento fallback `208.0` se `auxiliaryTopLeftArea`/`RightArea` non disponibili; `notchHeight = max(insets.top, menu_bar_height)`.

| `visualState` | `activeTab` | Width (`px`) | Height (`px`) | `borderRadius` (`px`) |
| :--- | :--- | :--- | :--- | :--- |
| `idle` (no timer) | — | `hasNotch ? notchWidth : 172` | `hasNotch ? notchHeight : clamp(barHeight, 26, 30)` | `hasNotch ? 16 : 20` |
| `idle` (timer attivo) | — | `hasNotch ? max(notchWidth + 150, 340) : 210` | `hasNotch ? max(barHeight, notchHeight) : clamp(barHeight, 28, 32)` | `20` |
| `media` | — | `hasNotch ? max(notchWidth + 230, 430) : 370` | `hasNotch ? max(barHeight, notchHeight) : clamp(barHeight, 30, 34)` | `20` |
| `alert` | — | `max(notchWidth + 130, 340)` | `hasNotch ? max(barHeight, notchHeight) : 34` | `20` |
| `jarvis` | — | `500` | `160 + (hasNotch ? barHeight * 0.5 : 0)` | `28` |
| `media-expanded` | `bento` | `clamp(460, 960, sum(cards) + gaps + 44)` | `172 + notchPad` | `28` |
| `media-expanded` | `shelf` / `timer` | `620` | `142 + notchPad` | `28` |
| `media-expanded` | `colors` | `620` | `132 + notchPad` | `28` |
| `media-expanded` | `teleprompter` | `560` | `156 + notchPad` | `28` |
| `media-expanded` | `settings` | `680` | `335 + notchPad` | `28` |
| `media-expanded` | `led` | `640` | `195 + notchPad` | `28` |
| `media-expanded` | default (`media`) | `640` | `168 + notchPad` | `28` |

*(Dove `notchPad = hasNotch ? max(barHeight, notchHeight) + 12 : 0` e `BENTO_WIDGET_WIDTHS`: `timer: 106`, `music: 184`, `apps: 112`, `calendar: 74` o `156` in `2x1`, `weather: 164`.)*

### 1.4 `pointer-events` & Click-Through
- **`AppDock.tsx`:** il wrapper fullscreen usa `fixed inset-0 flex items-end justify-center pb-2 pointer-events-none bg-transparent` e il figlio diretto che avvolge `<LaunchMeDock />` usa `pointer-events-auto`.
- **`AppNotch.tsx`:** usa `relative flex h-screen w-screen items-start justify-center overflow-hidden`; in modalità `?simNotch=1` (browser preview) aggiunge una menu bar simulata `h-[37.5px] pointer-events-none` e una sagoma notch `208×37.5px pointer-events-none z-[100]`.
- **`isPointerInNotchZone()` (`notchGeometry.ts`):** zona cieca calcolata con `notchHalfWidth = (hasNotch ? notchWidth : 180) / 2 + 16` e `notchMaxY = hasNotch ? notchHeight + 24 : 48`.

---

## 2. Mappa Componenti & Moduli Attivi

### 2.1 Frontend (`src/`)
- **Entry & Shell:** `main.tsx`, `AppLauncher.tsx`, `AppNotch.tsx`, `AppDock.tsx`.
- **Notch (`src/components/notch/`):** `DynamicNotchOverlay.tsx`, `notchGeometry.ts`, `ColorSamplingHub.tsx`, `LedControlPanel.tsx`, `NotchConfigPanel.tsx`, `PixelPet.tsx`, `PocketShelf.tsx`, `PrecisionTimer.tsx`, `SubagentAvatars.tsx`.
- **Grid & Launcher (`src/components/grid/`):** `LauncherTopBar.tsx`, `LauncherSidebar.tsx`, `FreeLayoutGrid.tsx`, `CategoriesView.tsx`, `GridCell.tsx`, `AppIcon.tsx`, `AppIconCustomizerModal.tsx`, `PageSwitcher.tsx`.
- **Folders (`src/components/folders/`):** `FolderModal.tsx`, `FolderIcon.tsx`, `FolderCustomizer.tsx`, `BatchFolderCreator.tsx`.
- **Shelf & Spaces (`src/components/shelf/`, `src/components/spaces/`):** `LaunchMeDock.tsx`, `SpaceSwitcherModal.tsx`, `WorkflowBuilderModal.tsx`, `WorkflowFolderModal.tsx`, `WorkflowIcon.tsx`.
- **Music & 3D (`src/components/music/`):** `VinylTurntableStudio.tsx`, `VinylDeck2D.tsx`, `VoxelVerseStage.tsx`, `CoverStage.tsx`, `AnimatedCover.tsx`, `FloatingPlayerPill.tsx`, `LyricsViewport.tsx`, `SyncedLyrics.tsx`, `lrclib.ts`, `useDominantColors.ts`, `voxelVerseThemes.ts`.
- **Help Memoria, Ideas & Prompterrr:** `DiskDashboard.tsx`, `JarvisControlModal.tsx`, `UniHubModal.tsx`, `IdeaVaultModal.tsx`, `PromptPipelineView.tsx`.
- **Search & Settings:** `UniversalSearchBar.tsx`, `ClipboardDropdown.tsx`, `EmojiSymbolsPicker.tsx`, `ThemeSettingsModal.tsx`, `CleanUninstallModal.tsx`, `NightLabV2Controller.tsx`, `AppleStyleSwitchOrnament.tsx`, `ParkedFeaturesModal.tsx`, `WidgetCatalogTab.tsx`, `WidgetShowcaseModal.tsx`.
- **Widgets & Wallpaper:** `MusicWidget.tsx`, `PixelPetWidget.tsx`, `WeatherWidget.tsx`, `SystemWidgets/`, `WallpaperRenderer.tsx`.
- **Context, Stores & Services:** `IPCBridgeContext.tsx`, `LauncherStateContext.tsx`, `UIModalContext.tsx`, `VisibilityPauseContext.tsx`, `usePreferencesStore.ts`, `useShellSharedStore.ts`, `useSystemMediaStore.ts`, `useAppleStyleSwitchStore.ts`, `useNightLabV2Store.ts`, `tauriBridge.ts`, `jarvisBridge.ts`, `jarvisVoiceEngine.ts`, `systemDiagnostics.ts`, `universityPipeline.ts`, `calculatorEngine.ts`, `weatherService.ts`.

### 2.2 Rust / Tauri (`src-tauri/src/`)
- `main.rs`, `lib.rs` (entrypoint e registrazione comandi Tauri)
- `window_manager.rs` (gestione finestre `launcher`, `notch`, `dock`, overlay Cocoa)
- `notch_detector.rs` (rilevamento hardware `NSScreen` safeAreaInsets)
- `app_config.rs`, `app_indexer.rs`, `sidecar_manager.rs`, `ipc_client.rs`
- `gestures_hotkeys.rs`, `clipboard_daemon.rs`, `calendar_sync.rs`, `hardware_monitor.rs`, `file_ops_uninstaller.rs`
- `media_observer.rs`, `media_poller.rs`, `media_system_bridge.rs`, `media_animated_artwork.rs`

### 2.3 Backend Python (`backend/`)
- `main.py`, `config/settings.py`
- `core/`: `server.py`, `router.py`, `agent_org.py`, `audio_listener.py`, `focus_manager.py`, `memory_engine.py`, `net_utils.py`, `thread_pool.py`, `voice_engine.py`, `handlers/` (`common.py`, `system_handlers.py`, `memory_handlers.py`, `iot_handlers.py`, `prompterrr_handlers.py`, `voice_shelf_spaces_handlers.py`, `agent_social_wz_handlers.py`).
- `connectors/`: `apple_calendar.py`, `esse3_client.py`.
- `modules/`: `help_memoria/` (`apfs_monitor.py`, `cleaner.py`, `disk_scanner.py`, `system_academic_hub.py`), `iot/` (`audio_sync.py`, `bojia_protocol.py`, `led_controller.py`), `prompterrr/` (`architect.py`, `context_cache.py`, `context_mapper.py`, `critic.py`, `ecosystem_router.py`, `git_manager.py`, `pipeline.py`, `prompt_templates.py`), `shelf/shelf_manager.py`, `spaces/spaces_manager.py`, `social_ingest/reel_harvester.py`, `system_telemetry/jarvis_node_monitor.py`, `treemap_viewer/live_treemap.py`, `whatsapp_wz/wz_connector.py`.

---

## 3. Interfacce, Porte & Connessioni
- **Frontend Dev Server (Vite / Tauri `devUrl`):** `http://localhost:1420` (`src-tauri/tauri.conf.json`).
- **Backend Python WebSocket IPC:** `ws://127.0.0.1:8765` (`WS_HOST = "127.0.0.1"`, `WS_PORT = 8765` in `backend/config/settings.py`), protetto da `JLAUNCHER_IPC_SECRET` iniettato da Tauri Host.
- **Zero-Resource Pause Engine:** `body.launcher-paused` congela tutte le animazioni CSS quando `launcher` è nascosto (`src/index.css`).

---

## 4. Stili, Token Grafici & Skill Attuali

### 4.1 CSS & Design Tokens (`src/index.css`, `src/styles/launchme.css`)
- **Font:** `'SF Pro Display'` (`--apple-font-display`) e `'SF Pro Text'` (`--apple-font-text`), fallback `-apple-system, BlinkMacSystemFont, system-ui, sans-serif`.
- **Liquid Glass (macOS 27 Materials):**
  - Frost: `--apple-glass-frost-lg: 16px`, `--apple-glass-frost-md: 14px`, `--apple-glass-frost-sm: 12px`, `--apple-glass-saturate: 180%`.
  - Dark (default): `--apple-glass-bg: rgba(26, 26, 26, 0.72)`, `--apple-glass-bg-elevated: rgba(26, 26, 26, 0.86)`, `--apple-glass-rim: #a6a6a6`.
  - Light (`[data-apple-theme='light']`): `--apple-glass-bg: rgba(255, 255, 255, 0.7)`, `--apple-glass-bg-elevated: rgba(245, 245, 247, 0.86)`, `--apple-glass-rim: #dbdbdb`.
- **Semantic Colors:** `--accent-blue: #0a84ff`, `--accent-green: #30d158`, `--accent-orange: #ff9f0a`, `--accent-red: #ff453a`.
- **Spring Curves:** `--ease-apple-spring: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-apple-fluid: cubic-bezier(0.16, 1, 0.3, 1)`.

### 4.2 Stato Skill & Governance (`GEMINI.md`)
- **Attive nel contesto:** `jlauncher-engineer`, `frontend-expert`, `python-expert`, `liquid-glass-ios27`, `3d-web-experience`, `figma-implement-motion`, `mobbin` (`best-practices`, `search`), `chrome-devtools`.
- **Escluse dal budget di contesto (leggibili su richiesta da file):** `apple-design`, `impeccable`, `ui-ux-pro-max`, `design-taste-frontend`, `figma-use`.

---

## 5. Dati Mancanti o Ambigui nel Codice
1. **Discrepanza `tauri.conf.json` vs `window_manager.rs` per `notch`:** in `tauri.conf.json` la finestra `notch` parte a `520 × 64`, mentre in `window_manager.rs` le costanti sono `NOTCH_WIDTH = 720.0`, `NOTCH_COMPACT_HEIGHT = 100.0`, `NOTCH_EXPANDED_HEIGHT = 260.0` (e `notchGeometry.ts` arriva fino a `960px` di larghezza nel tab `bento` e `335px + notchPad` di altezza in `settings`).
2. **Dimensioni `launcher`:** non ha `width`/`height` statici in `tauri.conf.json` perché viene adattata al monitor primario.
3. **Misure hardware reali:** dipendono a runtime da `NSScreen` sul Mac specifico; in browser preview (`?window=notch&simNotch=1`) la sagoma simulata è `208 × 37.5px`.
