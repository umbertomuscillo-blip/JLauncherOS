import React, { useState, useEffect, useCallback } from "react";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import { useLauncherDispatch } from "@/context/LauncherStateContext";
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
} from "lucide-react";
import type { DiskScanProgressEvent } from "../../types/ipc_schema";

export const DiskDashboard: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const dispatch = useLauncherDispatch();
  const { status, call, subscribe } = useIPCBridge();
  const { isAnimationPaused } = useVisibilityPause();
  const [activeTab, setActiveTab] = useState<"academic" | "schedule" | "storage" | "thermal">("academic");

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

  const handleClose = () => {
    if (onClose) onClose();
    else dispatch({ type: "SET_HELP_MEMORIA_MODAL_OPEN", open: false });
  };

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-2xl p-6 select-none"
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          padding: "24px",
          borderRadius: "24px",
          background: "rgba(20, 20, 24, 0.94)",
          border: "1px solid rgba(255, 255, 255, 0.14)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.75)",
          color: "#f5f5f7",
          maxWidth: "820px",
          width: "100%",
          maxHeight: "86vh",
          overflowY: "auto",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-white flex items-center gap-2">
              <span>🧠 Help Memoria & Hub Universitario ITPS</span>
              <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                M4 Edge-First
              </span>
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              Storage APFS • Diagnostica Riscaldamento CPU • Carriera ITPS Canale L-Z (Zero-Presunzioni)
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Chiudi Help Memoria"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("academic");
              void fetchAcademic();
            }}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "academic"
                ? "bg-purple-500 text-white"
                : "bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            <GraduationCap size={14} />
            <span>1. Materie, Appelli L-Z & Kit</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("schedule");
              void fetchAcademic();
            }}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "schedule"
                ? "bg-emerald-500 text-black"
                : "bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            <Calendar size={14} />
            <span>2. Orario Aula D & Piano Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("storage")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "storage"
                ? "bg-sky-500 text-white"
                : "bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            <HardDrive size={14} />
            <span>3. Storage SSD & Cache</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("thermal");
              void fetchThermal();
            }}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "thermal"
                ? "bg-amber-500 text-black"
                : "bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            <Flame size={14} />
            <span>4. CPU Watchdog</span>
          </button>
        </div>

        {/* TAB 1: STORAGE APFS */}
        {activeTab === "storage" && (
          <div className="flex flex-col gap-4">
            {telemetry && (
              <div style={{ background: "rgba(255, 255, 255, 0.04)", padding: "14px", borderRadius: "14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "8px" }}>
                  <span>
                    Spazio Libero: <strong style={{ color: "#30d158" }}>{telemetry.available_human}</strong>
                  </span>
                  <span style={{ color: "#86868b" }}>
                    Totale: {telemetry.total_human} ({telemetry.used_percentage}% usato)
                  </span>
                </div>
                <div style={{ width: "100%", height: "8px", background: "rgba(255, 255, 255, 0.1)", borderRadius: "4px", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${telemetry.used_percentage}%`,
                      height: "100%",
                      background: telemetry.used_percentage > 90 ? "#ff453a" : "#0a84ff",
                      borderRadius: "4px",
                      transition: "width 0.4s ease",
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <div style={{ fontSize: "12px", color: "#86868b", marginBottom: "8px", textTransform: "uppercase" }}>
                Target di Scansione Selezionati
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                {[
                  { id: "xcode_derived_data", label: "Xcode DerivedData" },
                  { id: "spotify_cache", label: "Cache Spotify (com.spotify.client)" },
                  { id: "caches", label: "App & System Caches (~/Library/Caches)" },
                  { id: "npm_cache", label: "Cache NPM (~/.npm/_cacache)" },
                  { id: "logs", label: "System Logs (~/Library/Logs)" },
                  { id: "trash", label: "Cestino (~/.Trash)" },
                  { id: "rust_cargo_target", label: "Rust/Tauri Build Target (src-tauri/target)" },
                ].map((cat) => (
                  <label
                    key={cat.id}
                    onClick={() => toggleTarget(cat.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 12px",
                      borderRadius: "10px",
                      background: selectedTargets.includes(cat.id) ? "rgba(10, 132, 255, 0.15)" : "rgba(255, 255, 255, 0.03)",
                      border: `1px solid ${selectedTargets.includes(cat.id) ? "rgba(10, 132, 255, 0.4)" : "rgba(255, 255, 255, 0.06)"}`,
                      cursor: "pointer",
                      fontSize: "12px",
                      userSelect: "none",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedTargets.includes(cat.id)}
                      onChange={() => {}}
                      style={{ accentColor: "#0a84ff" }}
                    />
                    {cat.label}
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={handleStartScan}
                disabled={status !== "AUTHENTICATED" || isScanning}
                style={{
                  flex: 1,
                  padding: "10px 14px",
                  fontSize: "13px",
                  fontWeight: 600,
                  borderRadius: "10px",
                  border: "none",
                  background: "#0a84ff",
                  color: "#ffffff",
                  cursor: status === "AUTHENTICATED" && !isScanning ? "pointer" : "not-allowed",
                  opacity: isScanning ? 0.6 : 1,
                }}
              >
                {isScanning ? "Scansione in corso..." : "Avvia Scansione APFS"}
              </button>

              {scanResults && (
                <button
                  onClick={handleClean}
                  disabled={isCleaning}
                  style={{
                    padding: "10px 16px",
                    fontSize: "13px",
                    fontWeight: 600,
                    borderRadius: "10px",
                    border: "none",
                    background: "#30d158",
                    color: "#000000",
                    cursor: isCleaning ? "not-allowed" : "pointer",
                  }}
                >
                  {isCleaning ? "Pulizia..." : "Esegui Pulizia Sicura"}
                </button>
              )}
            </div>

            {isScanning && scanProgress && (
              <div style={{ background: "rgba(0, 0, 0, 0.4)", padding: "10px 14px", borderRadius: "10px", fontSize: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                  <span style={{ color: "#0a84ff" }}>Scansione in corso...</span>
                  <span>{scanProgress.percentage}%</span>
                </div>
                <div style={{ color: "#86868b", fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {scanProgress.current_path}
                </div>
              </div>
            )}

            {scanResults && (
              <div style={{ background: "rgba(48, 209, 88, 0.08)", border: "1px solid rgba(48, 209, 88, 0.2)", padding: "12px", borderRadius: "10px", fontSize: "12px" }}>
                <div>File Rilevati: <strong>{scanResults.scanned_files}</strong></div>
                <div>Spazio Liberabile: <strong style={{ color: "#30d158" }}>{(scanResults.discovered_cleanable_bytes / (1024 * 1024)).toFixed(1)} MB</strong></div>
              </div>
            )}

            {cleanSummary && (
              <div style={{ background: "rgba(48, 209, 88, 0.15)", border: "1px solid #30d158", padding: "12px", borderRadius: "10px", fontSize: "13px", color: "#30d158", textAlign: "center" }}>
                🎉 Pulizia Completata: <strong>{cleanSummary.freed_human}</strong> liberati ({cleanSummary.deleted_files_count} file rimossi)!
              </div>
            )}
          </div>
        )}

        {/* TAB 2: THERMAL & CPU WATCHDOG */}
        {activeTab === "thermal" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-xl bg-white/5 p-3 text-xs">
              <div className="flex items-center gap-4">
                <span>
                  CPU Globale: <strong className="text-amber-300">{thermalData?.system_cpu_percent ?? 0}%</strong>
                </span>
                <span>
                  RAM Usata: <strong className="text-sky-300">{thermalData?.ram_used_percentage ?? 0}%</strong> ({thermalData?.ram_available_human ?? "N.D."} liberi)
                </span>
              </div>
              <button
                type="button"
                onClick={() => void fetchThermal()}
                className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs hover:bg-white/20 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Aggiorna</span>
              </button>
            </div>

            {/* Known Knowledge Box: Spotify Helper Renderer */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <AlertTriangle size={14} className="text-amber-400" />
                <span>Regola Anti-Surriscaldamento Mac (Storico Help Memoria 11 & 18 Nov)</span>
              </div>
              <p className="text-white/80 leading-relaxed">
                Il surriscaldamento anomalo sul tuo Mac è causato principalmente da <strong>Spotify Helper (Renderer)</strong> in loop Chromium (&gt;130–193% CPU).
                Per evitarlo definitivamente: <em>Spotify → Impostazioni (⌘,) → Compatibilità → Disattiva &quot;Abilita accelerazione hardware&quot;</em>.
              </p>
            </div>

            {thermalData?.runaway_alerts?.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-xs font-semibold text-red-400 uppercase">Processi Runaway Rilevati (&gt;80% CPU)</div>
                {thermalData.runaway_alerts.map((proc: any) => (
                  <div
                    key={proc.pid}
                    className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-red-200">
                        {proc.name} (PID {proc.pid}) — {proc.cpu_percent}% CPU • {proc.memory_human}
                      </div>
                      <div className="text-white/70 mt-0.5">{proc.remediation}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleKillProcess(proc.pid)}
                      className="rounded-lg bg-red-500 px-3 py-1.5 font-semibold text-white hover:bg-red-600 cursor-pointer"
                    >
                      Termina PID
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="text-xs text-white/60 uppercase mt-1">Top Processi Attivi su M4</div>
            <div className="grid grid-cols-1 gap-1.5">
              {(thermalData?.top_processes ?? []).map((p: any) => (
                <div
                  key={p.pid}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-white/90">
                    {p.name} <span className="text-white/40">(PID {p.pid})</span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-white/60">{p.memory_human}</span>
                    <span className={`font-semibold ${p.cpu_percent > 80 ? "text-red-400" : "text-emerald-400"}`}>
                      {p.cpu_percent}% CPU
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: ACADEMIC HUB ITPS (CANALE L-Z) */}
        {activeTab === "academic" && (
          <div className="flex flex-col gap-3">
            {/* Summary Banner */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-purple-500/15 border border-purple-500/30 p-3">
                <div className="text-white/60">1° Anno ITPS (Canale L-Z)</div>
                <div className="text-base font-bold text-purple-200 mt-0.5">
                  21 / 60 CFU Superati
                </div>
                <div className="text-[11px] text-white/70">Media ponderata: 28,8 / 30 (39 CFU da chiudere)</div>
              </div>
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3">
                <div className="text-white/60">Priorità #1 Sessione</div>
                <div className="text-sm font-bold text-emerald-200 mt-0.5">
                  Prog II Java — 15/01/2027
                </div>
                <div className="text-[11px] text-white/70">Esonero 1: 11/16 ✅ • Basta ≥ 8/16 al 2° Esonero</div>
              </div>
              <div className="rounded-xl bg-sky-500/15 border border-sky-500/30 p-3">
                <div className="text-white/60">Progetto Reti (Novielli)</div>
                <div className="text-sm font-bold text-sky-200 mt-0.5">
                  Gruppo G34 (con F. Nigro)
                </div>
                <div className="text-[11px] text-white/70">Scadenza Lab 1 TCP: 02/12/2026</div>
              </div>
            </div>

            {/* Deadlines List */}
            <div className="rounded-xl bg-white/5 p-3">
              <div className="text-xs font-semibold text-white/80 uppercase mb-2 flex items-center gap-1.5">
                <Calendar size={13} className="text-purple-300" />
                <span>Calendario Scadenze & Appelli Ufficiali L-Z / M-Z</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                {(academicData?.deadlines ?? []).map((d: any, i: number) => (
                  <div key={i} className="flex items-center justify-between rounded-lg bg-black/30 px-3 py-1.5 text-xs">
                    <div>
                      <span className="font-semibold text-purple-300 mr-2">{d.date}</span>
                      <span className="text-white/90">{d.title}</span>
                    </div>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{d.course}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Courses & Zero-Presunzioni Kits */}
            <div className="text-xs font-semibold text-white/70 uppercase">
              Stato Materie 1° & 2° Anno e Kit &quot;Zero-Presunzioni&quot;
            </div>
            <div className="grid grid-cols-1 gap-2 max-h-[210px] overflow-y-auto pr-1">
              {(academicData?.courses ?? []).map((c: any) => (
                <div
                  key={c.code}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex-1 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">
                        [{c.year}° Anno • {c.cfu} CFU] {c.name}
                      </span>
                      <span className="text-white/50">({c.professor})</span>
                      {c.status === "PASSED" && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 size={10} /> {c.grade}
                        </span>
                      )}
                      {c.status === "PARTIAL_PASSED" && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {c.grade}
                        </span>
                      )}
                      {c.status === "PROJECT_ACTIVE" && (
                        <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          {c.grade}
                        </span>
                      )}
                    </div>
                    {c.exam_dates_lz && c.exam_dates_lz.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {c.exam_dates_lz.map((dt: string, idx: number) => (
                          <span
                            key={idx}
                            className="rounded bg-purple-500/20 border border-purple-500/30 px-1.5 py-0.5 text-[10px] font-mono text-purple-200"
                          >
                            📅 {dt}
                          </span>
                        ))}
                      </div>
                    )}
                    {c.strategy && <div className="text-white/65 text-[11px] mt-1">{c.strategy}</div>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.kit_path && (
                      <button
                        type="button"
                        onClick={() => void launchApp(c.kit_path)}
                        className="flex items-center gap-1 rounded-lg bg-purple-500/25 border border-purple-400/40 px-2.5 py-1 text-[11px] font-semibold text-purple-200 hover:bg-purple-500/40 cursor-pointer"
                      >
                        <ExternalLink size={11} />
                        <span>Kit Esame</span>
                      </button>
                    )}
                    {c.secondary_path && (
                      <button
                        type="button"
                        onClick={() => void launchApp(c.secondary_path)}
                        className="flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/35 cursor-pointer"
                      >
                        <ExternalLink size={11} />
                        <span>{c.secondary_label || "Extra"}</span>
                      </button>
                    )}
                    {c.folder_path && (
                      <button
                        type="button"
                        onClick={() => void showInFinder(c.folder_path)}
                        className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/20 cursor-pointer"
                      >
                        <FolderOpen size={11} />
                        <span>Cartella</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: WEEKLY SCHEDULE AULA D & STUDY PLAN */}
        {activeTab === "schedule" && (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs">
              <div className="font-semibold text-emerald-300 uppercase mb-2">
                🗓️ Orario Settimanale Lezioni (Aula D) + Ricevimento Fisso Colizzi (Lun/Ven 14:00)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(academicData?.weekly_schedule ?? []).map((row: any, idx: number) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 rounded-lg bg-black/35 px-3 py-2 text-[11px] items-center"
                  >
                    <div className="col-span-2 font-bold text-emerald-200">{row.day}</div>
                    <div className="col-span-4 text-white/85">{row.morning}</div>
                    <div className="col-span-4 font-medium text-amber-200">{row.afternoon}</div>
                    <div className="col-span-2 text-white/60 text-right">{row.evening}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs">
              <div className="font-semibold text-purple-300 uppercase mb-2">
                🎯 Piano Strategico di Studio in 3 Fasi (Novembre 2026 → Aprile 2027)
              </div>
              <div className="grid grid-cols-1 gap-2">
                {(academicData?.study_plan_phases ?? []).map((p: any, idx: number) => (
                  <div key={idx} className="rounded-lg bg-black/30 border border-white/10 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{p.title}</span>
                      <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-purple-200">
                        {p.phase}
                      </span>
                    </div>
                    <p className="text-white/70 text-[11px] mt-1 leading-relaxed">{p.details}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Footer Quick Links */}
        <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs">
          <span className="text-white/50">Archivi Locali Sincronizzati:</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void showInFinder("/Users/umbertomuscillo/University_ITPS")}
              className="flex items-center gap-1.5 rounded-lg bg-purple-500/20 border border-purple-500/40 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/30 cursor-pointer"
            >
              <FolderOpen size={13} />
              <span>Apri ~/University_ITPS</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void showInFinder(
                  "/Users/umbertomuscillo/University_ITPS/Anno_2_Corrente/Reti_di_Calcolatori_Novielli/RetiCalc-2627-ITPSUniba-G34/consegnaTCP"
                )
              }
              className="flex items-center gap-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
            >
              <FolderOpen size={13} />
              <span>Apri Progetto TCP Reti G34</span>
            </button>
            <button
              type="button"
              onClick={() => void launchApp("/Users/umbertomuscillo/University_ITPS/Dashboard_Universitaria_ITPS.html")}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
            >
              <ExternalLink size={13} />
              <span>Apri Portale Web ITPS</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DiskDashboard;
