import { useEffect } from 'react';

export interface TvNavigationOptions {
  enabled: boolean;
  onBack?: () => void;
  selector?: string;
}

const DEFAULT_SELECTOR =
  '[data-tv-focusable="true"], button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]';

export function useTvNavigation({
  enabled,
  onBack,
  selector = DEFAULT_SELECTOR,
}: TvNavigationOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const getFocusable = (): HTMLElement[] => {
      return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && el.offsetParent !== null;
      });
    };

    const moveFocus = (dir: 'up' | 'down' | 'left' | 'right') => {
      const elements = getFocusable();
      if (elements.length === 0) return;

      const active = document.activeElement as HTMLElement | null;
      if (!active || !elements.includes(active)) {
        elements[0].focus();
        elements[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }

      const aRect = active.getBoundingClientRect();
      const aCx = aRect.left + aRect.width / 2;
      const aCy = aRect.top + aRect.height / 2;

      let best: HTMLElement | null = null;
      let bestScore = Infinity;

      for (const el of elements) {
        if (el === active) continue;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;

        const dx = cx - aCx;
        const dy = cy - aCy;

        let isCandidate = false;
        let primary = 0;
        let secondary = 0;

        if (dir === 'right' && dx > 8) {
          isCandidate = true;
          primary = dx;
          secondary = Math.abs(dy);
        } else if (dir === 'left' && dx < -8) {
          isCandidate = true;
          primary = -dx;
          secondary = Math.abs(dy);
        } else if (dir === 'down' && dy > 8) {
          isCandidate = true;
          primary = dy;
          secondary = Math.abs(dx);
        } else if (dir === 'up' && dy < -8) {
          isCandidate = true;
          primary = -dy;
          secondary = Math.abs(dx);
        }

        if (!isCandidate) continue;
        const score = primary + secondary * 2.5;
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }

      if (best) {
        best.focus();
        best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveFocus('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveFocus('down');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveFocus('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveFocus('right');
      } else if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack') {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (e.key === 'Backspace' && (tag === 'input' || tag === 'textarea')) return;
        if (onBack) {
          e.preventDefault();
          onBack();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onBack, selector]);
}
