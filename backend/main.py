#!/usr/bin/env python3
"""JARVIS Core Daemon - JLauncherOS Backend (Fase 1).

Implementa il bootstrap dell'event loop asyncio puro, il Watchdog PPID
per l'annientamento dei processi zombie e la gestione pulita dei segnali Unix.
"""

import asyncio
import logging
import os
import signal
import sys
from typing import Optional, Set

from bridge.http_adapter import BridgeHttpAdapter
from bridge.jarvis_bridge import IntentLedger, JarvisBridge, default_bridge_db_path
from config.settings import settings
from core.audio_listener import audio_listener
from core.memory_engine import memory_engine
from core.router import IPCRouter
from core.server import IPCWebSocketServer
from core.thread_pool import shutdown_thread_pool
from modules.iot import audio_sync_service, led_service
from modules.social_ingest.reel_harvester import reel_harvester
from modules.system_telemetry.jarvis_node_monitor import jarvis_node_monitor

# Configurazione logging avanzato (Zero Silent Failures)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S%z",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("jlauncheros.backend")


async def ppid_watchdog(interval: float = 1.0) -> None:
    """Watchdog asincrono anti-zombie.

    Verifica periodicamente che il processo genitore (Tauri Host) sia in vita.
    Se il genitore crasha, il processo viene riassegnato a PID 1 (launchd/init).
    In tal caso il demone si auto-termina immediatamente.
    """
    logger.info(
        "PPID Watchdog avviato (intervallo: %.1fs, Genitore Iniziale PID: %d)",
        interval,
        os.getppid(),
    )
    try:
        while True:
            await asyncio.sleep(interval)
            current_ppid = os.getppid()
            if current_ppid == 1:
                logger.critical(
                    "Parent process (Tauri) terminato inaspettatamente (PPID=1). "
                    "Auto-terminazione immediata per Protocollo Zero Zombie."
                )
                try:
                    sys.exit(0)
                finally:
                    os._exit(0)
    except asyncio.CancelledError:
        logger.info("PPID Watchdog arrestato normalmente.")
        raise
    except Exception as exc:
        logger.error("Errore critico inatteso nel PPID Watchdog: %s", exc, exc_info=True)
        sys.exit(1)


async def ordered_teardown(server: IPCWebSocketServer) -> None:
    """Teardown ordinato garantito < 2.2s (WebSocket -> Audio Sync -> BLE -> SQLite -> Pool)."""
    await server.stop()
    await audio_sync_service.stop()
    audio_listener.stop()
    try:
        await asyncio.wait_for(led_service.disconnect(timeout=1.0), timeout=1.0)
    except Exception as exc:
        logger.error("Errore disconnect LED BLE in shutdown: %s", exc, exc_info=True)
    try:
        await asyncio.wait_for(memory_engine.close(), timeout=0.6)
    except Exception as exc:
        logger.error("Errore chiusura MemoryEngine in shutdown: %s", exc, exc_info=True)


async def _auto_notes_asus_sync_loop(interval_sec: float = 900.0) -> None:
    """Sincronizza automaticamente Apple Notes -> ASUS R&D, memorie apprese, chiamate vocali e backup su ASUS."""
    cycle = 0
    try:
        await asyncio.sleep(8.0)
        while True:
            try:
                await jarvis_node_monitor.poll_and_speak_mac_voice_alerts()
                if cycle % 30 == 0:
                    await reel_harvester.sync_apple_notes_to_asus_auto()
                    await jarvis_node_monitor.pull_learned_from_asus()
                if cycle % 1440 == 0:
                    await jarvis_node_monitor.backup_to_asus()
                cycle += 1
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.error("Errore nel loop auto-sync Apple Notes -> ASUS: %s", exc, exc_info=True)
            await asyncio.sleep(12.0 if cycle > 0 else interval_sec)
    except asyncio.CancelledError:
        logger.info("Loop auto-sync Apple Notes -> ASUS arrestato.")
        raise


async def daemon_lifecycle(shutdown_event: asyncio.Event) -> None:
    """Lifecycle principale del demone backend."""
    logger.info("JARVIS Daemon attivo e in ascolto. Radice: %s", settings.PROJECT_ROOT)
    logger.info("IPC Secret presente: %s", bool(settings.JLAUNCHER_IPC_SECRET))

    await memory_engine.initialize()

    router = IPCRouter(
        expected_auth_token=settings.JLAUNCHER_IPC_SECRET,
        allow_empty_token=settings.JLAUNCHER_DEV_MODE,
    )
    bridge_adapter = None
    if settings.JLAUNCHER_BRIDGE_ENABLED:
        router.jarvis_bridge = JarvisBridge(
            router,
            ledger=IntentLedger(default_bridge_db_path(settings.APP_SUPPORT_DIR)),
        )
        # Fail closed: host non-Tailscale/loopback o secret corto = errore
        # di avvio esplicito, mai un bridge esposto per sbaglio.
        bridge_adapter = BridgeHttpAdapter(
            router.jarvis_bridge,
            host=settings.JLAUNCHER_BRIDGE_HOST,
            port=settings.JLAUNCHER_BRIDGE_PORT,
            secret=settings.JLAUNCHER_BRIDGE_SECRET,
            allowed_source_ips=[
                ip.strip()
                for ip in settings.JLAUNCHER_BRIDGE_ALLOWED_SOURCE_IPS.split(",")
                if ip.strip()
            ],
        )
        try:
            await bridge_adapter.start()
            logger.info("Jarvis Bridge HTTP attivo su interfaccia privata.")
        except OSError as exc:
            logger.error(
                "Jarvis Bridge HTTP non avviabile su %s:%s (%s) — continuo con IPC locale su %s:%s",
                settings.JLAUNCHER_BRIDGE_HOST,
                settings.JLAUNCHER_BRIDGE_PORT,
                exc,
                settings.WS_HOST,
                settings.WS_PORT,
                exc_info=True,
            )
            bridge_adapter = None
    server = IPCWebSocketServer(
        host=settings.WS_HOST,
        port=settings.WS_PORT,
        router=router,
    )

    await server.start()
    notes_sync_task = asyncio.create_task(_auto_notes_asus_sync_loop(), name="auto_notes_asus_sync")

    try:
        # Attende fino all'innesco del segnale di shutdown
        await shutdown_event.wait()
        logger.info("Ricevuta notifica di terminazione nel lifecycle del demone.")
    except asyncio.CancelledError:
        logger.info("Task daemon_lifecycle cancellato. Chiusura ordinata...")
        raise
    finally:
        if not notes_sync_task.done():
            notes_sync_task.cancel()
            try:
                await notes_sync_task
            except asyncio.CancelledError:
                pass
        if bridge_adapter is not None:
            await bridge_adapter.stop()
        await ordered_teardown(server)


async def shutdown(loop: asyncio.AbstractEventLoop, sig: signal.Signals, shutdown_event: asyncio.Event) -> None:
    """Esegue il Graceful Shutdown cancellando tutti i task pendenti."""
    logger.info("Segnale di terminazione intercettato: %s. Avvio Graceful Shutdown...", sig.name)
    shutdown_event.set()

    tasks: Set[asyncio.Task] = {
        t for t in asyncio.all_tasks(loop=loop) if t is not asyncio.current_task(loop=loop)
    }

    if not tasks:
        logger.info("Nessun task asincrono residuo da cancellare.")
        return

    logger.info("Cancellazione di %d task asincroni pendenti...", len(tasks))
    for task in tasks:
        task.cancel()

    # Attesa della cancellazione di tutti i task
    results = await asyncio.gather(*tasks, return_exceptions=True)
    for res in results:
        if isinstance(res, Exception) and not isinstance(res, asyncio.CancelledError):
            logger.error("Eccezione durante la cancellazione dei task: %s", res, exc_info=True)

    # Chiusura ordinata del pool di thread globale (Protocollo Zero Zombie)
    shutdown_thread_pool(wait=True)
    logger.info("Graceful Shutdown completato con successo.")


def register_signal_handlers(loop: asyncio.AbstractEventLoop, shutdown_event: asyncio.Event) -> None:
    """Registra gli handler asincroni per SIGINT e SIGTERM nell'event loop."""
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(
                sig,
                lambda s=sig: asyncio.create_task(shutdown(loop, s, shutdown_event)),
            )
            logger.debug("Signal handler registrato per %s", sig.name)
        except (NotImplementedError, RuntimeError) as exc:
            logger.warning("Impossibile registrare signal handler per %s: %s", sig.name, exc)


async def main() -> None:
    """Entry-point asincrono primario del demone."""
    loop = asyncio.get_running_loop()
    shutdown_event = asyncio.Event()

    # Registrazione signal handler
    register_signal_handlers(loop, shutdown_event)

    # Avvio task di supervisione Zero Zombie
    watchdog_task = asyncio.create_task(
        ppid_watchdog(interval=settings.WATCHDOG_INTERVAL_SECONDS),
        name="ppid_watchdog",
    )

    try:
        # Avvio ciclo di vita del demone
        await daemon_lifecycle(shutdown_event)
    except asyncio.CancelledError:
        logger.info("Ciclo principale del demone cancellato.")
    except Exception as exc:
        logger.error("Errore irreversibile nel main loop: %s", exc, exc_info=True)
        sys.exit(1)
    finally:
        if not watchdog_task.done():
            watchdog_task.cancel()
            try:
                await watchdog_task
            except asyncio.CancelledError:
                pass
        shutdown_thread_pool(wait=False)


if __name__ == "__main__":
    logger.info("Inizializzazione JARVIS Backend Daemon (PID: %d)...", os.getpid())
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logger.info("Interruzione da tastiera rilevata. Uscita completata.")
    except Exception as err:
        logger.error("Crash non gestito durante l'esecuzione: %s", err, exc_info=True)
        sys.exit(1)
    logger.info("JARVIS Backend Daemon terminato con codice 0.")
    sys.exit(0)
