import React from 'react';
import AppLauncher from './AppLauncher';

/**
 * Legacy root component preserved for backwards compatibility.
 * Production dual-window mounting is managed directly in src/main.tsx via AppLauncher & AppNotch.
 */
export const App: React.FC = () => {
  return <AppLauncher />;
};

export default App;
