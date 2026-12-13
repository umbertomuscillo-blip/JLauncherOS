import React, { useMemo, useRef, type FC } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLauncherState } from '@/context/LauncherStateContext';
import GridCell from './GridCell';
import AppIcon from './AppIcon';
import { useGridDrag } from '@/hooks/useGridDrag';
import { useNightLabV2Store, type Transition3DStyleId } from '@/stores/useNightLabV2Store';

interface FreeLayoutGridProps {
  currentGridPage: number;
  pageDirection?: 1 | -1;
}

const slideVariants = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 80 : -80,
    rotateZ: dir >= 0 ? 3.5 : -3.5,
    opacity: 0,
    scale: 0.98,
  }),
  center: {
    x: 0,
    rotateZ: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -80 : 80,
    rotateZ: dir >= 0 ? -3.5 : 3.5,
    opacity: 0,
    scale: 0.98,
  }),
};

function getTouchWiz3DVariants(style: Transition3DStyleId) {
  switch (style) {
    case 'cube':
      return {
        enter: (dir: number) => ({
          rotateY: dir >= 0 ? 88 : -88,
          x: dir >= 0 ? 240 : -240,
          scale: 0.86,
          opacity: 0,
        }),
        center: { rotateY: 0, x: 0, scale: 1, opacity: 1 },
        exit: (dir: number) => ({
          rotateY: dir >= 0 ? -88 : 88,
          x: dir >= 0 ? -240 : 240,
          scale: 0.86,
          opacity: 0,
        }),
      };
    case 'book':
      return {
        enter: (dir: number) => ({
          rotateY: dir >= 0 ? -95 : 95,
          x: dir >= 0 ? 120 : -120,
          opacity: 0,
        }),
        center: { rotateY: 0, x: 0, opacity: 1 },
        exit: (dir: number) => ({
          rotateY: dir >= 0 ? 95 : -95,
          x: dir >= 0 ? -120 : 120,
          opacity: 0,
        }),
      };
    case 'flip':
      return {
        enter: (dir: number) => ({
          rotateX: dir >= 0 ? 86 : -86,
          scale: 0.9,
          opacity: 0,
        }),
        center: { rotateX: 0, scale: 1, opacity: 1 },
        exit: (dir: number) => ({
          rotateX: dir >= 0 ? -86 : 86,
          scale: 0.9,
          opacity: 0,
        }),
      };
    case 'accordion':
      return {
        enter: (dir: number) => ({
          scaleX: 0.14,
          x: dir >= 0 ? 260 : -260,
          opacity: 0,
        }),
        center: { scaleX: 1, x: 0, opacity: 1 },
        exit: (dir: number) => ({
          scaleX: 0.14,
          x: dir >= 0 ? -260 : 260,
          opacity: 0,
        }),
      };
    case 'cylinder':
      return {
        enter: (dir: number) => ({
          rotateY: dir >= 0 ? -62 : 62,
          scale: 0.82,
          x: dir >= 0 ? 220 : -220,
          opacity: 0,
        }),
        center: { rotateY: 0, scale: 1, x: 0, opacity: 1 },
        exit: (dir: number) => ({
          rotateY: dir >= 0 ? 62 : -62,
          scale: 0.82,
          x: dir >= 0 ? -220 : 220,
          opacity: 0,
        }),
      };
    case 'deck':
      return {
        enter: (dir: number) => ({
          scale: 0.72,
          y: dir >= 0 ? 48 : -48,
          opacity: 0,
        }),
        center: { scale: 1, y: 0, opacity: 1 },
        exit: (dir: number) => ({
          x: dir >= 0 ? -320 : 320,
          rotateZ: dir >= 0 ? -10 : 10,
          opacity: 0,
        }),
      };
    case 'windmill':
      return {
        enter: (dir: number) => ({
          rotateZ: dir >= 0 ? 42 : -42,
          y: 120,
          opacity: 0,
        }),
        center: { rotateZ: 0, y: 0, opacity: 1 },
        exit: (dir: number) => ({
          rotateZ: dir >= 0 ? -42 : 42,
          y: 120,
          opacity: 0,
        }),
      };
    case 'parallax':
    default:
      return {
        enter: () => ({
          scale: 1.28,
          opacity: 0,
        }),
        center: { scale: 1, opacity: 1 },
        exit: () => ({
          scale: 0.74,
          opacity: 0,
        }),
      };
  }
}

export const FreeLayoutGrid: FC<FreeLayoutGridProps> = ({
  currentGridPage,
  pageDirection = 1,
}) => {
  const { grid, placements, apps, folders, workflows, widgets, theme, iconRevision, editMode } = useLauncherState();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { dragState, handlePointerDown } = useGridDrag(containerRef);

  const appMap = useMemo(() => {
    return new Map(apps.map((a) => [a.id, a]));
  }, [apps]);

  const folderMap = useMemo(() => {
    return new Map(folders.map((f) => [f.id, f]));
  }, [folders]);

  const workflowMap = useMemo(() => {
    return new Map(workflows.map((w) => [w.id, w]));
  }, [workflows]);

  const widgetMap = useMemo(() => {
    return new Map(widgets.map((w) => [w.id, w]));
  }, [widgets]);

  // Filter placements for current grid page
  const pagePlacements = useMemo(() => {
    return placements.filter((p) => p.pageIndex === currentGridPage);
  }, [placements, currentGridPage]);

  // Set of coordinates covered by multi-span placements (to avoid overlapping dummy cells)
  const coveredCells = useMemo(() => {
    const set = new Set<string>();
    for (const p of pagePlacements) {
      const rSpan = p.rowSpan ?? 1;
      const cSpan = p.colSpan ?? 1;
      if (rSpan > 1 || cSpan > 1) {
        for (let r = p.row; r < p.row + rSpan; r++) {
          for (let c = p.col; c < p.col + cSpan; c++) {
            if (r !== p.row || c !== p.col) {
              set.add(`${r}:${c}`);
            }
          }
        }
      }
    }
    return set;
  }, [pagePlacements]);

  const placementByCoord = useMemo(() => {
    const map = new Map<string, (typeof placements)[0]>();
    for (const p of pagePlacements) {
      map.set(`${p.row}:${p.col}`, p);
    }
    return map;
  }, [pagePlacements]);

  // Generate 7x5 grid cells
  const cells = useMemo(() => {
    const list: React.ReactNode[] = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (coveredCells.has(`${r}:${c}`)) {
          continue;
        }

        const p = placementByCoord.get(`${r}:${c}`);
        const app = p && p.itemType === 'app' ? appMap.get(p.itemId) : undefined;
        const folder = p && p.itemType === 'folder' ? folderMap.get(p.itemId) : undefined;
        const workflow = p && p.itemType === 'workflow' ? workflowMap.get(p.itemId) : undefined;
        const widget = p && p.itemType === 'widget' ? widgetMap.get(p.itemId) : undefined;

        const isHovered =
          dragState?.hoverCell?.pageIndex === currentGridPage &&
          dragState.hoverCell.row === r &&
          dragState.hoverCell.col === c;
        const isDraggingThis = Boolean(dragState && p && dragState.placementId === p.id);
        const isMergeTarget = Boolean(
          dragState?.mergeTargetPlacementId && p && dragState.mergeTargetPlacementId === p.id,
        );

        list.push(
          <GridCell
            key={`${r}:${c}`}
            placement={p}
            app={app}
            folder={folder}
            workflow={workflow}
            widget={widget}
            appsMap={appMap}
            pageIndex={currentGridPage}
            row={r}
            col={c}
            isHovered={isHovered}
            isMergeTarget={isMergeTarget}
            isDraggingThis={isDraggingThis}
            onPointerDownDrag={handlePointerDown}
            editMode={editMode}
            iconSizePx={theme.iconSizePx}
            hideAppTitles={theme.hideAppTitles}
            iconRevision={iconRevision}
            iconAppearance={theme.iconAppearance}
            disableGlassOnIconsForGpu={theme.disableGlassOnIconsForGpu}
            glassTintColorHex={theme.glassTintColorHex}
          />,
        );
      }
    }
    return list;
  }, [
    grid.rows,
    grid.cols,
    coveredCells,
    placementByCoord,
    appMap,
    folderMap,
    workflowMap,
    widgetMap,
    dragState?.hoverCell,
    dragState?.placementId,
    dragState?.mergeTargetPlacementId,
    currentGridPage,
    handlePointerDown,
    editMode,
    theme.iconSizePx,
    theme.hideAppTitles,
    iconRevision,
    theme.iconAppearance,
    theme.disableGlassOnIconsForGpu,
    theme.glassTintColorHex,
  ]);

  const draggedApp = dragState ? appMap.get(dragState.appId) : undefined;
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Transitions = useNightLabV2Store((s) => s.features.transitions3d);
  const transition3DStyle = useNightLabV2Store((s) => s.transition3DStyle);
  const activeVariants =
    v2Enabled && v2Transitions ? getTouchWiz3DVariants(transition3DStyle) : slideVariants;

  return (
    <div
      style={{ perspective: v2Enabled && v2Transitions ? '1250px' : undefined }}
      className="relative min-h-0 flex-1 flex items-center justify-center w-full max-w-[1260px] mx-auto px-6 py-1 overflow-visible"
    >
      <AnimatePresence mode="popLayout" custom={pageDirection} initial={false}>
        <motion.div
          key={`${currentGridPage}-${v2Enabled && v2Transitions ? transition3DStyle : 'v1'}`}
          custom={pageDirection}
          variants={activeVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            type: 'spring',
            stiffness: 280,
            damping: 28,
            mass: 0.72,
          }}
          ref={containerRef}
          style={{
            transformOrigin:
              v2Enabled && v2Transitions && transition3DStyle === 'book'
                ? '0% 50%'
                : v2Enabled && v2Transitions && transition3DStyle === 'windmill'
                  ? '50% 100%'
                  : '50% 0%',
            display: 'grid',
            gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
          }}
          className="mx-auto w-full max-w-[1240px] h-full max-h-full min-h-0 gap-2.5 py-0.5 select-none touch-none pendulum-container"
        >
          {cells}
        </motion.div>
      </AnimatePresence>

      {/* Floating Drag Overlay */}
      {dragState && draggedApp && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            transform: `translate3d(${dragState.pointerX - dragState.offsetX}px, ${
              dragState.pointerY - dragState.offsetY
            }px, 0) scale(1.08) rotate(2deg)`,
            pointerEvents: 'none',
            zIndex: 1000,
          }}
          className="lg-surface flex flex-col items-center justify-center p-2.5 rounded-2xl"
        >
          <AppIcon
            id={draggedApp.id}
            name={draggedApp.name}
            iconCachePath={draggedApp.iconCachePath}
            sizePx={theme.iconSizePx}
            iconRevision={iconRevision}
          />
          {!theme.hideAppTitles && (
            <span
              style={{ textShadow: '0 1px 2px rgba(0, 0, 0, 0.35)' }}
              className="t-caption text-[var(--ink-primary)] text-center truncate max-w-[104px] mt-1.5"
            >
              {draggedApp.name}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default FreeLayoutGrid;
