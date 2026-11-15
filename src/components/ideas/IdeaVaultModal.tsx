import { useState, useEffect, useMemo, FC } from 'react';
import {
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  X,
  Search,
  Plus,
  Film,
  Bot,
  ChevronDown,
  ChevronUp,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { launchApp } from '@/services/tauriBridge';

export interface IdeaCardItem {
  id: string;
  source_url?: string;
  platform: 'tiktok' | 'instagram' | 'youtube_shorts' | 'local_file' | 'unknown';
  title: string;
  author?: string;
  description?: string;
  transcript?: string;
  extracted_ideas: string[];
  target_subsystem: 'JLauncherOS_Frontend' | 'JLauncherOS_Tauri' | 'JARVIS_Backend' | 'Notch_UI' | 'Prompterrr';
  complexity: 'S' | 'M' | 'L';
  keyframe_paths?: string[];
  created_at: string;
}

export const IdeaVaultModal: FC = () => {
  const dispatch = useLauncherDispatch();
  const { isIdeaVaultModalOpen } = useLauncherState();
  const { call } = useIPCBridge();

  const [ideas, setIdeas] = useState<IdeaCardItem[]>([]);
  const [filterTarget, setFilterTarget] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Stati per espansione keyframes, transcript e conversione task
  const [openTranscriptId, setOpenTranscriptId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [taskCreatedBadges, setTaskCreatedBadges] = useState<{ [ideaId: string]: string }>({});

  // Box di inserimento rapido note
  const [newNotesInput, setNewNotesInput] = useState<string>('');
  const [isIngesting, setIsIngesting] = useState<boolean>(false);
  const [ingestSuccess, setIngestSuccess] = useState<boolean>(false);

  // Caricamento idee dal backend via JSON-RPC
  const loadIdeas = async () => {
    try {
      const resp = await call<IdeaCardItem[]>('social.listIdeas');
      if (resp && Array.isArray(resp.result)) {
        setIdeas(resp.result);
      }
    } catch (err) {
      console.warn('[IdeaVaultModal] Impossibile caricare idee dal backend:', err);
    }
  };

  useEffect(() => {
    if (isIdeaVaultModalOpen) {
      void loadIdeas();
    }
  }, [isIdeaVaultModalOpen]);

  // Gestione tasto Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false });
      }
    };
    if (isIdeaVaultModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isIdeaVaultModalOpen, dispatch]);

  const handleIngestNotes = async () => {
    const text = newNotesInput.trim();
    if (!text) return;
    setIsIngesting(true);
    try {
      await call('social.ingestRawNotes', { raw_text: text });
      setNewNotesInput('');
      setIngestSuccess(true);
      await loadIdeas();
      setTimeout(() => setIngestSuccess(false), 3000);
    } catch (err) {
      console.error('[IdeaVaultModal] Errore durante l\'ingestione note:', err);
    } finally {
      setIsIngesting(false);
    }
  };

  const handleCopyIdea = (idea: IdeaCardItem) => {
    const summary = `${idea.title}\n${idea.description || ''}\nTarget: ${idea.target_subsystem}\nFonte: ${idea.source_url || 'N.A.'}`;
    void navigator.clipboard.writeText(summary);
    setCopiedId(idea.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenSource = (url?: string) => {
    if (!url) return;
    if (url.startsWith('http')) {
      window.open(url, '_blank');
    } else {
      void launchApp(url);
    }
  };

  const handleConvertToTask = async (idea: IdeaCardItem) => {
    setConvertingId(idea.id);
    try {
      const targetSubagent =
        idea.target_subsystem === 'JLauncherOS_Frontend' || idea.target_subsystem === 'Notch_UI'
          ? 'CodeDevAgent'
          : 'SysAdminAgent';

      const resp = await call<{ task_id: string; assigned_to: string }>('social.createTaskFromIdea', {
        idea_id: idea.id,
        target_subagent: targetSubagent,
      });

      if (resp && resp.result && resp.result.task_id) {
        setTaskCreatedBadges((prev) => ({
          ...prev,
          [idea.id]: `${resp.result.task_id} (${targetSubagent})`,
        }));
      }
    } catch (err) {
      console.error('[IdeaVaultModal] Errore creazione task da idea:', err);
    } finally {
      setConvertingId(null);
    }
  };

  const handleExtractKeyframes = async (idea: IdeaCardItem) => {
    try {
      await call('social.extractKeyframes', {
        idea_id: idea.id,
        count: 4,
      });
      await loadIdeas();
    } catch (err) {
      console.error('[IdeaVaultModal] Errore estrazione keyframes:', err);
    }
  };

  const filteredIdeas = useMemo(() => {
    return ideas.filter((item) => {
      const matchesFilter = filterTarget === 'all' || item.target_subsystem === filterTarget;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        item.platform.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [ideas, filterTarget, searchQuery]);

  if (!isIdeaVaultModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Idea Vault di JLauncherOS"
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl animate-in fade-in duration-200"
      onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false })}
    >
      <div
        className="flex flex-col w-full max-w-4xl max-h-[85vh] bg-neutral-900/95 border border-white/15 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-2xl text-white select-none animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modale */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-pink-500/20 via-purple-500/20 to-indigo-500/20 border border-pink-500/30 text-pink-300">
              <Sparkles size={22} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                Idea Vault & Social Scout
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/30">
                  {ideas.length} idee
                </span>
              </h2>
              <p className="text-xs text-white/50">
                Catalogo nativo di ispirazioni, Reel e TikTok per l'evoluzione di JLauncherOS e JARVIS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false })}
            className="p-2 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors"
            title="Chiudi (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Box Ingest Rapido Note */}
        <div className="p-5 border-b border-white/10 bg-white/[0.01] flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/70 flex items-center gap-1.5">
              <Film size={14} className="text-pink-400" />
              Incolla nuove note (Link Reel / TikTok + tua descrizione)
            </span>
            {ingestSuccess && (
              <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                <Check size={12} /> Ingerito con successo nel Vault!
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <textarea
              value={newNotesInput}
              onChange={(e) => setNewNotesInput(e.target.value)}
              placeholder="Es: https://www.instagram.com/reel/XYZ - Visualizzatore audio radiale per Vinyl Studio..."
              rows={2}
              className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-white/30 focus:outline-none focus:border-pink-500/50 resize-none font-mono"
            />
            <button
              type="button"
              onClick={handleIngestNotes}
              disabled={isIngesting || !newNotesInput.trim()}
              className="px-4 py-2 rounded-xl bg-pink-600/80 hover:bg-pink-600 active:scale-95 text-xs font-semibold text-white transition-all disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5 self-end"
            >
              <Plus size={14} />
              {isIngesting ? 'Analisi...' : 'Ingerisci'}
            </button>
          </div>
        </div>

        {/* Barra Ricerca e Filtri Target */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-white/[0.01] gap-4">
          <div className="flex items-center gap-2 flex-1 max-w-sm px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
            <Search size={14} className="text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca per titolo, descrizione o piattaforma..."
              className="w-full bg-transparent text-white placeholder-white/30 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setFilterTarget('all')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterTarget === 'all' ? 'bg-white/20 text-white' : 'text-white/50 hover:bg-white/10'
              }`}
            >
              Tutti ({ideas.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('Notch_UI')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterTarget === 'Notch_UI' ? 'bg-pink-500/30 text-pink-300' : 'text-white/50 hover:bg-white/10'
              }`}
            >
              Notch UI
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('JLauncherOS_Frontend')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterTarget === 'JLauncherOS_Frontend' ? 'bg-blue-500/30 text-blue-300' : 'text-white/50 hover:bg-white/10'
              }`}
            >
              Launcher Grid
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('JARVIS_Backend')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                filterTarget === 'JARVIS_Backend' ? 'bg-amber-500/30 text-amber-300' : 'text-white/50 hover:bg-white/10'
              }`}
            >
              JARVIS Core
            </button>
          </div>
        </div>

        {/* Lista Idee */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-3">
          {filteredIdeas.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center text-white/40">
              <Sparkles size={36} className="mb-2 opacity-30" />
              <p className="text-sm font-semibold">Nessuna idea trovata</p>
              <p className="text-xs text-white/30">Incolla i tuoi reel o cerca con altri termini</p>
            </div>
          ) : (
            filteredIdeas.map((idea) => {
              const isCopied = copiedId === idea.id;
              return (
                <div
                  key={idea.id}
                  className="group flex flex-col gap-2 p-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-white/20 transition-all shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[9px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${
                            idea.platform === 'tiktok'
                              ? 'bg-neutral-800 text-teal-300 border border-teal-500/30'
                              : idea.platform === 'instagram'
                              ? 'bg-neutral-800 text-pink-400 border border-pink-500/30'
                              : 'bg-neutral-800 text-indigo-300 border border-indigo-500/30'
                          }`}
                        >
                          {idea.platform}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/70">
                          {idea.target_subsystem.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-mono text-white/40">
                          Complessità: {idea.complexity}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white group-hover:text-pink-300 transition-colors">
                        {idea.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyIdea(idea)}
                        className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                        title="Copia scheda idea"
                      >
                        {isCopied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      </button>

                      {idea.source_url && (
                        <button
                          type="button"
                          onClick={() => handleOpenSource(idea.source_url)}
                          className="p-1.5 rounded-lg text-white/40 hover:text-pink-400 hover:bg-white/10 transition-colors"
                          title="Apri reel originale"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {idea.description && idea.description !== idea.title && (
                    <p className="text-xs text-white/60 leading-relaxed pl-1 border-l-2 border-white/10">
                      {idea.description}
                    </p>
                  )}

                  {/* Specifiche estratte */}
                  {idea.extracted_ideas && idea.extracted_ideas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {idea.extracted_ideas.map((pt, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] bg-white/[0.04] text-white/70 border border-white/10 px-2 py-0.5 rounded-md"
                        >
                          • {pt}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Striscia Keyframes Video */}
                  {idea.keyframe_paths && idea.keyframe_paths.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto py-1">
                      {idea.keyframe_paths.map((_kf, kfIdx) => (
                        <div
                          key={kfIdx}
                          className="h-12 w-20 shrink-0 rounded-lg overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center text-[9px] text-white/30"
                        >
                          <Film size={12} className="mr-1 opacity-50" />
                          #{kfIdx + 1}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Transcript Trascrizione M4 Dropdown */}
                  {idea.transcript && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setOpenTranscriptId(openTranscriptId === idea.id ? null : idea.id)}
                        className="flex items-center gap-1.5 text-[11px] text-white/40 hover:text-white/70 transition-colors"
                      >
                        <FileText size={12} />
                        <span>Trascrizione M4 Whisper</span>
                        {openTranscriptId === idea.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>
                      {openTranscriptId === idea.id && (
                        <p className="mt-1.5 p-2.5 rounded-xl bg-black/30 border border-white/5 text-[11px] text-white/60 font-mono leading-relaxed select-text">
                          {idea.transcript}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Barra Azioni 1-Click: Trasforma in Task per Subagente */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/5 mt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={convertingId === idea.id}
                        onClick={() => handleConvertToTask(idea)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-pink-500/20 to-purple-500/20 hover:from-pink-500/30 hover:to-purple-500/30 border border-pink-500/30 text-pink-300 text-xs font-semibold transition-all shadow-sm disabled:opacity-50"
                      >
                        <Bot size={13} />
                        <span>
                          {convertingId === idea.id ? 'Assegnazione in corso...' : '1-Click Trasforma in Task'}
                        </span>
                      </button>

                      {(!idea.keyframe_paths || idea.keyframe_paths.length === 0) && (
                        <button
                          type="button"
                          onClick={() => handleExtractKeyframes(idea)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/50 text-xs transition-colors"
                        >
                          <Film size={12} />
                          <span>Estrai Keyframes</span>
                        </button>
                      )}
                    </div>

                    {taskCreatedBadges[idea.id] && (
                      <div className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-lg animate-in fade-in duration-150">
                        <CheckCircle2 size={12} />
                        <span>Task: {taskCreatedBadges[idea.id]}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default IdeaVaultModal;
