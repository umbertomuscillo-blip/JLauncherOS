import { memo, type FC } from 'react';
import { motion } from 'framer-motion';
import { Check, Code2, HardDrive, GraduationCap, MessageCircle, Clapperboard, X, type LucideIcon } from 'lucide-react';

export type SubagentStatus = 'idle' | 'working' | 'waiting' | 'error';

export type SubagentRole =
  | 'SysAdminAgent'
  | 'UniStemAgent'
  | 'CodeDevAgent'
  | 'SocialScoutAgent'
  | 'WZBusinessAgent';

export interface PendingAgentApproval {
  id: string;
  role: SubagentRole;
  label: string;
}

interface AvatarDef {
  role: SubagentRole;
  label: string;
  Icon: LucideIcon;
  color: string;
}

const AVATARS: AvatarDef[] = [
  { role: 'SysAdminAgent', label: 'SysAdmin', Icon: HardDrive, color: 'text-sky-300' },
  { role: 'UniStemAgent', label: 'UniStem', Icon: GraduationCap, color: 'text-violet-300' },
  { role: 'CodeDevAgent', label: 'CodeDev', Icon: Code2, color: 'text-emerald-300' },
  { role: 'SocialScoutAgent', label: 'SocialScout', Icon: Clapperboard, color: 'text-pink-300' },
  { role: 'WZBusinessAgent', label: 'WZBusiness', Icon: MessageCircle, color: 'text-green-300' },
];

interface SubagentAvatarsProps {
  statuses: Partial<Record<SubagentRole, SubagentStatus>>;
  paused?: boolean;
  pendingApprovals?: PendingAgentApproval[];
  onResolveApproval?: (id: string, decision: 'approve' | 'reject') => void;
}

/** Mascotte animate dei subagenti + card compatte di approvazione 1-clic (Coucou/CodeIsland pattern). */
export const SubagentAvatars: FC<SubagentAvatarsProps> = memo(
  ({ statuses, paused = false, pendingApprovals = [], onResolveApproval }) => (
    <div className="flex items-center gap-1.5" aria-label="Subagenti attivi">
      {AVATARS.map(({ role, label, Icon, color }) => {
        const status = statuses[role] ?? 'idle';
        const working = status === 'working' && !paused;
        return (
          <motion.div
            key={role}
            title={`${label}: ${status}`}
            animate={working ? { scale: [1, 1.18, 1], y: [0, -2, 0] } : { scale: 1, y: 0 }}
            transition={working ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
            className={`relative flex h-6 w-6 items-center justify-center rounded-full border ${
              status === 'error' ? 'border-red-400/70 bg-red-500/20' : 'border-white/15 bg-white/10'
            } ${status === 'idle' ? 'opacity-45' : 'opacity-100'}`}
          >
            <Icon size={12} className={status === 'error' ? 'text-red-300' : color} />
            {working && <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          </motion.div>
        );
      })}
      {pendingApprovals.slice(0, 1).map((ap) => (
        <div
          key={ap.id}
          onClick={(e) => e.stopPropagation()}
          className="ml-1 flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-semibold text-amber-100"
        >
          <span className="max-w-[95px] truncate">{ap.label}</span>
          {onResolveApproval && (
            <>
              <button
                type="button"
                onClick={() => onResolveApproval(ap.id, 'approve')}
                className="rounded-full bg-emerald-500/35 p-0.5 text-emerald-200 hover:bg-emerald-500/60 cursor-pointer"
                title="Approva 1-clic"
              >
                <Check size={9} />
              </button>
              <button
                type="button"
                onClick={() => onResolveApproval(ap.id, 'reject')}
                className="rounded-full bg-rose-500/35 p-0.5 text-rose-200 hover:bg-rose-500/60 cursor-pointer"
                title="Rifiuta"
              >
                <X size={9} />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  ),
);

SubagentAvatars.displayName = 'SubagentAvatars';
export default SubagentAvatars;
