import React, { useState } from 'react';
import {
  Clock,
  Command,
  Copy,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import type { WallpaperPreset } from '@/types/launchme';

const SPACE_WALLPAPER_KEY = 'jlauncheros_space_wallpapers';
const PRESET_OPTIONS: { id: WallpaperPreset | 'default'; label: string }[] = [
  { id: 'default', label: 'Globale' },
  { id: 'tahoe_cobalt', label: 'Tahoe Cobalt' },
  { id: 'golden_gate', label: 'Golden Gate' },
  { id: 'obsidian_silk', label: 'Obsidian Silk' },
  { id: 'spotify_album', label: 'Spotify Album' },
];

function loadSpaceWallpapers(): Record<string, WallpaperPreset> {
  try {
    const raw = localStorage.getItem(SPACE_WALLPAPER_KEY);
    if (raw) return JSON.parse(raw) as Record<string, WallpaperPreset>;
  } catch {
    // ignore storage error
  }
  return {};
}

export const SpaceSwitcherModal: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { isSpaceModalOpen, spaces, activeSpaceId } = useLauncherState();

  const [newSpaceName, setNewSpaceName] = useState('');
  const [duplicateCurrent, setDuplicateCurrent] = useState(false);
  const [newHotkey, setNewHotkey] = useState('');
  const [newScheduleTime, setNewScheduleTime] = useState('');
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);

  // Form temporaneo per modifica inline
  const [editName, setEditName] = useState('');
  const [editHotkey, setEditHotkey] = useState('');
  const [editScheduleTime, setEditScheduleTime] = useState('');
  const [spaceWallpapers, setSpaceWallpapers] = useState<Record<string, WallpaperPreset>>(() =>
    loadSpaceWallpapers(),
  );

  if (!isSpaceModalOpen) return null;

  const handleClose = () => {
    dispatch({ type: 'SET_SPACE_MODAL_OPEN', open: false });
    setEditingSpaceId(null);
  };

  const handleSwitchSpace = (spaceId: string) => {
    dispatch({ type: 'SWITCH_SPACE', spaceId });
    window.dispatchEvent(
      new CustomEvent('jlauncheros:space-wallpaper', {
        detail: { spaceId, preset: spaceWallpapers[spaceId] },
      }),
    );
  };

  const handleChangeSpaceWallpaper = (spaceId: string, val: string) => {
    const next = { ...spaceWallpapers };
    if (val === 'default') {
      delete next[spaceId];
    } else {
      next[spaceId] = val as WallpaperPreset;
    }
    setSpaceWallpapers(next);
    try {
      localStorage.setItem(SPACE_WALLPAPER_KEY, JSON.stringify(next));
    } catch {
      // ignore storage error
    }
    window.dispatchEvent(
      new CustomEvent('jlauncheros:space-wallpaper', {
        detail: { spaceId, preset: next[spaceId] },
      }),
    );
  };

  const handleCreateSpace = () => {
    const trimmed = newSpaceName.trim();
    if (!trimmed) return;

    dispatch({
      type: 'CREATE_SPACE',
      name: trimmed,
      duplicateCurrent,
      hotkey: newHotkey.trim() || undefined,
      scheduleTime: newScheduleTime.trim() || undefined,
    });

    setNewSpaceName('');
    setDuplicateCurrent(false);
    setNewHotkey('');
    setNewScheduleTime('');
  };

  const handleDeleteSpace = (e: React.MouseEvent, spaceId: string) => {
    e.stopPropagation();
    dispatch({ type: 'DELETE_SPACE', spaceId });
  };

  const startEdit = (e: React.MouseEvent, sp: (typeof spaces)[0]) => {
    e.stopPropagation();
    setEditingSpaceId(sp.id);
    setEditName(sp.name);
    setEditHotkey(sp.hotkey ?? '');
    setEditScheduleTime(sp.scheduleTime ?? '');
  };

  const saveEdit = (spaceId: string) => {
    dispatch({
      type: 'UPDATE_SPACE',
      spaceId,
      name: editName.trim() || undefined,
      hotkey: editHotkey.trim() || undefined,
      scheduleTime: editScheduleTime.trim() || undefined,
    });
    setEditingSpaceId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spaces-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xl animate-in fade-in duration-200"
    >
      <div className="ios27-sheet w-full max-w-xl max-h-[85vh] flex flex-col gap-4 p-6 text-white select-none">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#0a84ff]/20 text-sky-300 border border-[#0a84ff]/40">
              <Layers size={20} strokeWidth={1.75} />
            </div>
            <div>
              <h2 id="spaces-modal-title" className="text-base font-semibold">
                Spazi di Lavoro (Spaces)
              </h2>
              <p className="text-xs text-white/50">
                Preset completi e separati per griglia, app, cartelle, sfondi e Notch
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="ios27-pill p-1.5 text-white/60 hover:text-white cursor-pointer"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* Lista degli Spazi */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 max-h-[46vh] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {spaces.map((sp, idx) => {
            const isActive = sp.id === activeSpaceId;
            const isEditing = sp.id === editingSpaceId;

            if (isEditing) {
              return (
                <div
                  key={sp.id}
                  className="ios27-card p-3.5 bg-[#0a84ff]/10 border border-[#0a84ff]/40 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Nome spazio"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs text-white focus:outline-none focus:border-[#0a84ff]"
                    />
                    <input
                      type="time"
                      value={editScheduleTime}
                      onChange={(e) => setEditScheduleTime(e.target.value)}
                      className="px-2 py-1 rounded-xl bg-white/5 border border-white/15 text-xs text-white focus:outline-none focus:border-[#0a84ff] [color-scheme:dark] tabular-nums"
                      title="Orario attivazione programmata"
                    />
                    <input
                      type="text"
                      value={editHotkey}
                      onChange={(e) => setEditHotkey(e.target.value)}
                      placeholder="Hotkey (es. ⌘2)"
                      className="w-24 px-2 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs text-white focus:outline-none focus:border-[#0a84ff]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSpaceId(null)}
                      className="ios27-pill px-3 py-1 text-xs text-white/75 hover:text-white cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEdit(sp.id)}
                      className="px-3 py-1 rounded-full bg-[#0a84ff] text-white text-xs font-semibold hover:bg-[#0a84ff]/90 transition-colors cursor-pointer"
                    >
                      Salva
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={sp.id}
                onClick={() => handleSwitchSpace(sp.id)}
                className={`ios27-card group flex items-center justify-between p-3.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40 shadow-lg shadow-[#0a84ff]/10'
                    : 'hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs tabular-nums ${
                      isActive ? 'bg-[#0a84ff] text-white shadow-md' : 'bg-white/10 text-white/70'
                    }`}
                  >
                    {idx + 1}
                  </div>

                  <div className="flex flex-col overflow-hidden">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{sp.name}</span>
                      {isActive && (
                        <span className="ios27-pill ios27-pill--active px-2 py-0.5 font-semibold text-[10px]">
                          Attivo
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-white/40 tabular-nums">
                      {sp.placements.length} elementi · {sp.folders.length} cartelle ·{' '}
                      {sp.workflows.length} workflow
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Preset Wallpaper Per-Space */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="ios27-pill flex items-center gap-1 px-2 py-0.5 text-[10.5px] text-white/75"
                    title="Wallpaper dedicato a questo Space"
                  >
                    <ImageIcon size={10} className="text-sky-300 shrink-0" />
                    <select
                      value={spaceWallpapers[sp.id] ?? 'default'}
                      onChange={(e) => handleChangeSpaceWallpaper(sp.id, e.target.value)}
                      className="bg-transparent text-white/85 focus:outline-none cursor-pointer text-[10.5px]"
                    >
                      {PRESET_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-zinc-900 text-white">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Orario Programmato */}
                  {sp.scheduleTime && (
                    <div
                      className="ios27-pill flex items-center gap-1 px-2 py-1 text-[11px] text-sky-300 tabular-nums"
                      title="Attivazione automatica programmata"
                    >
                      <Clock size={11} strokeWidth={1.75} />
                      <span>{sp.scheduleTime}</span>
                    </div>
                  )}

                  {/* Hotkey */}
                  {sp.hotkey && (
                    <div
                      className="ios27-pill flex items-center gap-1 px-2 py-1 text-[11px] text-white/65 font-mono tabular-nums"
                      title="Scorciatoia tastiera"
                    >
                      <Command size={11} strokeWidth={1.75} />
                      <span>{sp.hotkey.replace('CommandOrControl+', '')}</span>
                    </div>
                  )}

                  {/* Pulsante Modifica */}
                  <button
                    type="button"
                    onClick={(e) => startEdit(e, sp)}
                    className="ios27-pill px-2.5 py-1 text-[11px] font-medium text-white/70 hover:text-white cursor-pointer"
                    title="Modifica parametri spazio"
                  >
                    Modifica
                  </button>

                  {/* Pulsante Elimina (solo se ci sono più spazi) */}
                  {spaces.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSpace(e, sp.id)}
                      className="p-1.5 rounded-full text-red-400/70 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
                      title="Elimina spazio"
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Creazione Nuovo Spazio */}
        <div className="ios27-card p-4 space-y-3">
          <div className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
            <Plus size={14} strokeWidth={1.75} className="text-sky-400" />
            <span>Crea Nuovo Spazio</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={newSpaceName}
              onChange={(e) => setNewSpaceName(e.target.value)}
              placeholder="Nome (es. Lavoro, Studio)"
              className="col-span-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#0a84ff]"
            />
            <input
              type="time"
              value={newScheduleTime}
              onChange={(e) => setNewScheduleTime(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white focus:outline-none focus:border-[#0a84ff] [color-scheme:dark] tabular-nums"
              title="Orario attivazione programmata"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
              <input
                type="checkbox"
                checked={duplicateCurrent}
                onChange={(e) => setDuplicateCurrent(e.target.checked)}
                className="rounded border-white/20 bg-white/10 accent-[#0a84ff] focus:ring-0 cursor-pointer"
              />
              <Copy size={13} strokeWidth={1.75} className="text-white/40" />
              <span>Duplica layout e sfondo attuali</span>
            </label>

            <button
              type="button"
              onClick={handleCreateSpace}
              disabled={!newSpaceName.trim()}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-lg transition-all cursor-pointer ${
                newSpaceName.trim()
                  ? 'bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-white shadow-[#0a84ff]/20'
                  : 'bg-white/10 text-white/30 cursor-not-allowed'
              }`}
            >
              <Plus size={14} strokeWidth={1.75} />
              <span>Aggiungi Space</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpaceSwitcherModal;
