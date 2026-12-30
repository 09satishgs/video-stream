export type SpatialDirection = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE_SELECTOR = [
  '[data-tv-focusable="true"]:not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  'button:not([disabled]):not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  'a[href]:not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  'input:not([disabled]):not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  'select:not([disabled]):not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  '[role="button"]:not([aria-disabled="true"]):not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  '[role="menuitem"]:not([aria-disabled="true"]):not([tabindex="-1"]):not([data-tv-unfocusable="true"])',
  '[tabindex="0"]:not([data-tv-unfocusable="true"])',
].join(', ');

function getSearchRoot(): ParentNode {
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"], [role="menu"], .MuiDrawer-paper'
    )
  ).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });

  if (overlays.length > 0) {
    return overlays[overlays.length - 1];
  }
  return document;
}

export function getFocusableElements(): HTMLElement[] {
  const root = getSearchRoot();
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

export function moveSpatialFocus(dir: SpatialDirection): HTMLElement | null {
  const elements = getFocusableElements();
  if (elements.length === 0) return null;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !elements.includes(active)) {
    const mainEl = document.querySelector('main');
    const firstInMain = mainEl
      ? elements.find((el) => mainEl.contains(el))
      : undefined;
    const initial = firstInMain ?? elements[0];
    initial.focus();
    initial.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return initial;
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
    return best;
  }

  return null;
}

export function activateFocusedElement(): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body) return false;
  const elements = getFocusableElements();
  if (!elements.includes(active)) return false;
  active.click();
  return true;
}
