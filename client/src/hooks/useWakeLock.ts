import { useEffect } from 'react';

/**
 * Keeps mobile screens awake while an active Ludo match is in progress.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled && lock) {
          await lock.release();
        }
      } catch {
        // Ignore browser policy rejections (battery saver, unsupported context)
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (lock) {
        void lock.release().catch(() => {});
      }
    };
  }, [active]);
}
