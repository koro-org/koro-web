'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Yan menünün daralma tercihi (07 §3.3: "ikonlara daralır, durum çerezde"). Oturum ya da kişisel veri değil, yalnız
 * görünüm tercihi: `koro_panel_menu=dar`, bir yıl, `SameSite=Lax`. Sunucu çerezi okumaz (mimari kural: `cookies()`
 * yok), bu yüzden sunucu her zaman geniş menü çizer, tercih hidrasyondan sonra uygulanır. Kabuk düzeni (layout)
 * gezinmede yeniden kurulmadığından titreme yalnız tam sayfa açılışında ve yalnız daraltmış kişide olur.
 */
export const PANEL_MENU_COOKIE = 'koro_panel_menu';
const NARROW = 'dar';
const ONE_YEAR = 60 * 60 * 24 * 365;

const listeners = new Set<() => void>();

export function readCollapsed(cookie: string): boolean {
  return cookie.split(';').some((part) => part.trim() === `${PANEL_MENU_COOKIE}=${NARROW}`);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return readCollapsed(document.cookie);
}

function serverSnapshot() {
  return false;
}

export function usePanelCollapsed(): [boolean, (collapsed: boolean) => void] {
  const collapsed = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const set = useCallback((next: boolean) => {
    document.cookie = next
      ? `${PANEL_MENU_COOKIE}=${NARROW}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`
      : `${PANEL_MENU_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    for (const listener of listeners) listener();
  }, []);
  return [collapsed, set];
}
