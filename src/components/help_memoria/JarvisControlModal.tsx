import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Briefcase,
  Calendar,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  HardDrive,
  Lock,
  MessageSquare,
  Mic,
  Pause,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  Router,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Trash2,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { speakJarvis } from "@/services/jarvisVoiceEngine";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import { useLauncherDispatch } from "@/context/LauncherStateContext";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import { resolveAppleSpring, SPRING_SHEET } from "@/lib/appleSprings";
import { useAppleStyleSwitchStore } from "@/stores/useAppleStyleSwitchStore";

interface AsusGpuTelemetry {
  name?: string;
  memory_used_mb?: number;
  memory_total_mb?: number;
  utilization_pct?: number;
  temperature_c?: number;
  power_w?: number;
}

interface AsusWorkerTelemetry {
  paused?: boolean;
  running?: boolean;
  queue_len?: number;
  current_task?: string | null;
  current_step_index?: number;
  current_step_label?: string;
  current_step_progress?: number;
  completed_count?: number;
  backlog_pending?: number;
  context_synced?: boolean;
}

interface AsusActivityItem {
  id: string;
  time: string;
  date?: string;
  category: "chat" | "voice" | "rnd" | "sync" | "system" | string;
  title: string;
  detail: string;
  status?: "info" | "success" | "working" | "warn" | string;
}

interface LanDeviceItem {
  name: string;
  ip: string;
  mac: string;
  type: string;
}

interface CampusShieldInfo {
  nat_isolated?: boolean;
  nat_status_label?: string;
  captive_portal_active?: boolean;
  captive_redirect_url?: string | null;
  ping_1111_ms?: number | null;
  jitter_ms?: number | null;
}

interface MiWifiSnapshot {
  authenticated?: boolean;
  cpu_load_pct?: number;
  mem_usage_pct?: number;
  wan_rx_mbps?: number;
  wan_tx_mbps?: number;
  devices?: LanDeviceItem[];
}

interface AsusReportsPayload {
  status?: string;
  morning_report?: string;
  night_backlog?: string;
  rnd_queue?: Array<{ id?: string; url?: string; note?: string; status?: string; source?: string }>;
  ideas_count?: number;
}

interface JarvisTelemetryPayload {
  mac?: {
    cpu_percent?: number;
    cpu_cores?: number;
    cpu_freq_mhz?: number | null;
    ram_used_gb?: number;
    ram_total_gb?: number;
    ram_percent?: number;
    disk_free_gb?: number;
    disk_total_gb?: number;
  };
  network?: {
    active_interface?: string;
    connection_type?: string;
    wifi_band?: string;
    wifi_channel?: string;
    wifi_rssi_dbm?: number | null;
    wifi_noise_dbm?: number | null;
    wifi_tx_rate_mbps?: number | null;
    gateway_ip?: string;
    local_ip?: string;
    rx_mbps?: number;
    tx_mbps?: number;
    lan_devices_count?: number;
    lan_devices?: LanDeviceItem[];
    campus_shield?: CampusShieldInfo;
    miwifi?: MiWifiSnapshot;
  };
  asus?: {
    status?: string;
    error?: string;
    cpu_percent?: number;
    ram_used_gb?: number;
    ram_total_gb?: number;
    disk_free_gb?: number;
    gpu?: AsusGpuTelemetry;
    ollama?: {
      active_models?: string[];
      default_model?: string;
      vision_model?: string;
    };
    worker?: AsusWorkerTelemetry;
    activity_feed?: AsusActivityItem[];
  };
  asus_latency_ms?: number | null;
  asus_url?: string;
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface SecretaryHubPayload {
  status?: string;
  calendar_proposals?: Array<{
    id: string;
    title: string;
    date_label: string;
    time_label: string;
    location?: string;
    sender: string;
    chat_name: string;
    raw_text: string;
    status: "pending" | "approved" | "rejected" | string;
  }>;
  pending_proposals_count?: number;
  followups?: {
    unanswered?: Array<{
      chat_name: string;
      sender: string;
      last_message: string;
      is_question?: boolean;
      ts?: string;
    }>;
    open_promises?: Array<{
      chat_name: string;
      sender: string;
      text: string;
      ts?: string;
    }>;
  };
  virtual_office?: {
    desks?: Array<{
      id: string;
      name: string;
      role: string;
      node: string;
      avatar: string;
      color: string;
      status: string;
      bubble: string;
    }>;
    envelopes?: Array<{
      from: string;
      to: string;
      label: string;
    }>;
  };
  learned_shortcuts?: Array<{
    id: string;
    trigger: string;
    description: string;
  }>;
  vip_config?: {
    phone_number?: string;
    telegram_username?: string;
    vip_contacts?: string[];
    emergency_keywords?: string[];
  };
  call_history?: Array<{
    id: string;
    time: string;
    reason: string;
    spoken_message: string;
  }>;
}

export const JarvisControlModal: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const dispatch = useLauncherDispatch();
  const { isAuthenticated, call } = useIPCBridge();
  const { isLauncherVisible } = useVisibilityPause();
  const prefersReduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<"hardware" | "office" | "secretary" | "network" | "night" | "chat">("office");
  const [secretaryHub, setSecretaryHub] = useState<SecretaryHubPayload | null>(null);
  const [callMessage, setCallMessage] = useState("Ciao Umberto! Sono Jarvis, ti sto chiamando sul telefono per confermare che il collegamento vocale è attivo!");
  const [phoneNumberInput, setPhoneNumberInput] = useState("");
  const [callingBusy, setCallingBusy] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [newShortcutTrigger, setNewShortcutTrigger] = useState("");
  const [newShortcutDesc, setNewShortcutDesc] = useState("");
  const [executingShortcutId, setExecutingShortcutId] = useState<string | null>(null);
  const [shortcutNotice, setShortcutNotice] = useState<string | null>(null);
  const [transcribeBusy, setTranscribeBusy] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [transcriptResult, setTranscriptResult] = useState<string | null>(null);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [telemetry, setTelemetry] = useState<JarvisTelemetryPayload | null>(null);
  const [aiQuota, setAiQuota] = useState<{
    m4_edge?: { ram_used_pct: number; ram_free_gb: number; preferred_engine: string };
    quotas?: Array<{ provider: string; used: number; limit: number; remaining_pct: number; status: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [workerBusy, setWorkerBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [miwifiPassword, setMiwifiPassword] = useState("");
  const [miwifiNotice, setMiwifiNotice] = useState<string | null>(null);
  const [reports, setReports] = useState<AsusReportsPayload | null>(null);
  const [newNightTask, setNewNightTask] = useState("");
  const [addingTask, setAddingTask] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "JARVIS Control Center attivo. Puoi monitorare CPU/VRAM/Rete o parlarmi direttamente qui.",
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const handleClose = useCallback(() => {
    if (onClose) onClose();
    else dispatch({ type: "SET_JARVIS_CONTROL_MODAL_OPEN", open: false });
  }, [onClose, dispatch]);

  const fetchTelemetry = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [res, quotaRes] = await Promise.allSettled([
        call<JarvisTelemetryPayload>("system.getJarvisNodeTelemetry", {}),
        call<{
          m4_edge?: { ram_used_pct: number; ram_free_gb: number; preferred_engine: string };
          quotas?: Array<{ provider: string; used: number; limit: number; remaining_pct: number; status: string }>;
        }>("system.getAiQuotaTelemetry", {}),
      ]);
      if (res.status === "fulfilled") setTelemetry(res.value.result);
      if (quotaRes.status === "fulfilled" && quotaRes.value.result) setAiQuota(quotaRes.value.result);
    } catch (err) {
      console.error("[JarvisControlModal] Errore fetch telemetria:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, call]);

  useEffect(() => {
    if (!isAuthenticated || !isLauncherVisible) return;
    void fetchTelemetry();
    const timer = window.setInterval(() => {
      void fetchTelemetry();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, isLauncherVisible, fetchTelemetry]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const handleWorkerAction = async (action: "pause" | "resume" | "unload_vram") => {
    setWorkerBusy(true);
    try {
      await call("system.controlAsusWorker", { action });
      await fetchTelemetry();
    } catch (err) {
      console.error("[JarvisControlModal] Errore controllo ASUS:", err);
    } finally {
      setWorkerBusy(false);
    }
  };

  const handleOpenModem = async () => {
    try {
      await call("system.openModemPanel", {});
    } catch (err) {
      console.error("[JarvisControlModal] Errore apertura pannello modem:", err);
    }
  };

  const handleSyncContext = async () => {
    if (!isAuthenticated) return;
    setWorkerBusy(true);
    setSyncNotice(null);
    try {
      const res = await call<{ status?: string; memories_synced?: number }>("system.syncContextToAsus", {});
      if (res.result?.status === "synced") {
        setSyncNotice(`UniHub ITPS + ${res.result?.memories_synced ?? 0} memorie FTS5 sincronizzate con ASUS!`);
      } else {
        setSyncNotice("Errore sincronizzazione contesto.");
      }
      await fetchTelemetry();
    } catch (err) {
      console.error("[JarvisControlModal] Errore syncContextToAsus:", err);
      setSyncNotice("Impossibile sincronizzare il contesto con l'ASUS.");
    } finally {
      setWorkerBusy(false);
    }
  };

  const handleLoginMiWifi = async () => {
    if (!miwifiPassword.trim() || !isAuthenticated) return;
    setMiwifiNotice("Autenticazione LuCI in corso...");
    try {
      const res = await call<{ status?: string; message?: string; authenticated?: boolean }>(
        "system.loginMiWifiRouter",
        { password: miwifiPassword.trim() }
      );
      setMiwifiNotice(res.result?.message || "Connesso");
      if (res.result?.authenticated) {
        setMiwifiPassword("");
      }
      await fetchTelemetry();
    } catch (err) {
      setMiwifiNotice(`Errore login router: ${String(err)}`);
    }
  };

  const fetchReports = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await call<AsusReportsPayload>("system.getAsusReports", {});
      setReports(res.result);
    } catch (err) {
      console.error("[JarvisControlModal] Errore getAsusReports:", err);
    }
  }, [isAuthenticated, call]);

  const fetchSecretaryHub = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await call<SecretaryHubPayload>("system.getSecretaryHub", {});
      setSecretaryHub(res.result);
      if (res.result?.vip_config?.phone_number && !phoneNumberInput) {
        setPhoneNumberInput(res.result.vip_config.phone_number);
      }
    } catch (err) {
      console.error("[JarvisControlModal] Errore getSecretaryHub:", err);
    }
  }, [isAuthenticated, call, phoneNumberInput]);

  useEffect(() => {
    if ((activeTab === "office" || activeTab === "secretary") && isAuthenticated) {
      void fetchSecretaryHub();
    }
    if (activeTab === "night" && isAuthenticated) {
      void fetchReports();
    }
  }, [activeTab, isAuthenticated, fetchReports, fetchSecretaryHub]);

  const handleTriggerRealPhoneCall = async () => {
    if (!isAuthenticated || callingBusy) return;
    setCallingBusy(true);
    setCallNotice("📞 Sto facendo squillare il tuo telefono e parlando sul Mac...");
    try {
      if (phoneNumberInput.trim()) {
        await call("system.updateVipConfig", { phone_number: phoneNumberInput.trim() });
      }
      const res = await call<{
        status?: string;
        call?: {
          spoken_message?: string;
          channels?: {
            telegram_voip_call?: { status?: string; auth_link?: string };
          };
        };
      }>("system.triggerPhoneCall", {
        message: callMessage.trim() || "Ciao Umberto, sono Jarvis!",
        reason: "Chiamata Diretta dal Centro Segretario Mac",
        phone_number: phoneNumberInput.trim(),
      });
      const voipStatus = res.result?.call?.channels?.telegram_voip_call?.status;
      if (voipStatus === "needs_one_time_auth") {
        setCallNotice(
          "📞 Voce Mac + FaceTime Audio avviati! Per abilitare anche lo squillo VoIP Telegram a tutto schermo, clicca una sola volta su 'Autorizza Squillo Telegram' qui sotto."
        );
      } else {
        setCallNotice("📞 Il tuo telefono sta squillando adesso! Rispondi per ascoltare JARVIS.");
      }
      await fetchSecretaryHub();
    } catch (err) {
      setCallNotice(`Errore avvio chiamata: ${String(err)}`);
    } finally {
      setCallingBusy(false);
    }
  };

  const handleDecideProposal = async (proposalId: string, decision: "approve" | "reject") => {
    if (!isAuthenticated) return;
    try {
      await call("system.decideCalendarProposal", { proposal_id: proposalId, decision });
      if (decision === "approve") {
        void speakJarvis("Appuntamento approvato e salvato in calendario.", { forceVip: true });
      }
      await fetchSecretaryHub();
    } catch (err) {
      console.error("[JarvisControlModal] Errore decideCalendarProposal:", err);
    }
  };

  const handleSaveShortcut = async () => {
    if (!newShortcutTrigger.trim() || !isAuthenticated) return;
    try {
      await call("system.saveLearnedShortcut", {
        trigger: newShortcutTrigger.trim(),
        description: newShortcutDesc.trim() || `Routine vocale per '${newShortcutTrigger.trim()}'`,
        actions: [{ type: "voice_custom", label: newShortcutDesc.trim() }],
      });
      setNewShortcutTrigger("");
      setNewShortcutDesc("");
      void speakJarvis(`Ho imparato la routine ${newShortcutTrigger.trim()}`, { forceVip: true });
      await fetchSecretaryHub();
    } catch (err) {
      console.error("[JarvisControlModal] Errore saveLearnedShortcut:", err);
    }
  };

  const handleExecuteShortcut = async (shortcutId: string, trigger: string) => {
    if (!isAuthenticated || executingShortcutId) return;
    setExecutingShortcutId(shortcutId);
    setShortcutNotice(null);
    try {
      const res = await call<{
        matched?: boolean;
        frontend_actions?: Array<{ type?: string; target?: string; minutes?: number }>;
      }>("system.executeLearnedShortcut", { query: shortcutId || trigger });

      if (res.result?.matched) {
        for (const act of res.result.frontend_actions ?? []) {
          if (act.type === "open_modal" && act.target === "unihub") {
            dispatch({ type: "SET_UNIHUB_MODAL_OPEN", open: true });
          }
        }
        setShortcutNotice(`⚡ Routine "${trigger}" eseguita!`);
        void speakJarvis(`Routine ${trigger} avviata.`, { forceVip: true });
      } else {
        setShortcutNotice(`Routine "${trigger}" non trovata su ASUS.`);
      }
    } catch (err) {
      console.error("[JarvisControlModal] Errore executeLearnedShortcut:", err);
      setShortcutNotice(`Errore esecuzione routine: ${String(err)}`);
    } finally {
      setExecutingShortcutId(null);
    }
  };

  const submitAudioForTranscription = async (blob: Blob, filename: string) => {
    if (!isAuthenticated) return;
    setTranscribeBusy(true);
    setTranscriptError(null);
    try {
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error || new Error("Errore lettura file audio"));
        reader.readAsDataURL(blob);
      });
      const res = await call<{ status?: string; text?: string; error?: string; duration?: number }>(
        "system.transcribeAudio",
        { audio_base64: b64, filename, language: "it" }
      );
      if (res.result?.status === "ok" && res.result.text !== undefined) {
        setTranscriptResult(res.result.text || "(Nessun parlato rilevato nell'audio)");
      } else {
        setTranscriptError(res.result?.error || "Trascrizione fallita su ASUS.");
      }
    } catch (err) {
      setTranscriptError(String(err));
    } finally {
      setTranscribeBusy(false);
    }
  };

  const handleAudioFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void submitAudioForTranscription(file, file.name);
    }
  };

  const handleToggleMicTranscribe = async () => {
    if (recordingAudio && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingAudio(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setTranscriptError("Microfono non disponibile qui: usa 'Carica File Audio'.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        void submitAudioForTranscription(audioBlob, "mic_recording.webm");
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
      setTranscriptError(null);
    } catch (err) {
      setTranscriptError(`Accesso microfono negato o non disponibile: ${String(err)}`);
    }
  };

  const handleAddNightTask = async () => {
    const t = newNightTask.trim();
    if (!t || addingTask || !isAuthenticated) return;
    setAddingTask(true);
    try {
      await call("system.addAsusNightTask", { task: t, priority: "HIGH" });
      setNewNightTask("");
      await fetchReports();
      await fetchTelemetry();
    } catch (err) {
      console.error("[JarvisControlModal] Errore addAsusNightTask:", err);
    } finally {
      setAddingTask(false);
    }
  };

  const handleSendChat = async () => {
    const prompt = chatInput.trim();
    if (!prompt || chatLoading) return;
    setChatInput("");
    const userMsg: ChatEntry = { id: `u-${Date.now()}`, role: "user", text: prompt };
    setChatHistory((prev) => [...prev, userMsg]);
    setChatLoading(true);
    try {
      const res = await call<{ reply?: string; error?: string }>("system.askAsusPc", { prompt });
      const replyText = res.result?.reply || res.result?.error || "Nessuna risposta dal nodo ASUS.";
      setChatHistory((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: replyText },
      ]);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", text: `Errore connessione: ${String(err)}` },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const asusOnline = telemetry?.asus?.status === "ok";
  const gpu = telemetry?.asus?.gpu;
  const vramUsed = gpu?.memory_used_mb ?? 0;
  const vramTotal = gpu?.memory_total_mb ?? 4096;
  const vramPct = vramTotal > 0 ? Math.min(100, Math.round((vramUsed / vramTotal) * 100)) : 0;
  const worker = telemetry?.asus?.worker;
  const net = telemetry?.network;
  const windowMode = useAppleStyleSwitchStore((s) => s.windowMode);

  const navItems: Array<{ id: typeof activeTab; label: string; icon: React.ReactNode }> = [
    { id: "office", label: "Ufficio AI", icon: <Briefcase size={15} /> },
    { id: "secretary", label: "Telefono & CRM", icon: <PhoneCall size={15} /> },
    { id: "hardware", label: "CPU & VRAM", icon: <Cpu size={15} /> },
    { id: "network", label: "Xiaomi & LAN", icon: <Router size={15} /> },
    { id: "night", label: "Night Office", icon: <Sparkles size={15} /> },
    { id: "chat", label: "Chat PC", icon: <MessageSquare size={15} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4 gap-3"
      onClick={handleClose}
    >
      {windowMode === "visionos26" && (
        <nav
          aria-label="Navigazione Spaziale JARVIS"
          onClick={(e) => e.stopPropagation()}
          className="apple-glass-large flex w-[64px] shrink-0 flex-col items-center gap-2 rounded-full py-3"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
                activeTab === item.id
                  ? "bg-[#0a84ff] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-white/10 hover:text-[var(--ink-primary)]"
              }`}
            >
              {item.icon}
            </button>
          ))}
        </nav>
      )}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={resolveAppleSpring(Boolean(prefersReduced), SPRING_SHEET)}
        onClick={(e) => e.stopPropagation()}
        className={`apple-glass-large ${
          windowMode === "visionos26" ? "apple-window-visionos" : "apple-window-macos"
        } relative flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden text-[var(--ink-primary)]`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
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
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0a84ff]/20 ring-1 ring-[#0a84ff]/40">
              <Server size={20} className="text-[#0a84ff]" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">JARVIS Control Center</h2>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                Mac M4 + ASUS GTX 1650 ({asusOnline ? `Online · ${telemetry?.asus_latency_ms ?? "?"} ms` : "Offline"})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.open("http://100.91.222.62:8765/ui", "_blank")}
              className="ios27-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#0a84ff] cursor-pointer"
              title="Apri Pannello di Controllo della Vita (15 Aree)"
            >
              <ExternalLink size={13} />
              Pannello 15 Aree (:8765/ui)
            </button>
            <button
              type="button"
              onClick={() => window.open(`${telemetry?.asus_url || "http://192.168.31.239:8765"}/lab`, "_blank")}
              className="ios27-pill flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 hover:text-white"
              title="Apri la Galleria Visuale con gli Screenshot e la Sandbox non pubblica per votare Mi Piace / Non Mi Piace"
            >
              <Sparkles size={13} />
              Galleria Visuale &amp; Sandbox (/lab)
            </button>
            <button
              type="button"
              onClick={() => void call("system.openPresentation", {})}
              disabled={!isAuthenticated}
              className="ios27-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-cyan-200 hover:text-white"
              title="Apri presentazione interattiva completa di JLauncherOS"
            >
              <ExternalLink size={13} />
              Presentazione Demo
            </button>
            <button
              type="button"
              onClick={() => void fetchTelemetry()}
              disabled={loading}
              className="ios27-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white/80 hover:text-white"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Aggiorna
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 hover:bg-white/20 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-white/10 px-6 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("office")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "office" ? "bg-sky-500/30 border border-sky-400/50 text-white" : "text-white/65 hover:text-white"
            }`}
          >
            <Briefcase size={13} />
            Ufficio Virtuale 2D
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("secretary")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              activeTab === "secretary" ? "bg-emerald-500/30 border border-emerald-400/50 text-white" : "text-white/65 hover:text-white"
            }`}
          >
            <PhoneCall size={13} />
            Telefono, Calendario &amp; CRM
            {(secretaryHub?.pending_proposals_count ?? 0) > 0 && (
              <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-black">
                {secretaryHub?.pending_proposals_count}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("hardware")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === "hardware" ? "ios27-pill--active text-white" : "text-white/65"
            }`}
          >
            <Cpu size={13} />
            CPU, VRAM &amp; Worker
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("network")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === "network" ? "ios27-pill--active text-white" : "text-white/65"
            }`}
          >
            <Router size={13} />
            Modem Xiaomi &amp; LAN
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("night")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === "night" ? "ios27-pill--active text-white" : "text-white/65"
            }`}
          >
            <Sparkles size={13} />
            Night Office &amp; Report
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              activeTab === "chat" ? "ios27-pill--active text-white" : "text-white/65"
            }`}
          >
            <MessageSquare size={13} />
            Chat PC
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* ── TAB 1: STANZA VISUALE UFFICIO AI 2D (MUNDER DIFFLIN — #3) ── */}
          {activeTab === "office" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-gradient-to-r from-sky-500/15 via-indigo-500/10 to-emerald-500/10 p-4">
                <div>
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">
                    Munder Difflin Virtual AI Office · Mac M4 × ASUS GTX 1650
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">
                    La Stanza del tuo Ufficio AI — 6 Agenti Specializzati al Lavoro
                  </h3>
                  <p className="text-xs text-white/65">
                    Ogni agente ha la sua scrivania, la sua memoria e si scambia le buste dei compiti tra il tuo Mac e l&apos;ASUS.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("secretary")}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-neutral-950 shadow-lg hover:bg-emerald-300 cursor-pointer"
                >
                  <PhoneCall size={14} />
                  <span>Chiama il mio Telefono</span>
                </button>
              </div>

              {/* Buste dei compiti che volano tra le scrivanie */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/12 bg-black/35 px-4 py-3">
                <span className="text-[11px] font-extrabold text-amber-300">📨 Buste in Transito tra le Scrivanie:</span>
                {((secretaryHub?.virtual_office?.envelopes ?? []).length > 0
                  ? secretaryHub!.virtual_office!.envelopes!
                  : [
                      { from: "wz_secretary", to: "jarvis_chief", label: "📨 Monitoraggio WhatsApp VIP & Proposte Calendario" },
                      { from: "codedev_agent", to: "jarvis_chief", label: "📨 100/100 Task 60fps & Versione 2.0 Pronte" },
                      { from: "unistem_agent", to: "jarvis_chief", label: "📨 Scadenza Reti G34 (02/12) & Java (15/01)" },
                    ]
                ).map((env, idx) => (
                  <motion.div
                    key={idx}
                    animate={{ y: [0, -2, 0] }}
                    transition={{ repeat: Infinity, duration: 2.2 + idx * 0.4 }}
                    className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200"
                  >
                    {env.label}
                  </motion.div>
                ))}
              </div>

              {/* Pianta 2D delle 6 Scrivanie dell'Ufficio */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {((secretaryHub?.virtual_office?.desks ?? []).length > 0
                  ? secretaryHub!.virtual_office!.desks!
                  : [
                      {
                        id: "jarvis_chief",
                        name: "JARVIS (Capo Ufficio)",
                        role: "Executive Orchestrator & Phone Caller",
                        node: "Mac M4 + ASUS",
                        avatar: "🎩",
                        color: "#38bdf8",
                        status: "working",
                        bubble: "Coordino gli agenti, rispondo a 'Hey Jarvis' e ti chiamo sul telefono per le urgenze.",
                      },
                      {
                        id: "unistem_agent",
                        name: "UniStemAgent",
                        role: "Tutor ITPS L-Z (Reti G34, Java, C, Vaira)",
                        node: "ASUS GTX 1650",
                        avatar: "🎓",
                        color: "#34d399",
                        status: "working",
                        bubble: "Presidio consegna Reti G34 (02/12) e 2° Esonero Java (15/01).",
                      },
                      {
                        id: "codedev_agent",
                        name: "CodeDev & Graphic Dept",
                        role: "Playwright 60fps & Liquid Glass Studio",
                        node: "ASUS Sandbox",
                        avatar: "🎨",
                        color: "#a855f7",
                        status: "working",
                        bubble: "100/100 Task a 60 FPS completate e Versione 2.0 attiva sul tuo Mac.",
                      },
                      {
                        id: "wz_secretary",
                        name: "WZSecretaryAgent",
                        role: "WhatsApp/Telegram CRM & VIP Caller",
                        node: "ASUS :8766",
                        avatar: "📞",
                        color: "#f59e0b",
                        status: "ready",
                        bubble: "Trascrivo i vocali lunghi, estraggo gli appuntamenti e controllo chi stai trascurando.",
                      },
                      {
                        id: "sysadmin_agent",
                        name: "SysAdmin & LAN Shield",
                        role: "APFS Mac M4 + Router Xiaomi R4AC",
                        node: "Mac M4 + LAN",
                        avatar: "🛡️",
                        color: "#2dd4bf",
                        status: "ready",
                        bubble: "Scudo NAT CampusX attivo · Backup rsync 420GB sincronizzato.",
                      },
                      {
                        id: "social_scout",
                        name: "SocialScout 60FPS",
                        role: "TikTok/Reel Frame & VoxelVerse Harvester",
                        node: "ASUS NVMe",
                        avatar: "🎬",
                        color: "#fb7185",
                        status: "ready",
                        bubble: "39 Reel analizzati · 13.902 frame a 60 FPS estratti su disco.",
                      },
                    ]
                ).map((desk) => (
                  <div
                    key={desk.id}
                    style={{ borderColor: `${desk.color}44` }}
                    className="relative flex flex-col justify-between rounded-2xl border bg-white/[0.04] p-4 shadow-xl transition hover:bg-white/[0.07]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          style={{ backgroundColor: `${desk.color}22`, borderColor: `${desk.color}66` }}
                          className="flex h-11 w-11 items-center justify-center rounded-2xl border text-2xl shadow-inner"
                        >
                          {desk.avatar}
                        </div>
                        <div>
                          <div className="text-sm font-extrabold text-white">{desk.name}</div>
                          <div className="text-[11px] text-white/55">{desk.role}</div>
                        </div>
                      </div>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9.5px] font-bold text-sky-200">
                        {desk.node}
                      </span>
                    </div>

                    {/* Scrivania Fisica + Fumetto Live */}
                    <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-white/85 leading-relaxed">
                      <span className="font-bold text-sky-300">💬 Sta facendo: </span>
                      {desk.bubble}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[10px] text-white/50">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            desk.status === "working" ? "bg-emerald-400 animate-ping" : "bg-sky-400"
                          }`}
                        />
                        <span className="font-bold uppercase text-white/75">
                          {desk.status === "working" ? "AL LAVORO ALLA SCRIVANIA" : "PRONTO IN ASCOLTO"}
                        </span>
                      </span>
                      <span>60 FPS Sync</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── TAB 2: SEGRETARIO PERSONALE: VERA CHIAMATA TELEFONICA, CALENDARIO (#4), CRM (#11), ROUTINE (#5) ── */}
          {activeTab === "secretary" && (
            <div className="space-y-5">
              {/* 1. VERA CHIAMATA TELEFONICA SUL TUO IPHONE + WAKE WORD "HEY JARVIS" */}
              <div className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/15 via-sky-500/10 to-black/40 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">
                      📞 Vera Chiamata Telefonica &amp; Wake-Word &quot;Hey Jarvis&quot; (#13)
                    </span>
                    <h3 className="text-base font-extrabold text-white mt-0.5">
                      Fai Squillare il tuo Telefono Adesso (Chiamata VoIP Telegram + FaceTime Audio + Speaker Mac)
                    </h3>
                  </div>
                  <a
                    href="https://t.me/CallMeBot_txtbot?start=auth"
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-sky-400/50 bg-sky-500/20 px-3 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/35"
                    title="Clicca una sola volta per autorizzare CallMeBot a far squillare il tuo account Telegram @abcdf2303"
                  >
                    🔓 1-Click Autorizza Squillo Telegram (@abcdf2303)
                  </a>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="md:col-span-2">
                    <label className="text-[11px] font-semibold text-white/70">
                      Cosa deve dirti a voce JARVIS quando rispondi al telefono:
                    </label>
                    <input
                      type="text"
                      value={callMessage}
                      onChange={(e) => setCallMessage(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/18 bg-black/45 px-3.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-white/70">
                      Tuo Numero / Apple ID (opzionale per FaceTime/GSM):
                    </label>
                    <input
                      type="text"
                      value={phoneNumberInput}
                      onChange={(e) => setPhoneNumberInput(e.target.value)}
                      placeholder="+39 3..."
                      className="mt-1 w-full rounded-xl border border-white/18 bg-black/45 px-3.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={callingBusy}
                      onClick={() => void handleTriggerRealPhoneCall()}
                      className="flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-neutral-950 shadow-[0_0_25px_rgba(52,211,153,0.45)] hover:bg-emerald-300 disabled:opacity-50 cursor-pointer"
                    >
                      <PhoneCall size={14} />
                      <span>{callingBusy ? "Sto chiamando il tuo telefono..." : "📞 Chiama Ora il Mio Telefono!"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void speakJarvis(callMessage, { forceVip: true })}
                      className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      <Mic size={13} />
                      <span>🔊 Prova Voce sul Mac</span>
                    </button>
                  </div>
                  <span className="text-[11px] text-white/65">
                    💡 Puoi anche dire a voce <strong>&quot;Hey Jarvis, chiamami&quot;</strong> o scrivere <code>/chiamami</code> su Telegram!
                  </span>
                </div>

                {callNotice && (
                  <div className="mt-3 rounded-xl border border-emerald-400/35 bg-black/45 px-3.5 py-2 text-xs text-emerald-200">
                    {callNotice}
                  </div>
                )}
              </div>

              {/* 2. AUTO-CALENDARIO DA WHATSAPP / TELEGRAM CON TUA APPROVAZIONE OBBLIGATORIA (#4) */}
              <div className="rounded-2xl border border-amber-400/35 bg-white/5 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-300">
                      📅 Auto-Calendario con Approvazione Umana Obbligatoria (#4)
                    </span>
                    <h4 className="text-sm font-bold text-white mt-0.5">
                      Appuntamenti Rilevati dalle Chat (JARVIS non inserisce MAI nulla senza il tuo clic su Approva)
                    </h4>
                  </div>
                  <Calendar size={18} className="text-amber-300" />
                </div>

                <div className="mt-3 space-y-2.5">
                  {(secretaryHub?.calendar_proposals ?? []).length === 0 ? (
                    <div className="rounded-xl bg-black/30 p-3.5 text-xs text-white/60">
                      Nessuna proposta di appuntamento in sospeso. Appena qualcuno ti scrive un giorno o un orario su WhatsApp o Telegram, apparirà qui, sul Dynamic Notch e su Telegram con i bottoni <strong>Approva / Ignora</strong>.
                    </div>
                  ) : (
                    (secretaryHub?.calendar_proposals ?? []).slice(0, 6).map((prop) => (
                      <div
                        key={prop.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-black/35 p-3.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-white text-sm">{prop.title}</span>
                            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              {prop.date_label} · {prop.time_label}
                            </span>
                          </div>
                          <div className="text-white/65">
                            Da: <strong>{prop.sender}</strong> ({prop.chat_name}) — «{prop.raw_text}»
                          </div>
                        </div>

                        {prop.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDecideProposal(prop.id, "approve")}
                              className="rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-black hover:bg-emerald-300 cursor-pointer"
                            >
                              ✅ Approva in Calendario
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDecideProposal(prop.id, "reject")}
                              className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/35 cursor-pointer"
                            >
                              ❌ Ignora
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10.5px] font-extrabold uppercase ${
                              prop.status === "approved"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            {prop.status === "approved" ? "✅ Approvato da te" : "❌ Ignorato"}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 3. RADAR "CHI STO TRASCURANDO / A CHI DOVEVO RISPONDERE?" (#11) */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      🕵️‍♂️ Radar: Chi sto trascurando su WhatsApp (#11)
                    </span>
                    <Users size={15} className="text-sky-300" />
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs">
                    {(secretaryHub?.followups?.unanswered ?? []).length === 0 ? (
                      <div className="rounded-xl bg-black/25 p-3 text-white/55">
                        Nessun contatto in attesa di risposta urgente al momento.
                      </div>
                    ) : (
                      (secretaryHub?.followups?.unanswered ?? []).map((u, idx) => (
                        <div key={idx} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">
                              {u.is_question ? "❓ " : "💬 "}
                              {u.sender} <span className="text-white/50">({u.chat_name})</span>
                            </span>
                          </div>
                          <p className="mt-1 text-white/75 line-clamp-2">«{u.last_message}»</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 4. ROUTINE VOCALI "INSEGNALO UNA VOLTA SOLA" (#5 ATTICUS SHORTCUTS) */}
                <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                      🎙️ Routine Vocali &quot;Insegnalo una volta&quot; (#5)
                    </span>
                    <Mic size={15} className="text-purple-300" />
                  </div>

                  <div className="flex gap-1.5 mb-2.5">
                    <input
                      type="text"
                      value={newShortcutTrigger}
                      onChange={(e) => setNewShortcutTrigger(e.target.value)}
                      placeholder="Se dico: 'modalità esame'..."
                      className="w-2/5 rounded-xl border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      value={newShortcutDesc}
                      onChange={(e) => setNewShortcutDesc(e.target.value)}
                      placeholder="Fai: Apri VS Code + Timer 45m..."
                      className="flex-1 rounded-xl border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveShortcut()}
                      className="rounded-xl bg-purple-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-purple-400 cursor-pointer"
                    >
                      Salva
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs">
                    {(secretaryHub?.learned_shortcuts ?? []).map((sc) => (
                      <div key={sc.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                        <div className="min-w-0">
                          <div className="font-bold text-purple-200 truncate">🗣️ &quot;Hey Jarvis, {sc.trigger}&quot;</div>
                          <div className="text-[11px] text-white/65 truncate">{sc.description}</div>
                        </div>
                        <button
                          type="button"
                          disabled={executingShortcutId === sc.id}
                          onClick={() => void handleExecuteShortcut(sc.id, sc.trigger)}
                          className="shrink-0 flex items-center gap-1 rounded-lg bg-purple-500/30 border border-purple-400/40 px-2.5 py-1 text-[10.5px] font-bold text-purple-100 hover:bg-purple-500/50 disabled:opacity-50 cursor-pointer"
                        >
                          <Play size={10} />
                          <span>{executingShortcutId === sc.id ? "..." : "Esegui"}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                  {shortcutNotice && (
                    <div className="mt-2 rounded-lg border border-purple-400/30 bg-black/40 px-2.5 py-1.5 text-[11px] text-purple-200">
                      {shortcutNotice}
                    </div>
                  )}
                </div>
              </div>

              {/* 5. COPILOTA TRASCRIZIONE AUDIO / LEZIONI (/transcribe -> ASUS Whisper CUDA) */}
              <div className="rounded-2xl border border-sky-400/30 bg-white/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">
                      🎧 Copilota Audio &amp; Lezioni (/transcribe Whisper CUDA)
                    </span>
                    <p className="text-xs text-white/70 mt-0.5">
                      Carica una registrazione audio o registra dal microfono per trascriverla con la GPU dell&apos;ASUS.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={audioFileInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={handleAudioFileSelected}
                    />
                    <button
                      type="button"
                      disabled={transcribeBusy}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 cursor-pointer"
                    >
                      <FileText size={13} />
                      <span>{transcribeBusy ? "Trascrizione..." : "Carica Audio"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={transcribeBusy}
                      onClick={() => void handleToggleMicTranscribe()}
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                        recordingAudio
                          ? "bg-rose-500 text-white animate-pulse"
                          : "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      <Mic size={13} />
                      <span>{recordingAudio ? "Stop & Trascrivi" : "Registra Mic"}</span>
                    </button>
                  </div>
                </div>
                {transcriptError && (
                  <div className="mt-2.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    {transcriptError}
                  </div>
                )}
                {transcriptResult !== null && (
                  <div className="mt-2.5 rounded-xl border border-white/15 bg-black/45 p-3 text-xs text-white/90 whitespace-pre-wrap max-h-36 overflow-y-auto select-text">
                    {transcriptResult}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "hardware" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Mac M4 Card */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    MacBook Air M4 (Locale)
                  </span>
                  <Cpu size={16} className="text-sky-300" />
                </div>
                <div className="space-y-3 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-white/65">Carico CPU ({telemetry?.mac?.cpu_cores ?? "-"} core)</span>
                    <span className="font-semibold">{telemetry?.mac?.cpu_percent ?? 0}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all"
                      style={{ width: `${Math.min(100, telemetry?.mac?.cpu_percent ?? 0)}%` }}
                    />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Memoria RAM</span>
                    <span className="font-semibold">
                      {telemetry?.mac?.ram_used_gb ?? 0} / {telemetry?.mac?.ram_total_gb ?? 0} GB ({telemetry?.mac?.ram_percent ?? 0}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Spazio APFS Libero</span>
                    <span className="font-semibold">{telemetry?.mac?.disk_free_gb ?? 0} GB</span>
                  </div>
                </div>
              </div>

              {/* ASUS GTX 1650 Card */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Nodo ASUS `jarvis` (GTX 1650)
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      asusOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                    }`}
                  >
                    {asusOnline ? "ONLINE" : "OFFLINE"}
                  </span>
                </div>

                {asusOnline ? (
                  <div className="space-y-3 text-sm tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-white/65">VRAM GPU</span>
                      <span className="font-semibold text-amber-300">
                        {vramUsed} / {vramTotal} MiB ({vramPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          vramPct > 85 ? "bg-red-400" : "bg-amber-400"
                        }`}
                        style={{ width: `${vramPct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                      <div className="rounded-xl bg-black/25 p-2.5">
                        <div className="flex items-center gap-1 text-white/55">
                          <Activity size={12} /> GPU
                        </div>
                        <div className="mt-1 text-sm font-semibold">{gpu?.utilization_pct ?? 0}%</div>
                      </div>
                      <div className="rounded-xl bg-black/25 p-2.5">
                        <div className="flex items-center gap-1 text-white/55">
                          <Thermometer size={12} /> Temp
                        </div>
                        <div className="mt-1 text-sm font-semibold">{gpu?.temperature_c ?? "-"}°C</div>
                      </div>
                      <div className="rounded-xl bg-black/25 p-2.5">
                        <div className="flex items-center gap-1 text-white/55">
                          <HardDrive size={12} /> Disco
                        </div>
                        <div className="mt-1 text-sm font-semibold">{telemetry?.asus?.disk_free_gb ?? 0} GB</div>
                      </div>
                    </div>
                    <div className="flex justify-between pt-1 text-xs text-white/70">
                      <span>Modelli in VRAM:</span>
                      <span className="font-mono text-emerald-300">
                        {telemetry?.asus?.ollama?.active_models?.length
                          ? telemetry.asus.ollama.active_models.join(", ")
                          : "Nessuno (VRAM libera)"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-white/60">
                    Impossibile contattare {telemetry?.asus_url}. Verifica Tailscale o `jarvis-ai-bridge.service`.
                  </p>
                )}
              </div>

              {/* Quote Token AI & Motore Fallback M4 Edge (SVG leggero, 0 WebGL, Syrtis pattern) */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5 md:col-span-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                      Quote Token & Fallback Edge Apple Silicon M4
                    </span>
                    <div className="text-[11px] text-white/60 tabular-nums">
                      Motore attivo:{" "}
                      <strong className="text-white">
                        {aiQuota?.m4_edge?.preferred_engine ?? (asusOnline ? "ASUS Ollama" : "Apple Silicon M4 Edge")}
                      </strong>{" "}
                      · RAM libera M4: {aiQuota?.m4_edge?.ram_free_gb ?? telemetry?.mac?.ram_used_gb ?? "-"} GB
                    </div>
                  </div>
                  <span className="rounded-full bg-sky-500/20 border border-sky-400/35 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200 tabular-nums">
                    M4 Edge Standby
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(aiQuota?.quotas ?? [
                    { provider: "M4 Local Edge", used: 0, limit: 250000, remaining_pct: 100, status: "ready" },
                    {
                      provider: "ASUS GTX 1650 (Ollama)",
                      used: 0,
                      limit: 100,
                      remaining_pct: asusOnline ? 100 : 0,
                      status: asusOnline ? "online" : "offline_fallback_m4",
                    },
                  ]).map((q) => {
                    const pct = Math.max(0, Math.min(100, q.remaining_pct));
                    return (
                      <div key={q.provider} className="rounded-xl border border-white/10 bg-black/25 p-3">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-white">{q.provider}</span>
                          <span className="font-mono tabular-nums text-sky-300">{pct}% disp.</span>
                        </div>
                        <svg viewBox="0 0 200 10" className="w-full h-2.5 overflow-visible" aria-hidden="true">
                          <rect x="0" y="1" width="200" height="8" rx="4" fill="rgba(255,255,255,0.1)" />
                          <rect
                            x="0"
                            y="1"
                            width={Math.max(4, (pct / 100) * 200)}
                            height="8"
                            rx="4"
                            fill={pct > 30 ? "#38bdf8" : "#f59e0b"}
                          />
                        </svg>
                        <div className="mt-1 flex justify-between text-[10px] text-white/50 tabular-nums">
                          <span>Usati: {q.used} / {q.limit}</span>
                          <span>{q.status}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Worker R&D Controls & Live Visual Activity */}
              <div className="rounded-2xl border border-sky-400/25 bg-gradient-to-br from-sky-500/10 to-emerald-500/5 p-5 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                      Cosa sta facendo il Server ASUS in questo istante
                    </span>
                    <h3 className="mt-1 text-base font-semibold text-white">
                      {worker?.current_step_label ||
                        (worker?.paused
                          ? "In Pausa (Sospeso manualmente)"
                          : worker?.running
                          ? "Analisi Video in corso sulla scheda grafica..."
                          : "Pronto e in ascolto (Telegram, Note e Mac)")}
                    </h3>
                    <p className="mt-0.5 text-xs text-white/65 tabular-nums">
                      Video in coda da analizzare: <strong className="text-white">{worker?.queue_len ?? 0}</strong> •
                      Video già completati: <strong className="text-emerald-300">{worker?.completed_count ?? 0}</strong> •
                      Esami UniHub ITPS:{" "}
                      <strong className="text-sky-300">
                        {worker?.context_synced ? "Sincronizzati ✅" : "Da sincronizzare"}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!asusOnline || workerBusy}
                      onClick={() => void handleWorkerAction(worker?.paused ? "resume" : "pause")}
                      className="ios27-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-white disabled:opacity-40"
                    >
                      {worker?.paused ? <Play size={13} /> : <Pause size={13} />}
                      {worker?.paused ? "Riprendi Lavoro" : "Metti in Pausa"}
                    </button>
                    <button
                      type="button"
                      disabled={!asusOnline || workerBusy}
                      onClick={() => void handleWorkerAction("unload_vram")}
                      className="ios27-pill flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                    >
                      <Trash2 size={13} />
                      Svuota Scheda Video
                    </button>
                    <button
                      type="button"
                      disabled={!asusOnline || workerBusy}
                      onClick={() => void handleSyncContext()}
                      className="ios27-pill flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                    >
                      <CheckCircle2 size={13} />
                      Aggiorna Esami &amp; Memorie
                    </button>
                  </div>
                </div>

                {/* Barra a 5 Passi Visuali (Zero Terminale) */}
                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
                      style={{ width: `${worker?.current_step_progress ?? 0}%` }}
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
                    {[
                      { id: 1, label: "1. Scarica Video e Commenti" },
                      { id: 2, label: "2. Estrae 14 Immagini" },
                      { id: 3, label: "3. Ascolta la Voce" },
                      { id: 4, label: "4. Guarda le Animazioni" },
                      { id: 5, label: "5. Scrive il Riassunto" },
                    ].map((st) => {
                      const isCurrent = worker?.current_step_index === st.id;
                      const isDone = (worker?.current_step_index ?? 0) > st.id;
                      return (
                        <div
                          key={st.id}
                          className={`rounded-xl border px-2.5 py-2 font-medium transition-all ${
                            isCurrent
                              ? "border-sky-400 bg-sky-500/25 text-white shadow-sm"
                              : isDone
                              ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                              : "border-white/10 bg-black/25 text-white/55"
                          }`}
                        >
                          {st.label}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {syncNotice && (
                  <p className="mt-2.5 text-xs font-medium text-emerald-300">{syncNotice}</p>
                )}
              </div>

              {/* Cronologia Visuale in Italiano (Zero Bash) */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5 md:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Diario in Diretta dell&apos;ASUS (Spiegato in Italiano Semplice)
                  </span>
                  <span className="text-[11px] text-white/50">
                    Aggiornato automaticamente ogni 4 secondi
                  </span>
                </div>
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {(telemetry?.asus?.activity_feed ?? []).length === 0 ? (
                    <div className="rounded-xl bg-black/25 p-4 text-center text-xs text-white/60">
                      Il server ASUS è acceso e pronto. Appena gli mandi un vocale su Telegram, sincronizzi gli esami o invii un Reel, vedrai qui ogni operazione spiegata passo dopo passo.
                    </div>
                  ) : (
                    (telemetry?.asus?.activity_feed ?? []).map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-black/25 px-4 py-2.5"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                act.category === "voice"
                                  ? "bg-amber-500/20 text-amber-300"
                                  : act.category === "rnd"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : act.category === "chat"
                                  ? "bg-sky-500/20 text-sky-300"
                                  : "bg-white/15 text-white/80"
                              }`}
                            >
                              {act.category === "voice"
                                ? "Vocale"
                                : act.category === "rnd"
                                ? "Analisi Video"
                                : act.category === "chat"
                                ? "Risposta AI"
                                : act.category === "sync"
                                ? "Sincronizzazione"
                                : "Sistema"}
                            </span>
                            <span className="text-xs font-semibold text-white">{act.title}</span>
                          </div>
                          <p className="text-xs text-white/70 leading-relaxed">{act.detail}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-200 tabular-nums">
                          {act.time}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "network" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Wi-Fi Band & Signal */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Banda Wi-Fi & Segnale
                  </span>
                  <Wifi size={16} className="text-sky-300" />
                </div>
                <div className="space-y-2.5 text-sm tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-white/65">Banda in uso</span>
                    <span className="rounded-full bg-sky-500/25 px-3 py-0.5 text-xs font-bold text-sky-200">
                      {net?.wifi_band ?? "N/D"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Canale & Ampiezza</span>
                    <span className="font-semibold">{net?.wifi_channel ?? "N/D"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Velocità Link (Tx Rate)</span>
                    <span className="font-semibold text-emerald-300">
                      {net?.wifi_tx_rate_mbps ? `${net.wifi_tx_rate_mbps} Mbps` : "N/D"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Segnale / Rumore</span>
                    <span className="font-semibold">
                      {net?.wifi_rssi_dbm ?? "-"} dBm / {net?.wifi_noise_dbm ?? "-"} dBm
                    </span>
                  </div>
                </div>
              </div>

              {/* Modem Xiaomi & Sala LAN */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Modem Xiaomi & Sala LAN
                  </span>
                  <Router size={16} className="text-amber-300" />
                </div>
                <div className="space-y-2.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-white/65">Connessione Attiva</span>
                    <span className="font-semibold">{net?.connection_type ?? "N/D"} ({net?.active_interface ?? "-"})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Gateway Modem / IP Locale</span>
                    <span className="font-mono text-xs">
                      {net?.gateway_ip || "N/D"} / {net?.local_ip || "N/D"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Traffico Live (Rx / Tx)</span>
                    <span className="font-semibold text-sky-300">
                      ↓ {net?.rx_mbps ?? 0} Mbps · ↑ {net?.tx_mbps ?? 0} Mbps
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Dispositivi visti in LAN (ARP)</span>
                    <span className="font-semibold">{net?.lan_devices_count ?? 0}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenModem()}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ExternalLink size={14} />
                  Apri Pannello Modem Xiaomi ({net?.gateway_ip || "192.168.31.1"})
                </button>
              </div>

              {/* Scudo CampusX & Gaming Latency */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Scudo CampusX (Anti-Port Security) &amp; Gaming
                  </span>
                  <ShieldCheck size={16} className="text-emerald-300" />
                </div>
                <div className="space-y-2.5 text-sm tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/65">Stato NAT / Switch</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        net?.campus_shield?.nat_isolated
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {net?.campus_shield?.nat_status_label ?? "Verifica in corso"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/65">Captive Portal CampusX</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        net?.campus_shield?.captive_portal_active
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {net?.campus_shield?.captive_portal_active
                        ? "Login Richiesto (Redirect 302)"
                        : "Sessione Autenticata OK"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Ping / Jitter Gaming (1.1.1.1)</span>
                    <span className="font-semibold text-sky-300">
                      {net?.campus_shield?.ping_1111_ms ?? "-"} ms · Jitter {net?.campus_shield?.jitter_ms ?? "-"} ms
                    </span>
                  </div>
                </div>
              </div>

              {/* MiWiFi LuCI API & Dispositivi Connessi */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    API LuCI Xiaomi R4AC &amp; Dispositivi Sala LAN
                  </span>
                  <Lock size={15} className="text-sky-300" />
                </div>

                {net?.miwifi?.authenticated ? (
                  <div className="mb-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl bg-black/25 p-2">
                      <span className="text-white/55">CPU Router</span>
                      <div className="mt-0.5 text-sm font-semibold">{net.miwifi.cpu_load_pct ?? 0}%</div>
                    </div>
                    <div className="rounded-xl bg-black/25 p-2">
                      <span className="text-white/55">RAM Router</span>
                      <div className="mt-0.5 text-sm font-semibold">{net.miwifi.mem_usage_pct ?? 0}%</div>
                    </div>
                    <div className="rounded-xl bg-black/25 p-2">
                      <span className="text-white/55">WAN Stanza</span>
                      <div className="mt-0.5 text-sm font-semibold text-emerald-300">
                        ↓{net.miwifi.wan_rx_mbps ?? 0} Mbps
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mb-3 flex items-center gap-2">
                    <input
                      type="password"
                      value={miwifiPassword}
                      onChange={(e) => setMiwifiPassword(e.target.value)}
                      placeholder="Password admin router Xiaomi (opzionale)..."
                      className="flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-white placeholder-white/40 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleLoginMiWifi()}
                      className="ios27-pill rounded-xl px-3 py-1.5 text-xs font-semibold text-sky-200"
                    >
                      Collega API
                    </button>
                  </div>
                )}
                {miwifiNotice && <p className="mb-2 text-[11px] text-amber-200">{miwifiNotice}</p>}

                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {(net?.lan_devices ?? []).map((dev, idx) => (
                    <div
                      key={`${dev.ip}-${idx}`}
                      className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-1.5"
                    >
                      <span className="font-medium text-white/90">{dev.name}</span>
                      <span className="font-mono text-[11px] text-white/60">
                        {dev.ip} · {dev.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "night" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Morning Report in Schede Leggibili (Zero Terminale) */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5 md:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-amber-300" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Giornale del Mattino (Esami UniHub ITPS &amp; Video Analizzati dall&apos;ASUS)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchReports()}
                    className="ios27-pill rounded-full px-3 py-1 text-xs text-white/80"
                  >
                    Aggiorna Giornale
                  </button>
                </div>
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {(reports?.morning_report || "")
                    .split("\n")
                    .map((l) => l.trim())
                    .filter((l) => l.length > 0 && !l.startsWith("#"))
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs leading-relaxed text-white/90"
                      >
                        {line.replace(/^\*\*|\*\*$/g, "")}
                      </div>
                    ))}
                  {!reports?.morning_report && (
                    <div className="rounded-xl bg-black/25 p-4 text-center text-xs text-white/60">
                      Nessun report ancora generato. Clicca su &quot;Aggiorna Esami &amp; Memorie&quot; nella prima scheda per popolarlo subito.
                    </div>
                  )}
                </div>
              </div>

              {/* Night Backlog con Lista di Compiti Leggibile */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Cose da Fare per il Night Office
                </span>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newNightTask}
                    onChange={(e) => setNewNightTask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleAddNightTask();
                    }}
                    placeholder="Scrivi un lavoro da far fare all'ASUS..."
                    className="flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-xs text-white placeholder-white/40 outline-none"
                  />
                  <button
                    type="button"
                    disabled={addingTask || !newNightTask.trim()}
                    onClick={() => void handleAddNightTask()}
                    className="ios27-pill flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-sky-200 disabled:opacity-40"
                  >
                    <Plus size={13} /> Aggiungi
                  </button>
                </div>
                <div className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
                  {(reports?.night_backlog || "")
                    .split("\n")
                    .map((l) => l.trim())
                    .filter((l) => l.startsWith("- ["))
                    .map((taskLine, idx) => {
                      const cleanTask = taskLine.replace(/^- \[[ xX]\]\s*/, "");
                      return (
                        <div
                          key={idx}
                          className="flex items-start gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-white/90"
                        >
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-sky-300" />
                          <span>{cleanTask}</span>
                        </div>
                      );
                    })}
                  {!(reports?.night_backlog || "").includes("- [") && (
                    <div className="rounded-xl bg-black/25 p-3 text-center text-xs text-white/55">
                      Nessun compito in coda. Puoi aggiungerli da qui o scrivendo /task su Telegram.
                    </div>
                  )}
                </div>
              </div>

              {/* Coda Video R&D Leggibile */}
              <div className="rounded-2xl border border-white/15 bg-white/5 p-5">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Video e Reel che l&apos;ASUS sta Analizzando
                </span>
                <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
                  {(reports?.rnd_queue ?? []).length === 0 ? (
                    <div className="rounded-xl bg-black/25 p-3 text-center text-white/55">
                      Nessun video in coda al momento. Invia un Reel su Telegram o clicca su &quot;ASUS R&amp;D&quot; nell&apos;Idea Vault.
                    </div>
                  ) : (
                    (reports?.rnd_queue ?? []).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5"
                      >
                        <div className="flex flex-col truncate">
                          <span className="truncate font-medium text-white/90">
                            {item.note || item.url}
                          </span>
                          <span className="truncate text-[11px] text-white/50">{item.url}</span>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            item.status === "done"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : item.status === "error"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {item.status === "done"
                            ? "Completato"
                            : item.status === "error"
                            ? "Errore"
                            : "In Coda"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "chat" && (
            <div className="flex h-full flex-col justify-between gap-3">
              <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-4">
                {chatHistory.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "ml-auto bg-sky-500/30 text-white"
                        : "mr-auto bg-white/10 text-white/90"
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSendChat();
                  }}
                  placeholder="Scrivi direttamente al nodo ASUS (priorità HIGH)..."
                  className="flex-1 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-white/45 outline-none focus:border-sky-400/60"
                />
                <button
                  type="button"
                  disabled={chatLoading || !chatInput.trim()}
                  onClick={() => void handleSendChat()}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500 text-white hover:bg-sky-400 disabled:opacity-40"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default JarvisControlModal;
