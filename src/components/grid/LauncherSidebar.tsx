import type { FC } from 'react';
import {
  Bot,
  Disc3,
  GraduationCap,
  HardDrive,
  Home,
  LayoutGrid,
  Settings,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';

interface LauncherSidebarProps {
  onOpenVinylStudio: () => void;
}

export const LauncherSidebar: FC<LauncherSidebarProps> = ({ onOpenVinylStudio }) => {
  const dispatch = useLauncherDispatch();
  const {
    viewIndex,
    isUniHubModalOpen,
    isJarvisControlModalOpen,
    isHelpMemoriaModalOpen,
    isThemeModalOpen,
  } = useLauncherState();

  const isHomeActive =
    viewIndex === 0 &&
    !isUniHubModalOpen &&
    !isJarvisControlModalOpen &&
    !isHelpMemoriaModalOpen &&
    !isThemeModalOpen;

  const isCategoriesActive = viewIndex === 1;

  const itemClass = (active: boolean) =>
    `group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-200 cursor-pointer ${
      active
        ? 'bg-[var(--lg-thick)] text-[var(--ink-primary)] shadow-[var(--lg-specular)] ring-[0.5px] ring-[var(--lg-rim)]'
        : 'text-[var(--ink-secondary)] hover:bg-[var(--lg-ultrathin)] hover:text-[var(--ink-primary)] hover:scale-105'
    }`;

  return (
    <aside
      aria-label="Navigazione JLauncherOS"
      className="lg-surface lg-sidebar z-20 ml-4 flex shrink-0 flex-col items-center justify-between self-center px-2.5 py-3.5"
    >
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_VIEW', viewIndex: 0 })}
          className={itemClass(isHomeActive)}
          title="Home (Griglia Libera)"
          aria-label="Home (Griglia Libera)"
        >
          <Home size={19} />
        </button>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_VIEW', viewIndex: 1 })}
          className={itemClass(isCategoriesActive)}
          title="Tutte le App & Categorie"
          aria-label="Tutte le App & Categorie"
        >
          <LayoutGrid size={19} />
        </button>

        <button
          type="button"
          onClick={onOpenVinylStudio}
          className={itemClass(false)}
          title="Vinyl & Audio Studio"
          aria-label="Vinyl & Audio Studio"
        >
          <Disc3 size={19} />
        </button>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_UNIHUB_MODAL_OPEN', open: true })}
          className={itemClass(isUniHubModalOpen)}
          title="UniHub ITPS & Esami"
          aria-label="UniHub ITPS & Esami"
        >
          <GraduationCap size={19} />
        </button>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_JARVIS_CONTROL_MODAL_OPEN', open: true })}
          className={itemClass(isJarvisControlModalOpen)}
          title="JARVIS & Prompterrr"
          aria-label="JARVIS & Prompterrr"
        >
          <Bot size={19} />
        </button>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_HELP_MEMORIA_MODAL_OPEN', open: true })}
          className={itemClass(isHelpMemoriaModalOpen)}
          title="Disco APFS & Sistema"
          aria-label="Disco APFS & Sistema"
        >
          <HardDrive size={19} />
        </button>
      </div>

      <div className="mt-4 border-t border-[var(--lg-rim)] pt-3">
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true })}
          className={itemClass(isThemeModalOpen)}
          title="Impostazioni, Temi & Widget"
          aria-label="Impostazioni, Temi & Widget"
        >
          <Settings size={19} />
        </button>
      </div>
    </aside>
  );
};
