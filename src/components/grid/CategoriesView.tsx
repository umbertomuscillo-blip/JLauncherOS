import React, { useState } from 'react';
import { ArrowLeft, Clock, EyeOff, Folder, RotateCcw } from 'lucide-react';
import type { AppItem, CategoryCardId } from '~types';
import { useCategoryBuckets, useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import AppIcon from './AppIcon';
import { launchApp } from '@/services/tauriBridge';
import { getMessages } from '@/i18n/launchmeLocale';

const CATEGORY_ORDER: CategoryCardId[] = [
  'productivity',
  'utilities',
  'development',
  'media',
  'recent',
  'games',
  'hidden',
];

export const CategoriesView: React.FC = () => {
  const buckets = useCategoryBuckets();
  const { theme } = useLauncherState();
  const dispatch = useLauncherDispatch();
  const [selectedCategory, setSelectedCategory] = useState<CategoryCardId | null>(null);
  const msg = getMessages(theme.language ?? 'it');

  const categoryTitles: Record<CategoryCardId, { label: string; icon: React.ReactNode }> = {
    productivity: { label: msg.categoriesTitles.productivity, icon: <Folder size={16} /> },
    utilities: { label: msg.categoriesTitles.utilities, icon: <Folder size={16} /> },
    development: { label: msg.categoriesTitles.development, icon: <Folder size={16} /> },
    media: { label: msg.categoriesTitles.media, icon: <Folder size={16} /> },
    recent: { label: msg.categoriesTitles.recent, icon: <Clock size={16} /> },
    games: { label: msg.categoriesTitles.games, icon: <Folder size={16} /> },
    hidden: { label: msg.categoriesTitles.hidden, icon: <EyeOff size={16} /> },
  };

  const handleLaunch = (app: AppItem) => {
    dispatch({ type: 'RECORD_LAUNCH', appId: app.id });
    void launchApp(app.path);
  };

  const handleUnhide = (e: React.MouseEvent, appId: string) => {
    e.stopPropagation();
    dispatch({ type: 'UNHIDE_APP', appId });
  };

  if (selectedCategory) {
    const list = buckets[selectedCategory] || [];
    const info = categoryTitles[selectedCategory];

    return (
      <div className="flex flex-col flex-1 w-full max-w-5xl mx-auto px-6 py-4 animate-in fade-in duration-200">
        <div className="flex items-center gap-4 mb-6">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-medium backdrop-blur-xl transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>{msg.categories}</span>
          </button>
          <div className="flex items-center gap-2 text-lg font-semibold text-white">
            {info.icon}
            <span>{info.label}</span>
            <span className="text-white/40 text-sm">({list.length})</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-4 overflow-y-auto max-h-[65vh] p-2">
          {list.map((app) => (
            <div
              key={app.id}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (selectedCategory !== 'hidden') handleLaunch(app);
                }
              }}
              onClick={() => (selectedCategory === 'hidden' ? undefined : handleLaunch(app))}
              className={`flex flex-col items-center justify-center p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-transform hover:scale-105 select-none focus-visible:ring-2 focus-visible:ring-[#007aff] focus-visible:outline-none ${
                selectedCategory === 'hidden' ? '' : 'cursor-pointer'
              }`}
            >
              <AppIcon
                id={app.id}
                name={app.name}
                iconCachePath={app.iconCachePath}
                sizePx={60}
                iconAppearance={theme.iconAppearance}
                glassTintColorHex={theme.glassTintColorHex}
              />
              <span className="text-xs text-white/90 font-medium text-center truncate max-w-[90px] mt-2">
                {app.customName?.trim() || app.name}
              </span>

              {selectedCategory === 'hidden' && (
                <button
                  type="button"
                  onClick={(e) => handleUnhide(e, app.id)}
                  className="mt-2 flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white border border-white/20 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Ripristina
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // LaunchMe 3x2 Bento Glass Cards (esattamente 6 card principali, fino a 12 app avviabili ciascuna)
  const cardsToShow = CATEGORY_ORDER.filter((cat) => buckets[cat]?.length > 0).slice(0, 6);

  return (
    <div className="flex flex-col flex-1 w-full max-w-[1220px] mx-auto px-6 py-2 justify-center">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full">
        {cardsToShow.map((cat) => {
          const apps = buckets[cat] ?? [];
          const info = categoryTitles[cat];
          const previewApps = apps.slice(0, 12);

          return (
            <div
              key={cat}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedCategory(cat);
                }
              }}
              onClick={() => setSelectedCategory(cat)}
              className="lm-material flex flex-col justify-between p-5 rounded-[26px] border border-white/18 hover:border-white/35 shadow-2xl transition-all duration-200 hover:scale-[1.01] cursor-pointer group focus-visible:ring-2 focus-visible:ring-[#007aff] focus-visible:outline-none min-h-[268px]"
            >
              <div className="relative z-10 flex items-center justify-center mb-3">
                <span className="text-[15px] font-semibold tracking-tight text-white/95">
                  {info.label}
                </span>
              </div>

              {/* 4x3 Griglia interna di app direttamente lanciabili stile LaunchMe */}
              <div className="relative z-10 grid grid-cols-4 gap-x-3 gap-y-3 flex-1 content-start">
                {previewApps.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLaunch(a);
                    }}
                    className="flex flex-col items-center gap-1 rounded-xl p-1 hover:bg-white/10 transition-transform hover:scale-105 cursor-pointer"
                  >
                    <AppIcon
                      id={a.id}
                      name={a.name}
                      iconCachePath={a.iconCachePath}
                      sizePx={46}
                      iconAppearance={theme.iconAppearance}
                      glassTintColorHex={theme.glassTintColorHex}
                    />
                    <span className="text-[10.5px] text-white/85 font-medium max-w-[84px] text-center leading-tight line-clamp-2">
                      {a.customName?.trim() || a.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CategoriesView;
