/**
 * JARVIS Voice Engine & Audio Focus Controller
 * Gestisce la sintesi vocale TTS con timbro personalizzato stile computer di bordo
 * e rispetta passivamente le modalità macOS Full Immersion (Do Not Disturb / Sonno).
 */

import { getFocusStatus, type FocusStatus } from './tauriBridge';

export interface VoiceEngineSettings {
  pitch: number;
  rate: number;
  volume: number;
  biquadFilterEnabled: boolean;
}

const DEFAULT_SETTINGS: VoiceEngineSettings = {
  pitch: 1.05,
  rate: 1.02,
  volume: 0.9,
  biquadFilterEnabled: true,
};

let cachedFocusStatus: FocusStatus = {
  is_dnd_active: false,
  mode_name: 'Normale',
  is_silenced: false,
};

export type DaemonFocusMode = 'NORMAL' | 'DEEP_WORK' | 'STUDY';
let daemonFocusMode: DaemonFocusMode = 'NORMAL';

let isCurrentlySpeaking = false;

export function setDaemonFocusMode(mode: DaemonFocusMode): void {
  daemonFocusMode = mode;
}

export function getDaemonFocusMode(): DaemonFocusMode {
  return daemonFocusMode;
}

export function isJarvisSpeaking(): boolean {
  return isCurrentlySpeaking;
}

export function stopJarvisSpeech(
  source: 'keyboard' | 'vad_mic' = 'keyboard',
): { interrupted: boolean; source: 'keyboard' | 'vad_mic' } {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  isCurrentlySpeaking = false;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jarvis:barge-in', { detail: { source } }));
  }
  return { interrupted: true, source };
}

/**
 * Aggiorna e ritorna lo stato di Focus / Full Immersion di macOS.
 */
export async function refreshFocusState(): Promise<FocusStatus> {
  try {
    cachedFocusStatus = await getFocusStatus();
  } catch (err) {
    console.warn('[jarvisVoiceEngine] Impossibile aggiornare lo stato di focus:', err);
  }
  return cachedFocusStatus;
}

export function isJarvisSilenced(): boolean {
  return cachedFocusStatus.is_silenced || cachedFocusStatus.is_dnd_active || daemonFocusMode !== 'NORMAL';
}

/**
 * Riproduce un avviso vocale stile interfaccia di bordo di JARVIS.
 * Se macOS è in modalità Full Immersion o il daemon è in DEEP_WORK/STUDY,
 * la voce viene AUTOMATICAMENTE soppressa per non disturbare l'utente.
 */
export async function speakJarvis(
  text: string,
  settings: Partial<VoiceEngineSettings> = {},
): Promise<{ spoken: boolean; reason?: string }> {
  // 1. Controlla lo stato di Focus unificato (macOS DND + Daemon FocusManager)
  const focus = await refreshFocusState();
  if (focus.is_silenced || focus.is_dnd_active) {
    console.info(
      `[jarvisVoiceEngine] Avviso vocale soppresso per Full Immersion attiva (${focus.mode_name}): "${text}"`,
    );
    return { spoken: false, reason: 'FULL_IMMERSION_ACTIVE' };
  }
  if (daemonFocusMode !== 'NORMAL') {
    console.info(
      `[jarvisVoiceEngine] Avviso vocale soppresso per Daemon Focus attivo (${daemonFocusMode}): "${text}"`,
    );
    return { spoken: false, reason: 'DAEMON_FOCUS_ACTIVE' };
  }

  // 2. Controllo supporto SpeechSynthesis nel runtime
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { spoken: false, reason: 'NO_SPEECH_SYNTHESIS' };
  }

  const merged = { ...DEFAULT_SETTINGS, ...settings };

  return new Promise((resolve) => {
    window.speechSynthesis.cancel(); // ferma frasi precedenti

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = merged.pitch;
    utterance.rate = merged.rate;
    utterance.volume = merged.volume;

    // Cerca preferibilmente una voce italiana nitida (Alice / Federica su macOS)
    const voices = window.speechSynthesis.getVoices();
    const itVoice =
      voices.find((v) => v.lang.startsWith('it') && (v.name.includes('Alice') || v.name.includes('Federica'))) ||
      voices.find((v) => v.lang.startsWith('it')) ||
      null;

    if (itVoice) {
      utterance.voice = itVoice;
    }

    utterance.onend = () => {
      isCurrentlySpeaking = false;
      resolve({ spoken: true });
    };

    utterance.onerror = (err) => {
      isCurrentlySpeaking = false;
      console.warn('[jarvisVoiceEngine] Errore riproduzione vocale:', err);
      resolve({ spoken: false, reason: 'SPEECH_ERROR' });
    };

    isCurrentlySpeaking = true;
    window.speechSynthesis.speak(utterance);
  });
}
