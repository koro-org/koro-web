import type { ReactNode } from 'react';

/**
 * Sayfanın yerine geçen ekran (WEB-223; tamamlanamayan çıkış). Verilince kökteki `ScreenOutlet` sayfayı, kabuğu ve açık
 * katmanları ekrandan kaldırıp yalnız onu çizer. Kök her sayfaya indiği için ekranın kendisi burada içe aktarılmaz: onu
 * çağıran getirir. Ekran belgeyle yaşar; yalnız tam sayfa geçişiyle kapanır.
 */
let screen: ReactNode;
const listeners = new Set<() => void>();

export function takeOverScreen(next: ReactNode): void {
  screen = next;
  for (const listener of listeners) listener();
}

export const currentScreen = (): ReactNode => screen;

export function subscribeScreen(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Ekran dururken geri ve ileri tuşu Next'e ulaşmaz; yoksa yönlendirici önceki sayfanın adını yazar, sayfayı bellekten ya
 * da ağdan getirirdi. Next'in dinleyicisinden önce eklenmeli (`instrumentation-client.ts`): Chromium `window`
 * dinleyicilerini `capture`'a bakmadan ekleniş sırasıyla çağırıyor.
 */
export function holdHistoryDuringTakeover(): void {
  window.addEventListener(
    'popstate',
    (event) => {
      if (screen !== undefined) event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
