import React from 'react';
import { motion } from 'framer-motion';
import { Pencil, Play, X } from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { executeWorkflow, launchApp } from '@/services/tauriBridge';
import AppIcon from '@/components/grid/AppIcon';
import type { AppItem } from '~types';

export const WorkflowFolderModal: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { openWorkflowId, workflows, apps, theme, iconRevision } = useLauncherState();

  const workflow = workflows.find((w) => w.id === openWorkflowId);
  if (!workflow) return null;

  const appByPath = new Map(apps.map((a) => [a.path, a]));
  const workflowApps = workflow.targetAppPaths
    .map((p) => appByPath.get(p))
    .filter((a): a is AppItem => Boolean(a));

  const handleClose = () => {
    dispatch({ type: 'CLOSE_WORKFLOW' });
  };

  const handleRunAll = () => {
    void executeWorkflow(workflow);
    handleClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Workflow ${workflow.name}`}
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/55 backdrop-blur-2xl animate-in fade-in duration-150"
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="ios27-sheet w-full max-w-md flex flex-col gap-4 p-6 text-white select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0 border border-white/15"
              style={{ backgroundColor: `${workflow.iconStyle?.colorHex || '#0a84ff'}30` }}
            >
              {workflow.iconStyle?.emoji || '⚡'}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{workflow.name}</h2>
              <p className="text-[11px] text-white/55">
                {workflowApps.length} {workflowApps.length === 1 ? 'app' : 'app'} nel workflow
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                handleClose();
                dispatch({ type: 'OPEN_WORKFLOW_BUILDER', workflowId: workflow.id });
              }}
              className="ios27-pill p-1.5 text-white/65 hover:text-white cursor-pointer"
              title="Modifica Workflow"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi"
              className="ios27-pill p-1.5 text-white/65 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Griglia App del Workflow (apri singola app) */}
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 py-1">
          {workflowApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => {
                dispatch({ type: 'RECORD_LAUNCH', appId: app.id });
                void launchApp(app.path);
                handleClose();
              }}
              className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
              title={`Apri solo ${app.name}`}
            >
              <AppIcon
                id={app.id}
                name={app.customName?.trim() || app.name}
                iconCachePath={app.iconCachePath}
                customIconPath={app.customIconPath}
                removeIconBg={app.removeIconBg}
                sizePx={56}
                iconRevision={iconRevision}
                iconAppearance={theme.iconAppearance}
                disableGlassOnIconsForGpu={theme.disableGlassOnIconsForGpu}
                glassTintColorHex={theme.glassTintColorHex}
              />
              <span className="text-[11px] font-medium text-white/90 truncate w-full text-center">
                {app.customName?.trim() || app.name}
              </span>
            </button>
          ))}
        </div>

        {/* Bottone principale: Avvia tutto il Workflow insieme */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
          <span className="text-[11px] text-white/50">
            Clicca un&apos;app per aprirla singolarmente
          </span>
          <button
            type="button"
            onClick={handleRunAll}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-white text-xs font-bold shadow-lg shadow-[#0a84ff]/25 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Play size={13} fill="currentColor" />
            <span>Avvia Workflow</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default WorkflowFolderModal;
