import { useEffect } from 'react';

export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let active = true;

    const acquire = async () => {
      try {
        if (!active || document.visibilityState !== 'visible') return;
        sentinel = await navigator.wakeLock.request('screen');
      } catch {
        // Wake lock may be denied by battery saver or browser policy
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };

    acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      sentinel?.release().catch(() => {});
    };
  }, [enabled]);
}
