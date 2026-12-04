# JLauncherOS & JARVIS — Master Triage Roadmap (45/45 Curated Items)

> **Vincoli Architetturali Permanenti:**
> 1. **Mac Clean Rule:** Nessun peso LLM o cache AI pesante locale sul MacBook Air M4. Tutta l'AI locale gira sull'ASUS (`100.91.222.62`).
> 2. **Isolamento Branch `vNext`:** La versione attuale di `JLauncherOS` resta stabile; tutte le feature `vNext` (UI Liquid Glass, Dock, Notch, Vinyl Studio vNext, Pane blocks) vanno su branch isolato `feat/vnext-pane-ui` (derivato da `sandbox/vnext-preview`).
> 3. **Separazione ASUS/Web vs JLauncherOS:** Dashboard JARVIS, Knowledge Base web/legale/SEO/e-commerce e tool security vivono esclusivamente su ASUS / interfaccia web dedicata (`100.91.222.62` / tunnel `:8780` / repo web privata opzionale).

---

## Sprint 1 — MASSIMA PRIORITÀ: Unified JARVIS Dashboard & Widgets Collection (ASUS / Web)
> **Target:** ASUS Server (`~/jarvis-server/`) & Browser Web (`http://127.0.0.1:8780/`). **Zero modifiche a `JLauncherOS`.**

- **[curated_44]** `DfkNvnePItL` (`_code_and_chill_`) — **Unified JARVIS/ASUS Control Dashboard**: un unico link web (accessibile solo all'utente / opzionale pagina web o repo GitHub privata) per controllare interamente JARVIS e l'ASUS con animazioni moderne e reattive. *(MASSIMA PRIORITÀ)*
- **[curated_08]** `DfhKjYtJrxg` — **Open-Source Agent/Server Visual Dashboard**: schermata di controllo grafico per tenere sott'occhio lo stato dell'ASUS e degli agenti locali (solo su ASUS/web, non dentro `JLauncherOS`).
- **[curated_01]** `https://heynixi.app` — **HeyNixi Feature & UX Parity**: studiare tutte le integrazioni e il modo in cui opera Nixi e portarle dentro JARVIS sull'ASUS (`ai_bridge.py` / worker / connettori).
- **[curated_39]** `DfkBGDyDgqS` — **WIDGETT Full Collection**: cattura screen di ogni singola schermata/slide del carosello e creazione della pagina `WIDGETS_COLLECTION.html` su ASUS con tutti i widget raccolti e selezionabili. *(MASSIMA PRIORITÀ)*

---

## Sprint 2 — ASUS JARVIS Brain, Knowledge Base & Link Retry (ASUS Only)
> **Target:** Memoria locale & skill di JARVIS sull'ASUS (`~/jarvis-server/`). **Zero modifiche a `JLauncherOS`.**

### 2A — Web Dev, Legal, E-Commerce (`gigisboutique` Giulia), Speed & SEO Memory Ingestion
Quando l'utente comunica a JARVIS che sta creando o pubblicando un sito web (es. `gigisboutique`), JARVIS deve fornire proattivamente tutte le accortezze legali, di compliance, performance e SEO estratte da:
- **[curated_15]** `DfuNgS4zEgi` — Leggi e adempimenti obbligatori per la pubblicazione di siti web (sito Giulia).
- **[z_7e427d2ee465]** `https://www.youtube.com/watch?v=rMdTqiWQyb0&t=135` — Guida e-commerce "Come vendere online senza rischiare" per `gigisboutique` di Giulia.
- **[curated_09]** `DfktybYhtUp` — Checklist accortezze apertura siti web professionali.
- **[curated_31]** `DgNEXxxoHHh` — Compliance e cose da fare per evitare denunce/sanzioni sui siti web.
- **[curated_18]** `Df4_h4wTohr` — Tecniche e best practice per velocizzare i siti web.
- **[curated_19]** `Df4JKexoKUZ` — Tecniche SEO per aumento visibilità siti web.

### 2B — Security Audit Skill su ASUS
- **[curated_06]** `DfZrC3EoGtY` — Valutazione e integrazione come skill difensiva/audit di JARVIS sull'ASUS per individuare vulnerabilità su propri siti web (incluso audit media/ripping).

### 2C — Retry Link Non Funzionanti / Falliti (Playwright + Cookie `.instagram.com`)
- **[curated_25]** `DePnmwtKb1v` — Vinyl player (approvato ma link/estrazione non funzionante -> riprovare).
- **[curated_22]** `Df9ifPYJhBA` — Griglia per sito web -> riprovare recupero media/contenuto.
- **[curated_33]** `Dfsaf2Dyaod` — Security site -> riprovare recupero carosello/slide.
- **[curated_41]** `DgCS_2xE7S1` — Token Antigravity -> riprovare recupero carosello/slide.

---

## Sprint 3 — Unified Atlas (108 Repo + Skills + Plugins) & Antigravity Mac Skills
> **Target:** `~/jarvis-server/docs/research/GITHUB_ATLAS.html` (ASUS) & `~/.gemini/config/skills/` (Mac).

- **[curated_37]** `DfR2CbKTjdO` (Claude Code Plugins) — Aggiungere tab **Plugin** nella stessa schermata dell'Atlante GitHub (`GITHUB_ATLAS.html`).
- **[curated_40]** `DfyCpo9Cict` (Elenco Skill Utili) — Aggiungere tab **Skill** nell'Atlante unificato e integrare le skill valide.
- **[curated_34]** `DgIOjdDjowP` (Migliori Skill & Pulizia Vecchie) — Censire nel reparto Skill dell'Atlante, confrontare con le skill installate e fare audit su quali tenere in `JLauncherOS` / Antigravity e quali rimuovere.
- **[curated_32]** `DgP6uvfk1ns` (Antigravity Plugin) — Estrarre l'elenco completo dei plugin consigliati per Antigravity sul Mac.
- **[curated_04]** `DerIPDiNm4Y` (4 GitHub Design Repo) — Valutare le 4 repo di grafica e decidere se/come integrarle nell'Atlante o in `vNext`.
- **[curated_16]** `DfxBl6Dx_RS` (**TASTE Design Skill**) — Installare la skill **TASTE** sia in JARVIS (ASUS) sia nelle skill Antigravity del Mac (`~/.gemini/config/skills/`).
- **[curated_38]** `DgRw-OnkTab` (Skill Design + Profilo Autore) — Rivedere tutte le slide del post ed esplorare il profilo del creator per proporre ulteriori risorse utili.
- **[curated_17]** `DfzNhfVmdDJ` (Agency Agents) — Valutazione fattibilità rispetto al vincolo **Mac Clean** (orchestrare sul Mac solo definizioni/prompt leggeri mantenendo l'esecuzione LLM su ASUS).

---

## Sprint 4 — `JLauncherOS vNext` Core UI: iOS Liquid Glass, Dynamic Notch, Dock & iPhone Drop
> **Target:** `/Users/umbertomuscillo/Downloads/JLauncherOS` sul branch isolato `feat/vnext-pane-ui`.

- **[curated_13]** `DfppPIWo2aB` + **[curated_23]** `Df9wMrTTC6K` + **[curated_42]** `Df_DCmrNljO` — **True iOS Liquid Glass System**: studiare shader, rifrazione reale, bordi speculari e materiali traslucidi iOS per il redesign di `JLauncherOS vNext`.
- **[curated_24]** `Df-2JQ0sEhq` + **[curated_30]** `Df76TIcM0LL` — **Dynamic Notch vNext**: elencare tutte le micro-funzioni mostrate in `Df-2JQ0sEhq` e i miglioramenti LaunchMe di `Df76TIcM0LL` prima dell'implementazione.
- **[curated_10]** `DfnWiimSSlX` + **[curated_26]** `DgEXHeggzMe` — **iPhone ↔ Mac File & Photo Drop**: integrazione fluida per passaggio file/foto tra iPhone e `JLauncherOS` tramite Notch/bridge locale.
- **[curated_27]** `DfnuFfyioUt` — **Bottom Dock Customization**: personalizzazione avanzata della dock/barra inferiore.

---

## Sprint 5 — `Vinyl Studio vNext` (Audio Spatial Profiles, Voxelverse/Voxelwall, Canopy, Lyrics)
> **Target:** `VinylStage3D` e player musicale di `JLauncherOS vNext` (`feat/vnext-pane-ui`).

- **[curated_20]** `Df2inecsgSV` (**Voxelverse & Voxelwall**) — Replicare integralmente grafiche, wallpaper reattivi e rendering testi in `Vinyl Studio`.
- **[curated_21]** `DgC-D2qhWQc` (**Canopy**) — Studiare e replicare le schermate di Canopy all'interno di `Vinyl Studio`.
- **[curated_29]** `DgJzUXYA5bF` — **Testo animato + Alone Ambient Screen Glow** attorno allo schermo per `Vinyl Studio`.
- **[curated_11]** `DffPiY5BWAW` — **Video Album Art & HD Widescreen Covers**: studiare come integrare canvas video degli album o espandere copertine quadrate a schermo intero rettangolare in alta qualità senza artefatti.
- **[curated_12]** `DfakZuSvGeu` (**LaunchMe Music UI**) — Studiare interfacce, collegamenti player e transizioni per `Vinyl Studio`.
- **[curated_02]** `DfUAGekJNzI` — **Spatial Audio Room/Club Profiles**: ricerca sul profilo e setup audio del creator per simulare acustiche diverse in cuffia (es. club/house discoteca, sala concerti, studio) tramite filtri WebAudio/convolver in `Vinyl Studio`.

---

## Sprint 6 — `UniHub ITPS` & `Pane` Reorderable Task Blocks
> **Target:** `/Users/umbertomuscillo/Developer/UniHubITPS` + `JLauncherOS vNext` (`feat/vnext-pane-ui`).

- **[curated_43]** `Deoi1WhP83h` (**"Pane" — Reorderable Task Blocks & Charts**) — Cattura completa di schermate/animazioni; implementazione della struttura a blocchi riordinabili dall'utente per piano giornaliero e multiday + grafici in **UniHub ITPS** (studio & esami), **JLauncherOS vNext** e **JARVIS**.

---

## Archivio Scartati & Parcheggiati (10 Item)
| ID | Stato | Nota |
| :--- | :--- | :--- |
| `[curated_03]` | Scartato | Jarvis reel generico |
| `[curated_05]` | Parcheggiato (Altro progetto) | Giochino DJ / musica — idea salvata per progetto separato |
| `[curated_07]` | Scartato | WZ di Jarvis (`vm.tiktok.com/ZN8f357eb/`) |
| `[curated_14]` | Scartato | Repo Nintendo Switch |
| `[curated_28]` | Scartato | Musica + AI non pertinente a `JLauncherOS` |
| `[curated_35]` | Scartato | Da adattare a Jarvis (scartato in triage) |
| `[curated_36]` | Scartato | Profilo `24ai.impulse` |
| `[curated_22]` | Scartato per link rotto → **Spostato in Sprint 2C Retry** | Griglia web |
| `[curated_33]` | Scartato per link rotto → **Spostato in Sprint 2C Retry** | Security site |
| `[curated_41]` | Scartato per link rotto → **Spostato in Sprint 2C Retry** | Token Antigravity |
