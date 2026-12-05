/**
 * True when the app is running inside the Tauri desktop shell.
 * Tauri v2 injects `window.__TAURI_INTERNALS__` before any page script runs.
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
