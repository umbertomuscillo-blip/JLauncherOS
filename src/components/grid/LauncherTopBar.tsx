import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Cpu,
  Edit3,
  FolderPlus,
  GitBranch,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Palette,
  Server,
  Settings,
  Snowflake,
  Sparkles,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { scanAppleNotesReelLinks, setLauncherVisibility } from '@/services/tauriBridge';
import UniversalSearchBar from '@/components/search/UniversalSearchBar';
import { LANG_LABELS, SUPPORTED_LANGS, getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import type { IconAppearance, WallpaperPreset } from '~types';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';

const WALLPAPER_PRESETS: WallpaperPreset[] = ['tahoe_cobalt', 'golden_gate', 'obsidian_silk', 'spotify_album'];
const ICON_APPEARANCES: IconAppearance[] = ['light', 'dark', 'chrome'];

/**
 * Barra superiore minimale stile LaunchMe (`launchmeapp.com`):
 * Pillola ricerca centrata + fila destra di bottoni circolari 34x34 solo-icona
 * e popover "Sort A-Z / Auto group in folders".
 */
export const LauncherTopBar: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { call } = useIPCBridge();
  const { editMode, theme, lastNotice, persistError, spaces, activeSpaceId } = useLauncherState();

  const lang: LaunchMeLang = theme.language ?? 'it';
  const msg = getMessages(lang);
  const activeSpace = spaces.find((s) => s.id === activeSpaceId);
  const { enabled: v2Enabled, toggleV2, setInspectorOpen } = useNightLabV2Store();

  const [sortOpen, setSortOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [unreviewedNoteCount, setUnreviewedNoteCount] = useState(0);
  const sortRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const checkNotes = async () => {
      try {
        const links = await scanAppleNotesReelLinks();
        if (!active) return;
        const raw = localStorage.getItem('jlauncheros_reviewed_reel_urls_v1');
        const reviewed = raw ? (JSON.parse(raw) as string[]) : [];
        const pending = links.filter((l) => !reviewed.includes(l.url)).length;
        setUnreviewedNoteCount(pending);
      } catch {
        // ignore if Notes permission not granted yet
      }
    };
    void checkNotes();
    const onReviewed = () => void checkNotes();
    window.addEventListener('jlauncheros:notes-reviewed', onReviewed);
    return () => {
      active = false;
      window.removeEventListener('jlauncheros:notes-reviewed', onReviewed);
    };
  }, []);

  useEffect(() => {
    if (!sortOpen && !settingsMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (sortRef.current && !sortRef.current.contains(target)) setSortOpen(false);
      if (settingsRef.current && !settingsRef.current.contains(target)) setSettingsMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSortOpen(false);
        setSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortOpen, settingsMenuOpen]);

  const handleCycleWallpaper = () => {
    const current = theme.wallpaperPreset ?? 'tahoe_cobalt';
    const next = WALLPAPER_PRESETS[(WALLPAPER_PRESETS.indexOf(current) + 1) % WALLPAPER_PRESETS.length];
    dispatch({
      type: 'UPDATE_THEME',
      patch: { wallpaperPreset: next, wallpaper: { ...theme.wallpaper, type: 'static', filePath: undefined } },
    });
  };

  const handleCycleIconAppearance = () => {
    const current = theme.iconAppearance ?? 'light';
    const next = ICON_APPEARANCES[(ICON_APPEARANCES.indexOf(current) + 1) % ICON_APPEARANCES.length];
    dispatch({
      type: 'UPDATE_THEME',
      patch: { iconAppearance: next, disableGlassOnIconsForGpu: false },
    });
  };

  const handleCycleLang = () => {
    const idx = SUPPORTED_LANGS.indexOf(lang);
    const next = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length] ?? 'it';
    dispatch({ type: 'UPDATE_THEME', patch: { language: next } });
  };

  const handleToggleEdit = () => {
    dispatch({ type: 'SET_EDIT_MODE', enabled: !editMode });
  };

  const handleClose = () => {
    void setLauncherVisibility(false);
  };

  const iconBtnClass =
    'lm-pill flex h-[34px] w-[34px] items-center justify-center rounded-full text-white/85 hover:text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer select-none';

  const menuItemClass =
    'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white cursor-pointer';

  return (
    <header className="relative z-30 flex w-full shrink-0 flex-col px-6 pb-2 pt-3 select-none">
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4">
        {/* Sinistra: Identità Space + Switcher Lingua rapido + Notifiche */}
        <div className="flex shrink-0 items-center gap-2 min-w-[200px]">
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_SPACE_MODAL_OPEN', open: true })}
            className="lm-pill flex h-[34px] items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer"
            title="Spazi di Lavoro (Spaces)"
          >
            <Layers size={13} className="opacity-70" />
            <span className="font-semibold text-white/90">{activeSpace?.name ?? 'Space'}</span>
            <ChevronDown size={11} className="opacity-45" />
          </button>

          <button
            type="button"
            onClick={handleCycleLang}
            className="lm-pill flex h-[34px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white/80 hover:text-white cursor-pointer"
            title="Cambia lingua widget e UI (IT / EN / ES / FR / DE)"
          >
            <Globe size={12} className="opacity-65" />
            <span>{LANG_LABELS[lang]}</span>
          </button>

          {/* Tasto Switch Istantaneo Versione 1.0 <-> Versione 2.0 (Night Lab ASUS) */}
          <div className="flex items-center rounded-full border border-white/18 bg-black/45 p-0.5 shadow-lg backdrop-blur-xl">
            <button
              type="button"
              onClick={toggleV2}
              className={`flex h-[28px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold transition-all cursor-pointer ${
                v2Enabled
                  ? 'bg-gradient-to-r from-emerald-400 to-sky-400 text-neutral-950 shadow-[0_0_18px_rgba(52,211,153,0.5)]'
                  : 'text-emerald-300 hover:bg-white/10'
              }`}
              title="Attiva o disattiva la Seconda Versione (Night Lab V2.0) creata stanotte dall'ASUS"
            >
              <Sparkles size={12} />
              <span>{v2Enabled ? '✨ Versione 2.0 ON' : '🧪 Prova Versione 2.0'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="flex h-[28px] items-center rounded-full px-2 text-[10.5px] font-bold text-white/75 hover:bg-white/12 hover:text-white cursor-pointer"
              title="Apri pannello configurazione e approvazione Versione 2.0"
            >
              Approva/Configura
            </button>
          </div>

          {lastNotice && (
            <div
              role="status"
              aria-live="polite"
              className="hidden xl:block animate-in fade-in rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/80 backdrop-blur-md"
            >
              {lastNotice}
            </div>
          )}

          {persistError && (
            <div role="alert" className="rounded-full bg-red-500/20 px-3 py-1 text-xs text-red-200">
              {persistError}
            </div>
          )}
        </div>

        {/* Centro: Search Bar Universale centrata stile LaunchMe */}
        <div className="w-full max-w-[320px] flex-1">
          <UniversalSearchBar />
        </div>

        {/* Destra: 7 Bottoni Circolari Solo-Icona (LaunchMe 1:1) */}
        <div className="flex shrink-0 items-center justify-end gap-2 min-w-[200px]">
          {/* 1. Wallpaper Preset Cycle */}
          <button
            type="button"
            onClick={handleCycleWallpaper}
            aria-label="Cambia Preset Sfondo"
            title={`Sfondo: ${theme.wallpaperPreset ?? 'tahoe_cobalt'} (clicca per cambiare)`}
            className={iconBtnClass}
          >
            <ImageIcon size={15} />
          </button>

          {/* 2. System Icon Appearance Toggle (Base / Scuro) */}
          <button
            type="button"
            onClick={handleCycleIconAppearance}
            aria-label="Cambia Aspetto Icone"
            title={`Aspetto Icone: ${
              theme.iconAppearance === 'chrome'
                ? 'Cromato AMOLED'
                : theme.iconAppearance === 'dark'
                ? 'Scuro'
                : 'Base'
            }`}
            className={`${iconBtnClass} ${
              theme.iconAppearance === 'chrome'
                ? 'ring-1 ring-slate-200/80 text-white bg-black/50 shadow-[0_0_12px_rgba(226,232,240,0.3)]'
                : theme.iconAppearance === 'dark'
                ? 'ring-1 ring-sky-300/60 text-sky-200'
                : ''
            }`}
          >
            <Snowflake size={15} />
          </button>

          {/* 4. Sort A-Z & Auto Group Popover (step_24_shot_1) */}
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => setSortOpen((prev) => !prev)}
              aria-label={msg.sortAZ}
              aria-expanded={sortOpen}
              title={msg.sortAZ}
              className={`${iconBtnClass} ${sortOpen || theme.sortAlphabetically ? 'bg-white/20 text-white' : ''}`}
            >
              <ArrowUpDown size={15} />
            </button>

            {sortOpen && (
              <div
                role="menu"
                className="lm-material--raised absolute right-0 top-full mt-2 w-[236px] rounded-[22px] border border-white/18 p-2 shadow-2xl z-50"
              >
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={Boolean(theme.sortAlphabetically)}
                  onClick={() => dispatch({ type: 'SORT_AZ', enabled: !theme.sortAlphabetically })}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-white/90 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span>{msg.sortAZ}</span>
                  {/* macOS Pill Toggle Switch */}
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      theme.sortAlphabetically ? 'bg-[#30d158]' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        theme.sortAlphabetically ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>

                <div className="my-1 h-px bg-white/10" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSortOpen(false);
                    dispatch({ type: 'AUTO_GROUP_FOLDERS' });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2">
                    <Sparkles size={13} className="text-sky-300" />
                    <span>{msg.autoGroupFolders}</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 5. Batch Folder Creator (step_24_shot_2) */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_BATCH_CREATOR_OPEN', open: true })}
            aria-label={msg.newFolder}
            title={msg.newFolder}
            className={iconBtnClass}
          >
            <FolderPlus size={15} />
          </button>

          {/* 5b. Mac Health Studio (Storage APFS & Thermal M4) */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_HELP_MEMORIA_MODAL_OPEN', open: true })}
            aria-label="Mac Health Studio"
            title="Mac Health Studio (Storage APFS, CPU & Thermal M4)"
            className={`${iconBtnClass} text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/20`}
          >
            <Cpu size={15} />
          </button>

          {/* 5b-bis. JARVIS Control Center (ASUS GTX 1650, Modem Xiaomi, Wi-Fi/LAN, Chat) */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_JARVIS_CONTROL_MODAL_OPEN', open: true })}
            aria-label="JARVIS Control Center"
            title="JARVIS Control Center (CPU/VRAM, Modem Xiaomi, Wi-Fi/LAN, Chat PC)"
            className={`${iconBtnClass} text-cyan-200 ring-1 ring-cyan-400/35 hover:bg-cyan-500/20`}
          >
            <Server size={15} />
          </button>

          {/* 5c. Direct 1-Click University Hub ITPS Button */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_UNIHUB_MODAL_OPEN', open: true })}
            aria-label="Università UniBa ITPS"
            title="Università · UniHub ITPS (Corsi, Esami, Calendario)"
            className={`${iconBtnClass} text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/25`}
          >
            <GraduationCap size={15} />
          </button>

          {/* 5c. Direct 1-Click Prompterrr AST Button (Option+P) */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_PROMPTERRR_MODAL_OPEN', open: true })}
            aria-label="Apri Prompterrr AST"
            title="Prompterrr AST Architect-Critic (Option+P)"
            className={`${iconBtnClass} text-sky-200 ring-1 ring-sky-400/35 hover:bg-sky-500/20`}
          >
            <Wand2 size={15} />
          </button>

          {/* 5d. Idea Vault & Scanner Nota Jlauncher (con badge contatore) */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: true })}
            aria-label="Idea Vault & Nota Jlauncher"
            title={
              unreviewedNoteCount > 0
                ? `Idea Vault · ${unreviewedNoteCount} link da revisionare nella nota Jlauncher`
                : 'Idea Vault (TikTok & Reel dalla nota Jlauncher)'
            }
            className={`relative ${iconBtnClass} text-amber-200 ring-1 ring-amber-400/35 hover:bg-amber-500/20`}
          >
            <Lightbulb size={15} />
            {unreviewedNoteCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF3B30] text-white text-[9.5px] font-bold flex items-center justify-center shadow tabular-nums">
                {unreviewedNoteCount}
              </span>
            )}
          </button>

          {/* 6. Settings & Tools Menu */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((prev) => !prev)}
              aria-label="Impostazioni e Strumenti"
              aria-expanded={settingsMenuOpen}
              aria-haspopup="menu"
              title="Impostazioni, Tema, Modifica & Strumenti"
              className={`${iconBtnClass} ${settingsMenuOpen || editMode ? 'bg-white/20 text-amber-200' : ''}`}
            >
              <Settings size={15} />
            </button>

            {settingsMenuOpen && (
              <div
                role="menu"
                className="lm-material--raised absolute right-0 top-full mt-2 min-w-[224px] rounded-[22px] border border-white/18 p-1.5 shadow-2xl z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    handleToggleEdit();
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    {editMode ? <Check size={14} className="text-amber-300" /> : <Edit3 size={14} className="opacity-70" />}
                    <span>{editMode ? 'Fine Modifica' : 'Modifica Griglia & Widget'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Palette size={14} className="opacity-70" />
                    <span>Tema, Wallpaper & Widget</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles size={14} className="opacity-70" />
                    <span>Idea Vault (Reel & TikTok)</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'SET_HELP_MEMORIA_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Cpu size={14} className="text-emerald-300" />
                    <span>Mac Health Studio (Storage & M4)</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'SET_UNIHUB_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <GraduationCap size={14} className="text-sky-300" />
                    <span>Università · UniHub ITPS</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'SET_PROMPTERRR_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Wand2 size={14} className="text-sky-300" />
                    <span>Prompterrr Architect (⌥P)</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    dispatch({ type: 'OPEN_WORKFLOW_BUILDER' });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Zap size={14} className="opacity-70" />
                    <span>Nuovo Workflow</span>
                  </span>
                </button>

                <div className="my-1 h-px bg-white/10" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    call('system.openLiveTreemap', { open_browser: true }).catch((err) =>
                      console.error('[LauncherTopBar] openLiveTreemap fallito:', err),
                    );
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <GitBranch size={14} className="opacity-70" />
                    <span>Treemap Live</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 7. Close Launcher */}
          {!theme.hideCloseXButton && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi Launcher"
              className={iconBtnClass}
              title="Chiudi Launcher"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default LauncherTopBar;
