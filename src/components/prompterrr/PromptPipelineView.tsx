import React, { useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Clock, Copy, Cpu, FolderGit2, Mic, MicOff, Sparkles, X, Zap } from "lucide-react";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import { resolveAppleSpring, SPRING_SHEET } from "@/lib/appleSprings";
import { useAppleStyleSwitchStore } from "@/stores/useAppleStyleSwitchStore";
import type {
  TokenStreamEvent,
  PipelineCompleteEvent,
  PrompterrrProjectEntry,
} from "../../types/ipc_schema";

export interface PromptPipelineViewProps {
  onClose?: () => void;
}

export const PromptPipelineView: React.FC<PromptPipelineViewProps> = ({ onClose }) => {
  const { status, call, subscribe } = useIPCBridge();
  const prefersReduced = useReducedMotion();
  const overlayMode = useAppleStyleSwitchStore((s) => s.overlayMode);
  const [promptInput, setPromptInput] = useState<string>(
    "Genera un modulo Rust/AppKit per il rendering a 60 FPS su display Mac."
  );
  const [catalog, setCatalog] = useState<PrompterrrProjectEntry[]>([]);
  const [targetProject, setTargetProject] = useState<string>("auto");
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isDictating, setIsDictating] = useState<boolean>(false);
  const [streamedText, setStreamedText] = useState<string>("");
  const [pipelineMetrics, setPipelineMetrics] = useState<PipelineCompleteEvent | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (status !== "AUTHENTICATED") return;
    let cancelled = false;
    void call<{ projects: PrompterrrProjectEntry[] }>("prompterrr.getCatalog")
      .then((res) => {
        if (!cancelled && res.result?.projects) {
          setCatalog(res.result.projects);
        }
      })
      .catch((err) => console.error("[PromptPipelineView] getCatalog fallito:", err));
    return () => {
      cancelled = true;
    };
  }, [status, call]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const unsubStream = subscribe("event.prompterrr.tokenStream", (params: TokenStreamEvent) => {
      setStreamedText((prev) => prev + params.token_chunk);
    });

    const unsubComplete = subscribe("event.prompterrr.pipelineComplete", (params: PipelineCompleteEvent) => {
      setPipelineMetrics(params);
      setIsRunning(false);
    });

    const unsubTranscript = subscribe(
      "event.voice.transcript",
      (params: { is_final?: boolean; text?: string }) => {
        if (params?.is_final && params.text?.trim()) {
          setPromptInput((prev) => (prev.trim() ? `${prev.trim()} ${params.text!.trim()}` : params.text!.trim()));
        }
      },
    );

    return () => {
      unsubStream();
      unsubComplete();
      unsubTranscript();
    };
  }, [subscribe]);

  const startHoldToTalk = async () => {
    if (isDictating || status !== "AUTHENTICATED") return;
    setIsDictating(true);
    try {
      await call("voice.startListening");
    } catch (err) {
      console.warn("[PromptPipelineView] voice.startListening fallito:", err);
      setIsDictating(false);
    }
  };

  const stopHoldToTalk = async () => {
    if (!isDictating) return;
    setIsDictating(false);
    try {
      await call("voice.stopListening");
    } catch {
      // ignore stop error
    }
  };

  const handleRunPipeline = async () => {
    setIsRunning(true);
    setStreamedText("");
    setPipelineMetrics(null);
    setCopied(false);

    try {
      const { result } = await call<PipelineCompleteEvent>("prompterrr.submitPrompt", {
        prompt: promptInput,
        prompt_input: promptInput,
        context_files: ["src-tauri/src/main.rs", "backend/main.py"],
        mode: "architect_critic",
        temperature: 0.2,
        enable_cache: true,
        target_project: targetProject === "auto" ? undefined : targetProject,
        copy_to_clipboard: false,
      });
      if (result) {
        setPipelineMetrics(result);
        if (result.final_prompt && !streamedText) {
          setStreamedText(result.final_prompt);
        }
      }
    } catch (err) {
      console.error("Errore durante l'esecuzione della pipeline:", err);
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopyPrompt = async () => {
    const output = pipelineMetrics?.final_prompt || streamedText;
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.warn("[PromptPipelineView] Copia negli appunti fallita:", err);
    }
  };

  const content = (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 8 }}
      transition={resolveAppleSpring(Boolean(prefersReduced), SPRING_SHEET)}
      onClick={(e) => e.stopPropagation()}
      className={`ios27-sheet ${
        overlayMode === "app_clips" ? "apple-app-clip" : "apple-sheet-macos"
      } flex w-full flex-col gap-4 text-[var(--ink-primary)] select-none`}
    >
      {/* Header Concentrico */}
      <div className="flex items-center justify-between px-1 pt-0.5">
        <div className="flex items-center gap-2.5">
          <div className="ios27-control flex h-8 w-8 items-center justify-center text-sky-300">
            <Sparkles size={16} strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              Prompterrr Zero-Friction
            </h2>
            <p className="ios27-ink-secondary text-[11px]">
              Architetto-Critico AST • M4 Context Engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="ios27-pill px-2.5 py-1 text-[11px] font-medium text-sky-300">
            Option+P
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi Prompterrr"
              className="ios27-pill flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Input Prompt Card */}
      <div className="ios27-card flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="prompterrr-input" className="ios27-ink-secondary text-[11px] font-medium">
            Obiettivo o richiesta di sviluppo
          </label>
          <div className="flex items-center gap-1.5">
            <FolderGit2 size={12} className="text-sky-300" />
            <label htmlFor="prompterrr-project-select" className="sr-only">
              Progetto Target AST
            </label>
            <select
              id="prompterrr-project-select"
              value={targetProject}
              onChange={(e) => setTargetProject(e.target.value)}
              className="ios27-pill px-2.5 py-0.5 text-[11px] font-medium text-white/90 bg-white/[0.06] focus:outline-none focus:ring-1 focus:ring-sky-400/60 cursor-pointer"
            >
              <option value="auto" className="bg-neutral-900 text-white">
                Routing Auto-AST
              </option>
              {catalog.map((proj) => (
                <option key={proj.name} value={proj.name} className="bg-neutral-900 text-white">
                  {proj.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {/* Diagramma Riassuntivo Pipeline 4-Step */}
        <div className="grid grid-cols-4 gap-1.5 pb-1">
          {[
            { step: "1. Idea", active: true },
            { step: "2. Analisi AST", active: isRunning || Boolean(streamedText) },
            { step: "3. Controllo", active: Boolean(pipelineMetrics?.final_prompt) },
            { step: "4. Pronto", active: Boolean(pipelineMetrics?.final_prompt) && !isRunning },
          ].map((s) => (
            <div
              key={s.step}
              className={`px-2 py-1 rounded-xl border text-center text-[10px] font-semibold transition-all ${
                s.active
                  ? "bg-sky-500/20 border-sky-400/45 text-sky-200"
                  : "bg-white/[0.04] border-white/10 text-white/45"
              }`}
            >
              {s.step}
            </div>
          ))}
        </div>

        <textarea
          id="prompterrr-input"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          rows={3}
          className="ios27-control w-full resize-y px-3 py-2.5 text-[13px] leading-relaxed text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400/60"
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="ios27-ink-secondary text-[11px]">
            Bridge: {status === "AUTHENTICATED" ? "Connesso (:8765)" : status}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => void startHoldToTalk()}
              onPointerUp={() => void stopHoldToTalk()}
              onPointerLeave={() => void stopHoldToTalk()}
              disabled={status !== "AUTHENTICATED"}
              title="Tieni premuto per dettare il prompt (OpenLess pattern)"
              className={`ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                isDictating
                  ? "bg-rose-500/35 border-rose-400/60 text-rose-100 animate-pulse"
                  : status === "AUTHENTICATED"
                  ? "text-white/85 hover:text-white"
                  : "opacity-40 cursor-not-allowed"
              }`}
            >
              {isDictating ? <MicOff size={12} /> : <Mic size={12} />}
              <span>{isDictating ? "Rilascia per inserire" : "Tieni per dettare"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRunPipeline()}
              disabled={status !== "AUTHENTICATED" || isRunning || !promptInput.trim()}
              className={`ios27-pill px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                status === "AUTHENTICATED" && !isRunning
                  ? "ios27-pill--active"
                  : "opacity-45 cursor-not-allowed"
              }`}
            >
              {isRunning ? "Elaborazione AST..." : "Genera Prompt Esecutivo"}
            </button>
          </div>
        </div>
      </div>

      {/* Streaming Output Card */}
      <div className="ios27-card flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="ios27-ink-secondary text-[11px] font-medium">Prompt Strutturato</span>
          {(streamedText || pipelineMetrics?.final_prompt) && (
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="ios27-pill flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
            >
              {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              <span>{copied ? "Copiato" : "Copia"}</span>
            </button>
          )}
        </div>
        <div className="min-h-[130px] max-h-[240px] overflow-y-auto rounded-[12px] bg-black/45 p-3 font-mono text-[12px] leading-relaxed text-white/90 whitespace-pre-wrap border border-white/8">
          {streamedText || (
            <span className="text-white/45">
              I token generati dalla pipeline Architetto-Critico appariranno qui in streaming.
            </span>
          )}
        </div>
      </div>

      {/* Metrics Footer */}
      {pipelineMetrics && (
        <div className="ios27-card ios27-tabular flex flex-col gap-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-white/85">
              <Clock size={13} className="text-sky-300" />
              <span>Tempo: <strong>{pipelineMetrics.duration_ms} ms</strong></span>
            </span>
            <span className="flex items-center gap-1.5 text-white/85">
              <Zap size={13} className="text-amber-300" />
              <span>Cache Hit: <strong>{pipelineMetrics.cache_hit ? "Attiva" : "No"}</strong></span>
            </span>
            <span className="flex items-center gap-1.5 text-white/85">
              <Cpu size={13} className="text-emerald-300" />
              <span>Token risparmiati: <strong>{pipelineMetrics.tokens_saved}</strong></span>
            </span>
          </div>
          {pipelineMetrics.route && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
              <span className="text-sky-200 font-medium">
                Target: <strong>{pipelineMetrics.route.project_name}</strong> ({Math.round(pipelineMetrics.route.confidence * 100)}%)
                {typeof pipelineMetrics.scanned_files_count === "number"
                  ? ` • ${pipelineMetrics.scanned_files_count} file AST`
                  : ""}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {pipelineMetrics.route.detected_skills.slice(0, 4).map((skill) => (
                  <span key={skill} className="ios27-pill px-2 py-0.5 text-[10px] text-white/80">
                    @{skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );

  if (onClose) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-6 select-none"
      >
        {content}
      </div>
    );
  }

  return content;
};

export default PromptPipelineView;
