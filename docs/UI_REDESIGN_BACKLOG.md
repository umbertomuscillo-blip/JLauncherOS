# JLauncherOS — Backlog Redesign & Bugfix (Aggiornamento Gemini)

> **Data:** 11 Dicembre 2026  
> **Obiettivo:** Mappa completa delle modifiche richieste divise per schermata, con i file identificati nel codebase e i punti aperti da chiarire prima dell'esecuzione.

---

## 1. Home / Launcher, Sfondo & Edge LED

### 1.1 Striscia LED ai bordi dello schermo
- **File identificati:** `src/stores/useNightLabV2Store.ts`, `src/components/settings/NightLabV2Controller.tsx`, `src/components/settings/ThemeSettingsModal.tsx`
- **Problemi rilevati:**
  - La striscia LED perde significato perché lo sfondo è troppo sfocato.
  - Da rifinire: meno larga, più densa, sfocatura graduale da rivedere, meno cambi colore superflui.

### 1.2 Sistema Sfondo (Wallpaper)
- **File identificati:** `src/components/wallpaper/WallpaperRenderer.tsx`, `src/components/settings/ThemeSettingsModal.tsx`
- **Problemi rilevati:**
  - **Sfondo Statico:** troppo sfocato, non si distingue l'immagine. Aggiungere caricamento diretto da **Finder** (file picker nativo) oppure caricamento automatico dello **sfondo attuale della scrivania macOS**.
  - **Giorno e Notte:** comportamento/ruolo poco chiaro, da rivedere.
  - **Live Video:** non si distingue ciò che c'è dietro (sfocatura/overlay eccessivo).
  - **Sole Dinamico & Meteo Dinamico:** attualmente privi di senso visivo/funzionale, da rivedere.
  - **Album Spotify:** non si vede, resta troppo sfocato nonostante gli slider.
  - **Architettura:** tutto il sistema sfondo è collegato ai LED virtuali ai margini e va progettato come un unico layer visivo coerente.

### 1.3 Icone
- **File identificati:** `src/components/grid/AppIcon.tsx`, `src/components/grid/AppIconCustomizerModal.tsx`, `src/components/icons/LaunchMeIcons.tsx`, `src/components/icons/chromeIconManifest.ts`, `src/components/settings/ThemeSettingsModal.tsx`
- **Problemi rilevati:**
  - **Base:** ok.
  - **Scuro:** attualmente abbassa solo la luminosità invece di applicare un vero stile dark.
  - **Cromato:** estendere a **tutte** le icone (set completi o generazione/elaborazione AI partendo dalle icone esistenti).
  - Definire una serie di **stili completi** con **sfondi abbinati consigliati**.

### 1.4 Tema
- **File identificati:** `src/components/settings/ThemeSettingsModal.tsx`, `src/styles/launchme.css`, `src/types/launchme.ts`
- **Problemi rilevati:**
  - Cliccando i vari temi nelle impostazioni non cambia nulla visivamente → verificare wiring CSS/stato e definire l'effetto reale di ciascun tema.

### 1.5 Widget (Rebranding Completo)
- **File identificati:** `src/components/widgets/MusicWidget.tsx`, `src/components/widgets/PixelPetWidget.tsx`, `src/components/widgets/WeatherWidget.tsx`, `src/components/settings/WidgetCatalogTab.tsx`, `src/components/settings/WidgetShowcaseModal.tsx`
- **Piano:** catturare gli screenshot di ogni singolo widget e procedere a un rebranding completo (ripartendo da zero per la maggior parte di essi).

---

## 2. Vinyl Studio

- **File identificati:** `src/components/music/VinylTurntableStudio.tsx`, `src/components/music/VinylDeck2D.tsx`, `src/components/music/CoverStage.tsx`, `src/components/music/LyricsViewport.tsx`, `src/components/music/VoxelVerseStage.tsx`, `src/components/music/useDominantColors.ts`
- **Richieste:**
  1. **Sistema a Layer indipendenti** (attivabili/disattivabili a piacimento):
     - Layer sfondo album sfocato dietro il vinile e il testo.
     - Layer striscia LED con i colori estratti dall'album.
  2. **Nuova scena alternativa ("Salone / Listening Room"):**
     - Ambiente salone con lettore vinile e due casse (stile legno).
     - Schermo in alto per leggere i testi (lyrics).
     - Luci reattive a tempo con la musica.

---

## 3. Dynamic Notch

- **File identificati:** `src/components/notch/DynamicNotchOverlay.tsx`, `src/components/notch/NotchConfigPanel.tsx`, `src/components/notch/PocketShelf.tsx`, `src/components/notch/PrecisionTimer.tsx`, `src/components/notch/LedControlPanel.tsx`, `src/components/notch/PixelPet.tsx`, `src/components/notch/notchGeometry.ts`, `src-tauri/` (windowing & `NSScreen` / `ignore_cursor_events`)
- **Problemi rilevati:**
  1. **Vista Bento:** layout metà timer e metà player giudicato orrendo → preferenza netta per lo stile **Live Activity**.
  2. **Tab bar superiore:** quando si apre una vista stretta (`Timer`, `Musica`, `Shelf`, `Prompt`), le etichette in alto si **accavallano** con i pulsanti di destra (`Hey Jarvis`, `LED`).
  3. **Shelf:** da rifare completamente da zero (funzione + design).
  4. **Click-through quando il Notch è chiuso:** la finestra trasparente blocca i click sulle finestre macOS sottostanti al centro dello schermo anche a Notch collassato.
  5. **Adattamento a cambio risoluzione / zoom macOS:** a `1710 × 1112` il Notch risulta più corto in altezza rispetto al notch fisico della fotocamera; non si riadatta dinamicamente al cambio di scaling/risoluzione.
  6. **Pixel Pet:** aggiungere un **gattino** come seconda opzione selezionabile, mantenendo **Jarvis** come prima opzione.

---

## 4. Ecosistema, Università & JARVIS WhatsApp (WZ)

### 4.1 Università (`UniHubITPS`) & Dashboard
- **File identificati:** `src/components/help_memoria/UniHubModal.tsx`, `src/components/help_memoria/DiskDashboard.tsx`, `backend/modules/help_memoria/system_academic_hub.py`
- **Problemi rilevati:**
  - La finestra Università dentro JLauncherOS mostrava dati fermi al 2 dicembre invece dell'11 dicembre: va sincronizzata live con l'app standalone `127.0.0.1` (`~/University_ITPS/unihub_state.json`).
  - **Vista integrata in JLauncherOS:** sia `UniHubITPS` che la `Dashboard` devono avere una copia/vista integrata dentro JLauncherOS (senza obbligare ad aprire il browser), da progettare dopo aver definito l'identità visiva unica dell'ecosistema.

### 4.2 JARVIS WhatsApp (WZ)
- **Problemi rilevati:**
  - Dall'attivazione del lettore JARVIS per WZ non arrivano più notifiche push sul telefono (verificare read-receipt / gestione sessione).
  - Legge anche gruppi inutili senza filtrare/scindere le chat rilevanti.
  - Valutare e collegare un **server MCP dedicato per WhatsApp**.
