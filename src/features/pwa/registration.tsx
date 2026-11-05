'use client';

import { useEffect } from 'react';

import { SERVICE_WORKER_PATH } from './files';

/**
 * Service worker kaydı (WEB-057; kök layout). Yalnız üretim derlemesinde: `next dev`'de paketler değişkendir ve
 * `localhost:3000`'de kalan bir kayıt başka yerel projelerin gezinmesini de yakalardı. Kayıt sayfa yüklendikten sonra,
 * hata sessiz (PWA olmadan site aynen çalışır). `enabled=false` (`KORO_SERVICE_WORKER=off`) → var olan kayıtlar
 * silinir. Bildirim izni istenmez (push WEB-058).
 */
export function ServiceWorkerRegistration({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    // Next derlemede sabitler; istemci bileşeninde ortam değişkeni değil derleme kipi okunur.
    // eslint-disable-next-line no-restricted-properties
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    if (!enabled) {
      void container
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .catch(() => {});
      return;
    }
    const register = () => {
      container
        .register(SERVICE_WORKER_PATH, { scope: '/', updateViaCache: 'none' })
        .catch(() => {});
    };
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, [enabled]);
  return null;
}
