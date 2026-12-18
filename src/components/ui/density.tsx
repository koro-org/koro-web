'use client';

import { createContext, type ReactNode, use } from 'react';

/**
 * Yoğunluk bağlamı (WEB-142): `data-density="panel"` DOM'dan kalıtılır, ama diyalog ve yan panel `<body>`'ye taşındığı
 * için kabuğun altında kalmaz ve site ölçüsünde (48/52 px) çizilirdi. `PanelShell` bağlamı verir; `SheetContent`,
 * `DialogContent` ve `AlertDialogContent` aynı özniteliği kendi köklerine yazar. Bağlam yoksa (site) hiçbir şey değişmez.
 */
type Density = 'panel' | undefined;

const DensityContext = createContext<Density>(undefined);

export function DensityProvider({ value, children }: { value: Density; children: ReactNode }) {
  return <DensityContext value={value}>{children}</DensityContext>;
}

export function useDensity(): Density {
  return use(DensityContext);
}
