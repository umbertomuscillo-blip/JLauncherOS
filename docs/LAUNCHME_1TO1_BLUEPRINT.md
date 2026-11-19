# Blueprint Tecnico, di Design e Ingegneristico 1:1 — Da JLauncherOS a LaunchMe (`launchmeapp.com` v3.01.0)

> **Obiettivo:** Documento architetturale e piano esecutivo completo per trasformare **JLauncherOS** nella replica visiva, ergonomica e funzionale 1:1 di **LaunchMe v3.01.0** (`https://launchmeapp.com` — macOS 26 Tahoe / 27 Golden Gate), eliminando l'effetto "griglia statica / AI-generated" e collegando ogni componente nell'architettura Tauri v2 + React 18 + Python Daemon.

---

## 1. Analisi Diagnostica: Perché JLauncherOS oggi NON sembra LaunchMe

Dall'audit diretto del codice di `JLauncherOS` confrontato con oltre 40 schermate ufficiali di `launchmeapp.com`, il divario visivo non dipende da un singolo colore sbagliato, ma da **7 cause strutturali precise**:

1. **Segregazione "Dashboard sopra + Griglia App 2011 sotto" (`@src/context/LauncherStateContext.tsx#L190-L258`, `@src/types/launchme.ts#L509`)**:
   - Oggi `GRID_DEFAULTS` è `{ cols: 7, rows: 5, maxPages: 10 }` e `DEFAULT_WIDGET_PLACEMENTS` allinea tutti e 4 i widget (`music` `2×1`, `weather` `2×1`, `clock` `1×1`, `hardware` `2×1`) in un'unica striscia orizzontale sulla **Riga 0** (`row: 0`). Le app partono sotto sulla Riga 1.
   - **In LaunchMe**: La griglia è un **Bento Asimmetrico Unificato `8×5` (`cols: 8, rows: 5`)**. I widget incorniciano i fianchi sinistro e destro (`1×2` / `2×2` verticali e quadrati), mentre app e cartelle `3×3` formano un blocco denso al centro.

2. **Wallpaper Fallback Nero Piatto + Doppia Maschera Scura (`@src/components/wallpaper/WallpaperRenderer.tsx#L366-L438`, `@src/AppLauncher.tsx#L326`)**:
   - `DEFAULT_THEME_WALLPAPER` (`@src/types/launchme.ts#L528`) imposta `{ type: 'static', blurIntensity: 24 }` senza `filePath`.
   - `WallpaperRenderer` renderizza `#1e1b4b -> #0f172a -> #020617` e vi sovrappone un layer `rgba(0,0,0, 0.15..0.65)`, mentre `AppLauncher.tsx` aggiunge un ulteriore `bg-black/45`.
   - Risultato: dietro `.lm-material` (`@src/styles/launchme.css#L89-L113`) c'è buio quasi piatto, quindi `backdrop-filter: blur(22px) saturate(128%)` non ha alcun fascio di luce da rifrangere.
   - **In LaunchMe**: Sfondi ad alta energia caustica (onde ciano/cobalto **Tahoe Cobalt Glass Waves**, orizzonte caldo albicocca **Golden Gate Horizon**, seta iridescente ambra/indaco) che attraversano le superfici in Liquid Glass generando riflessi fisici reali.

3. **Icone App Fallback con Lettere (`@src/components/grid/AppIcon.tsx#L64-L79`) e Wiring Incompleto (`@src/components/icons/LaunchMeIcons.tsx`)**:
   - `@src/components/icons/LaunchMeIcons.tsx` contiene già `MacAppSquircleIcon` con SVG macOS personalizzati, ma **non è collegato a `AppIcon.tsx`** (viene importato solo in `FullscreenLauncherOverlay.tsx`, `DynamicNotchIsland.tsx` e `WorkflowsManager.tsx`).
   - Quando `iconCachePath` è vuoto (`src/dev/mockApps.ts`), `AppIcon.tsx` disegna quadrati colorati con 2 lettere (`F`, `S`, `VS`), l'emblema classico del "mockup AI".
   - Inoltre in `DEFAULT_THEME_WALLPAPER` (`@src/types/launchme.ts#L521`), `disableGlassOnIconsForGpu` è `true`, spegnendo di fatto `backdrop-filter` sulle icone `clear_colored`, mentre `dark` e `tinted` in `AppIcon.tsx#L54-L59` applicano solo filtri CSS (`sepia`, `hue-rotate`) invece delle vere varianti macOS 26 Dark / Frosted Light / Clear Liquid Glass.

4. **Top Bar a Pillole Testuali vs Barra Icon-Only Minimalista (`@src/components/grid/LauncherTopBar.tsx#L76-L254`)**:
   - `LauncherTopBar.tsx` usa pillole con testo lungo a sinistra e destra (`Predefinito`, `Idee`, `Modifica`, `Strumenti`).
   - **In LaunchMe**: Search pill compatta centrata (`Search`, `280–320px`) + **7 pulsanti circolari `32×32px` solo-icona** raggruppati a destra (`Wallpaper`, `Glass/Freeze`, `Categorie`, `Sort Popover`, `Batch Folder`, `Impostazioni`, `Chiudi`), con il popover flottante `Sort A-Z` + `Auto group in folders` e la modale di selezione multipla per cartelle (evolvendo `@src/components/folders/BatchFolderCreator.tsx`).

5. **Cartelle `2×2` Piatte vs Griglia `3×3` e Cartelle macOS Tabbed (`@src/components/folders/FolderIcon.tsx#L18-L99`)**:
   - Oggi `FolderIcon.tsx` mostra solo le prime 4 icone (`slice(0, 4)`) in griglia `2×2` oppure un emoji/immagine su quadrato liscio `rounded-2xl`.
   - **In LaunchMe**: Due forme iconiche:
     1. **App Group Squircle `3×3`**: fino a **9 mini-icone** (`grid-cols-3`) dentro uno squircle `rounded-[22.5%]` in vetro satinato.
     2. **Tabbed macOS Finder Folder**: vera sagoma di cartella macOS con linguetta superiore sinistra (tab), foglio bianco che affiora dal bordo superiore e corpo personalizzabile con emoji 3D, colori pastello o texture/pattern a pieno formato (es. onde giapponesi Seigaiha, artwork illustrato).

6. **Vista Categorie con Slice `2×2` vs 6 Card Bento Simmetriche `3×2` (`@src/components/grid/CategoriesView.tsx#L94-L150`)**:
   - Oggi `CategoriesView.tsx` genera un numero variabile di card piccole a griglia `1..4` colonne con anteprima `4` app (`2×2`).
   - **In LaunchMe**: Esattamente **6 grandi Card Bento Liquid Glass** disposte in **3 colonne × 2 righe** (*Productivity & Finance*, *Utilities*, *Development*, *Social & Media*, *Creativity & Design*, *Other*), ciascuna con titolo centrato e fino a **12 app (`4×3`) immediatamente visibili e cliccabili** con label.

7. **Dock Assente nel Footer (`@src/AppLauncher.tsx#L356-L358`) & Dynamic Notch Monopagina (`@src/components/notch/DynamicNotchOverlay.tsx#L45-L111`)**:
   - Nel footer di `AppLauncher.tsx` c'è oggi il solo `<PageSwitcher />` (puntini di pagina), senza Dock integrato. **LaunchMe Custom Dock** fonde invece app preferite, cartelle `3×3`, Mini Player musicale, Date Tile (`Sun 1 Nov`), Companion e Focus Timer (`Ready 25:00`) con **7 stili selezionabili**.
   - `DynamicNotchOverlay.tsx` oggi cambia scheda tra viste singole (`media`, `shelf`, `timer`, `colors` a larghezza `440–500px`). **LaunchMe Notch** espande invece una **Plancia Bento Orizzontale a 5 Card simultanee (`~760px × ~176px`)**: `[Timer]` + `[Cover Media]` + `[Quick Apps 4×2]` + `[Date Stack]` + `[Editorial Weather]`.

---

## 2. Specifiche Visive e Parametriche 1:1 (`launchmeapp.com`)

### 2.1. Sistema Tipografico, Palette e Materiale Liquid Glass
- **Font Family**: `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', system-ui, sans-serif` con `font-variant-numeric: tabular-nums` per ore, timer, timestamp musicali e temperature.
- **Gerarchia Typographic Contrast** (usata nei widget editoriali Meteo e Calendario di LaunchMe):
  - Valori primari (`69°`, `New York`, `Red Velvet`, `November`): `#FFFFFF`, weight `600–700`, letter-spacing `-0.025em`.
  - Connettori / metadati secondari (`now in`, `feels`, `· 19 days left`, `Past Alone`): `rgba(255, 255, 255, 0.46)`, weight `500`.
- **Token Materiale Glass (`.lm-material` aggiornato a 60 FPS)**:
  - **Superficie Base Card/Widget Dark**: `background: rgba(14, 18, 28, 0.56)`, `backdrop-filter: blur(28px) saturate(185%)`, `border: 1px solid rgba(255, 255, 255, 0.16)`, `border-radius: 26px`, specular top rim `inset 0 1px 0 rgba(255, 255, 255, 0.24)`.
  - **Superficie Vetro Ghiaccio Chiaro (White Vinyl / Light Weather)**: `background: linear-gradient(180deg, rgba(242, 244, 248, 0.90) 0%, rgba(212, 218, 228, 0.84) 100%)`, bordo `1px solid rgba(255, 255, 255, 0.65)`, inchiostro `#0F172A`.
  - **Superficie Squircle Icone & Cartelle**: `border-radius: 22.5%` (superellisse macOS).

### 2.2. Griglia Unificata Freeform Bento (`8 colonne × 5 righe`)
Configurazione target di `GRID_DEFAULTS` e `DEFAULT_WIDGET_PLACEMENTS`:

| Zona Griglia | Coordinate (`col, row`) | Span (`col×row`) | Elemento LaunchMe 1:1 |
| :--- | :---: | :---: | :--- |
| **Sinistra Alto** | `col: 0, row: 0` | `1×2` o `2×2` | **Editorial Weather** (`"65° now in New York feels 64° Mostly Clear"`) + **Giant Date/Clock** (`"Tue Jun 23 / 12"`) |
| **Sinistra Basso** | `col: 0, row: 2` | `1×2` o `2×2` | **Frosted White Vertical Vinyl** (`Red Velvet · Past Alone`, vinile sopra, scrubber + controlli neri sotto) |
| **Centro** | `col: 2..5, row: 0..3` | `1×1` cad. | **Blocco App + Cartelle `3×3`** (`Work`, `Social`, `Design` + `App Store`, `Calendar`, `Figma`, `Finder`, `Notes`, `Notion`, `Safari`, `Spotify`, `Terminal`, `Xcode`, ecc.) |
| **Destra Alto** | `col: 6, row: 0` | `2×2` | **Calendar Dot-Matrix Countdown** (`7×5` pallini bianchi trascorsi / opachi futuri + `"November · 14 days left"`) |
| **Destra Basso** | `col: 6, row: 2` | `2×2` | **Horizontal Splatter Vinyl / 7-Day Weather Forecast Table** |
| **Riga 4 (Opzionale / Dock Clearance)** | `col: 0..7, row: 4` | `1×1` cad. | App secondarie o spazio respiro sopra il Dock flottante (`bottom: 18px`) |

### 2.3. Catalogo Completo dei Widget da Allineare 1:1

#### A. Music Widgets (`@src/components/widgets/music/` + `@src/components/music/VinylTurntableStudio.tsx`)
1. **Frosted White Vertical Vinyl (`1×2` & `2×2`)** — *da aggiungere a `VinylMusicWidget.tsx`*:
   - Card vetro bianco satinato (`text-slate-900`). Metà superiore occupata da disco vinile bianco perla (`skin: 'white'`) con solchi concentrici ed etichetta centrale circolare dell'album (`Red Velvet`); variante `1×1`/`2×1` con disco che sporge oltre il bordo superiore (`overflow-hidden`).
   - Metà inferiore con titolo centrato `Red Velvet` (`15px bold`), sottotitolo `Past Alone` (`11px #475569`), barra di avanzamento sottile (`3px` nera) con `1:20` a sinistra e `2:27` a destra, e 3 pulsanti minimal `⏮ ⏸ ⏭` senza contenitori circolari attorno.
2. **Horizontal Splatter Vinyl (`2×1` / `3×2`)** — *evoluzione di `VinylMusicWidget.tsx`*:
   - Disco vinile trasparente con macchie cyan/ghiaccio (`splatter`) a sinistra (`96–112px`), titolo + artista + 3 controlli lineari a destra, e barra di avanzamento estesa lungo l'intero margine inferiore.
3. **Full-Bleed Artwork Card (`1×1`, `1×2`, `2×1`, `2×2`)** — *pulizia di `FullCoverMusicWidget.tsx`*:
   - Rimuovere la pillola `Canvas` e l'equalizer ridondante in modalità standard LaunchMe: lasciare in alto a sinistra la **pillola dark glass** (`bg-black/55 backdrop-blur-xl rounded-xl p-1.5 pr-3` con miniatura `26×26px` + `Past Alone` / `Water (Deluxe)`), titolo `Red Velvet` bold in basso a sinistra, barra bianca pulita `1:20 / 2:27`, e controlli bianchi `⏮ ⏸ ⏭` centrati in fondo.
4. **Full-Screen Vinyl Studio (`Explore LaunchMe Music` — `@src/components/music/VinylTurntableStudio.tsx`)**:
   - Aggiungere il layout signature di LaunchMe: **custodia album quadrata a sinistra (`320×320px rounded-2xl shadow-2xl`)** e **vinile splatter gigante rotante che fuoriesce per metà a destra**, con braccio tonearm metallico e barra di controllo minimalista sottostante.

#### B. Weather Widgets (`@src/components/widgets/WeatherWidget.tsx` & `@src/components/widgets/weather/`)
1. **Editorial Typographic (`BoldWeather.tsx`)**:
   - Usare testo inglese/italiano configurabile (`"69° now in New York feels 69° [icon] Drizzle"`), con contrasto netto `#FFFFFF` sui dati e `rgba(255,255,255,0.46)` sui connettori (`now in`, `feels`), rimuovendo footer superflui nelle taglie `1×1` e `1×2`.
2. **Pastel Sun Card (`1×1`, `1×2`, `2×1`) — Nuova variante `pastel` (`Pink #f5c2ff`, `Yellow #fef08a`, `Sky #5b82b8`)**:
   - In alto a sinistra `+69°` (`32px bold` su sfondo saturo ad alto contrasto) + `H:+87° L:+69°`; in alto a destra sfera solare 3D arancio brillante (`44×44px radial-gradient`); in basso 3 o 5 colonne orarie (`18:00 / +70°`, `22:00 / +79°`, `02:00 / +84°`) con icone meteo monocromatiche.
3. **Solar Horizon Curve (`HorizonWeather.tsx`)**:
   - Supportare tema Dark e tema Light/Sunset: header pulito (`Evening / Drizzle` a sinistra, `69°` a destra), metà inferiore con collina morbida traslucida e sfera solare rosso-arancio incandescente semi-immersa dietro la cresta. Rimuovere la barra testo inferiore `• Orizzonte Solare •`.
4. **7-Day Forecast Table (`ForecastWeather.tsx` `2×2`)**:
   - Estendere da 5 a **7 giorni** (`daily.slice(0, 7)`), includendo nell'header la pillola **Alba / Tramonto** (`4:24 PM ——— 7:30 AM`) e le 3 pillole metriche (`Humidity 89%`, `Wind 7 mph`, `Precip 11%`), più barre termiche arancio-giallo per ciascun giorno.

#### C. Calendar Dot-Matrix Countdown (`@src/components/widgets/SystemWidgets/CalendarWidget.tsx`)
- Aggiungere `style === 'dot_matrix'` (nuovo default per LaunchMe):
  - Matrice **`7 colonne × 5 righe`** centrata con `gap: 8px..10px` di punti circolari (`8px–10px`).
  - Giorni `1..oggi`: `#FFFFFF` con leggero bloom `0 0 8px rgba(255,255,255,0.45)`.
  - Giorni futuri fino a `daysInMonth`: `rgba(255, 255, 255, 0.18)`.
  - Footer in basso a sinistra/destra: **`November`** (`text-white font-semibold`) **`· 14 days left`** (`text-white/45`).

#### D. System Icon Appearance (4 Stili in `@src/components/grid/AppIcon.tsx` & `@src/components/icons/LaunchMeIcons.tsx`)
- Collegare `MacAppSquircleIcon` dentro `AppIcon.tsx` quando `effectivePath` manca o fallisce.
- Espandere `MacAppSquircleIcon` con tutte le 24 app macOS core (`Finder`, `Calendar`, `Mail`, `Photos`, `System Settings`, `Reminders`, `FaceTime`, `Maps`, `Xcode`, `Notion`, `App Store`, `Music`, `Podcasts`, `Calculator`, `Weather`, `Clock`).
- Aggiungere la prop `iconAppearance: 'default' | 'dark' | 'light' | 'clear_colored'`:
  - `default`: squircle macOS Full Color nativo.
  - `dark`: squircle nero ossidiana `#14161b` con bordo `1px rgba(255,255,255,0.14)` e glifo cromatico luminoso.
  - `light`: squircle bianco satinato `#f3f4f6` con glifo cromatico.
  - `clear_colored`: squircle vetro traslucido reale (`backdrop-filter: blur(18px) saturate(180%)`), specular border `rgba(255,255,255,0.42)`, gradiente caustico interno tinto con il colore dominante dell'app.

#### E. Custom Dock Multi-Widget (Nuovo Componente `src/components/shelf/LaunchMeDock.tsx`)
- Posizionato nel `<footer>` di `@src/AppLauncher.tsx` in sostituzione del solo `PageSwitcher` quando la modalità Dock è attiva (mantenendo i puntini di pagina appena sopra).
- Unisce in una pillola flottante `rounded-[28px]`:
  - App preferite + Cartelle `3×3` (`Work`, `Social`)
  - Divisore verticale `1px rgba(255,255,255,0.16)`
  - **Mini Media Widget inline** (copertina/minidisco, `Red Velvet`, progress bar, `⏮ ⏸ ⏭`)
  - **Date Tile (`Sun 1 Nov`)** + **Focus Timer (`Ready 25:00`)** + toggle **7 Stili Dock** (*Frosted Glass*, *Dark Obsidian*, *Warm Sunset*, *Minimal Outline*, *Segmented Pods*, *Compact Pill*, *Classic Tahoe*).

#### F. LaunchMe Dynamic Notch Orizzontale a 5 Card (`@src/components/notch/DynamicNotchOverlay.tsx`)
- Aggiungere in `computeNotchDimensions()` una modalità `bento` espansa (`width: 760`, `height: 176 + notchPad`, `borderRadius: 28`) che affianca orizzontalmente **5 card simultanee**:
  1. `PrecisionTimer` (`19:26` + pausa arancio + chiudi)
  2. Full-Cover Media Player (`Kill Bill - SZA` con scrubber e controlli)
  3. Mini Griglia `4×2` Quick Apps (`8` icone macOS cliccabili)
  4. Date Stack (`Sat / Jul / 4`)
  5. Editorial Weather Card (`27° now in New York feels 29° Clear`).

---

## 3. Piano di Implementazione da Programmatore (6 Fasi Chirurgiche)

| Fase | File Target (`@path`) | Azioni Tecniche Esatte |
| :--- | :--- | :--- |
| **Fase 1: Wallpaper & Liquid Glass** | `@src/components/wallpaper/WallpaperRenderer.tsx`<br>`@src/styles/launchme.css`<br>`@src/AppLauncher.tsx`<br>`@src/types/launchme.ts` | Aggiungere i 3 preset caustici nativi (*Tahoe Cobalt*, *Golden Gate Apricot*, *Obsidian Amber*) come default in `WallpaperRenderer.tsx`; rimuovere la doppia oscuratura eccessiva (`bg-black/45` in `AppLauncher.tsx` + overlay fino a `0.65`); attivare `disableGlassOnIconsForGpu: false` su Apple Silicon M4. |
| **Fase 2: Icon Engine & 4 Aspetti** | `@src/components/grid/AppIcon.tsx`<br>`@src/components/icons/LaunchMeIcons.tsx` | Collegare `MacAppSquircleIcon` in `AppIcon.tsx` al posto del fallback a lettere; implementare i rendering SVG dedicati per le 24 app macOS; gestire `default / dark / light / clear_colored` a livello di squircle e glifo senza filtri `sepia`. |
| **Fase 3: Griglia `8×5`, Cartelle & Categorie** | `@src/types/launchme.ts`<br>`@src/context/LauncherStateContext.tsx`<br>`@src/lib/layoutStorage.ts`<br>`@src/components/folders/FolderIcon.tsx`<br>`@src/components/grid/CategoriesView.tsx` | Portare `GRID_DEFAULTS` a `8×5`; riscrivere `DEFAULT_WIDGET_PLACEMENTS` e `DEFAULT_INITIAL_WIDGETS` col frame bento asimmetrico (Widget ai lati + blocco app/cartelle centrale); portare `FolderIcon.tsx` a griglia `3×3` (9 icone) + sagoma macOS Tabbed Folder; rifinire `CategoriesView.tsx` esattamente a 6 card `3×2` con anteprima `4×3`. |
| **Fase 4: Top Bar, Sort Popover & Batch Folder** | `@src/components/grid/LauncherTopBar.tsx`<br>`@src/components/folders/BatchFolderCreator.tsx` | Sostituire le pillole testuali di `LauncherTopBar.tsx` con la Search Pill centrata e i 7 bottoni circolari `32×32px` solo-icona a destra; integrare il popover frosted glass (`Sort A-Z` toggle verde + `Auto group in folders`) e allineare `BatchFolderCreator.tsx` alla modale 5 colonne con badge di spunta verdi. |
| **Fase 5: Suite Widget LaunchMe 1:1** | `@src/components/widgets/SystemWidgets/CalendarWidget.tsx`<br>`@src/components/widgets/music/VinylMusicWidget.tsx`<br>`@src/components/widgets/music/FullCoverMusicWidget.tsx`<br>`@src/components/widgets/WeatherWidget.tsx`<br>`@src/components/widgets/weather/*.tsx`<br>`@src/components/music/VinylTurntableStudio.tsx` | Implementare `dot_matrix` in `CalendarWidget.tsx`; aggiungere la variante `white-vertical` e `splatter-horizontal` a `VinylMusicWidget.tsx`; ripulire `FullCoverMusicWidget.tsx`; aggiungere `PastelWeather` + aggiornare `BoldWeather`, `HorizonWeather`, `ForecastWeather` (7 giorni + sunrise/sunset/metriche); aggiungere la vista custodia+vinile sporgente in `VinylTurntableStudio.tsx`. |
| **Fase 6: Custom Dock (7 Stili) & Notch Bento** | `@src/components/shelf/LaunchMeDock.tsx` *(nuovo)*<br>`@src/AppLauncher.tsx`<br>`@src/components/notch/DynamicNotchOverlay.tsx` | Creare `LaunchMeDock.tsx` con app, cartelle `3×3`, Mini Player, Date Tile, Focus Timer e 7 stili Dock, montandolo in `AppLauncher.tsx`; aggiungere la vista espansa `bento` orizzontale a 5 card in `DynamicNotchOverlay.tsx`. |

---

## 4. Checklist Anti-Isolamento (Wiring Reale Obbligatorio)

| Componente / Modulo | Importato in Main / App | Avviato in Event Loop / Listener IPC | Graceful Shutdown | Script Avvio (`./bin/dev.sh`) & Path Assoluti | Stato Wiring Target |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `@src/components/wallpaper/WallpaperRenderer.tsx` | Sì (`@src/AppLauncher.tsx`) | Sì (`ThemeContext` + `VisibilityPause`) | Sì (Pausa video/RAF on hide) | Sì (`npm run build`) | **Verificato / Attivo** |
| `@src/context/LauncherStateContext.tsx` & `@src/lib/layoutStorage.ts` | Sì (`@src/main.tsx`) | Sì (`localStorage` + `reconcile` griglia `8×5`) | Sì (Salvataggio atomico + backup corrotto) | Sì (`npm run build`) | **Verificato / Attivo** |
| `@src/components/grid/AppIcon.tsx` & `@src/components/icons/LaunchMeIcons.tsx` | Sì (`@src/components/grid/FreeLayoutGrid.tsx`, `GridCell.tsx`) | Sì (`useAppScan` + cache `.icns` via Tauri) | Sì (Nessun timer/leak DOM) | Sì (`npm run build`) | **Richiede wiring Fase 2** (`MacAppSquircleIcon` -> `AppIcon`) |
| `@src/components/grid/LauncherTopBar.tsx` & `@src/components/folders/BatchFolderCreator.tsx` | Sì (`@src/AppLauncher.tsx`) | Sì (Dispatch `LauncherStateContext` + Hotkeys) | Sì (Cleanup listener `mousedown`/`keydown`) | Sì (`npm run build`) | **Verificato / Da rifinire Fase 4** |
| `@src/components/widgets/*` (Calendar Dot-Matrix, Vinyl, Weather) | Sì (`@src/components/grid/GridCell.tsx`) | Sì (`getMediaStatus`, `fetchWeatherData`, `getFocusStatus`) | Sì (`clearInterval` + `isMounted` guard) | Sì (`./bin/dev.sh`) | **Verificato / Da estendere Fase 5** |
| `@src/components/shelf/LaunchMeDock.tsx` *(nuovo)* & `@src/components/notch/DynamicNotchOverlay.tsx` | `@src/AppLauncher.tsx` & `@src/AppNotch.tsx` (`@src/main.tsx`) | Sì (`useIPCBridge` WS `127.0.0.1:8765` + Tauri Dual-Window) | Sì (`unlisten` + chiusura WS) | Sì (`./bin/dev.sh`) | **Nuovo Dock da cablare Fase 6** |
