import { SERVICE_WORKER_PATH } from './files';

/*
 * Service worker'ın tarayıcı tarafı yardımcıları (WEB-057/058; `'use client'` dışında: kök layout'un kaydı ve web
 * push akışı ortak kullanır).
 */

/**
 * Service worker bu derlemede ve bu ayarla çalışır mı: yalnız üretim derlemesinde (`next dev`'de kayıt yok) ve acil
 * kapatma anahtarı açıkken (`KORO_SERVICE_WORKER`). Web push da buna bağlıdır (WEB-058).
 */
export function serviceWorkerAllowed(enabled: boolean): boolean {
  // Next derlemede sabitler; istemci bileşeninde ortam değişkeni değil derleme kipi okunur.
  // eslint-disable-next-line no-restricted-properties
  return enabled && process.env.NODE_ENV === 'production';
}

/** Kök kapsamlı kayıt (aynı betik, aynı seçenekler: kök layout ve web push'un "aç" düğmesi). */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(SERVICE_WORKER_PATH, {
    scope: '/',
    updateViaCache: 'none',
  });
}
