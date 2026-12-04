import { StrictMode, useEffect, type FC } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/launchme.css';
import AppLauncher from '@/AppLauncher';
import AppNotch from '@/AppNotch';
import AppDock from '@/AppDock';
import { IPCBridgeProvider } from '@/context/IPCBridgeContext';
import { VisibilityPauseProvider } from '@/context/VisibilityPauseContext';
import { LauncherStateProvider } from '@/context/LauncherStateContext';
import { getWindowLabel, type WindowLabel } from '@/services/tauriBridge';
import { ensurePreferencesSynced } from '@/stores/usePreferencesStore';
import { ensureLightShellSync } from '@/stores/useShellSharedStore';

function resolveWindowLabel(): WindowLabel {
  const label = getWindowLabel();
  if (label === 'launcher' || label === 'notch' || label === 'dock') return label;
  if (label !== null) {
    console.warn(`[main] label finestra sconosciuta '${label}', fallback su 'launcher'.`);
    return 'launcher';
  }
  const fromQuery = new URLSearchParams(window.location.search).get('window');
  if (fromQuery === 'notch') return 'notch';
  if (fromQuery === 'dock') return 'dock';
  return 'launcher';
}

const Root: FC = () => {
  const label = resolveWindowLabel();

  useEffect(() => {
    ensurePreferencesSynced();
    if (label === 'notch' || label === 'dock') {
      ensureLightShellSync();
    }
  }, [label]);

  if (label === 'dock') {
    return (
      <VisibilityPauseProvider windowLabel="dock">
        <AppDock />
      </VisibilityPauseProvider>
    );
  }

  if (label === 'notch') {
    return (
      <IPCBridgeProvider>
        <VisibilityPauseProvider windowLabel="notch">
          <AppNotch />
        </VisibilityPauseProvider>
      </IPCBridgeProvider>
    );
  }

  return (
    <IPCBridgeProvider>
      <VisibilityPauseProvider windowLabel="launcher">
        <LauncherStateProvider>
          <AppLauncher />
        </LauncherStateProvider>
      </VisibilityPauseProvider>
    </IPCBridgeProvider>
  );
};

const container = document.getElementById('root');
if (container === null) {
  throw new Error('[main] elemento #root non trovato in index.html');
}

createRoot(container).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
