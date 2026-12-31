import { useEffect } from 'react';

let activeLockCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

/**
 * Reference-counted body scroll lock safe for stacked modals, bottom sheets,
 * and fullscreen overlays (prevents iOS/Android background scroll bleed and
 * guarantees scroll is restored even when nested modals close out of order).
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;

    const { body, documentElement } = document;
    if (activeLockCount === 0) {
      savedBodyOverflow = body.style.overflow;
      savedHtmlOverflow = documentElement.style.overflow;
      body.style.overflow = 'hidden';
      documentElement.style.overflow = 'hidden';
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        body.style.overflow = savedBodyOverflow;
        documentElement.style.overflow = savedHtmlOverflow;
        savedBodyOverflow = '';
        savedHtmlOverflow = '';
      }
    };
  }, [locked]);
}
