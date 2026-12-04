"""Handler JSON-RPC del namespace `memory.*` (APFS, Thermal Watchdog & Overview)."""

import time
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

from core.memory_engine import memory_engine
from modules.help_memoria.apfs_monitor import apfs_monitor
from modules.help_memoria.cleaner import cleaner
from modules.help_memoria.disk_scanner import disk_scanner
from modules.help_memoria.system_academic_hub import academic_hub, thermal_monitor
from .common import HandlerFn, parse_params


class TriggerDiskScanParams(BaseModel):
    """Parametri per memory.scan / memory.triggerDiskScan."""

    deep_scan: Optional[bool] = False
    targets: Optional[List[str]] = None
    target_dir: Optional[str] = None


class CleanCachesParams(BaseModel):
    """Parametri per memory.clean / memory.cleanCaches."""

    scan_id: Optional[str] = ""
    categories: Optional[List[str]] = Field(default_factory=list)
    dry_run: Optional[bool] = False


class SearchUniversityParams(BaseModel):
    """Parametri per memory.searchUniversity."""

    query: str
    limit: Optional[int] = 8


async def handle_memory_scan(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Scansione APFS asincrona offloadata su ThreadPoolExecutor."""
    scan_params = parse_params(TriggerDiskScanParams, raw_params)

    async def on_scan_progress(progress_info: Dict[str, Any]) -> None:
        await router._emit_event("event.memory.scanProgress", progress_info)

    if scan_params.target_dir:
        scan_res = await disk_scanner.scan_directory_async(
            scan_params.target_dir,
            broadcast_cb=router._emit_event,
        )
        return {
            "scan_id": f"scan_{int(time.time())}",
            "status": "completed",
            "discovered_cleanable_bytes": scan_res.get("size_bytes", 0),
            "scanned_files": scan_res.get("count", 0),
            "breakdown": {scan_params.target_dir: scan_res},
        }

    scan_res = await disk_scanner.scan_targets(
        targets=scan_params.targets,
        deep_scan=scan_params.deep_scan or False,
        progress_callback=on_scan_progress,
    )

    alarm = apfs_monitor.check_alarm()
    if alarm:
        await router._emit_event("event.memory.diskAlarm", alarm)

    return {
        "scan_id": scan_res["scan_id"],
        "status": "completed",
        "discovered_cleanable_bytes": scan_res["discovered_cleanable_bytes"],
        "scanned_files": scan_res["scanned_files"],
        "breakdown": scan_res["breakdown"],
    }


async def handle_memory_clean(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Pulizia sicura delle categorie selezionate."""
    clean_params = parse_params(CleanCachesParams, raw_params)
    target_categories = clean_params.categories or ["caches", "logs", "xcode_derived_data"]
    return await cleaner.clean_categories(
        categories=target_categories,
        dry_run=clean_params.dry_run or False,
    )


async def handle_storage_telemetry(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return apfs_monitor.get_telemetry()


async def handle_thermal_telemetry(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    cpu_thresh = float(raw_params.get("cpu_threshold", 80.0))
    return await thermal_monitor.get_thermal_telemetry_async(cpu_threshold=cpu_thresh)


async def handle_kill_process(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    pid = int(raw_params.get("pid", 0))
    return thermal_monitor.kill_runaway_process(pid)


async def handle_academic_overview(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return academic_hub.get_academic_overview()


async def handle_search_university(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SearchUniversityParams, raw_params)
    return await memory_engine.search_university(query=p.query, limit=p.limit or 8)


MEMORY_HANDLERS: Dict[str, HandlerFn] = {
    "memory.scan": handle_memory_scan,
    "memory.triggerDiskScan": handle_memory_scan,
    "memory.clean": handle_memory_clean,
    "memory.cleanCaches": handle_memory_clean,
    "memory.getStorageTelemetry": handle_storage_telemetry,
    "memory.getThermalTelemetry": handle_thermal_telemetry,
    "memory.killProcess": handle_kill_process,
    "memory.getAcademicOverview": handle_academic_overview,
    "memory.searchUniversity": handle_search_university,
}
