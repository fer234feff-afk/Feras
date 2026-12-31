import { useEffect } from 'react';
import { hapticSelection } from '../../utils/haptics';

const INTERACTIVE_SELECTOR =
  'button:not(:disabled):not([aria-disabled="true"]), [role="button"]:not([aria-disabled="true"]), a[href]';

export function GlobalTapFeedback() {
  useEffect(() => {
    const reducedMotion = () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || reducedMotion()) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const el = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!el || el.hasAttribute('data-no-ripple')) return;
      if (el.matches('input, textarea, select, canvas')) return;

      const rect = el.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12) return;
      // Skip giant full-screen overlays / backdrop containers
      if (rect.height > 180 && rect.width > 260) return;

      // Crisp iOS-style tactile micro-compression (zero DOM node thrash / zero ripple lag)
      if (!el.classList.contains('public-id-glow') && typeof el.animate === 'function') {
        hapticSelection();
        el.animate(
          [
            { scale: '1', opacity: '1' },
            { scale: rect.width > 200 ? '0.978' : '0.945', opacity: '0.88', offset: 0.28 },
            { scale: '1', opacity: '1' },
          ],
          {
            duration: 240,
            easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
          }
        );
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    };
  }, []);

  return null;
}
