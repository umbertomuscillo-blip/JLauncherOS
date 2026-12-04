import React, { memo } from 'react';
import {
  BarChart3,
  Coffee,
  FlaskConical,
  Gamepad2,
  Headphones,
  Laptop,
  Palette,
  PenTool,
  Rocket,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { WorkflowItem } from '~types';

const WORKFLOW_ICON_MAP: Record<string, LucideIcon> = {
  zap: Zap,
  rocket: Rocket,
  laptop: Laptop,
  headphones: Headphones,
  gamepad2: Gamepad2,
  pentool: PenTool,
  coffee: Coffee,
  flask: FlaskConical,
  barchart3: BarChart3,
  palette: Palette,
};

interface WorkflowIconProps {
  workflow: WorkflowItem;
  sizePx?: number;
}

export const WorkflowIcon: React.FC<WorkflowIconProps> = memo(({ workflow, sizePx = 80 }) => {
  const { iconStyle } = workflow;
  const totalActions = workflow.targetAppPaths.length + workflow.targetFinderPaths.length;
  const badgeSize = Math.max(16, Math.floor(sizePx * 0.28));

  // Stile Icona / Emoji Legacy
  if (iconStyle.type === 'emoji' && iconStyle.emoji) {
    const MappedIcon = WORKFLOW_ICON_MAP[iconStyle.emoji];
    return (
      <div
        style={{ width: sizePx, height: sizePx }}
        className="relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#0a84ff]/25 to-sky-500/15 backdrop-blur-2xl border border-white/25 shadow-xl shadow-black/40 group-hover:scale-105 transition-transform"
      >
        {MappedIcon ? (
          <MappedIcon
            size={Math.floor(sizePx * 0.46)}
            strokeWidth={1.75}
            className="text-sky-300 drop-shadow-md"
            aria-label={workflow.name}
          />
        ) : (
          <span style={{ fontSize: Math.floor(sizePx * 0.48) }} role="img" aria-label={workflow.name}>
            {iconStyle.emoji}
          </span>
        )}

        {/* Badge conteggio azioni */}
        <div
          style={{ width: badgeSize, height: badgeSize }}
          className="absolute -top-1.5 -right-1.5 flex items-center justify-center rounded-full bg-[#0a84ff] text-white font-bold text-[10px] shadow-md border border-white/25 tabular-nums"
          title={`${totalActions} azioni collegate`}
        >
          {totalActions}
        </div>
      </div>
    );
  }

  // Stile Colore Custom
  if (iconStyle.type === 'color' && iconStyle.colorHex) {
    return (
      <div
        style={{
          width: sizePx,
          height: sizePx,
          backgroundColor: `${iconStyle.colorHex}33`,
          borderColor: `${iconStyle.colorHex}88`,
          boxShadow: `0 8px 24px ${iconStyle.colorHex}40`,
        }}
        className="relative flex items-center justify-center rounded-2xl backdrop-blur-2xl border group-hover:scale-105 transition-transform"
      >
        <Zap
          size={Math.floor(sizePx * 0.46)}
          strokeWidth={1.75}
          style={{ color: iconStyle.colorHex }}
          className="drop-shadow-lg"
        />

        {/* Badge conteggio azioni */}
        <div
          style={{ width: badgeSize, height: badgeSize }}
          className="absolute -top-1.5 -right-1.5 flex items-center justify-center rounded-full bg-[#0a84ff] text-white font-bold text-[10px] shadow-md border border-white/25 tabular-nums"
          title={`${totalActions} azioni collegate`}
        >
          {totalActions}
        </div>
      </div>
    );
  }

  // Stile Predefinito: Gradiente Automazione Liquid Glass
  return (
    <div
      style={{ width: sizePx, height: sizePx }}
      className="relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#0a84ff]/25 to-sky-500/15 backdrop-blur-2xl border border-white/30 shadow-xl shadow-[#0a84ff]/20 group-hover:scale-105 transition-transform"
    >
      <Zap size={Math.floor(sizePx * 0.46)} strokeWidth={1.75} className="text-sky-300 drop-shadow-md" />

      {/* Badge conteggio azioni */}
      <div
        style={{ width: badgeSize, height: badgeSize }}
        className="absolute -top-1.5 -right-1.5 flex items-center justify-center rounded-full bg-[#0a84ff] text-white font-bold text-[10px] shadow-md border border-white/25 tabular-nums"
        title={`${totalActions} azioni collegate`}
      >
        {totalActions}
      </div>
    </div>
  );
});

WorkflowIcon.displayName = 'WorkflowIcon';
export default WorkflowIcon;
