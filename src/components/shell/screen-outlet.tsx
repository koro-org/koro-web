'use client';

import { type ReactNode, useSyncExternalStore } from 'react';

import { currentScreen, subscribeScreen } from '@/lib/screen-takeover';

/** Kök düzende bütün sayfayı sarar: yerine geçen ekran varsa yalnız onu çizer (`lib/screen-takeover.ts`). */
export function ScreenOutlet({ children }: { children: ReactNode }) {
  const screen = useSyncExternalStore(subscribeScreen, currentScreen, () => undefined);
  return screen ?? children;
}
