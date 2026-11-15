import { memo, useEffect, useState, type FC } from 'react';
import { Activity, Cpu, HardDrive, Wifi } from 'lucide-react';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import type { WidgetConfig, WidgetSize } from '~types';

interface DaemonTelemetryWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
}

interface StorageTelemetryPayload {
  free_gb?: number;
  used_percent?: number;
}

/**
 * Widget modulare di Telemetria M4 & Daemon (Ramo 1.5.E).
 * Mostra stato WebSocket :8765, latenza RTT, focusMode, subagenti attivi e spazio APFS.
 */
export const DaemonTelemetryWidget: FC<DaemonTelemetryWidgetProps> = memo(({ widget, size = widget.size }) => {
  const { status, lastRttMs, focusMode, call, isAuthenticated } = useIPCBridge();
  const { isAnimationPaused } = useVisibilityPause();

  const [activeAgents, setActiveAgents] = useState<number>(0);
  const [totalAgents, setTotalAgents] = useState<number>(5);
  const [freeGb, setFreeGb] = useState<number | null>(null);

  useEffect(() => {
    if (isAnimationPaused || !isAuthenticated) return;
    let mounted = true;

    const refresh = async () => {
      try {
        const [orgRes, storageRes] = await Promise.all([
          call<Array<{ status: string }>>('agent.getOrgChart'),
          call<StorageTelemetryPayload>('memory.getStorageTelemetry'),
        ]);
        if (!mounted) return;
        const list = orgRes.result ?? [];
        setTotalAgents(list.length || 5);
        setActiveAgents(list.filter((a) => a.status === 'working').length);
        if (typeof storageRes.result?.free_gb === 'number') {
          setFreeGb(storageRes.result.free_gb);
        }
      } catch (err) {
        console.warn('[DaemonTelemetryWidget] Errore aggiornamento telemetria:', err);
      }
    };

    void refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [isAnimationPaused, isAuthenticated, call]);

  const isCompact = size === '1x1';
  const connected = status === 'AUTHENTICATED';

  return (
    <div className="flex h-full w-full flex-col justify-between p-3 text-white select-none">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Cpu size={14} className="text-sky-400" />
          <span className="text-[11px] font-semibold tracking-tight text-white/90">
            {isCompact ? 'M4' : 'M4 Daemon :8765'}
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
            connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'
          }`}
        >
          <Wifi size={9} />
          {connected ? `${lastRttMs ?? 0}ms` : status}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="flex items-center gap-1 text-white/50">
            <Activity size={10} />
            <span>Agenti</span>
          </div>
          <div className="mt-0.5 font-semibold text-white/95">
            {activeAgents}/{totalAgents} attivi
          </div>
        </div>

        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <div className="flex items-center gap-1 text-white/50">
            <HardDrive size={10} />
            <span>APFS</span>
          </div>
          <div className="mt-0.5 font-semibold text-white/95">
            {freeGb !== null ? `${freeGb.toFixed(0)} GB` : focusMode}
          </div>
        </div>
      </div>
    </div>
  );
});

DaemonTelemetryWidget.displayName = 'DaemonTelemetryWidget';
export default DaemonTelemetryWidget;
