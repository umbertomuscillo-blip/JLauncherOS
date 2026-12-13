import React, { useState, useEffect, useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import { useLauncherDispatch } from "@/context/LauncherStateContext";
import { resolveAppleSpring, SPRING_SHEET } from "@/lib/appleSprings";
import { launchApp } from "@/services/tauriBridge";
import { useAppleStyleSwitchStore } from "@/stores/useAppleStyleSwitchStore";
import {
  HardDrive,
  Flame,
  GraduationCap,
  X,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { DiskScanProgressEvent } from "../../types/ipc_schema";

const UNIHUB_LAUNCH_SCRIPT = "/Users/umbertomuscillo/Developer/UniHubITPS/bin/launch_unihub.sh";

interface ThermalProcessItem {
  pid: number;
  name: string;
  memory_human: string;
  cpu_percent: number;
  remediation?: string;
}

interface ThermalTelemetryData {
  system_cpu_percent?: number;
  ram_used_percentage?: number;
  ram_available_human?: string;
  runaway_alerts?: ThermalProcessItem[];
  top_processes?: ThermalProcessItem[];
}

export const DiskDashboard: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const dispatch = useLauncherDispatch();
  const { status, call, subscribe } = useIPCBridge();
  const { isAnimationPaused } = useVisibilityPause();
  const prefersReduced = useReducedMotion();
  const windowMode = useAppleStyleSwitchStore((s) => s.windowMode);
  const [activeTab, setActiveTab] = useState<"storage" | "thermal" | "showcase">("storage");

  const [telemetry, setTelemetry] = useState<any>(null);
  const [thermalData, setThermalData] = useState<ThermalTelemetryData | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [scanProgress, setScanProgress] = useState<DiskScanProgressEvent | null>(null);
  const [scanResults, setScanResults] = useState<any>(null);
  const [cleanSummary, setCleanSummary] = useState<any>(null);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([
    "xcode_derived_data",
    "spotify_cache",
    "caches",
    "npm_cache",
    "logs",
  ]);

  const handleClose = useCallback(() => {
    if (onClose) onClose();
    else dispatch({ type: "SET_HELP_MEMORIA_MODAL_OPEN", open: false });
  }, [onClose, dispatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose]);

  const fetchTelemetry = useCallback(async () => {
    if (isAnimationPaused) return;
    try {
      const { result } = await call<any>("memory.getStorageTelemetry");
      if (result) setTelemetry(result);
    } catch (err) {
      console.warn("Impossibile caricare telemetria storage:", err);
    }
  }, [call, isAnimationPaused]);

  const fetchThermal = useCallback(async () => {
    try {
      const { result } = await call<any>("memory.getThermalTelemetry", { cpu_threshold: 80.0 });
      if (result) setThermalData(result);
    } catch (err) {
      console.warn("Impossibile caricare telemetria termica:", err);
    }
  }, [call]);

  useEffect(() => {
    if (status === "AUTHENTICATED" && !isAnimationPaused) {
      void fetchTelemetry();
      void fetchThermal();
    }
  }, [status, isAnimationPaused, fetchTelemetry, fetchThermal]);

  useEffect(() => {
    const unsub = subscribe("event.memory.scanProgress", (params: DiskScanProgressEvent) => {
      setScanProgress(params);
    });
    return () => unsub();
  }, [subscribe]);

  const handleStartScan = async () => {
    setIsScanning(true);
    setCleanSummary(null);
    try {
      const { result } = await call<any>("memory.scan", {
        targets: selectedTargets,
        deep_scan: false,
      });
      setScanResults(result);
      void fetchTelemetry();
    } catch (err) {
      console.error("Scansione fallita:", err);
    } finally {
      setIsScanning(false);
    }
  };

  const handleClean = async (dryRun = false) => {
    setIsCleaning(true);
    try {
      const { result } = await call<any>("memory.clean", {
        categories: selectedTargets,
        dry_run: dryRun,
      });
      setCleanSummary({ ...result, is_dry_run: dryRun });
      if (!dryRun) {
        setScanResults(null);
        void fetchTelemetry();
      }
    } catch (err) {
      console.error("Pulizia fallita:", err);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleKillProcess = async (pid: number) => {
    try {
      await call<any>("memory.killProcess", { pid });
      void fetchThermal();
    } catch (err) {
      console.error("Impossibile terminare processo:", err);
    }
  };

  const toggleTarget = (key: string) => {
    setSelectedTargets((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-6 select-none"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={resolveAppleSpring(Boolean(prefersReduced), SPRING_SHEET)}
        onClick={(e) => e.stopPropagation()}
        className={`ios27-sheet ${
          windowMode === "visionos26" ? "apple-window-visionos" : "apple-window-macos"
        } flex w-full max-w-[820px] max-h-[86vh] flex-col gap-4 overflow-y-auto text-[var(--ink-primary)]`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3 px-1">
          <div className="flex items-center gap-3">
            {windowMode === "macos27" && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Chiudi"
                  className="h-3 w-3 rounded-full bg-[#ff5f57] hover:brightness-110 cursor-pointer"
                />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]" />
              </div>
            )}
            <div className="ios27-control flex h-9 w-9 items-center justify-center text-sky-300">
              <Sparkles size={17} strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold tracking-tight text-white">
                  Mac Health Studio
                </h2>
                <span className="ios27-pill px-2.5 py-0.5 text-[10px] font-medium text-sky-300">
                  M4 Edge-First
                </span>
              </div>
              <p className="ios27-ink-secondary text-xs mt-0.5">
                Storage APFS, Thermal Watchdog e ponte rapido verso UniHub ITPS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`ios27-pill ios27-tabular flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium ${
                status === "AUTHENTICATED"
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-400/35 bg-amber-500/15 text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status === "AUTHENTICATED" ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <span>
                {status === "AUTHENTICATED" ? "Bridge :8765 Online" : "Daemon Offline (:8765)"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void launchApp(UNIHUB_LAUNCH_SCRIPT)}
              className="ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
            >
              <GraduationCap size={13} strokeWidth={1.75} className="text-sky-300" />
              <span>Apri UniHub ITPS</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi Mac Health Studio"
              className="ios27-pill flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Navigation Segmented Pills */}
        <div className="flex flex-wrap items-center gap-2 px-1">
          <button
            type="button"
            onClick={() => setActiveTab("storage")}
            className={`ios27-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "storage" ? "ios27-pill--active" : ""
            }`}
          >
            <HardDrive size={14} strokeWidth={1.75} />
            <span>Storage APFS & Cache</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("thermal");
              void fetchThermal();
            }}
            className={`ios27-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "thermal" ? "ios27-pill--active" : ""
            }`}
          >
            <Flame size={14} strokeWidth={1.75} />
            <span>CPU & Thermal Watchdog</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleClose();
              dispatch({ type: "SET_UNIHUB_MODAL_OPEN", open: true });
            }}
            className="ios27-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold cursor-pointer text-sky-200 hover:text-white"
          >
            <GraduationCap size={14} strokeWidth={1.75} />
            <span>Apri Hub UniBa ITPS</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("showcase")}
            className={`ios27-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "showcase" ? "ios27-pill--active" : ""
            }`}
          >
            <Sparkles size={14} strokeWidth={1.75} />
            <span>Mappa Funzioni (TreeMap)</span>
          </button>
        </div>

        {/* TAB 1: STORAGE APFS */}
        {activeTab === "storage" && (
          <div className="flex flex-col gap-3">
            {status !== "AUTHENTICATED" && !telemetry && (
              <div className="ios27-card ios27-tabular flex items-center gap-2.5 border border-amber-400/30 bg-amber-500/10 text-xs text-amber-200">
                <AlertTriangle size={15} strokeWidth={1.75} className="text-amber-300 shrink-0" />
                <span>
                  Daemon locale offline (:8765) — Telemetria APFS e scansione disabilitate finché il servizio non risponde.
                </span>
              </div>
            )}

            {telemetry && (
              <div className="ios27-card flex flex-col gap-2">
                <div className="ios27-tabular flex items-center justify-between text-[13px]">
                  <span>
                    Spazio disponibile:{" "}
                    <strong className="text-emerald-300">{telemetry.available_human ?? "N.D."}</strong>
                  </span>
                  <span className="ios27-ink-secondary">
                    Totale: {telemetry.total_human ?? "N.D."} ({telemetry.used_percentage ?? 0}% usato)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      (telemetry.used_percentage ?? 0) > 90 ? "bg-red-400" : "bg-sky-400"
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, Number(telemetry.used_percentage ?? 0)))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="ios27-card flex flex-col gap-2.5">
              <div className="ios27-ink-secondary text-[11px] font-semibold uppercase tracking-wide">
                Target di Scansione APFS
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { id: "xcode_derived_data", label: "Xcode DerivedData" },
                  { id: "spotify_cache", label: "Cache Spotify (com.spotify.client)" },
                  { id: "caches", label: "App & System Caches (~/Library/Caches)" },
                  { id: "npm_cache", label: "Cache NPM (~/.npm/_cacache)" },
                  { id: "logs", label: "System Logs (~/Library/Logs)" },
                  { id: "trash", label: "Cestino (~/.Trash)" },
                  { id: "rust_cargo_target", label: "Rust/Tauri Build Target (src-tauri/target)" },
                ].map((cat) => {
                  const selected = selectedTargets.includes(cat.id);
                  return (
                    <label
                      key={cat.id}
                      className={`ios27-control flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer ${
                        selected ? "border-sky-400/45 bg-sky-500/15 text-white" : "text-white/75"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleTarget(cat.id)}
                        className="accent-sky-400"
                      />
                      <span className="truncate">{cat.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleStartScan}
                disabled={status !== "AUTHENTICATED" || isScanning}
                className={`ios27-pill flex-1 py-2.5 text-xs font-semibold cursor-pointer ${
                  status === "AUTHENTICATED" && !isScanning
                    ? "ios27-pill--active"
                    : "opacity-45 cursor-not-allowed"
                }`}
              >
                {isScanning ? "Scansione APFS in corso..." : "Avvia Scansione APFS"}
              </button>

              <button
                type="button"
                onClick={() => void handleClean(true)}
                disabled={status !== "AUTHENTICATED" || isCleaning || isScanning}
                className="ios27-pill px-3.5 py-2.5 text-xs font-semibold bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-sky-500/30 cursor-pointer disabled:opacity-45"
                title="Simula la pulizia senza rimuovere file reali (Burrow/SysAdminAgent)"
              >
                Dry-Run Cleanup
              </button>

              {scanResults && (
                <button
                  type="button"
                  onClick={() => void handleClean(false)}
                  disabled={isCleaning}
                  className="ios27-pill px-4 py-2.5 text-xs font-semibold bg-emerald-500/25 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/35 cursor-pointer"
                >
                  {isCleaning
                    ? "Pulizia in corso..."
                    : `Pulisci ${(scanResults.discovered_cleanable_bytes / (1024 * 1024)).toFixed(1)} MB`}
                </button>
              )}
            </div>

            {isScanning && scanProgress && (
              <div className="ios27-card ios27-tabular flex flex-col gap-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-sky-300 font-medium">Scansione...</span>
                  <span>{scanProgress.percentage}%</span>
                </div>
                <div className="ios27-ink-secondary truncate text-[11px]">
                  {scanProgress.current_path}
                </div>
              </div>
            )}

            {scanResults && (
              <div className="flex flex-col gap-2">
                <div className="ios27-card ios27-tabular flex items-center justify-between text-xs border border-emerald-400/25 bg-emerald-500/10">
                  <span>
                    File rilevati: <strong>{scanResults.scanned_files}</strong>
                  </span>
                  <span>
                    Spazio liberabile:{" "}
                    <strong className="text-emerald-300">
                      {(scanResults.discovered_cleanable_bytes / (1024 * 1024)).toFixed(1)} MB
                    </strong>
                  </span>
                </div>
                {Array.isArray(scanResults.breakdown) && scanResults.breakdown.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {scanResults.breakdown.slice(0, 8).map((b: { name?: string; bytes?: number }, i: number) => (
                      <div
                        key={b.name ?? i}
                        className="p-2 rounded-xl bg-white/[0.06] border border-white/10 text-[11px]"
                      >
                        <div className="font-semibold text-white truncate">{b.name ?? "Categoria"}</div>
                        <div className="text-emerald-300 font-mono tabular-nums">
                          {(((b.bytes ?? 0) as number) / (1024 * 1024)).toFixed(1)} MB
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {cleanSummary && (
              <div className="ios27-card ios27-tabular flex items-center justify-center gap-2 border border-emerald-400/35 bg-emerald-500/15 text-xs text-emerald-200">
                <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                <span>
                  {cleanSummary.is_dry_run ? "[Simulazione Dry-Run] Liberabili: " : "Pulizia completata: "}
                  <strong>{cleanSummary.freed_human}</strong>{" "}
                  {cleanSummary.is_dry_run ? "stimati (" : "liberati ("}
                  {cleanSummary.deleted_files_count} elementi)
                </span>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: THERMAL & CPU WATCHDOG */}
        {activeTab === "thermal" && (
          <div className="flex flex-col gap-3">
            <div className="ios27-card ios27-tabular flex items-center justify-between text-xs">
              <div className="flex items-center gap-4">
                <span>
                  CPU Globale:{" "}
                  <strong className="text-amber-300">{thermalData?.system_cpu_percent ?? 0}%</strong>
                </span>
                <span>
                  RAM Usata:{" "}
                  <strong className="text-sky-300">{thermalData?.ram_used_percentage ?? 0}%</strong>{" "}
                  <span className="ios27-ink-secondary">
                    ({thermalData?.ram_available_human ?? "N.D."} liberi)
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => void fetchThermal()}
                className="ios27-pill flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Aggiorna</span>
              </button>
            </div>

            <div className="ios27-card border border-amber-400/25 bg-amber-500/10 text-xs">
              <div className="font-semibold flex items-center gap-1.5 text-amber-200 mb-1">
                <AlertTriangle size={14} className="text-amber-300 shrink-0" />
                <span>Regola Anti-Surriscaldamento M4 (Spotify Helper Renderer)</span>
              </div>
              <p className="text-white/80 leading-relaxed">
                I picchi termici su M4 derivano spesso dal processo{" "}
                <strong>Spotify Helper (Renderer)</strong> in loop Chromium. Disattiva{" "}
                <em>Impostazioni Spotify → Compatibilità → Accelerazione hardware</em> se ricorre.
              </p>
            </div>

            {thermalData?.runaway_alerts && thermalData.runaway_alerts.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold text-red-300 uppercase">
                  Processi Runaway Rilevati (&gt;80% CPU)
                </div>
                {thermalData.runaway_alerts.map((proc) => (
                  <div
                    key={proc.pid}
                    className="ios27-card ios27-tabular flex items-center justify-between border border-red-400/35 bg-red-500/12 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-red-200">
                        {proc.name} (PID {proc.pid}) — {proc.cpu_percent}% CPU • {proc.memory_human}
                      </div>
                      <div className="ios27-ink-secondary mt-0.5">{proc.remediation}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleKillProcess(proc.pid)}
                      className="ios27-pill bg-red-500/30 border-red-400/50 px-3 py-1.5 font-semibold text-white hover:bg-red-500/45 cursor-pointer"
                    >
                      Termina PID
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="ios27-card flex flex-col gap-1.5">
              <div className="ios27-ink-secondary text-[11px] font-semibold uppercase mb-1">
                Top Processi Attivi su M4
              </div>
              {(thermalData?.top_processes ?? []).map((p) => (
                <div
                  key={p.pid}
                  className="ios27-control ios27-tabular flex items-center justify-between px-3 py-2 text-xs"
                >
                  <span className="font-medium text-white/90">
                    {p.name} <span className="ios27-ink-secondary">(PID {p.pid})</span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="ios27-ink-secondary">{p.memory_human}</span>
                    <span
                      className={`font-semibold ${
                        p.cpu_percent > 80 ? "text-red-300" : "text-emerald-300"
                      }`}
                    >
                      {p.cpu_percent}% CPU
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: SHOWCASE TREEMAP PER TUTTI (0% TECNICO) */}
        {activeTab === "showcase" && (
          <div className="flex flex-col gap-3">
            <div className="ios27-card flex items-center justify-between gap-2 p-3">
              <div>
                <h3 className="text-sm font-bold text-white">Cos&apos;è JLauncherOS in 30 secondi</h3>
                <p className="text-xs text-white/65">
                  Una mappa visiva semplice di tutto quello che puoi fare sul tuo Mac senza complicazioni.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[10px] font-bold shrink-0">
                7 Aree Principali
              </span>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-12 sm:col-span-7 p-4 rounded-2xl bg-gradient-to-br from-sky-500/25 to-indigo-600/15 border border-sky-400/30 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">1. Barra Intelligente attorno alla Fotocamera</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">Dynamic Notch</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Passi il mouse in alto vicino alla fotocamera e si apre subito un pannello con Meteo reale, Timer/Cronometro, le tue 6 App preferite, Musica, File rapidi (Shelf) e luci LED della stanza.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-5 p-4 rounded-2xl bg-gradient-to-br from-purple-500/25 to-pink-600/15 border border-purple-400/30 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">2. Musica & Testi Live</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">VoxelVerse</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Un giradischi 3D che reagisce alla musica e mostra i testi della canzone parola per parola con i colori della copertina dell&apos;album.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-5 p-4 rounded-2xl bg-gradient-to-br from-amber-500/25 to-orange-600/15 border border-amber-400/30 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">3. Scrivania Ordinata (⌘4)</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">Launcher</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Premi Comando+4 per avere tutte le app in cartelle ordinate in automatico, widget stile iPhone (Orologio, Meteo, Calendario) e sfondi che cambiano con la musica.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-4 p-4 rounded-2xl bg-gradient-to-br from-emerald-500/25 to-teal-600/15 border border-emerald-400/30 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">4. Università & Calendario</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">UniHub</span>
                </div>
                <p className="text-xs text-white/80 leading-relaxed">
                  Tiene traccia dei tuoi esami e blocchi di studio e li scrive con un clic direttamente dentro il Calendario del Mac.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-3 p-4 rounded-2xl bg-gradient-to-br from-rose-500/25 to-red-600/15 border border-rose-400/30 flex flex-col justify-between gap-2">
                <span className="text-sm font-bold text-white">5. Dock Scrivania</span>
                <p className="text-xs text-white/80 leading-relaxed">
                  Sostituisce la barra in basso del Mac con una barra in vetro trasparente sempre pronta.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-6 p-4 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/15 border border-cyan-400/30 flex flex-col justify-between gap-2">
                <span className="text-sm font-bold text-white">6. Idea Vault dalle Note Apple</span>
                <p className="text-xs text-white/80 leading-relaxed">
                  Controlla automaticamente i link TikTok e Instagram che salvi nella nota &quot;Jlauncher&quot; sul telefono o Mac e ti avvisa quanti sono pronti da analizzare.
                </p>
              </div>

              <div className="col-span-12 sm:col-span-6 p-4 rounded-2xl bg-gradient-to-br from-slate-500/25 to-zinc-600/15 border border-white/20 flex flex-col justify-between gap-2">
                <span className="text-sm font-bold text-white">7. Salute del Mac & Assistente Testi</span>
                <p className="text-xs text-white/80 leading-relaxed">
                  Libera gigabyte di file inutili in sicurezza, controlla la temperatura del Mac e trasforma idee veloci in istruzioni chiare con Prompterrr.
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default DiskDashboard;
