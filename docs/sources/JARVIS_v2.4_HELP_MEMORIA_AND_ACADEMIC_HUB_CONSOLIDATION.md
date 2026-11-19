# 📦 RELEASE SOURCE: JARVIS v2.4 — Consolidamento Help Memoria: Thermal Watchdog, APFS Storage & Hub Universitario ITPS (Canale L-Z)
**Data Release:** 2026-11-18 | **Versione Precedente:** v2.3 | **Stato Test Suite:** [Pytest PASSED] + [Vitest PASSED] + [TypeScript Build 0 Errors]

## 📊 Matrice di Stato Globale dei 6 Pilastri (Cumulativa)
| Pilastro | Documento Madre | Versione Attuale | Stato Wiring Reale (`@main.py` / `@lib.rs`) | File `@` Principali Toccati in questa v2.X |
| :--- | :--- | :--- | :--- | :--- |
| 1. Core & Runtime | `@01_core_and_runtime.md` | v2.4 | ATTIVO | `@backend/core/router.py`, `@backend/core/agent_org.py` |
| 2. Voice Engine & Audio | `@02_voice_engine_and_audio.md` | v2.4 | ATTIVO | `@backend/core/voice_engine.py` |
| 3. Second Brain & Memory | `@03_memory_and_knowledge_graph.md` | v2.4 | ATTIVO | `@backend/modules/help_memoria/system_academic_hub.py`, `@backend/modules/help_memoria/cleaner.py` |
| 4. Connectors & Vision | `@04_connectors_and_integrations.md` | v2.4 | ATTIVO | `@backend/modules/whatsapp_wz/wz_connector.py` |
| 5. Proactivity & Agents | `@05_proactivity_and_subagents.md` | v2.4 | ATTIVO | `@backend/core/agent_org.py` (`SysAdminAgent` & `UniStemAgent`) |
| 6. Generative UI & App | `@06_generative_ui_and_packaging.md` | v2.4 | ATTIVO | `@src/components/help_memoria/DiskDashboard.tsx`, `@src/AppLauncher.tsx`, `@src/components/grid/LauncherTopBar.tsx` |
---

## 1. Sintesi Esecutiva & Distillazione delle 22 Conversazioni di `Help Memoria`

Il progetto `Help Memoria` era nato per monitorare lo spazio su disco APFS, diagnosticare il riscaldamento anomalo del Mac e automatizzare la pulizia delle cache pesanti, evolvendosi poi nel centro di gestione dei file e della carriera universitaria ITPS (metodo **"Zero-Presunzioni"**).

Tutte le conoscenze utili delle **22 conversazioni** sono state distillate, ripulite dal rumore di progetti esterni (come il torneo `CX Night Cup` o l'e-commerce) e integrate nativamente dentro **JLauncherOS**:

---

## 2. Pilastro A: Diagnostica Riscaldamento Mac, CPU Watchdog & Storage APFS (`SysAdminAgent`)

### 2.1 Causa Radice Surriscaldamento Mac (Conversazioni dell'11 e 18 Novembre 2026)
- **Problema ricorrente rilevato:** Il processo `Spotify Helper (Renderer)` entra regolarmente in un *render loop* Chromium/CEF su Apple Silicon M4, saturando da **118% a 193% di CPU** costante per oltre 160 minuti e accumulando oltre 3–21 GB di cache in `~/Library/Caches/com.spotify.client`.
- **Remediation integrata in `@backend/modules/help_memoria/system_academic_hub.py` (`ThermalMonitor`):**
  - Scansione non bloccante via `ThreadPoolExecutor` (`psutil`) dei processi che superano la soglia dell'80% CPU.
  - Rilevamento automatico di `Spotify Helper (Renderer)` e `WindowServer` con bottone **1-Click "Termina PID"** direttamente nella UI di JLauncherOS (`memory.killProcess`).
  - Promemoria permanente nella UI: *Spotify → Impostazioni (`⌘,`) → Compatibilità → Disattiva "Abilita accelerazione hardware"*.

### 2.2 Bilancio Storage SSD APFS & Target di Pulizia (Conversazione del 15 Novembre 2026)
- **Stato SSD (`disk3` — 245.1 GB):**
  - Ridotto l'utilizzo del volume `Data` da **205.4 GB (95% critico, soli 13.4 GB liberi)** a **140.8 GB (65%, con 77.9 GB liberi → +64.6 GB recuperati)**.
  - Rimossi: cache Spotify (`21 GiB`), Bionic + LM Studio (`10.6 GiB`), cache npm/Playwright/Homebrew (`10 GiB`), dati locali Notion (`1.9 GiB`), Opera GX, Adobe Photoshop Elements 2025 e Lightroom.
  - Mantenuti intatti: `JLauncherOS`, `University_ITPS`, `Help Memoria`, Xcode, Office, CapCut, GitHub Desktop.
- **Nuovi Target aggiunti a `@backend/modules/help_memoria/cleaner.py` e `disk_scanner.py`:**
  - `spotify_cache` (`~/Library/Caches/com.spotify.client`)
  - `npm_cache` (`~/.npm/_cacache`)
  - `xcode_derived_data` (`~/Library/Developer/Xcode/DerivedData`)
  - `caches` (`~/Library/Caches`)
  - `logs` (`~/Library/Logs`)
  - `trash` (`~/.Trash`)

---

## 3. Pilastro B: Hub Universitario ITPS — Canale L-Z & Metodo "Zero-Presunzioni" (`UniStemAgent`)

Tutte le informazioni accademiche estratte dal Piano di Studi Esse3, dagli screenshot degli appelli filtrati per il canale **L-Z / M-Z** e dall'export della chat WhatsApp del 2° anno sono ora cablate in `@backend/modules/help_memoria/system_academic_hub.py` (`AcademicHubManager`) e consultabili nel Tab 3 di `DiskDashboard.tsx`.

### 3.1 Bilancio 1° Anno ITPS (60 CFU Totali: 21 Superati, Media 28.8/30 • 39 CFU Rimanenti)
| Codice | Materia | CFU | Stato Reale (18/11/2026) | Strategia Operativa & Kit Zero-Presunzioni |
| :--- | :--- | :-: | :--- | :--- |
| `A000284` | **Laboratorio di Informatica** (Vessio) | 6 | ✅ **30 e Lode** *(10/07/2026)* | Archiviato in `~/University_ITPS/Anno_1_Archivio/Laboratorio_Informatica_Vessio` |
| `062978` | **Architettura degli Elaboratori e SO** | 9 | ✅ **28/30** *(12/02/2026)* | Archiviato in `~/University_ITPS/Anno_1_Archivio/Architettura_degli_Elaboratori` |
| `005626` | **Lingua Inglese** | 6 | ✅ **Idoneità** *(06/07/2026)* | Archiviato in `~/University_ITPS/Anno_1_Archivio/Idoneita_Inglese` |
| `007398` | **Programmazione I (C)** (Colizzi) | 12 | 🔄 **In preparazione** | **Impegno fisso:** Ogni Lunedì e Venerdì ore 14:00 in studio dal Prof. Colizzi. Esame open-book con materiale stampato: focus su **Flowchart**, `typedef`/`enum`, array/matrici e i 3 Blueprint in `DISPENSA_MASTER_PROGRAMMAZIONE_1_C_COLIZZI.pdf` e `MANUALE_3_BLUEPRINT_2_FOGLI_IN_1.pdf`. |
| `006002` | **Matematica Discreta** (Noja) | 9 | 🎯 **Invernale L-Z** | Studio argomento per argomento con Gemini + PDF. **Appelli L-Z:** `21/01/2027`, `04/02/2027`, `18/02/2027`. |
| `020329` | **Linguaggi di Programmazione** (Musto) | 9 | 🎯 **Feb / Apr M-Z** | **Appelli M-Z:** `09/02/2027` (7° Appello) e **`05/04/2027` (8° Appello Straordinario)** — ottimo per non sovrapporre il carico a febbraio. |
| `000112` | **Analisi Matematica** (Vaira) | 9 | 🔄 **In preparazione** | **Regola Vaira:** 100% esecuzione meccanica degli esercizi delle prove vecchie (studio di funzione fino a $f''$, integrali, serie, Taylor) + almeno 50–60% blindato sui **15 teoremi di teoria** (sbarramento obbligatorio). Kit: `00_NOTEBOOKLM_ALL_IN_ONE_VAIRA_COMPLETO.pdf` e `DIRETTIVE_GEMINI_ESAME_ANALISI.txt`. |

### 3.2 Bilancio 2° Anno ITPS — 1° Semestre (Canale L-Z)
| Codice | Materia | CFU | Stato Reale (18/11/2026) | Scadenze & Strategia Operativa |
| :--- | :--- | :-: | :--- | :--- |
| `020330` | **Programmazione II (Java)** (Boffoli) | 9 | ⭐ **Esonero 1: 11/16 (Superato!)** | Il voto su Esse3 è in sedicesimi (soglia $\ge 8/16$). **Priorità #1: Venerdì `15/01/2027` (2° Esonero L-Z)** — basta prendere $\ge 8/16$ per chiudere i 9 CFU (1h: 6 pt pratica Java + 10 pt teoria). Paracadute 1° appello intero: `20/01/2027` (`08/02`, `23/02`). |
| `017451` | **Reti di Calcolatori** (Novielli) | 6 | 🚨 **Gruppo `G34`** (con Fabio Nigro) | Nome repo GitHub obbligatorio: **`RetiCalc-2627-ITPSUniba-G34`** (zero eseguibili `.exe`/`.out`/`.o`). **Progetto 1 (Client/Server TCP in C):** scadenza tassativa **`02/12/2026`**. **Progetto 2 (UDP in C):** apre il `02/12/2026`. Consegnandoli entrambi si ottiene l'esonero dal Lab e si fa solo lo Scritto (`14/01/2027`, `28/01/2027`, `11/02/2027`). |
| `020331` | **Progettazione di Basi di Dati** (Lisi) | 9 | 🔄 **Lezioni in corso** | Bloccare il Laboratorio SQL a Gennaio (resta valido per tutta la sessione) + Scritto E-R / Normalizzazione. Materiali sincronizzati in `Progettazione_Basi_di_Dati_Lisi`. |
| `020332` | **Statistica Ing. Software** (Crismale) | 6 | 🔄 **Lezioni in corso** | Tentare i primi appelli invernali di Gennaio/Febbraio (con appunti di Crismale e colleghi) prima che venga aggiunto l'orale obbligatorio. |

### 3.3 Direttive & Prompt Gemini / NotebookLM Consolidati
- **Java (Boffoli):** `NOTEBOOK_GEMINI_TUTOR_JAVA_ZERO_PREZUNZIONI.md` + `PROMPT_GEMINI_GEM_COPIA_INCOLLA.txt` + App/Simulatore Apple Watch (`WatchExamHelper`) scorrevole con Digital Crown.
- **Analisi (Vaira):** `DIRETTIVE_GEMINI_ESAME_ANALISI.txt` (risoluzione da foto traccia senza saltare passaggi algebrici, studio di funzione completo fino a derivata seconda).
- **Programmazione I (Colizzi):** `DISPENSA_MASTER_PROGRAMMAZIONE_1_C_COLIZZI.pdf` + `MANUALE_3_BLUEPRINT_2_FOGLI_IN_1.pdf` + `TemplateEsameColizzi.c`.

---

## 4. Esito Verifiche di Wiring (Checklist Anti-Isolamento)
| Controllo di Wiring (Anti-Isolamento) | Stato Reale | File `@` di Intervento |
| :--- | :--- | :--- |
| 1. Il modulo è importato in `@backend/modules/help_memoria/__init__.py` e `@backend/core/router.py`? | **Sì** | `@backend/modules/help_memoria/system_academic_hub.py`, `@backend/core/router.py` |
| 2. I metodi RPC (`memory.getThermalTelemetry`, `memory.killProcess`, `memory.getAcademicOverview`) sono cablati con `run_in_thread_pool`? | **Sì** | `@backend/core/router.py` (righe 598–613) |
| 3. I subagenti Paperclip (`SysAdminAgent` e `UniStemAgent`) sono collegati ai nuovi motori? | **Sì** | `@backend/core/agent_org.py` (righe 155–238) |
| 4. Il modale `DiskDashboard` è montato in `@src/AppLauncher.tsx` e apribile dal menu di `@src/components/grid/LauncherTopBar.tsx`? | **Sì** | `@src/AppLauncher.tsx`, `@src/components/grid/LauncherTopBar.tsx`, `@src/context/LauncherStateContext.tsx` |
