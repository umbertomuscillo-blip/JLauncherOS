import { useState, useEffect, useMemo, useCallback, FC } from 'react';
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
  AlertTriangle,
  RefreshCw,
  StickyNote,
  Server,
  MessageSquare,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import {
  copyToClipboard,
  launchApp,
  scanAppleNotesReelLinks,
  type AppleNoteReelLink,
} from '@/services/tauriBridge';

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
  visual_deltas?: string[];
  comments?: string[];
  created_at: string;
}

export const IdeaVaultModal: FC = () => {
  const dispatch = useLauncherDispatch();
  const { isIdeaVaultModalOpen } = useLauncherState();
  const { call, isAuthenticated } = useIPCBridge();

  const [ideas, setIdeas] = useState<IdeaCardItem[]>([]);
  const [filterTarget, setFilterTarget] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Stati per espansione keyframes, transcript e conversione task
  const [openTranscriptId, setOpenTranscriptId] = useState<string | null>(null);
  const [openDeltasId, setOpenDeltasId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [taskCreatedBadges, setTaskCreatedBadges] = useState<{ [ideaId: string]: string }>({});

  // Box di inserimento rapido note
  const [newNotesInput, setNewNotesInput] = useState<string>('');
  const [noteLinks, setNoteLinks] = useState<AppleNoteReelLink[]>([]);
  const [scanningNotes, setScanningNotes] = useState<boolean>(false);
  const [noteNotice, setNoteNotice] = useState<string | null>(null);
  const [notesPermissionDenied, setNotesPermissionDenied] = useState<boolean>(false);
  const [reviewedUrls, setReviewedUrls] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_reviewed_reel_urls_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const handleScanNotes = useCallback(async () => {
    setScanningNotes(true);
    setNoteNotice(null);
    setNotesPermissionDenied(false);
    try {
      const found = await scanAppleNotesReelLinks();
      setNoteLinks(found);
      if (found.length === 0) {
        setNoteNotice('Nessun link Reel/TikTok trovato nella nota Jlauncher');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('TCC_NOTES_DENIED')) {
        setNotesPermissionDenied(true);
        setNoteNotice('Permesso Automazione su Apple Note negato da macOS.');
      } else {
        setNoteNotice(`Errore lettura Apple Note: ${msg}`);
      }
    } finally {
      setScanningNotes(false);
    }
  }, []);

  useEffect(() => {
    if (isIdeaVaultModalOpen) {
      void handleScanNotes();
    }
  }, [isIdeaVaultModalOpen, handleScanNotes]);

  const unreviewedLinks = noteLinks.filter((l) => !reviewedUrls.includes(l.url));

  const markAsReviewed = (urls: string[]) => {
    const next = Array.from(new Set([...reviewedUrls, ...urls]));
    setReviewedUrls(next);
    try {
      localStorage.setItem('jlauncheros_reviewed_reel_urls_v1', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('jlauncheros:notes-reviewed'));
    } catch {
      // ignore storage error
    }
  };

  const handleSendToAntigravity = async (links: AppleNoteReelLink[]) => {
    if (links.length === 0) return;
    const prompt = `Analizza questi link salvati nella nota Apple "Jlauncher" ed estrai le feature implementabili:\n${links.map((l) => `- ${l.url}`).join('\n')}`;
    await copyToClipboard(prompt);
    markAsReviewed(links.map((l) => l.url));
    setNoteNotice(`${links.length} link copiati! Apro Antigravity...`);
    await launchApp('/Applications/Antigravity.app');
  };

  const handleSyncToAsus = async (links: AppleNoteReelLink[]) => {
    if (links.length === 0 || !isAuthenticated) return;
    setIsIngesting(true);
    setNoteNotice(null);
    try {
      const items = links.map((l) => ({ url: l.url, note_title: l.noteTitle }));
      const res = await call<{ status: string; queued?: number; errors?: string[] }>('social.syncNotesToAsus', {
        items,
      });
      const queuedCount = res?.result?.queued ?? links.length;
      markAsReviewed(links.map((l) => l.url));
      setNoteNotice(`Inviati ${queuedCount} Reel alla coda R&D GPU dell'ASUS (14 frame [N|N+1] + Whisper)!`);
    } catch (err) {
      console.error('[IdeaVaultModal] Errore invio ad ASUS R&D:', err);
      setNoteNotice('Impossibile contattare il Server ASUS R&D.');
    } finally {
      setIsIngesting(false);
    }
  };

  const handlePullFromAsus = async () => {
    if (!isAuthenticated) return;
    setIsIngesting(true);
    setNoteNotice(null);
    try {
      const res = await call<{ status: string; imported?: number }>('social.pullIdeasFromAsus', {});
      await loadIdeas();
      const imp = res?.result?.imported ?? 0;
      setNoteNotice(imp > 0 ? `Importate ${imp} schede R&D dal Server ASUS!` : 'Vault sincronizzato con ASUS.');
    } catch (err) {
      console.error('[IdeaVaultModal] Errore pull da ASUS:', err);
      setNoteNotice('Sync con ASUS fallito.');
    } finally {
      setIsIngesting(false);
    }
  };

  const handleAnalyzeLocal = async (item: AppleNoteReelLink) => {
    if (!isAuthenticated) {
      setNoteNotice('Daemon locale offline: avvia il backend o usa Antigravity.');
      return;
    }
    setIsIngesting(true);
    setNoteNotice(null);
    try {
      await call('social.ingest', {
        raw_text: `${item.url}\nDa Apple Nota "${item.noteTitle}"`,
        url: item.url,
      });
      markAsReviewed([item.url]);
      setNoteNotice('Analisi locale SocialScout completata!');
      await loadIdeas();
    } catch (err) {
      console.error('[IdeaVaultModal] Errore SocialScout locale:', err);
      setNoteNotice('Analisi locale fallita.');
    } finally {
      setIsIngesting(false);
    }
  };
  const [isIngesting, setIsIngesting] = useState<boolean>(false);
  const [ingestSuccess, setIngestSuccess] = useState<boolean>(false);

  // Caricamento idee dal backend via JSON-RPC
  const loadIdeas = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const resp = await call<IdeaCardItem[]>('social.listIdeas');
      if (resp && Array.isArray(resp.result)) {
        setIdeas(resp.result);
      }
    } catch (err) {
      console.warn('[IdeaVaultModal] Impossibile caricare idee dal backend:', err);
    }
  }, [call, isAuthenticated]);

  useEffect(() => {
    if (isIdeaVaultModalOpen && isAuthenticated) {
      void loadIdeas();
    }
  }, [isIdeaVaultModalOpen, isAuthenticated, loadIdeas]);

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
    if (!text || !isAuthenticated) return;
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
    if (!isAuthenticated) return;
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
    if (!isAuthenticated) return;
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
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/65 backdrop-blur-md select-none"
      onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false })}
    >
      <div
        className="ios27-sheet flex flex-col w-full max-w-4xl max-h-[85vh] gap-3 overflow-hidden text-white select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modale */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3 px-1">
          <div className="flex items-center gap-3">
            <div className="ios27-control flex h-10 w-10 items-center justify-center text-sky-400">
              <Sparkles size={19} strokeWidth={1.75} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-[16px] font-semibold tracking-tight text-white flex items-center gap-2">
                <span>Idea Vault &amp; Social Scout</span>
                <span className="ios27-pill ios27-tabular px-2.5 py-0.5 text-[11px] font-medium text-sky-300 border-sky-400/35 bg-sky-500/15">
                  {ideas.length} idee
                </span>
              </h2>
              <p className="ios27-ink-secondary text-xs mt-0.5">
                Catalogo nativo di ispirazioni, Reel e TikTok per l&apos;evoluzione di JLauncherOS e JARVIS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false })}
            className="ios27-pill flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
            aria-label="Chiudi Idea Vault"
            title="Chiudi (Esc)"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Scanner Nota Apple "Jlauncher" (Link TikTok/Reel da revisionare) */}
        <div className="ios27-card flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
              <StickyNote size={14} className="text-amber-300" />
              <span>
                Nota Apple &quot;Jlauncher&quot; · {unreviewedLinks.length} link da revisionare
              </span>
            </span>
            <div className="flex items-center gap-2">
              {noteNotice && (
                <span className={`text-[10.5px] ${notesPermissionDenied ? 'text-red-300' : 'text-emerald-300'}`}>
                  {noteNotice}
                </span>
              )}
              {notesPermissionDenied && (
                <button
                  type="button"
                  onClick={() =>
                    void launchApp('x-apple.systempreferences:com.apple.preference.security?Privacy_Automation')
                  }
                  className="px-2.5 py-1 rounded-full bg-red-500/20 border border-red-400/40 text-red-200 hover:bg-red-500/30 text-[10.5px] font-medium cursor-pointer"
                >
                  Apri Permessi Automazione
                </button>
              )}
              <button
                type="button"
                disabled={scanningNotes}
                onClick={() => void handleScanNotes()}
                className="ios27-pill px-2.5 py-1 text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={11} className={scanningNotes ? 'animate-spin' : ''} />
                <span>Scansiona</span>
              </button>
              <button
                type="button"
                disabled={isIngesting || !isAuthenticated}
                onClick={() => void handlePullFromAsus()}
                className="ios27-pill px-2.5 py-1 text-[11px] font-medium text-sky-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                title="Scarica le schede R&D elaborate dalla GPU dell'ASUS"
              >
                <Server size={11} />
                <span>Sync da ASUS</span>
              </button>
              {unreviewedLinks.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={isIngesting || !isAuthenticated}
                    onClick={() => void handleSyncToAsus(unreviewedLinks)}
                    className="px-3 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Server size={11} />
                    <span>Invia tutti su ASUS R&amp;D (0 Token)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendToAntigravity(unreviewedLinks)}
                    className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles size={11} />
                    <span>Antigravity</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {unreviewedLinks.length > 0 && (
            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-1">
              {unreviewedLinks.map((item) => (
                <div
                  key={item.url}
                  className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/10 text-[11px]"
                >
                  <span className="truncate text-white/85 font-mono">{item.url}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isIngesting || !isAuthenticated}
                      onClick={() => void handleSyncToAsus([item])}
                      title="Invia al worker GPU dell'ASUS (14 frame [N|N+1] + commenti + Whisper)"
                      className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/40 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
                    >
                      ASUS R&amp;D
                    </button>
                    <button
                      type="button"
                      disabled={isIngesting || !isAuthenticated}
                      onClick={() => void handleAnalyzeLocal(item)}
                      title={isAuthenticated ? 'Analizza in locale con SocialScout M4' : 'Daemon locale offline'}
                      className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200 hover:bg-teal-500/35 text-[10px] font-semibold cursor-pointer disabled:opacity-40"
                    >
                      SocialScout
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendToAntigravity([item])}
                      className="px-2 py-0.5 rounded-full bg-sky-500/25 text-sky-200 hover:bg-sky-500/40 text-[10px] font-semibold cursor-pointer"
                    >
                      Antigravity
                    </button>
                    <button
                      type="button"
                      onClick={() => markAsReviewed([item.url])}
                      className="px-2 py-0.5 rounded-full bg-white/10 text-white/60 hover:text-white text-[10px] cursor-pointer"
                    >
                      Segna fatto
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Box Ingest Rapido Note */}
        <div className="ios27-card flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
              <Film size={14} strokeWidth={1.75} className="text-sky-400" />
              <span>Incolla nuove note (Link Reel / TikTok + tua descrizione)</span>
            </span>
            {ingestSuccess && (
              <span className="ios27-tabular text-[11px] font-medium text-emerald-300 flex items-center gap-1">
                <Check size={12} strokeWidth={1.75} /> Ingerito con successo nel Vault!
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <textarea
              value={newNotesInput}
              onChange={(e) => setNewNotesInput(e.target.value)}
              placeholder="Es: https://www.instagram.com/reel/XYZ - Visualizzatore audio radiale per Vinyl Studio..."
              rows={2}
              className="ios27-control flex-1 px-3 py-2 text-xs text-white placeholder-white/35 focus:outline-none focus:border-sky-400/55 resize-none font-mono"
            />
            <button
              type="button"
              onClick={handleIngestNotes}
              disabled={!isAuthenticated || isIngesting || !newNotesInput.trim()}
              className={`ios27-pill px-4 py-2 text-xs font-semibold flex items-center gap-1.5 self-end ${
                isAuthenticated && !isIngesting && newNotesInput.trim()
                  ? 'ios27-pill--active cursor-pointer'
                  : 'opacity-45 cursor-not-allowed'
              }`}
            >
              <Plus size={14} strokeWidth={1.75} />
              <span>{isIngesting ? 'Analisi...' : 'Ingerisci'}</span>
            </button>
          </div>
        </div>

        {/* Barra Ricerca e Filtri Target */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="ios27-control flex items-center gap-2 flex-1 min-w-[220px] max-w-sm px-3 py-1.5 text-xs">
            <Search size={14} strokeWidth={1.75} className="text-white/45 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca per titolo, descrizione o piattaforma..."
              className="w-full bg-transparent text-white placeholder-white/35 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setFilterTarget('all')}
              className={`ios27-pill ios27-tabular px-3 py-1.5 cursor-pointer ${
                filterTarget === 'all' ? 'ios27-pill--active' : ''
              }`}
            >
              Tutti ({ideas.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('Notch_UI')}
              className={`ios27-pill px-3 py-1.5 cursor-pointer ${
                filterTarget === 'Notch_UI' ? 'ios27-pill--active' : ''
              }`}
            >
              Notch UI
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('JLauncherOS_Frontend')}
              className={`ios27-pill px-3 py-1.5 cursor-pointer ${
                filterTarget === 'JLauncherOS_Frontend' ? 'ios27-pill--active' : ''
              }`}
            >
              Launcher Grid
            </button>
            <button
              type="button"
              onClick={() => setFilterTarget('JARVIS_Backend')}
              className={`ios27-pill px-3 py-1.5 cursor-pointer ${
                filterTarget === 'JARVIS_Backend' ? 'ios27-pill--active' : ''
              }`}
            >
              JARVIS Core
            </button>
          </div>
        </div>

        {/* Lista Idee */}
        <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-3">
          {!isAuthenticated ? (
            <div className="ios27-card ios27-tabular flex items-center gap-3 border border-amber-400/30 bg-amber-500/10 text-xs text-amber-200 p-4">
              <AlertTriangle size={16} strokeWidth={1.75} className="text-amber-300 shrink-0" />
              <span>
                Daemon locale offline (:8765) — Avvia o riconnetti il bridge locale per visualizzare e ingerire idee.
              </span>
            </div>
          ) : filteredIdeas.length === 0 ? (
            <div className="ios27-card flex flex-col items-center justify-center p-12 text-center text-white/50">
              <Sparkles size={34} strokeWidth={1.75} className="mb-2 opacity-35 text-sky-400" />
              <p className="text-sm font-semibold text-white/80">Nessuna idea trovata</p>
              <p className="ios27-ink-secondary text-xs mt-1">
                Incolla i tuoi reel o cerca con altri termini
              </p>
            </div>
          ) : (
            filteredIdeas.map((idea) => {
              const isCopied = copiedId === idea.id;
              return (
                <div
                  key={idea.id}
                  className="ios27-card group flex flex-col gap-2.5 transition-colors hover:bg-white/[0.065]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`ios27-pill text-[9px] font-mono px-2 py-0.5 font-bold uppercase ${
                            idea.platform === 'tiktok'
                              ? 'text-teal-300 border-teal-400/35 bg-teal-500/10'
                              : idea.platform === 'instagram'
                              ? 'text-sky-300 border-sky-400/35 bg-sky-500/15'
                              : 'text-sky-200 border-sky-400/25 bg-sky-500/10'
                          }`}
                        >
                          {idea.platform}
                        </span>
                        <span className="ios27-pill text-[10px] font-mono px-2 py-0.5 text-white/75">
                          {idea.target_subsystem.replace('_', ' ')}
                        </span>
                        <span className="ios27-ink-secondary ios27-tabular text-[10px] font-mono">
                          Complessità: {idea.complexity}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
                        {idea.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyIdea(idea)}
                        className="ios27-pill flex h-7 w-7 items-center justify-center text-white/55 hover:text-white cursor-pointer"
                        title="Copia scheda idea"
                        aria-label="Copia scheda idea"
                      >
                        {isCopied ? (
                          <Check size={14} strokeWidth={1.75} className="text-emerald-300" />
                        ) : (
                          <Copy size={14} strokeWidth={1.75} />
                        )}
                      </button>

                      {idea.source_url && (
                        <button
                          type="button"
                          onClick={() => handleOpenSource(idea.source_url)}
                          className="ios27-pill flex h-7 w-7 items-center justify-center text-white/55 hover:text-sky-300 cursor-pointer"
                          title="Apri reel originale"
                          aria-label="Apri reel originale"
                        >
                          <ExternalLink size={14} strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>

                  {idea.description && idea.description !== idea.title && (
                    <p className="text-xs text-white/70 leading-relaxed pl-2.5 border-l-2 border-sky-400/30">
                      {idea.description}
                    </p>
                  )}

                  {/* Specifiche estratte */}
                  {idea.extracted_ideas && idea.extracted_ideas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {idea.extracted_ideas.map((pt, idx) => (
                        <span
                          key={idx}
                          className="ios27-control text-[10px] text-white/75 px-2.5 py-0.5"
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
                          className="ios27-control ios27-tabular h-12 w-20 shrink-0 overflow-hidden flex items-center justify-center text-[10px] text-white/45"
                        >
                          <Film size={12} strokeWidth={1.75} className="mr-1 opacity-55" />
                          #{kfIdx + 1}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Sequenza Animazioni Frame [N | N+1] da Moondream ASUS */}
                  {idea.visual_deltas && idea.visual_deltas.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setOpenDeltasId(openDeltasId === idea.id ? null : idea.id)}
                        className="flex items-center gap-1.5 text-[11px] text-emerald-300/80 hover:text-emerald-200 transition-colors cursor-pointer"
                      >
                        <Film size={12} strokeWidth={1.75} />
                        <span>Sequenza Animazioni UI Frame [N | N+1] ({idea.visual_deltas.length} step)</span>
                        {openDeltasId === idea.id ? (
                          <ChevronUp size={12} strokeWidth={1.75} />
                        ) : (
                          <ChevronDown size={12} strokeWidth={1.75} />
                        )}
                      </button>
                      {openDeltasId === idea.id && (
                        <div className="ios27-control mt-1.5 p-2.5 flex flex-col gap-1 text-[11px] text-white/75 font-mono leading-relaxed select-text">
                          {idea.visual_deltas.map((vd, vIdx) => (
                            <div key={vIdx} className="border-b border-white/5 pb-1 last:border-b-0 last:pb-0">
                              {vd}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Top Commenti estratti da yt-dlp */}
                  {idea.comments && idea.comments.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[10.5px] text-sky-200/75 pt-0.5">
                      <MessageSquare size={11} className="shrink-0 text-sky-300" />
                      <span className="truncate">
                        Top commenti ({idea.comments.length}): {idea.comments.slice(0, 3).join(' · ')}
                      </span>
                    </div>
                  )}

                  {/* Transcript Trascrizione M4 / ASUS Whisper Dropdown */}
                  {idea.transcript && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setOpenTranscriptId(openTranscriptId === idea.id ? null : idea.id)}
                        className="flex items-center gap-1.5 text-[11px] text-white/55 hover:text-white/85 transition-colors cursor-pointer"
                      >
                        <FileText size={12} strokeWidth={1.75} />
                        <span>Trascrizione M4 Whisper</span>
                        {openTranscriptId === idea.id ? (
                          <ChevronUp size={12} strokeWidth={1.75} />
                        ) : (
                          <ChevronDown size={12} strokeWidth={1.75} />
                        )}
                      </button>
                      {openTranscriptId === idea.id && (
                        <p className="ios27-control mt-1.5 p-2.5 text-[11px] text-white/70 font-mono leading-relaxed select-text">
                          {idea.transcript}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Barra Azioni 1-Click: Trasforma in Task per Subagente */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 mt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!isAuthenticated || convertingId === idea.id}
                        onClick={() => handleConvertToTask(idea)}
                        className="ios27-pill ios27-pill--active flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Bot size={13} strokeWidth={1.75} />
                        <span>
                          {convertingId === idea.id ? 'Assegnazione in corso...' : '1-Click Trasforma in Task'}
                        </span>
                      </button>

                      {(!idea.keyframe_paths || idea.keyframe_paths.length === 0) && (
                        <button
                          type="button"
                          disabled={!isAuthenticated}
                          onClick={() => handleExtractKeyframes(idea)}
                          className="ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Film size={12} strokeWidth={1.75} />
                          <span>Estrai Keyframes</span>
                        </button>
                      )}
                    </div>

                    {taskCreatedBadges[idea.id] && (
                      <div className="ios27-pill ios27-tabular flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 bg-emerald-500/15 border-emerald-400/30 px-2.5 py-0.5">
                        <CheckCircle2 size={12} strokeWidth={1.75} />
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
