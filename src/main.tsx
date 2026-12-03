import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { App } from './App';

// Register offline-first PWA service worker with lifecycle hooks
const updateSW = registerSW({
  immediate: true,
  onOfflineReady() {
    window.dispatchEvent(new CustomEvent('kyube:offline-ready'));
  },
  onNeedRefresh() {
    window.dispatchEvent(
      new CustomEvent('kyube:update-ready', { detail: { reload: () => updateSW(true) } })
    );
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
