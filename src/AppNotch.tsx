import { type FC } from 'react';
import DynamicNotchOverlay from '@/components/notch/DynamicNotchOverlay';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';

const AppNotch: FC = () => {
  const colorMode = useAppleStyleSwitchStore((s) => s.colorMode);
  const resolvedTheme =
    colorMode === 'system'
      ? typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : colorMode;
  const isSimNotch =
    typeof window !== 'undefined' &&
    !('__TAURI_INTERNALS__' in window) &&
    new URLSearchParams(window.location.search).get('simNotch') === '1';

  return (
    <div
      data-apple-theme={resolvedTheme}
      className={`relative flex h-screen w-screen items-start justify-center overflow-hidden select-none ${
        isSimNotch
          ? 'bg-gradient-to-br from-slate-200 via-sky-100 to-slate-300'
          : 'bg-transparent'
      }`}
    >
      {isSimNotch && (
        <>
          {/* Barra dei menu macOS simulata (37.5px) */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex h-[37.5px] items-center justify-between bg-white/45 px-5 text-[11px] font-semibold text-black/80 backdrop-blur-md">
            <div className="flex items-center gap-4">
              <span></span>
              <span>JLauncherOS</span>
              <span className="font-normal opacity-75">Preview Simulator</span>
            </div>
            <div className="flex items-center gap-3 font-normal opacity-75">
              <span>Wi-Fi</span>
              <span>19:37</span>
            </div>
          </div>

          {/* Sagoma fisica della tacca hardware MacBook (208x37.5px, z-[100]) */}
          <div
            aria-hidden="true"
            style={{ width: 208, height: 37.5 }}
            className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 z-[100] flex items-center justify-center rounded-b-[10px] border-x border-b border-red-400/50 bg-black/95 text-[9px] font-mono tracking-widest text-red-300/75"
          >
            HARDWARE NOTCH (CAM)
          </div>
        </>
      )}
      <DynamicNotchOverlay />
    </div>
  );
};

export default AppNotch;
