import { createContext, useContext } from 'react';

export const Shown = createContext(true);

/**
 * Whether the section this is rendered in is the one on show. A section that
 * has to move something on screen (scroll an item into view) can only do it
 * while shown, and waits on this to do it once it is again. Its effects run
 * after KeptPanel's own layout effect, so by then the scroll offsets are back.
 */
export function useKeptPanelShown(): boolean {
  return useContext(Shown);
}
