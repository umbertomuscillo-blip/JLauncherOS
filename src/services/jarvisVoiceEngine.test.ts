import { describe, expect, it, vi } from 'vitest';
import * as tauriBridge from './tauriBridge';
import {
  isJarvisSilenced,
  speakJarvis,
  refreshFocusState,
  setDaemonFocusMode,
  getDaemonFocusMode,
} from './jarvisVoiceEngine';

describe('jarvisVoiceEngine & Full Immersion Audio Focus', () => {
  it('suppresses speech synthesis when macOS Full Immersion (DND) is active', async () => {
    setDaemonFocusMode('NORMAL');
    // Mock getFocusStatus per simulare modalità Non Disturbare / Sonno
    vi.spyOn(tauriBridge, 'getFocusStatus').mockResolvedValue({
      is_dnd_active: true,
      mode_name: 'Full Immersion',
      is_silenced: true,
    });

    const status = await refreshFocusState();
    expect(status.is_dnd_active).toBe(true);
    expect(isJarvisSilenced()).toBe(true);

    const result = await speakJarvis('Attenzione, sessione di studio imminente');
    expect(result.spoken).toBe(false);
    expect(result.reason).toBe('FULL_IMMERSION_ACTIVE');
  });

  it('suppresses speech synthesis when daemon FocusManager is in STUDY or DEEP_WORK', async () => {
    vi.spyOn(tauriBridge, 'getFocusStatus').mockResolvedValue({
      is_dnd_active: false,
      mode_name: 'Normale',
      is_silenced: false,
    });

    setDaemonFocusMode('STUDY');
    expect(getDaemonFocusMode()).toBe('STUDY');
    expect(isJarvisSilenced()).toBe(true);

    const result = await speakJarvis('Notifica non urgente');
    expect(result.spoken).toBe(false);
    expect(result.reason).toBe('DAEMON_FOCUS_ACTIVE');

    setDaemonFocusMode('NORMAL');
    expect(isJarvisSilenced()).toBe(false);
  });

  it('allows speech preparation when macOS focus is normal', async () => {
    setDaemonFocusMode('NORMAL');
    // Mock getFocusStatus per simulare modalità normale
    vi.spyOn(tauriBridge, 'getFocusStatus').mockResolvedValue({
      is_dnd_active: false,
      mode_name: 'Normale',
      is_silenced: false,
    });

    const status = await refreshFocusState();
    expect(status.is_dnd_active).toBe(false);
    expect(isJarvisSilenced()).toBe(false);

    // In ambiente Node/Vitest senza window.speechSynthesis, gestisce il fallback in sicurezza
    const result = await speakJarvis('JARVIS Mark VII online');
    expect(result.spoken).toBe(false);
    expect(result.reason).toBe('NO_SPEECH_SYNTHESIS');
  });
});
