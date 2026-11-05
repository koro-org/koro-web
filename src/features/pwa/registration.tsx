'use client';

import { useEffect } from 'react';

import { registerServiceWorker, serviceWorkerAllowed } from './worker';

/**
 * Service worker kaydı (WEB-057; kök layout). Yalnız üretim derlemesinde: `next dev`'de paketler değişkendir ve
 * `localhost:3000`'de kalan bir kayıt başka yerel projelerin gezinmesini de yakalardı. Kayıt sayfa yüklendikten sonra,
 * hata sessiz (PWA olmadan site aynen çalışır). `enabled=false` (`KORO_SERVICE_WORKER=off`) → var olan kayıtlar
 * silinir. Bildirim izni burada istenmez: web push yalnız kullanıcı düğmeye basınca açılır (`features/web-push`, WEB-058).
 */
export function ServiceWorkerRegistration({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    // Üretim derlemesi mi (anahtardan bağımsız: kapalıysa da kayıtlar silinsin).
    if (!serviceWorkerAllowed(true) || !('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    if (!enabled) {
      void container
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .catch(() => {});
      return;
    }
    const register = () => {
      registerServiceWorker().catch(() => {});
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
