import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { App } from './App';
import { isTauri } from './lib/platform';
import { TITLEBAR_HEIGHT, TitleBar } from './components/TitleBar';

if (isTauri()) {
  // The desktop build ships its assets inside the binary and updates through new
  // releases, so a service worker adds nothing and would only pin stale caches
  // (and custom schemes like tauri:// don't support SW registration anyway).
  // Clean up any worker left from an older build just in case.
  navigator.serviceWorker
    ?.getRegistrations()
    .then((regs) => regs.forEach((r) => r.unregister()))
    .catch(() => {});
} else {
  // Register offline-first PWA service worker with lifecycle hooks
  import('virtual:pwa-register').then(({ registerSW }) => {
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
  });
}

const desktop = isTauri();
if (desktop) {
  document.documentElement.classList.add('has-titlebar');
  document.documentElement.style.setProperty('--titlebar-height', `${TITLEBAR_HEIGHT}px`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {desktop ? (
      <div className="h-full flex flex-col">
        <TitleBar />
        <div className="flex-1 min-h-0">
          <App />
        </div>
      </div>
    ) : (
      <App />
    )}
  </StrictMode>
);
