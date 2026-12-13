import React from 'react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';

interface PageSwitcherProps {
  totalPages: number;
}

export const PageSwitcher: React.FC<PageSwitcherProps> = ({ totalPages }) => {
  const dispatch = useLauncherDispatch();
  const { viewIndex, theme } = useLauncherState();
  const hasCategories = theme.showCategoriesPageOnLaunch;

  // Total items in switcher: 1 if categories enabled + total grid pages (minimum 1)
  const gridPagesCount = Math.max(1, totalPages);
  const totalItems = hasCategories ? 1 + gridPagesCount : gridPagesCount;

  return (
    <nav
      role="tablist"
      aria-label="Pagine del Launcher"
      style={{
        background: 'var(--lg-ultrathin)',
        border: '0.5px solid var(--lg-rim)',
        boxShadow: 'var(--lg-specular)',
        backdropFilter: 'blur(var(--lg-blur)) saturate(var(--lg-sat))',
        WebkitBackdropFilter: 'blur(var(--lg-blur)) saturate(var(--lg-sat))',
      }}
      className="flex select-none items-center justify-center gap-1.5 rounded-full px-3 py-1.5"
    >
      {Array.from({ length: totalItems }, (_, index) => {
        const isCategoriesTab = hasCategories && index === 0;
        const isSelected = viewIndex === index;
        const label = isCategoriesTab
          ? 'Pagina Categorie'
          : `Pagina ${hasCategories ? index : index + 1} di ${gridPagesCount}`;

        return (
          <button
            key={index}
            type="button"
            role="tab"
            title={label}
            aria-selected={isSelected}
            aria-label={label}
            onClick={() => dispatch({ type: 'SET_VIEW', viewIndex: index })}
            className="group relative flex h-5 min-w-[16px] cursor-pointer items-center justify-center rounded-full px-1 focus-visible:outline-2 focus-visible:outline-white"
          >
            <span
              style={{
                transitionTimingFunction: 'var(--ease-apple-spring)',
                transform: isSelected ? 'scaleX(1.35)' : 'scaleX(1)',
                backgroundColor: isSelected ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
              }}
              className="h-[6px] w-[6px] rounded-full transition-[transform,background-color,opacity] duration-200 group-hover:opacity-90"
            />
          </button>
        );
      })}
    </nav>
  );
};

export default PageSwitcher;
