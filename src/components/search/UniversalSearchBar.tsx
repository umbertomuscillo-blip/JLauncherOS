import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Clipboard,
  Eye,
  File,
  Folder,
  Search,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AppItem, FileSearchResult } from '~types';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import {
  copyToClipboard,
  launchApp,
  quicklookPreview,
  searchFiles,
  showInFinder,
  trashFile,
} from '@/services/tauriBridge';
import { evaluateMathExpression, type MathEvaluationResult } from '@/services/calculatorEngine';
import AppIcon from '@/components/grid/AppIcon';
import ClipboardDropdown from './ClipboardDropdown';
import EmojiSymbolsPicker from './EmojiSymbolsPicker';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { invokeJarvis } from '@/services/jarvisBridge';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';

export const UniversalSearchBar: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { apps, iconRevision, theme } = useLauncherState();
  const msg = getMessages((theme.language as LaunchMeLang) || 'it');
  const { call, isAuthenticated } = useIPCBridge();

  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isClipboardOpen, setIsClipboardOpen] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [fileResults, setFileResults] = useState<FileSearchResult[]>([]);
  const [uniResults, setUniResults] = useState<
    Array<{ name: string; path: string; ext: string; course: string; size_kb: number }>
  >([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isIngestingSocial, setIsIngestingSocial] = useState(false);
  const [ingestNotice, setIngestNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Modalità JARVIS (⇧J): l'Invio invia la richiesta al Notch invece di cercare
  const [isJarvisMode, setIsJarvisMode] = useState(false);

  useEffect(() => {
    const onJarvisShortcut = (e: KeyboardEvent) => {
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'KeyJ') {
        e.preventDefault();
        setIsJarvisMode((prev) => !prev);
        setQuery('');
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onJarvisShortcut);
    return () => window.removeEventListener('keydown', onJarvisShortcut);
  }, []);
  // Shortcut globale Cmd+K per mettere a fuoco la barra e listener Escape per dropdown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape' && (isClipboardOpen || isEmojiPickerOpen)) {
        e.preventDefault();
        e.stopPropagation();
        setIsClipboardOpen(false);
        setIsEmojiPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isClipboardOpen, isEmojiPickerOpen]);

  // 1. Calcolo matematico in tempo reale
  const mathResult: MathEvaluationResult | null = useMemo(() => {
    return evaluateMathExpression(query);
  }, [query]);

  // Rilevamento link social (TikTok / Reels / YouTube Shorts) per Social Idea Scout
  const socialUrlMatch = useMemo(() => {
    const q = query.trim();
    if (!q) return false;
    return /(?:tiktok\.com|instagram\.com|instagr\.am|youtube\.com\/shorts)/i.test(q);
  }, [query]);

  // Ingestione link social nell'Idea Vault nativo
  const handleIngestSocial = async () => {
    try {
      setIsIngestingSocial(true);
      await call('social.ingestRawNotes', { raw_text: query });
      setIngestNotice('✨ Idea salvata nell\'Idea Vault di JLauncherOS!');
      setQuery('');
      setTimeout(() => setIngestNotice(null), 3000);
    } catch (err) {
      console.error('[UniversalSearchBar] Errore ingestione:', err);
    } finally {
      setIsIngestingSocial(false);
    }
  };

  // 2. Filtraggio App in memoria (<1ms)
  const matchedApps: AppItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || mathResult) return [];
    return apps
      .filter((a) => a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
      .slice(0, 6);
  }, [apps, query, mathResult]);

  // 3. Ricerca File con mdfind + UniHub ITPS locale (debounced 80ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || mathResult) {
      setFileResults([]);
      setUniResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await searchFiles(trimmed, 8);
        setFileResults(res);
      } catch (err) {
        console.warn('[UniversalSearchBar] Ricerca file fallita:', err);
      }
      if (isAuthenticated) {
        try {
          const uniRes = await call<{
            items?: Array<{ name: string; path: string; ext: string; course: string; size_kb: number }>;
          }>('memory.searchUniversity', { query: trimmed, limit: 5 });
          setUniResults(Array.isArray(uniRes.result?.items) ? uniRes.result.items : []);
        } catch {
          setUniResults([]);
        }
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [query, mathResult, isAuthenticated, call]);

  // Totale elementi navigabili da tastiera
  const totalNavItems =
    (socialUrlMatch ? 1 : 0) + (mathResult ? 1 : 0) + matchedApps.length + fileResults.length;

  // Gestione tastiera (Frecce, Invio, Spazio per QuickLook, Esc)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isJarvisMode) {
      if (e.key === 'Enter') {
        e.preventDefault();
        const prompt = query.trim();
        if (prompt) {
          invokeJarvis(prompt, 'keyboard').catch((err) =>
            console.error('[UniversalSearchBar] invokeJarvis fallito:', err),
          );
          setQuery('');
          setIsJarvisMode(false);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsJarvisMode(false);
        setQuery('');
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (totalNavItems > 0 ? (prev + 1) % totalNavItems : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (totalNavItems > 0 ? (prev - 1 + totalNavItems) % totalNavItems : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleExecuteSelected();
    } else if (e.key === ' ' && !query.trim()) {
      // Ignora spazio vuoto iniziale
    } else if (e.key === ' ' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y')) {
      // Barra spaziatrice o Cmd+Y: apre QuickLook nativo macOS su file o applicazione selezionata
      const offset = (socialUrlMatch ? 1 : 0) + (mathResult ? 1 : 0);
      if (selectedIndex >= offset && selectedIndex < offset + matchedApps.length) {
        const targetApp = matchedApps[selectedIndex - offset];
        if (targetApp) {
          e.preventDefault();
          void quicklookPreview(targetApp.path);
        }
      } else {
        const fileIndex = selectedIndex - offset - matchedApps.length;
        const targetFile = fileResults[fileIndex];
        if (fileIndex >= 0 && targetFile) {
          e.preventDefault();
          void quicklookPreview(targetFile.path);
        }
      }
    } else if (e.key === 'Escape') {
      if (isClipboardOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsClipboardOpen(false);
      } else if (isEmojiPickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        setIsEmojiPickerOpen(false);
      } else if (query.trim().length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setQuery('');
      } else {
        inputRef.current?.blur();
      }
    }
  };

  const handleExecuteSelected = async () => {
    let currentIndex = 0;

    // 0. Social Reel Ingest
    if (socialUrlMatch) {
      if (selectedIndex === currentIndex) {
        await handleIngestSocial();
        return;
      }
      currentIndex++;
    }

    // 1. Math result
    if (mathResult) {
      if (selectedIndex === currentIndex) {
        await copyToClipboard(mathResult.formatted);
        dispatch({ type: 'DISMISS_PERSIST_ERROR' });
        setQuery(mathResult.formatted);
        return;
      }
      currentIndex++;
    }

    // 2. Apps
    for (const app of matchedApps) {
      if (selectedIndex === currentIndex) {
        dispatch({ type: 'RECORD_LAUNCH', appId: app.id });
        void launchApp(app.path);
        return;
      }
      currentIndex++;
    }

    // 3. Files
    for (const file of fileResults) {
      if (selectedIndex === currentIndex) {
        void launchApp(file.path);
        return;
      }
      currentIndex++;
    }
  };

  const hasDropdownContent =
    isFocused &&
    (Boolean(socialUrlMatch) ||
      mathResult !== null ||
      matchedApps.length > 0 ||
      uniResults.length > 0 ||
      fileResults.length > 0);

  return (
    <div data-search-bar="true" className="relative flex items-center justify-center w-full max-w-xl mx-auto z-30">
      {/* Search Input Bar Liquid Glass con contrasto WCAG AA rinforzato */}
      <div
        className={`apple-glass-medium relative flex items-center w-full h-10 px-3.5 rounded-full transition-all select-none ${
          isFocused
            ? 'ring-2 ring-[#0a84ff]/65 shadow-2xl scale-[1.01]'
            : ''
        }`}
      >
        <Search size={15} className="text-[var(--ink-secondary)] mr-2.5 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            // Piccolo delay per consentire i clic sui risultati
            setTimeout(() => setIsFocused(false), 200);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setSelectedIndex(0);
            if (val.startsWith(':') && val.length > 1) {
              setIsEmojiPickerOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            isJarvisMode
              ? `${(() => { try { const p = JSON.parse(localStorage.getItem('jlauncher_pet_profile') || '{}'); return p.name || 'Ross'; } catch { return 'Ross'; } })()} › chiedi qualcosa e premi Invio (Esc per annullare)...`
              : `${msg.searchPlaceholder} (${(() => { try { const p = JSON.parse(localStorage.getItem('jlauncher_pet_profile') || '{}'); return p.name || 'Ross'; } catch { return 'Ross'; } })()})...`
          }
          className="t-callout w-full bg-transparent text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)] focus:outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="p-1 rounded-full text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] mr-1 cursor-pointer"
          >
            <X size={13} />
          </button>
        )}

        {/* Pulsanti Rapidi Clipboard & Emoji */}
        <div className="flex items-center gap-1 pl-2 border-l border-[var(--lg-rim)] shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsEmojiPickerOpen(false);
              setIsClipboardOpen(!isClipboardOpen);
            }}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              isClipboardOpen
                ? 'bg-[var(--lg-thick)] text-[#0a84ff]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--lg-ultrathin)]'
            }`}
            title="Cronologia Appunti"
          >
            <Clipboard size={14} />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsClipboardOpen(false);
              setIsEmojiPickerOpen(!isEmojiPickerOpen);
            }}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              isEmojiPickerOpen
                ? 'bg-[var(--lg-thick)] text-amber-500'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--lg-ultrathin)]'
            }`}
            title="Emoji & Simboli"
          >
            <Smile size={14} />
          </button>
        </div>
      </div>

      {/* Toast Feedback Ingestione Social */}
      {ingestNotice && (
        <div className="apple-glass-medium absolute top-12 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#0a84ff]/25 border border-[#0a84ff]/50 text-white text-xs font-semibold shadow-lg animate-in fade-in slide-in-from-top-2 duration-150 z-40">
          {ingestNotice}
        </div>
      )}

      {/* Dropdown Risultati Polimorfici (Calcolo / App / File) */}
      {hasDropdownContent && (
        <div className="apple-glass-large absolute top-12 left-0 right-0 max-h-[460px] overflow-y-auto flex flex-col gap-3 p-3 rounded-[24px] text-[var(--ink-primary)] select-none animate-in fade-in zoom-in-95 duration-150">
          {/* Sezione 0: Social Idea Scout (TikTok / Reel Ingest) */}
          {socialUrlMatch && (
            <div
              onClick={handleExecuteSelected}
              className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
                selectedIndex === 0
                  ? 'bg-[#0a84ff]/20 border-[#0a84ff]/50 shadow-md ring-1 ring-[#0a84ff]/35'
                  : 'bg-white/5 border-white/10 hover:bg-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-[#0a84ff]/20 border border-[#0a84ff]/40 text-[#0a84ff]">
                  <Sparkles size={18} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-pink-300 font-mono font-semibold">Social Idea Scout</span>
                  <span className="text-xs font-semibold text-white">
                    {isIngestingSocial ? 'Salvataggio in corso...' : 'Salva Reel / TikTok nell\'Idea Vault'}
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-white/50 font-mono">Premi Invio</span>
            </div>
          )}

          {/* Sezione 1: Risultato Calcolo Matematico */}
          {mathResult && (
            <div
              onClick={handleExecuteSelected}
              className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
                selectedIndex === 0 ? 'bg-blue-600/30 border-blue-400/50 shadow-md' : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-400/20 text-amber-300">
                  <Calculator size={18} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] text-white/50 font-mono">{mathResult.expression} =</span>
                  <span className="text-base font-bold text-white font-mono">{mathResult.formatted}</span>
                </div>
              </div>
              <span className="text-[10px] text-white/40 font-mono">Premi Invio per copiare</span>
            </div>
          )}

          {/* Sezione 2: Applicazioni Trovate */}
          {matchedApps.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-mono text-white/40 uppercase px-2">Applicazioni</span>
              {matchedApps.map((app, idx) => {
                const itemIndex = (mathResult ? 1 : 0) + idx;
                const isSelected = selectedIndex === itemIndex;

                return (
                  <div
                    key={app.id}
                    onClick={() => {
                      dispatch({ type: 'RECORD_LAUNCH', appId: app.id });
                      void launchApp(app.path);
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-2xl cursor-pointer transition-colors ${
                      isSelected ? 'bg-white/20 text-white' : 'hover:bg-white/10 text-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <AppIcon
                        id={app.id}
                        name={app.name}
                        iconCachePath={app.iconCachePath}
                        sizePx={32}
                        iconRevision={iconRevision}
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold text-white">{app.name}</span>
                        <span className="text-[10px] text-white/40 capitalize">{app.category}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void quicklookPreview(app.path);
                        }}
                        className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                        title="Anteprima QuickLook (Spazio)"
                      >
                        <Eye size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void showInFinder(app.path);
                        }}
                        className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                        title="Mostra nel Finder"
                      >
                        <Folder size={13} />
                      </button>

                      <span className="text-[10px] text-white/50 font-mono ml-1">Apri</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Sezione 2B: Dispense e Appunti UniHub ITPS */}
          {uniResults.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-white/10 pt-2">
              <span className="text-[10px] font-mono text-sky-300/80 uppercase px-2">
                UniHub ITPS (~/University_ITPS)
              </span>
              {uniResults.map((doc) => (
                <div
                  key={doc.path}
                  onClick={() => void launchApp(doc.path)}
                  className="flex items-center justify-between p-2 rounded-2xl cursor-pointer hover:bg-sky-500/15 text-white/90 transition-colors"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden flex-1 mr-2">
                    <div className="p-1.5 rounded-xl bg-sky-500/20 text-sky-300 shrink-0">
                      <BookOpen size={14} />
                    </div>
                    <div className="flex flex-col overflow-hidden flex-1">
                      <span className="text-xs font-semibold text-white truncate">{doc.name}</span>
                      <span className="text-[10px] text-white/45 font-mono truncate">
                        {doc.course} · {doc.size_kb} KB
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void quicklookPreview(doc.path);
                      }}
                      className="p-1.5 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      title="Anteprima QuickLook"
                    >
                      <Eye size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void showInFinder(doc.path);
                      }}
                      className="p-1.5 rounded-lg text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      title="Mostra nel Finder"
                    >
                      <Folder size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Sezione 3: File e Cartelle Spotlight */}
          {fileResults.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-white/10 pt-2">
              <span className="text-[10px] font-mono text-white/40 uppercase px-2">File e Documenti</span>
              {fileResults.map((file, idx) => {
                const itemIndex = (mathResult ? 1 : 0) + matchedApps.length + idx;
                const isSelected = selectedIndex === itemIndex;

                return (
                  <div
                    key={file.path}
                    onClick={() => void launchApp(file.path)}
                    className={`group flex items-center justify-between p-2.5 rounded-2xl cursor-pointer transition-colors ${
                      isSelected ? 'bg-white/20 text-white' : 'hover:bg-white/10 text-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden flex-1 mr-2">
                      <div className="p-2 rounded-xl bg-white/5 text-white/60 shrink-0">
                        {file.is_directory ? <Folder size={15} /> : <File size={15} />}
                      </div>
                      <div className="flex flex-col overflow-hidden flex-1">
                        <span className="text-xs font-semibold text-white truncate">{file.name}</span>
                        <span className="text-[10px] text-white/40 font-mono truncate">{file.path}</span>
                      </div>
                    </div>

                    {/* Quick Actions su File */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void quicklookPreview(file.path);
                        }}
                        className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                        title="Anteprima QuickLook (Spazio)"
                      >
                        <Eye size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void showInFinder(file.path);
                        }}
                        className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                        title="Mostra nel Finder"
                      >
                        <Folder size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await trashFile(file.path);
                          setFileResults((prev) => prev.filter((f) => f.path !== file.path));
                        }}
                        className="p-1.5 rounded-lg text-white/40 hover:text-red-300 hover:bg-red-500/20 transition-colors"
                        title="Sposta nel Cestino"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Dropdown Clipboard History */}
      {isClipboardOpen && <ClipboardDropdown onClose={() => setIsClipboardOpen(false)} />}

      {/* Emoji & Symbols Picker */}
      {isEmojiPickerOpen && <EmojiSymbolsPicker onClose={() => setIsEmojiPickerOpen(false)} />}
    </div>
  );
};

export default UniversalSearchBar;
