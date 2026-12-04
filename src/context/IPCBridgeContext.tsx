import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import useWebSocket, { type WebSocketStatus } from '@/hooks/useWebSocket';
import { isTauriRuntime } from '@/services/tauriBridge';
import { setDaemonFocusMode } from '@/services/jarvisVoiceEngine';
import type { FocusMode } from '@/types/ipc_schema';

export interface IPCBridgeContextValue {
  status: WebSocketStatus;
  lastRttMs: number | null;
  focusMode: FocusMode;
  error: string | null;
  call: <TResult = unknown>(method: string, params?: unknown) => Promise<{ result: TResult; rttMs: number }>;
  subscribe: (eventMethod: string, callback: (params: any) => void) => () => void;
  reconnect: () => void;
  isAuthenticated: boolean;
}

const IPCBridgeContext = createContext<IPCBridgeContextValue | null>(null);

export interface IPCBridgeProviderProps {
  children: ReactNode;
  url?: string;
}

interface RustDaemonStatus {
  status: WebSocketStatus;
  focusMode: FocusMode;
  lastRttMs: number | null;
  error: string | null;
}

interface RustDaemonPush {
  method: string;
  params: unknown;
}

const RustIPCBridgeProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<WebSocketStatus>('DISCONNECTED');
  const [focusMode, setFocusMode] = useState<FocusMode>('NORMAL');
  const [lastRttMs, setLastRttMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const subscribersRef = useRef<Map<string, Set<(params: unknown) => void>>>(new Map());

  useEffect(() => {
    let active = true;
    let unlistenStatus: UnlistenFn | null = null;
    let unlistenPush: UnlistenFn | null = null;

    const applyStatus = (payload: RustDaemonStatus) => {
      if (!active) return;
      setStatus(payload.status);
      if (payload.focusMode) {
        setFocusMode(payload.focusMode);
        setDaemonFocusMode(payload.focusMode);
      }
      setLastRttMs(payload.lastRttMs ?? null);
      setError(payload.error ?? null);
    };

    void invoke<RustDaemonStatus>('daemon_ipc_status')
      .then(applyStatus)
      .catch((err) => console.warn('[IPCBridge] daemon_ipc_status fallito:', err));

    void listen<RustDaemonStatus>('daemon://status', (event) => {
      if (event.payload) applyStatus(event.payload);
    }).then((fn) => {
      if (active) unlistenStatus = fn;
      else fn();
    });

    void listen<RustDaemonPush>('daemon://event', (event) => {
      const { method, params } = event.payload ?? {};
      if (!method) return;
      const handlers = subscribersRef.current.get(method);
      if (handlers) {
        handlers.forEach((cb) => {
          try {
            cb(params);
          } catch (err) {
            console.error(`[IPCBridge] Errore subscriber '${method}':`, err);
          }
        });
      }
    }).then((fn) => {
      if (active) unlistenPush = fn;
      else fn();
    });

    return () => {
      active = false;
      unlistenStatus?.();
      unlistenPush?.();
    };
  }, []);

  const call = useCallback(
    async <TResult = unknown>(
      method: string,
      params?: unknown,
    ): Promise<{ result: TResult; rttMs: number }> => {
      const res = await invoke<{ result: TResult; rttMs: number }>('daemon_rpc_call', {
        method,
        params: params ?? {},
      });
      setLastRttMs(res.rttMs);
      return res;
    },
    [],
  );

  const subscribe = useCallback((eventMethod: string, callback: (params: unknown) => void) => {
    let set = subscribersRef.current.get(eventMethod);
    if (!set) {
      set = new Set();
      subscribersRef.current.set(eventMethod, set);
    }
    set.add(callback);
    return () => {
      const current = subscribersRef.current.get(eventMethod);
      if (!current) return;
      current.delete(callback);
      if (current.size === 0) {
        subscribersRef.current.delete(eventMethod);
      }
    };
  }, []);

  const reconnect = useCallback(() => {
    void invoke('daemon_ipc_reconnect').catch((err) =>
      console.warn('[IPCBridge] daemon_ipc_reconnect fallito:', err),
    );
  }, []);

  const value = useMemo<IPCBridgeContextValue>(
    () => ({
      status,
      lastRttMs,
      focusMode,
      error,
      call,
      subscribe,
      reconnect,
      isAuthenticated: status === 'AUTHENTICATED',
    }),
    [status, lastRttMs, focusMode, error, call, subscribe, reconnect],
  );

  return <IPCBridgeContext.Provider value={value}>{children}</IPCBridgeContext.Provider>;
};

const BrowserFallbackIPCBridgeProvider: FC<IPCBridgeProviderProps> = ({
  children,
  url = 'ws://127.0.0.1:8765/ws',
}) => {
  const ws = useWebSocket(url);

  const value = useMemo<IPCBridgeContextValue>(
    () => ({
      status: ws.status,
      lastRttMs: ws.lastRttMs,
      focusMode: ws.focusMode,
      error: ws.error,
      call: ws.call,
      subscribe: ws.subscribe,
      reconnect: ws.reconnect,
      isAuthenticated: ws.status === 'AUTHENTICATED',
    }),
    [ws.status, ws.lastRttMs, ws.focusMode, ws.error, ws.call, ws.subscribe, ws.reconnect],
  );

  return <IPCBridgeContext.Provider value={value}>{children}</IPCBridgeContext.Provider>;
};

export const IPCBridgeProvider: FC<IPCBridgeProviderProps> = ({ children, url }) => {
  if (isTauriRuntime()) {
    return <RustIPCBridgeProvider>{children}</RustIPCBridgeProvider>;
  }
  return <BrowserFallbackIPCBridgeProvider url={url}>{children}</BrowserFallbackIPCBridgeProvider>;
};

export function useIPCBridge(): IPCBridgeContextValue {
  const ctx = useContext(IPCBridgeContext);
  if (!ctx) {
    throw new Error("useIPCBridge deve essere utilizzato all'interno di un IPCBridgeProvider");
  }
  return ctx;
}

export default IPCBridgeProvider;
