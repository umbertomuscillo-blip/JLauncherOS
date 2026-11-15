import { createContext, useContext, useMemo, type FC, type ReactNode } from 'react';
import useWebSocket, { type WebSocketStatus } from '@/hooks/useWebSocket';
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

export const IPCBridgeProvider: FC<IPCBridgeProviderProps> = ({
  children,
  url = 'ws://127.0.0.1:8765/ws',
}) => {
  const ws = useWebSocket(url);

  const value = useMemo<IPCBridgeContextValue>(() => {
    return {
      status: ws.status,
      lastRttMs: ws.lastRttMs,
      focusMode: ws.focusMode,
      error: ws.error,
      call: ws.call,
      subscribe: ws.subscribe,
      reconnect: ws.reconnect,
      isAuthenticated: ws.status === 'AUTHENTICATED',
    };
  }, [
    ws.status,
    ws.lastRttMs,
    ws.focusMode,
    ws.error,
    ws.call,
    ws.subscribe,
    ws.reconnect,
  ]);

  return (
    <IPCBridgeContext.Provider value={value}>
      {children}
    </IPCBridgeContext.Provider>
  );
};

export function useIPCBridge(): IPCBridgeContextValue {
  const ctx = useContext(IPCBridgeContext);
  if (!ctx) {
    throw new Error('useIPCBridge deve essere utilizzato all\'interno di un IPCBridgeProvider');
  }
  return ctx;
}

export default IPCBridgeProvider;
