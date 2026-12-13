import React, { memo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Edit3, EyeOff, FolderOpen, FolderPlus, Palette, Trash2 } from 'lucide-react';
import type {
  AppItem,
  CalendarWidgetStyle,
  ClockWidgetStyle,
  FolderItem,
  GridCellPlacement,
  HardwareWidgetStyle,
  MusicWidgetStyle,
  WeatherWidgetStyle,
  WidgetConfig,
  WorkflowItem,
} from '~types';
import AppIcon from './AppIcon';
import FolderIcon from '@/components/folders/FolderIcon';
import WorkflowIcon from '@/components/spaces/WorkflowIcon';
import MusicWidget from '@/components/widgets/MusicWidget';
import WeatherWidget from '@/components/widgets/WeatherWidget';
import HardwareWidget from '@/components/widgets/SystemWidgets/HardwareWidget';
import DaemonTelemetryWidget from '@/components/widgets/SystemWidgets/DaemonTelemetryWidget';
import ClockWidget from '@/components/widgets/SystemWidgets/ClockWidget';
import CalendarWidget from '@/components/widgets/SystemWidgets/CalendarWidget';
import PixelPetWidget from '@/components/widgets/PixelPetWidget';
import { GRID_DEFAULTS } from '~types';
import { useLauncherDispatch } from '@/context/LauncherStateContext';
import { launchApp, showInFinder } from '@/services/tauriBridge';
import { stepTarget } from '@/lib/gridLayout';

interface GridCellProps {
  placement?: GridCellPlacement;
  app?: AppItem;
  folder?: FolderItem;
  workflow?: WorkflowItem;
  widget?: WidgetConfig;
  appsMap?: Map<string, AppItem>;
  pageIndex: number;
  row: number;
  col: number;
  isHovered?: boolean;
  isMergeTarget?: boolean;
  isDraggingThis?: boolean;
  onPointerDownDrag?: (
    e: PointerEvent<HTMLElement>,
    placementId: string,
    itemId: string,
    title: string,
    page: number,
  ) => void;
  editMode?: boolean;
  iconSizePx?: number;
  hideAppTitles?: boolean;
  iconRevision?: number;
  iconAppearance?: 'light' | 'dark' | 'tinted' | 'clear_colored' | 'chrome';
  disableGlassOnIconsForGpu?: boolean;
  glassTintColorHex?: string;
}

export const GridCell: React.FC<GridCellProps> = memo(
  ({
    placement,
    app,
    folder,
    workflow,
    widget,
    appsMap,
    pageIndex,
    row,
    col,
    isHovered = false,
    isMergeTarget = false,
    isDraggingThis = false,
    onPointerDownDrag,
    editMode = false,
    iconSizePx = 80,
    hideAppTitles = false,
    iconRevision = 0,
    iconAppearance = 'light',
    disableGlassOnIconsForGpu = true,
    glassTintColorHex = '#000000',
  }) => {
    const dispatch = useLauncherDispatch();
    const longPressTimerRef = useRef<number | null>(null);
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const isFolder = placement?.itemType === 'folder' && folder !== undefined;
    const isWorkflow = placement?.itemType === 'workflow' && workflow !== undefined;
    const isApp = placement?.itemType === 'app' && app !== undefined;
    const isWidget = placement?.itemType === 'widget' && widget !== undefined;
    const itemTitle = isFolder
      ? folder.name
      : isWorkflow
      ? workflow.name
      : isApp
      ? app.customName?.trim() || app.name
      : isWidget
      ? widget.type === 'music'
        ? 'Musica'
        : widget.type === 'weather'
        ? 'Meteo'
        : widget.type === 'hardware'
        ? 'Hardware'
        : widget.type === 'clock'
        ? 'Orologio'
        : widget.type === 'calendar'
        ? 'Calendario'
        : widget.type === 'pixelpet' || widget.type === 'animations'
        ? 'PixelPet'
        : 'Widget'
      : '';
    const itemId = isFolder
      ? folder.id
      : isWorkflow
      ? workflow.id
      : isApp
      ? app.id
      : isWidget
      ? widget.id
      : '';

    const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
      if (!placement || (!app && !folder && !workflow && !widget)) return;

      if (editMode) {
        onPointerDownDrag?.(e, placement.id, itemId, itemTitle, pageIndex);
      } else {
        // Start long press timer to trigger edit mode
        longPressTimerRef.current = window.setTimeout(() => {
          dispatch({ type: 'SET_EDIT_MODE', enabled: true });
        }, 500);
      }
    };

    const handlePointerUpOrCancel = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };

    const handleClick = () => {
      if (editMode) return;
      if (isFolder) {
        dispatch({ type: 'OPEN_FOLDER', folderId: folder.id });
      } else if (isWorkflow) {
        dispatch({ type: 'OPEN_WORKFLOW', workflowId: workflow.id });
      } else if (isApp) {
        dispatch({ type: 'RECORD_LAUNCH', appId: app.id });
        void launchApp(app.path);
      }
    };

    const handleHide = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isApp) {
        dispatch({ type: 'HIDE_APP', appId: app.id });
      } else if (isFolder) {
        dispatch({ type: 'DELETE_FOLDER', folderId: folder.id });
      } else if (isWorkflow) {
        dispatch({ type: 'DELETE_WORKFLOW', workflowId: workflow.id });
      } else if (isWidget) {
        dispatch({ type: 'DELETE_WIDGET', widgetId: widget.id });
      }
    };

    const cycleWidgetStyle = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!isWidget) return;
      if (widget.type === 'music') {
        const currentStyle = (widget.settings?.style as MusicWidgetStyle) || 'minimal';
        const currentSkin = widget.settings?.vinylSkin === 'white' ? 'white' : 'classic';
        let nextPatch: { style: MusicWidgetStyle; vinylSkin?: 'classic' | 'white' } = {
          style: 'vinyl',
          vinylSkin: 'classic',
        };
        if (currentStyle === 'vinyl' && currentSkin === 'classic') {
          nextPatch = { style: 'vinyl', vinylSkin: 'white' };
        } else if (currentStyle === 'vinyl' && currentSkin === 'white') {
          nextPatch = { style: 'full_cover' };
        } else if (currentStyle === 'full_cover') {
          nextPatch = { style: 'cd_slot' };
        } else if (currentStyle === 'cd_slot') {
          nextPatch = { style: 'minimal' };
        }
        dispatch({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          patch: { settings: { ...widget.settings, ...nextPatch } },
        });
      } else if (widget.type === 'weather') {
        const currentStyle = (widget.settings?.style as WeatherWidgetStyle) || 'compact';
        const styles: WeatherWidgetStyle[] = [
          'bold',
          'pastel',
          'forecast',
          'horizon',
          'compact',
          'minimal',
          'panel',
          'almanac',
          'story',
        ];
        const nextStyle = styles[(styles.indexOf(currentStyle) + 1) % styles.length];
        dispatch({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          patch: { settings: { ...widget.settings, style: nextStyle } },
        });
      } else if (widget.type === 'hardware') {
        const currentStyle = (widget.settings?.style as HardwareWidgetStyle) || 'gauges';
        const styles: HardwareWidgetStyle[] = ['gauges', 'graphs', 'minimal'];
        const nextStyle = styles[(styles.indexOf(currentStyle) + 1) % styles.length];
        dispatch({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          patch: { settings: { ...widget.settings, style: nextStyle } },
        });
      } else if (widget.type === 'clock') {
        const currentStyle = (widget.settings?.style as ClockWidgetStyle) || 'analog';
        const styles: ClockWidgetStyle[] = ['analog', 'braun', 'mondaine', 'digital_flip', 'world_clock'];
        const nextStyle = styles[(styles.indexOf(currentStyle) + 1) % styles.length];
        dispatch({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          patch: { settings: { ...widget.settings, style: nextStyle } },
        });
      } else if (widget.type === 'calendar') {
        const currentStyle = (widget.settings?.style as CalendarWidgetStyle) || 'month';
        const styles: CalendarWidgetStyle[] = ['month', 'agenda', 'secretary'];
        const nextStyle = styles[(styles.indexOf(currentStyle) + 1) % styles.length];
        dispatch({
          type: 'UPDATE_WIDGET',
          widgetId: widget.id,
          patch: { settings: { ...widget.settings, style: nextStyle } },
        });
      }
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      if (!placement || (!app && !folder && !workflow && !widget)) return;

      if (!editMode) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
          return;
        }

        // Navigazione 2D accessibile tramite tastiera (frecce su griglia)
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          let nextRow = row;
          let nextCol = col;
          if (e.key === 'ArrowUp') nextRow = Math.max(0, row - 1);
          else if (e.key === 'ArrowDown') nextRow = Math.min(GRID_DEFAULTS.rows - 1, row + 1);
          else if (e.key === 'ArrowLeft') nextCol = Math.max(0, col - 1);
          else if (e.key === 'ArrowRight') nextCol = Math.min(GRID_DEFAULTS.cols - 1, col + 1);

          const targetEl = document.querySelector<HTMLElement>(`[data-grid-coord="${pageIndex}:${nextRow}:${nextCol}"]`);
          if (targetEl) {
            targetEl.focus();
          }
          return;
        }
        return;
      }

      // Keyboard reordering in edit mode
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const dir =
          e.key === 'ArrowUp'
            ? 'up'
            : e.key === 'ArrowDown'
            ? 'down'
            : e.key === 'ArrowLeft'
            ? 'left'
            : 'right';

        const next = stepTarget(
          { pageIndex: placement.pageIndex, row: placement.row, col: placement.col },
          dir,
          GRID_DEFAULTS,
          10,
        );

        dispatch({
          type: 'MOVE_ITEM',
          placementId: placement.id,
          target: next,
        });
      }
    };

    // Stagger radiale: le celle si accendono dal centro verso i bordi
    // (18ms per passo). Un solo reveal orchestrato invece di un fade per elemento.
    const revealDelay = Math.round(
      Math.hypot(row - (GRID_DEFAULTS.rows - 1) / 2, col - (GRID_DEFAULTS.cols - 1) / 2) * 18,
    );

    return (
      <div
        data-row={row}
        data-col={col}
        style={
          {
            '--reveal-delay': `${revealDelay}ms`,
            gridColumnStart: col + 1,
            gridRowStart: row + 1,
            gridColumnEnd: `span ${placement?.colSpan ?? 1}`,
            gridRowEnd: `span ${placement?.rowSpan ?? 1}`,
          } as React.CSSProperties
        }
        className={`lm-reveal relative min-h-0 flex flex-col items-center justify-center p-1.5 rounded-2xl transition-colors duration-150 ${
          isMergeTarget
            ? 'bg-blue-500/25 ring-4 ring-blue-400 shadow-xl shadow-blue-500/40 scale-110 z-20'
            : isHovered
            ? 'bg-white/20 ring-2 ring-white/50 scale-105'
            : ''
        }`}
      >
        {isWidget ? (
          <div
            role="region"
            aria-label={`Widget ${widget.type}`}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            className={`relative w-full h-full flex flex-col justify-center items-center select-none ${
              editMode ? 'edit-wiggle cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            {editMode && (
              <>
                <button
                  type="button"
                  onClick={handleHide}
                  aria-label="Elimina widget"
                  className="absolute -top-1.5 -right-1.5 z-30 p-1.5 bg-red-500/90 hover:bg-red-600 text-white rounded-full shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer"
                  title="Elimina widget"
                >
                  <EyeOff size={14} />
                </button>
                <button
                  type="button"
                  onClick={cycleWidgetStyle}
                  aria-label="Cambia stile widget"
                  className="absolute -bottom-1.5 -left-1.5 z-30 p-1.5 bg-amber-500/90 hover:bg-amber-600 text-black rounded-full shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer"
                  title="Cambia stile widget"
                >
                  <Palette size={14} />
                </button>
              </>
            )}
            {widget.type === 'music' ? (
              <MusicWidget widget={widget} size={widget.size} />
            ) : widget.type === 'weather' ? (
              <WeatherWidget widget={widget} size={widget.size} />
            ) : widget.type === 'hardware' ? (
              <HardwareWidget widget={widget} size={widget.size} />
            ) : widget.type === 'clock' ? (
              <ClockWidget widget={widget} size={widget.size} />
            ) : widget.type === 'calendar' ? (
              <CalendarWidget widget={widget} size={widget.size} />
            ) : widget.type === 'pixelpet' || widget.type === 'animations' ? (
              <PixelPetWidget widget={widget} size={widget.size} />
            ) : widget.type === 'daemon_telemetry' ? (
              <DaemonTelemetryWidget widget={widget} size={widget.size} />
            ) : null}
          </div>
        ) : placement && (app || folder || workflow) ? (
          <div
            role="button"
            tabIndex={0}
            data-grid-coord={`${pageIndex}:${row}:${col}`}
            aria-label={`${itemTitle}${editMode ? ', trascina o usa le frecce per spostare' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            onContextMenu={(e) => {
              if (isApp) {
                e.preventDefault();
                setIsMenuOpen(true);
              } else if (isWorkflow) {
                e.preventDefault();
                dispatch({ type: 'OPEN_WORKFLOW_BUILDER', workflowId: workflow.id });
              }
            }}
            style={{
              touchAction: editMode ? 'none' : 'auto',
              WebkitUserSelect: 'none',
              opacity: isDraggingThis ? 0.3 : 1,
            }}
            className={`group relative flex flex-col items-center justify-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#007aff] focus-visible:outline-none rounded-2xl p-2 select-none ${
              editMode ? 'edit-wiggle cursor-grab active:cursor-grabbing' : 'lm-grid-tile'
            }`}
          >
            {/* Context Menu Clic Destro su App */}
            {isMenuOpen && isApp && (
              <>
                <div
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMenuOpen(false);
                  }}
                />
                <div className="lg-popover absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-50 w-48 p-1.5 text-[var(--ink-primary)] text-xs flex flex-col gap-0.5 cursor-default">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMenuOpen(false);
                      dispatch({ type: 'OPEN_APP_CUSTOMIZER', appId: app.id });
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Palette size={13} className="text-amber-400" />
                    <span>Personalizza Icona...</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMenuOpen(false);
                      void showInFinder(app.path);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-white/80 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <FolderOpen size={13} className="text-blue-400" />
                    <span>Mostra nel Finder</span>
                  </button>

                  <div className="h-[1px] bg-white/10 my-0.5" />

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMenuOpen(false);
                      dispatch({ type: 'OPEN_UNINSTALLER', appId: app.id });
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors text-left cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Disinstalla (Clean)...</span>
                  </button>
                </div>
              </>
            )}

            {editMode && (
              <>
                <button
                  type="button"
                  onClick={handleHide}
                  aria-label={
                    isFolder
                      ? `Elimina cartella ${folder.name}`
                      : isWorkflow
                      ? `Elimina workflow ${workflow.name}`
                      : `Nascondi ${app?.name}`
                  }
                  className="absolute -top-1 -right-1 z-10 p-1 bg-red-500/80 hover:bg-red-600 text-white rounded-full shadow-md backdrop-blur-md transition-colors"
                >
                  <EyeOff size={14} />
                </button>

                {isApp && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatch({ type: 'OPEN_APP_CUSTOMIZER', appId: app.id });
                      }}
                      aria-label={`Personalizza icona ${app.name}`}
                      className="absolute -bottom-1 -left-1 z-10 p-1 bg-amber-500/80 hover:bg-amber-600 text-white rounded-full shadow-md backdrop-blur-md transition-colors"
                      title="Personalizza icona"
                    >
                      <Palette size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatch({ type: 'OPEN_UNINSTALLER', appId: app.id });
                      }}
                      aria-label={`Disinstalla ${app.name}`}
                      className="absolute -bottom-1 -right-1 z-10 p-1 bg-red-500/80 hover:bg-red-600 text-white rounded-full shadow-md backdrop-blur-md transition-colors"
                      title="Disinstalla (Clean Uninstaller)"
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}

                {isWorkflow && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch({ type: 'OPEN_WORKFLOW_BUILDER', workflowId: workflow.id });
                    }}
                    aria-label={`Modifica workflow ${workflow.name}`}
                    className="absolute -bottom-1 -left-1 z-10 p-1 bg-amber-500/80 hover:bg-amber-600 text-white rounded-full shadow-md backdrop-blur-md transition-colors"
                    title="Modifica workflow"
                  >
                    <Edit3 size={13} />
                  </button>
                )}
              </>
            )}

            {isMergeTarget && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-semibold shadow-lg whitespace-nowrap animate-in fade-in zoom-in-95">
                <FolderPlus size={11} />
                <span>{isFolder ? 'Aggiungi' : 'Raggruppa'}</span>
              </div>
            )}

            <div
              style={{ width: iconSizePx, height: iconSizePx }}
              className="flex items-center justify-center shrink-0"
            >
              {isFolder ? (
                <FolderIcon
                  folder={folder}
                  appsMap={appsMap ?? new Map()}
                  sizePx={iconSizePx}
                  iconRevision={iconRevision}
                  iconAppearance={iconAppearance}
                  glassTintColorHex={glassTintColorHex}
                />
              ) : isWorkflow ? (
                <WorkflowIcon workflow={workflow} sizePx={iconSizePx} />
              ) : (
                <AppIcon
                  id={app!.id}
                  name={app!.customName?.trim() || app!.name}
                  iconCachePath={app!.iconCachePath}
                  customIconPath={app!.customIconPath}
                  removeIconBg={app!.removeIconBg}
                  sizePx={iconSizePx}
                  iconRevision={iconRevision}
                  iconAppearance={iconAppearance}
                  disableGlassOnIconsForGpu={disableGlassOnIconsForGpu}
                  glassTintColorHex={glassTintColorHex}
                />
              )}
            </div>

            {!hideAppTitles && (
              <span
                style={{
                  textShadow:
                    'var(--label-shadow, 0 1px 2px rgba(0, 0, 0, 0.35))',
                }}
                className="t-caption text-white text-center w-full max-w-full px-1 line-clamp-1 overflow-hidden text-ellipsis whitespace-nowrap"
              >
                {itemTitle}
              </span>
            )}
          </div>
        ) : (
          <div className="w-full h-full min-h-0" />
        )}
      </div>
    );
  },
);

GridCell.displayName = 'GridCell';
export default GridCell;
