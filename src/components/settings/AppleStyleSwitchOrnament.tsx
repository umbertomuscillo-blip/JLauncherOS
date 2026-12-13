import React from 'react';
import { Layers, Monitor, PanelTop, Sparkles, Sun, Moon, X } from 'lucide-react';
import {
  useAppleStyleSwitchStore,
  type ColorAppearanceMode,
} from '@/stores/useAppleStyleSwitchStore';

interface AppleStyleSwitchOrnamentProps {
  open: boolean;
  onClose: () => void;
}

export const AppleStyleSwitchOrnament: React.FC<AppleStyleSwitchOrnamentProps> = ({
  open,
  onClose,
}) => {
  const {
    notchMode,
    windowMode,
    dockWidgetMode,
    overlayMode,
    colorMode,
    toggleNotchMode,
    toggleWindowMode,
    toggleDockWidgetMode,
    toggleOverlayMode,
    setSwitch,
  } = useAppleStyleSwitchStore();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Switch Live Stile Apple"
      className="apple-glass-large fixed bottom-16 left-5 z-50 w-[330px] p-4 text-[var(--ink-primary)] select-none"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-[#0a84ff]" />
          <span className="text-[13px] font-semibold tracking-tight">
            Apple 27 · Switch Live A/B
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi Switch Live"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>

      <div className="flex flex-col gap-2.5 text-[12px]">
        <button
          type="button"
          onClick={toggleNotchMode}
          className="flex items-center justify-between rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] px-3 py-2 text-left transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 font-medium">
            <PanelTop size={14} className="text-[#0a84ff]" />
            <span>Dynamic Notch</span>
          </span>
          <span className="rounded-full bg-[#0a84ff]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#64b5ff]">
            {notchMode === 'live_activity' ? 'Live Activities' : 'Bento iOS 27'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleWindowMode}
          className="flex items-center justify-between rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] px-3 py-2 text-left transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 font-medium">
            <Layers size={14} className="text-[#30d158]" />
            <span>Finestre &amp; Dashboard</span>
          </span>
          <span className="rounded-full bg-[#30d158]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#5ee682]">
            {windowMode === 'visionos26' ? 'visionOS 26' : 'macOS 27'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleDockWidgetMode}
          className="flex items-center justify-between rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] px-3 py-2 text-left transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 font-medium">
            <Monitor size={14} className="text-[#ff9f0a]" />
            <span>Widget nel Dock</span>
          </span>
          <span className="rounded-full bg-[#ff9f0a]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#ffb84d]">
            {dockWidgetMode === 'integrated' ? 'Integrati' : 'Capsule visionOS'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleOverlayMode}
          className="flex items-center justify-between rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] px-3 py-2 text-left transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 font-medium">
            <Sparkles size={14} className="text-sky-300" />
            <span>Overlay Rapidi</span>
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
            {overlayMode === 'app_clips' ? 'App Clips' : 'macOS 27 Sheet'}
          </span>
        </button>

        <div className="flex items-center justify-between rounded-[14px] bg-white/[0.06] px-3 py-2">
          <span className="flex items-center gap-2 font-medium">
            {colorMode === 'light' ? <Sun size={14} /> : <Moon size={14} />}
            <span>Aspetto</span>
          </span>
          <div className="flex items-center gap-1 rounded-full bg-black/25 p-0.5">
            {(['dark', 'light', 'system'] as ColorAppearanceMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSwitch('colorMode', m)}
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize cursor-pointer ${
                  colorMode === m ? 'bg-[#0a84ff] text-white' : 'text-white/65 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
