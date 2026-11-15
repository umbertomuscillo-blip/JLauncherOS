/**
 * Bridge di invocazione JARVIS tra finestra Launcher e finestra Notch.
 * Le due finestre Tauri hanno webview separati: l'evento viaggia sul bus globale Tauri
 * (con fallback CustomEvent in ambiente web/dev).
 */

import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';

export const JARVIS_INVOKE_EVENT = 'jarvis://invoke' as const;
export const JARVIS_LOCAL_EVENT = 'jarvis:invoke-local' as const;

export type JarvisInvokeSource = 'keyboard' | 'voice';

export interface JarvisInvokePayload {
  prompt: string;
  source: JarvisInvokeSource;
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Invia una richiesta a JARVIS: il Notch mostrerà la card/canvas di risposta. */
export async function invokeJarvis(prompt: string, source: JarvisInvokeSource = 'keyboard'): Promise<void> {
  const payload: JarvisInvokePayload = { prompt: prompt.trim(), source };
  if (!payload.prompt) return;
  if (!isTauriRuntime()) {
    window.dispatchEvent(new CustomEvent<JarvisInvokePayload>(JARVIS_LOCAL_EVENT, { detail: payload }));
    return;
  }
  try {
    await emit(JARVIS_INVOKE_EVENT, payload);
  } catch (err) {
    console.error('[jarvisBridge] emit(jarvis://invoke) fallito:', err);
    throw err;
  }
}

/** Sottoscrive le invocazioni JARVIS. Ritorna la funzione di unlisten. */
export async function onJarvisInvoke(cb: (p: JarvisInvokePayload) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    const handler = (e: Event): void => cb((e as CustomEvent<JarvisInvokePayload>).detail);
    window.addEventListener(JARVIS_LOCAL_EVENT, handler);
    return () => window.removeEventListener(JARVIS_LOCAL_EVENT, handler);
  }
  try {
    return await listen<JarvisInvokePayload>(JARVIS_INVOKE_EVENT, (e) => cb(e.payload));
  } catch (err) {
    console.error('[jarvisBridge] listen(jarvis://invoke) fallito:', err);
    throw err;
  }
}
