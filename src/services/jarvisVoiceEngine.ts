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
  /** Se true (es. Allarme VIP #13 o Risposta a Wake-Word "Hey Jarvis"), parla anche in Focus Mode */
  forceVip?: boolean;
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
  // 1. Controlla lo stato di Focus unificato (a meno che non sia un allarme VIP o Wake-Word esplicita)
  if (!settings.forceVip) {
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

// ─── WAKE-WORD CONTINUA ("HEY JARVIS" / "JARVIS") + HOLD-TO-TALK (STILE ATTICUS) ───

type WebkitSpeechRecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

let wakeWordActive = false;
let recognitionInstance: WebkitSpeechRecognitionInstance | null = null;

export function isWakeWordListening(): boolean {
  return wakeWordActive;
}

export function startWakeWordListener(
  onCommandDetected: (spokenCommand: string) => void,
  onWakeGreeting?: () => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const SpeechRec =
    (window as unknown as { SpeechRecognition?: new () => WebkitSpeechRecognitionInstance; webkitSpeechRecognition?: new () => WebkitSpeechRecognitionInstance })
      .SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => WebkitSpeechRecognitionInstance }).webkitSpeechRecognition;

  if (!SpeechRec) {
    console.info('[jarvisVoiceEngine] WebSpeechRecognition non disponibile in questa WebView, uso shortcut Ctrl+Option+Spazio.');
    return () => undefined;
  }

  wakeWordActive = true;
  const rec = new SpeechRec();
  recognitionInstance = rec;
  rec.lang = 'it-IT';
  rec.continuous = true;
  rec.interimResults = false;

  rec.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (!res || !res.isFinal) continue;
      const transcript = (res[0]?.transcript || '').trim();
      const low = transcript.toLowerCase();
      if (low.includes('jarvis') || low.includes('giarvis')) {
        const idx = low.indexOf('jarvis') >= 0 ? low.indexOf('jarvis') : low.indexOf('giarvis');
        const afterWake = transcript.slice(idx + 6).replace(/^[,:\s-]+/, '').trim();
        if (afterWake.length > 2) {
          void speakJarvis('Subito Umberto.', { forceVip: true });
          onCommandDetected(afterWake);
        } else {
          void speakJarvis('Dimmi Umberto, ti ascolto.', { forceVip: true });
          onWakeGreeting?.();
        }
      }
    }
  };

  rec.onerror = () => {
    // silently recover
  };

  rec.onend = () => {
    if (wakeWordActive) {
      window.setTimeout(() => {
        try {
          if (wakeWordActive) rec.start();
        } catch {
          // ignore if already started
        }
      }, 650);
    }
  };

  try {
    rec.start();
  } catch {
    // ignore
  }

  return () => {
    wakeWordActive = false;
    try {
      rec.stop();
    } catch {
      // ignore
    }
    recognitionInstance = null;
  };
}

export function stopWakeWordListener(): void {
  wakeWordActive = false;
  if (recognitionInstance) {
    try {
      recognitionInstance.stop();
    } catch {
      // ignore
    }
    recognitionInstance = null;
  }
}
