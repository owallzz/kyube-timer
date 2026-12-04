import { isTauri } from './platform';

/**
 * Auto-updates for the Tauri desktop app.
 *
 * Checks the `latest.json` attached to the newest published (non-pre-release)
 * GitHub Release; see `plugins.updater` in src-tauri/tauri.conf.json. Updates
 * are signature-verified by the Rust side before install. Nothing is installed
 * without the user clicking "Install & restart" in the toast.
 *
 * UI goes through the same window events as the PWA service worker:
 *   kyube:update-ready  → actionable "update available" toast (App.tsx)
 *   kyube:update-status → plain progress / error toast
 */

const FIRST_CHECK_DELAY_MS = 8_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export interface UpdateReadyDetail {
  reload: () => void;
  title?: string;
  description?: string;
  actionLabel?: string;
}

export interface UpdateStatusDetail {
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning';
}

type Update = Awaited<ReturnType<typeof import('@tauri-apps/plugin-updater').check>>;

let started = false;
let checking = false;
let installing = false;
let offeredVersion: string | null = null;

function emitStatus(detail: UpdateStatusDetail) {
  window.dispatchEvent(new CustomEvent<UpdateStatusDetail>('kyube:update-status', { detail }));
}

async function install(update: NonNullable<Update>) {
  if (installing) return;
  installing = true;
  try {
    emitStatus({ title: `Downloading Kyube Timer ${update.version}…` });
    await update.downloadAndInstall();
    // On Windows the installer closes the app itself; elsewhere restart into the new version.
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (err) {
    installing = false;
    offeredVersion = null; // offer it again on the next check
    emitStatus({
      title: 'Update failed',
      description: err instanceof Error ? err.message : String(err),
      variant: 'warning',
    });
  }
}

/** Returns the available version, or null when up to date. */
export async function checkForDesktopUpdate(options: { manual?: boolean } = {}): Promise<string | null> {
  if (!isTauri() || checking || installing) return null;
  checking = true;
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    if (!update) {
      if (options.manual) emitStatus({ title: 'Kyube Timer is up to date', variant: 'success' });
      return null;
    }
    if (options.manual || offeredVersion !== update.version) {
      offeredVersion = update.version;
      window.dispatchEvent(
        new CustomEvent<UpdateReadyDetail>('kyube:update-ready', {
          detail: {
            title: `Kyube Timer ${update.version} is available`,
            description: `You have ${update.currentVersion}. The app restarts after installing.`,
            actionLabel: 'Install & restart',
            reload: () => void install(update),
          },
        })
      );
    }
    return update.version;
  } catch (err) {
    // Offline, or no published release yet: stay quiet unless the user asked.
    if (options.manual) {
      emitStatus({
        title: 'Could not check for updates',
        description: err instanceof Error ? err.message : String(err),
        variant: 'warning',
      });
    }
    return null;
  } finally {
    checking = false;
  }
}

/** Starts background update checks. No-op outside the desktop app and in dev builds. */
export function startDesktopUpdater() {
  if (started || !isTauri() || import.meta.env.DEV) return;
  started = true;
  window.setTimeout(() => void checkForDesktopUpdate(), FIRST_CHECK_DELAY_MS);
  window.setInterval(() => void checkForDesktopUpdate(), CHECK_INTERVAL_MS);
}
