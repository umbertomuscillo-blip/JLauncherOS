import { describe, expect, it } from 'vitest';
import { runSystemDiagnostics } from './systemDiagnostics';

describe('Fase 12 — Diagnostica Rapida di Sistema & Checklist Anti-Isolamento', () => {
  it('completa il self-test rapido con esito positivo quando tutti i sottosistemi sono sani', async () => {
    const report = await runSystemDiagnostics({
      checkIpcBridge: async () => true,
      checkDiskApfs: async () => ({ freeGb: 140, pathOk: true }),
      checkFocusState: async () => false,
      checkAppsCache: async () => 64,
    });

    expect(report.overallHealthy).toBe(true);
    expect(report.totalChecks).toBe(5);
    expect(report.passedChecks).toBe(5);
    expect(report.items.find((i) => i.id === 'ipc_bridge')?.status).toBe('ok');
    expect(report.items.find((i) => i.id === 'apfs_storage')?.status).toBe('ok');
    expect(report.items.find((i) => i.id === 'zero_resource_idle')?.status).toBe('ok');
  });

  it('segnala correttamente warning se lo spazio APFS libero è inferiore a 15 GB', async () => {
    const report = await runSystemDiagnostics({
      checkDiskApfs: async () => ({ freeGb: 8, pathOk: true }),
    });

    const apfsCheck = report.items.find((i) => i.id === 'apfs_storage');
    expect(apfsCheck?.status).toBe('warning');
    expect(apfsCheck?.details).toContain('8 GB liberi');
    expect(report.overallHealthy).toBe(true); // warning non blocca overallHealthy
  });

  it('intercetta errori di comunicazione IPC senza mandare in crash la diagnostica', async () => {
    const report = await runSystemDiagnostics({
      checkIpcBridge: async () => {
        throw new Error('Connection refused to 127.0.0.1:8765');
      },
    });

    const ipcCheck = report.items.find((i) => i.id === 'ipc_bridge');
    expect(ipcCheck?.status).toBe('error');
    expect(ipcCheck?.details).toContain('Connection refused');
    expect(report.overallHealthy).toBe(false);
  });

  it('valida la presenza del flag 0.0% CPU Idle per la protezione termica M4', async () => {
    const report = await runSystemDiagnostics();
    const idleCheck = report.items.find((i) => i.id === 'zero_resource_idle');
    expect(idleCheck).toBeDefined();
    expect(idleCheck?.status).toBe('ok');
    expect(idleCheck?.details).toContain('useVisibilityPause');
  });
});
