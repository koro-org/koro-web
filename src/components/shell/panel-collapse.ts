'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { panelMenuCookie, parsePanelMenuCookie } from './panel-menu';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return parsePanelMenuCookie(document.cookie);
}

/**
 * Yan menü daraltılmış mı ve tercihi değiştiren işlev (çerez: `panel-menu.ts`). `initial` sunucunun isteğin çerezinden
 * okuduğu değerdir: yalnız sunucu çizimi ve hidrasyon kullanır, sonrası tarayıcının çerezinden.
 */
export function usePanelCollapsed(initial: boolean): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, snapshot, () => initial);
  const set = useCallback((next: boolean) => {
    document.cookie = panelMenuCookie(next);
    for (const listener of listeners) listener();
  }, []);
  return [collapsed, set];
}
