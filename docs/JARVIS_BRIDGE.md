# Jarvis Bridge per JLauncherOS

## Stato

Implementato come modulo isolato, non ancora collegato a un trasporto di rete:

- `backend/bridge/jarvis_bridge.py` — validazione intenti, allowlist, idempotenza, audit SQLite, conferma locale, traduzione verso gli handler JSON-RPC esistenti.
- `backend/bridge/__init__.py` — package separato da `core`, così importare il bridge non carica router, handler e dipendenze hardware.
- `backend/tests/test_jarvis_bridge.py` — 6 test su allowlist, mapping Focus, replay, conferma sensibile, sanitizzazione UniHub e scadenza.

Il bridge è volutamente **spento** finché non viene scelto il trasporto (`JLAUNCHER_BRIDGE_ENABLED=0` di default) e non richiede nuove dipendenze. Le operazioni SQLite del ledger girano con `asyncio.to_thread`, quindi non bloccano l'event loop; il DB vive in `~/Library/Application Support/JLauncherOS/jarvis_bridge.db`, fuori dal sorgente.

La conferma locale è collegata end-to-end: la Dynamic Notch sottoscrive `event.bridge.confirmationRequested`, mostra Approva/Rifiuta riusando la card approvazioni esistente e chiama il metodo locale `bridge.resolveConfirmation` (`backend/core/handlers/bridge_handlers.py`). Quel metodo è raggiungibile solo da client IPC già autenticati con il secret locale; l'agente esterno non ha rotta verso di esso. Esistono anche `bridge.getCapabilities` e `bridge.listPending` per la UI.

## Perché non usare direttamente ws://127.0.0.1:8765

Il router attuale autentica un client con `JLAUNCHER_IPC_SECRET` e poi gli consente l'intera superficie JSON-RPC: memoria, UniHub, LED, pulizia disco, kill process, WhatsApp/Telegram, shortcut e altro.

Quel secret è adatto al frontend Tauri locale, ma non va dato a un agente esterno e la porta 8765 non va esposta su LAN/internet. Jarvis deve avere una credenziale separata e poter inviare solo intenti allowlistati.

## Intenti supportati

| Intento | Permesso | Handler locale |
|---|---|---|
| `state.get` | read | Focus + LED, UniHub solo su richiesta |
| `focus.status` | read | `system.getFocusStatus` |
| `focus.set` | reversible | `system.setFocusMode` |
| `focus.plan_ready` | reversible | evento `event.bridge.focusPlanReady` |
| `notch.notify` | reversible | evento `event.bridge.notification` |
| `memory.search` | read | `memory.recall` |
| `memory.remember` | sensitive | `memory.remember`, dopo conferma locale |
| `unihub.state.get` | read | `unihub.getState`, con matricola e path rimossi |
| `unihub.study.start` | sensitive | `unihub.startStudySession`, dopo conferma locale |
| `led.status` | read | `iot.led.getStatus` |
| `led.power` / `led.color` / `led.mode` | reversible | handler `iot.led.*` esistenti |
| `led.audio_sync.start` / `.stop` | reversible | handler audio sync esistenti |
| `system.telemetry` | read | telemetria storage + termica |
| `system.cleanup.propose` | sensitive | solo proposta/evento, nessuna esecuzione |

Ogni intento richiede `id`, `type`, `payload`, `created_at`, `expires_at`. Campi payload sconosciuti, tipi non allowlistati, payload oltre 64 KiB e intenti scaduti o con vita superiore a un'ora vengono rifiutati.

Gli intenti sensibili vengono salvati come `pending_confirmation` e producono `event.bridge.confirmationRequested`. Solo una conferma esplicita nella UI locale può chiamare `JarvisBridge.confirm(intent_id)`.

## Trasporto consigliato

### MVP personale: HTTP privato via Tailscale

Aggiungere un adapter separato, per esempio `backend/bridge/http_adapter.py`, in ascolto solo sull'interfaccia Tailscale del Mac e su una porta diversa dalla 8765:

- `GET /bridge/capabilities`
- `POST /bridge/intents`
- autenticazione con token dedicato `JLAUNCHER_BRIDGE_SECRET`
- rate limit, body limit e audit di ogni richiesta
- nessuna rotta generica verso il router JSON-RPC

Jarvis si collega alla tailnet come client e raggiunge solo quell'adapter. Il daemon resta proprietario dello stato.

### Regime: polling HTTPS outbound

Il Mac interroga periodicamente un piccolo servizio HTTPS esterno, scarica gli intenti in coda, li passa a `JarvisBridge.submit()` e invia esiti/eventi. Nessuna porta in ascolto sul Mac, funzionamento dietro NAT e coda offline.

## Collegamento nel daemon

In `backend/main.py` il bridge viene creato dopo il router solo se `JLAUNCHER_BRIDGE_ENABLED=1`, con ledger in Application Support, e collegato come `router.jarvis_bridge`.

L'adapter riceve `bridge` e chiama `await bridge.submit(raw_intent)`. Non deve chiamare `router.dispatch()` con il secret IPC.

Il percorso di conferma locale è `bridge.resolveConfirmation`, registrato nel router locale. È sicuro solo finché il secret IPC resta esclusivamente tra Tauri e daemon; l'adapter esterno non deve mai riceverlo né poter invocare metodi RPC arbitrari.

## Frontend da collegare

La Dynamic Notch può sottoscrivere i nuovi eventi con il `subscribe` già presente in `useWebSocket` / `IPCBridgeContext`:

- `event.bridge.notification`
- `event.bridge.focusPlanReady`
- `event.bridge.confirmationRequested`
- `event.bridge.cleanupProposal`

La UI di conferma deve mostrare tipo, payload essenziale e scadenza, con azioni Conferma/Rifiuta.

## Note di sicurezza emerse dalla lettura del codice

1. **Chiuso in questa patch:** l'handshake è fail-closed. Se `JLAUNCHER_IPC_SECRET` è vuoto, il router rifiuta sempre, salvo `JLAUNCHER_DEV_MODE=1` esplicito; il confronto token usa `hmac.compare_digest`.
2. `unihub.saveState` accetta un merge ampio dello stato: va bene per client locali fidati, non per agenti esterni. Per Jarvis usare intenti stretti come `unihub.study.start` o futuri `unihub.task.create`.
3. Metodi come `memory.clean`, `memory.killProcess`, invio WhatsApp/Telegram ed esecuzione shortcut non sono nell'allowlist del bridge e devono restare fuori o richiedere un disegno di conferma dedicato.
4. `backend/core/__init__.py` importa subito router e server: per questo il bridge vive in `backend/bridge/`, importabile e testabile senza dipendenze macOS/hardware.
5. Lo stato UniHub di default contiene dati personali nel codice: il bridge rimuove matricola e path dalle risposte, ma a regime conviene spostare i default personali fuori dai sorgenti.

## Prossimi passi

1. Scegliere trasporto MVP: Tailscale HTTP oppure polling HTTPS outbound. Un Unix Domain Socket ha senso per agenti locali sul Mac, ma da solo non collega un agente cloud come Jarvis.
2. Aggiungere l'adapter autenticato con `JLAUNCHER_BRIDGE_SECRET` dedicato.
3. Collegare in UI anche `event.bridge.notification` e `event.bridge.focusPlanReady` (la conferma è già collegata).
4. Primo flusso reale in sola lettura: `state.get` → briefing → `notch.notify`.
5. Solo dopo: Focus plan, task UniHub e automazioni Gmail/Calendar.

## Adapter HTTP Tailscale (MVP, spento di default)

Implementato in `backend/bridge/http_adapter.py` (solo stdlib) e collegato in
`backend/main.py` dietro `JLAUNCHER_BRIDGE_ENABLED=false` di default.

Per provarlo sul Mac, nel `.env` del progetto:

```bash
JLAUNCHER_BRIDGE_ENABLED=true
JLAUNCHER_BRIDGE_HOST=100.x.y.z   # IP Tailscale del Mac (tailscale ip -4)
JLAUNCHER_BRIDGE_PORT=8876
JLAUNCHER_BRIDGE_SECRET=<almeno 32 caratteri, diverso dal secret IPC>
```

Garanzie dell'adapter:
- rifiuta bind su `0.0.0.0`, LAN e IP pubblici: solo loopback o `100.64.0.0/10`;
- secret vuoto/corto = errore di avvio (fail closed);
- Bearer token con confronto constant-time, rate limit 60/min, body max 128 KiB;
- rotte sole: `GET /bridge/health`, `GET /bridge/capabilities`,
  `POST /bridge/intents`. Nessuna rotta verso il router JSON-RPC.

Primo test dalla tailnet: `GET /bridge/capabilities`, poi un intento
`state.get` in sola lettura.


## Autenticazione sul percorso Tailscale (aggiornamento)

Verifica reale 2026-12-11: adapter raggiungibile dal nodo Jarvis, test locale con Bearer da `.env` = 200, ma la credenziale protetta di Muse arriva all'adapter come surrogato non sostituito sul proxy Tailscale e viene rifiutata con 401.

Per questo l'adapter accetta anche l'identità di rete: `JLAUNCHER_BRIDGE_ALLOWED_SOURCE_IPS` contiene gli IP Tailscale sorgente ammessi senza Bearer. L'autorizzazione resta a due livelli: Grants Tailscale limitano il nodo `tag:muse-agent` a questo Mac e alla porta 8876, e l'adapter accetta solo l'IP sorgente esplicitamente configurato. Il Bearer resta valido per test locali e client che possono presentare il secret reale.

## Profilo mascotte e activity (v8)

- `pet.profile.set` (sensibile, conferma locale): profilo dichiarativo della
  mascotte dell'assistente Muse dell'utente. Campi: `name` obbligatorio,
  `species`, `palette` hex (`body`, `accent`, `visor`), `accessory`,
  `personality`, `default_mood`. Nessun codice o SVG remoto: il renderer
  locale interpreta solo tratti allowlistati e salva il profilo approvato.
- `pet.activity.set` (reversibile): `activity` tra `idle`, `typing`,
  `thinking`, `focus`, `happy`, `curious`, `alert`, `sleepy`, `grooving`.
  La notch mostra la mascotte anche a riposo e torna a `idle` dopo 30
  secondi senza nuovi segnali.

## Avatar Muse nella notch (v9)

- `pet.avatar.set` (sensibile, conferma locale): invia l'avatar reale scelto
  dall'utente in Muse come immagine raster piccola (`image/jpeg`,
  `image/png` o `image/webp`, massimo 48 KiB), validata per magic bytes e
  hash SHA-256. Mai SVG o codice. La notch salva l'avatar nel profilo locale
  e lo renderizza al posto del robot pixel-art, mantenendo activity e mood.
