'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { hasPlainCookie } from '@/lib/site-cookie';

import { PANEL_MENU_COOKIE, panelMenuCookies, parsePanelMenuCookie } from './panel-menu';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return parsePanelMenuCookie(document.cookie);
}

const isHttps = () => window.location.protocol === 'https:';

function write(collapsed: boolean) {
  for (const line of panelMenuCookies(collapsed, isHttps())) document.cookie = line;
}

/**
 * Yan menü daraltılmış mı ve tercihi değiştiren işlev (çerez: `panel-menu.ts`). `initial` sunucunun isteğin çerezinden
 * okuduğu değerdir: yalnız sunucu çizimi ve hidrasyon kullanır, sonrası tarayıcının çerezinden. Eski adlı çerez açılışta
 * yeni ada taşınır (WEB-223).
 */
export function usePanelCollapsed(initial: boolean): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, snapshot, () => initial);
  const set = useCallback((next: boolean) => {
    write(next);
    for (const listener of listeners) listener();
  }, []);
  useEffect(() => {
    if (isHttps() && hasPlainCookie(document.cookie, PANEL_MENU_COOKIE)) write(snapshot());
  }, []);
  return [collapsed, set];
}
