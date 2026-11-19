import React, { useState, useEffect, useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import { useLauncherDispatch } from "@/context/LauncherStateContext";
import { resolveAppleSpring, SPRING_SHEET } from "@/lib/appleSprings";
import { showInFinder, launchApp } from "@/services/tauriBridge";
import {
  FolderOpen,
  HardDrive,
  Flame,
  GraduationCap,
  X,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { DiskScanProgressEvent } from "../../types/ipc_schema";

const UNIHUB_LAUNCH_SCRIPT = "/Users/umbertomuscillo/Developer/UniHubITPS/bin/launch_unihub.sh";
const UNIVERSITY_ROOT_DIR = "/Users/umbertomuscillo/University_ITPS";

export const DiskDashboard: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const dispatch = useLauncherDispatch();
  const { status, call, subscribe } = useIPCBridge();
  const { isAnimationPaused } = useVisibilityPause();
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<"storage" | "thermal" | "unihub">("storage");

  const [telemetry, setTelemetry] = useState<any>({
    available_human: "77.9 GB",
    total_human: "245.1 GB",
    used_percentage: 65.0,
  });
  const [thermalData, setThermalData] = useState<any>(null);
  const [academicData, setAcademicData] = useState<any>(null);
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

  const fetchAcademic = useCallback(async () => {
    try {
      const { result } = await call<any>("memory.getAcademicOverview");
      if (result) setAcademicData(result);
    } catch (err) {
      console.warn("Impossibile caricare overview accademico:", err);
    }
  }, [call]);

  useEffect(() => {
    if (status === "AUTHENTICATED" && !isAnimationPaused) {
      void fetchTelemetry();
      void fetchThermal();
      void fetchAcademic();
    }
  }, [status, isAnimationPaused, fetchTelemetry, fetchThermal, fetchAcademic]);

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

  const handleClean = async () => {
    setIsCleaning(true);
    try {
      const { result } = await call<any>("memory.clean", {
        categories: selectedTargets,
        dry_run: false,
      });
      setCleanSummary(result);
      setScanResults(null);
      void fetchTelemetry();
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
        className="ios27-sheet flex w-full max-w-[820px] max-h-[86vh] flex-col gap-4 overflow-y-auto text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3 px-1">
          <div className="flex items-center gap-3">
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
              setActiveTab("unihub");
              void fetchAcademic();
            }}
            className={`ios27-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "unihub" ? "ios27-pill--active" : ""
            }`}
          >
            <GraduationCap size={14} strokeWidth={1.75} />
            <span>UniHub ITPS Quick Card</span>
          </button>
        </div>

        {/* TAB 1: STORAGE APFS */}
        {activeTab === "storage" && (
          <div className="flex flex-col gap-3">
            {telemetry && (
              <div className="ios27-card flex flex-col gap-2">
                <div className="ios27-tabular flex items-center justify-between text-[13px]">
                  <span>
                    Spazio disponibile:{" "}
                    <strong className="text-emerald-300">{telemetry.available_human}</strong>
                  </span>
                  <span className="ios27-ink-secondary">
                    Totale: {telemetry.total_human} ({telemetry.used_percentage}% usato)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      telemetry.used_percentage > 90 ? "bg-red-400" : "bg-sky-400"
                    }`}
                    style={{ width: `${telemetry.used_percentage}%` }}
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

              {scanResults && (
                <button
                  type="button"
                  onClick={handleClean}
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
            )}

            {cleanSummary && (
              <div className="ios27-card ios27-tabular flex items-center justify-center gap-2 border border-emerald-400/35 bg-emerald-500/15 text-xs text-emerald-200">
                <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                <span>
                  Pulizia completata: <strong>{cleanSummary.freed_human}</strong> liberati (
                  {cleanSummary.deleted_files_count} elementi rimossi)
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

            {thermalData?.runaway_alerts?.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-semibold text-red-300 uppercase">
                  Processi Runaway Rilevati (&gt;80% CPU)
                </div>
                {thermalData.runaway_alerts.map((proc: any) => (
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
              {(thermalData?.top_processes ?? []).map((p: any) => (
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

        {/* TAB 3: UNIHUB ITPS QUICK CARD (App Dedicata Esterna) */}
        {activeTab === "unihub" && (
          <div className="flex flex-col gap-3">
            <div className="ios27-card flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="ios27-ink-secondary text-[11px] font-semibold uppercase">
                  Spazio Accademico Dedicato — Canale L-Z
                </span>
                <h3 className="text-[15px] font-semibold text-white">
                  UniHub ITPS Desktop Application
                </h3>
                <p className="ios27-ink-secondary text-xs max-w-[460px]">
                  Calendario interattivo, tracker padronanza delle 8 materie, Hub KaTeX Analisi 1 e
                  avvio Focus + LED sincronizzato risiedono nell&apos;app dedicata UniHub ITPS.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void launchApp(UNIHUB_LAUNCH_SCRIPT)}
                className="ios27-pill ios27-pill--active flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <ExternalLink size={14} />
                <span>Lancia UniHub ITPS</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="ios27-card ios27-tabular flex flex-col gap-1">
                <span className="ios27-ink-secondary text-[11px]">Carriera 1° Anno ITPS</span>
                <strong className="text-base text-white">21 / 60 CFU Superati</strong>
                <span className="text-emerald-300 text-[11px]">
                  Media ponderata 28,8 / 30 • 39 CFU da chiudere
                </span>
              </div>

              <div className="ios27-card ios27-tabular flex flex-col gap-1">
                <span className="ios27-ink-secondary text-[11px]">Scadenze Ravvicinate</span>
                <strong className="text-sm text-white">Reti TCP G34: 02/12/2026</strong>
                <span className="text-sky-300 text-[11px]">
                  2° Esonero Java Boffoli: 15/01/2027 (Esonero 1: 11/16)
                </span>
              </div>
            </div>

            {academicData?.deadlines && academicData.deadlines.length > 0 && (
              <div className="ios27-card flex flex-col gap-1.5">
                <div className="ios27-ink-secondary flex items-center gap-1.5 text-[11px] font-semibold uppercase mb-1">
                  <Calendar size={12} />
                  <span>Prossimi Appelli & Scadenze L-Z</span>
                </div>
                {academicData.deadlines.slice(0, 4).map((d: any, i: number) => (
                  <div
                    key={i}
                    className="ios27-control ios27-tabular flex items-center justify-between px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong className="text-sky-300 mr-2">{d.date}</strong>
                      <span className="text-white/90">{d.title}</span>
                    </span>
                    <span className="ios27-ink-secondary text-[11px]">{d.course}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void showInFinder(UNIVERSITY_ROOT_DIR)}
                className="ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <FolderOpen size={13} />
                <span>Apri ~/University_ITPS</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void showInFinder(
                    `${UNIVERSITY_ROOT_DIR}/Anno_2_Corrente/Reti_di_Calcolatori_Novielli/RetiCalc-2627-ITPSUniba-G34/consegnaTCP`
                  )
                }
                className="ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <FolderOpen size={13} />
                <span>Cartella Reti TCP G34</span>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default DiskDashboard;
