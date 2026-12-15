import { useEffect, useRef, type RefObject } from 'react';

import { useKeptPanelShown } from './keptPanelShown';

const ACTIVE = '.st-thumb.is-active';

/** True when the whole of `el` lies inside `box`'s visible area. */
export function isWithin(el: Element, box: Element): boolean {
  const a = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  return a.top >= b.top && a.bottom <= b.bottom;
}

/** Whether the user asked the system for less motion. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false);
}

/**
 * Keeps the active page's thumbnail on screen in a scrolling list.
 *
 * It acts only when the panel mounts, when it is shown again and when
 * `activeIndex` changes, never on a re-render, so it does not fight the user
 * scrolling the list themselves. On mount, and when the panel is shown again
 * after being kept hidden (see `KeptPanel`, which has put the saved scroll
 * offset back by then), it moves only if the thumbnail is not already fully
 * visible, and does so at once; the page may have changed while the list was
 * hidden, where scrolling does nothing. Afterwards it eases, unless the user
 * prefers reduced motion. `block: 'nearest'` means a thumbnail that is already
 * visible does not move at all.
 *
 * Attach the returned ref to the scroll container that holds the thumbnails.
 */
export function useScrollActiveIntoView<T extends HTMLElement>(activeIndex: number): RefObject<T | null> {
  const box = useRef<T>(null);
  const shown = useKeptPanelShown();
  /** Whether the previous run left the list on screen; false until the first one. */
  const wasShown = useRef(false);

  useEffect(() => {
    const arriving = !wasShown.current;
    wasShown.current = shown;
    // A hidden list cannot scroll; the run that shows it again does the work.
    if (!shown) return;
    const root = box.current;
    const el = root?.querySelector<HTMLElement>(ACTIVE);
    // jsdom has no scrollIntoView.
    if (!root || !el || typeof el.scrollIntoView !== 'function') return;
    if (arriving && isWithin(el, root)) return;
    el.scrollIntoView({ block: 'nearest', behavior: arriving || prefersReducedMotion() ? 'instant' : 'smooth' });
  }, [activeIndex, shown]);

  return box;
}
