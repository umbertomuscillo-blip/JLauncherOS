# JLauncherOS vNext — Blueprint "Pane" (`Deoi1WhP83h`) & Tier S Roadmap

> **Regola di isolamento:** La versione corrente di **JLauncherOS** (con i fix sicurezza e gli Handover #3/#4/#5 già verificati) rimane stabile e invariata. Tutte le trasformazioni UI e architetturali elencate qui vanno prototipate e testate in modo isolato prima del merge definitivo.

- **Branch attuale rilevato:** `sandbox/vnext-preview` (Target di lavoro isolato: `feat/vnext-pane-ui` quando parte lo sviluppo).
- **Riferimento visivo P0:** Instagram Reel `Deoi1WhP83h` (`@_code_and_chill_`), frame verificati e archiviati.

---

## 1. Blueprint Visivo a 5 Schermate (`Deoi1WhP83h`)

### 1.1 Shell Unificata (Navigation Rail + Dynamic Island Sync)
- **Navigation Rail sinistra (fissa, compatta):** icone verticali per `Home`, `Tasks`, `Calendar`, `Files/Projects`, `Insights`, `Agents`, `Settings` + avatar utente in basso.
- **Top-Center Dynamic Island (`DynamicNotchOverlay.tsx`):** pillola viva sincronizzata in tempo reale con lo stato Focus (`Focus · 24:43` con anello circolare), notifiche toast espandibili (`Focus started — notifications are held`) e azione rapida **`Undo`** quando un task viene completato.
- **Top-Right Utility Pill:** barra capsule singola (`Cerca`, `+ Nuovo`, `Tema`, `Notifiche`).

### 1.2 Home Bento + Activity Rings (`f00005.jpg` / `f00028.jpg`)
- **Header contestuale:** saluto + conteggio giornaliero (`4 meetings and 6 tasks left today`), 3 pillole KPI (`Done today`, `Focus today`, `Overdue`) e pulsante rapido `+ New task` / `Next: ...`.
- **Griglia Bento 2×2 + Grafico settimanale:**
  1. **Today — Close your rings:** 3 anelli concentrici stile Apple Fitness (`Esami/Task`, `Ore Studio`, `Lezioni/Call`).
  2. **Up next — Calendar:** card blu evidenziata per l'evento imminente con countdown (`in 18 min`), tasto `Join` e lista colorata sotto (sincronizzata con `unihub_state.json` e proposte approvate da `decide_calendar_proposal`).
  3. **Focus — "The island keeps the time":** timer circolare con preset `15m / 25m / 50m`, selettore materia/task e controlli `Pause / End` collegati al Notch.
  4. **My tasks:** checklist giornaliera con pillole materia colorate e badge priorità (`Urgent`, `High`).
  5. **This week:** bar chart settimanale (`Lun..Dom`) con delta percentuale.

### 1.3 Kanban & Lista Task (`f00010.jpg` / `f00014.jpg`)
- Switch `Board | List`, filtri per corso/progetto, priorità e ricerca live.
- Colonne `To do`, `In progress`, `In review`, `Done` per gestire:
  - `studyTasks` di **UniHub ITPS** (*Reti G34*, *Prog II*, *Basi di Dati*, *Statistica*, *Analisi*).
  - Ticket e subagenti **JARVIS / Paperclip** (con card compatte + barra avanzamento `2/3`).

### 1.4 Insights & Analytics (`f00017.jpg` / `f00019.jpg`)
- Selettore finestra `7D | 30D | 90D` + `Export CSV`.
- Grafico SVG **Throughput**, grafico a ciambella **By project** (ripartizione ore per esame/modulo), barra **On time** e grafico **Focus hours**.

### 1.5 Appearance, Glass & Focus Customizer (`f00021.jpg` / `f00024.jpg`)
- Split view in `ThemeSettingsModal.tsx` con:
  - 10 preset **Wallpaper** con anteprima live (*Ash, Sand, Sage, Aurora, Smoke, Tide, Bloom, Ember, Grove, Dusk*).
  - 6 swatch **Accent Color** dinamici.
  - Toggle **`Glass: Clear | Tinted`** + **`Reduce transparency`** accessibile.
  - Steppers **`Session` (`25 min`) / `Break` (`5 min`)** sincronizzati con la Dynamic Island.

---

## 2. Moduli Tier S da Fondere in `vNext`

| Modulo / Target | Reference Principali | Integrazione Progettata |
| :--- | :--- | :--- |
| **Dynamic Notch & Shelf** | `andrealo20/crest`, `lucacadalora/oyenza-studio`, `akalikbergenov/cyclop`, `MuQY1818/OpenYoink`, `AryanRogye/ComfyNotch` | Sync Timer Bidirezionale + Toast `Undo`, File Drop dal telefono via Tailscale/ASUS in `PocketShelf.tsx`, slider luminosità/volume e teleprompter Prompterrr integrato. |
| **Liquid Glass & Wallpaper** | `elysia395/dsh-wallpaper-engine`, `fatihkan/wallnetic`, Reel `Df_DCmrNljO`, `DfppPIWo2aB` | Shader **Clear vs Tinted Glass** con rifrazione bordi GPU-safe, occlusion pause automatica su `WallpaperRenderer.tsx`, wallpaper per-Space. |
| **Audio, Lyrics & 3D Rooms** | `shirkeharsh/mooziac`, Reel `Df2inecsgSV` (*VoxelWall*), Reel `DfUAGekJNzI` | Preset acustici WebAudio (`Car / Club / Cinema / Living / Arena`) + testo sincronizzato + reattività wallpaper in `VinylTurntableStudio.tsx` e `SyncedLyrics.tsx`. |
| **Ricerca Semantica, OCR & Lezioni** | `ARahim3/DigUp`, `yjid/kensaku`, `Zackriya-Solutions/meetily`, `Open-Less/openless` | Indicizzazione locale PDF/dispense `~/University_ITPS`, OCR su Hanging Screenshots, trascrizione lezioni con diarizzazione e dettatura AI al cursore (`Option+P`). |
| **Agent HUD & Virtual Office** | `Louis-CFM/coucou`, `wxtsky/CodeIsland`, `Nanako0129/syrtis`, `burakgon/ai-usage-menubar`, `caezium/burrow`, Reel `DfhKjYtJrxg` (*Mander Difflin*), Reel `DfZrC3EoGtY` (*ECC*) | Approvazioni one-click subagenti dal Notch, Virtual Office con inbox live, monitor quote/token AI in `JarvisControlModal.tsx`, e red-team security step in `CodeDevAgent`. |

---

## 3. Fasi di Prototipazione Isolata (`feat/vnext-pane-ui`)
1. **Sprint 1 — Shell & UniHub "Pane":** Rail sinistra + Home Bento/Rings + Kanban `studyTasks` + Customizer `Clear | Tinted` in preview dedicata.
2. **Sprint 2 — Notch Sync + Audio & Glass:** Timer bidirezionale con toast `Undo`, shader rifrazione Liquid Glass e preset acustici 3D.
3. **Sprint 3 — Ricerca Semantica, OCR & Agent HUD:** Indicizzazione `~/University_ITPS`, OCR screenshot nel Notch e Virtual Office / Token Monitor.
