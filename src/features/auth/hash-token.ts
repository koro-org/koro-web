'use client';

import { useSyncExternalStore } from 'react';

/**
 * E-posta bağlantılarındaki tek kullanımlık belirteç (Go `internal/platform/applink`):
 * `<site><yol>#token=<belirteç>`. Belirteç URL **parçasındadır**: tarayıcı onu sunucuya, loglara ya da Referer'a
 * göndermez; bağlantıyı açmak hiçbir şeyi tüketmez. Sayfa belirteci parçadan okur ve yalnız kullanıcı düğmeye
 * basınca ilgili onay ucuna POST eder (önizleme/tarayıcı botları belirteci harcamasın).
 * Belirteç olduğu gibi taşınır (çözülmez, değiştirilmez); başarıdan sonra adres çubuğundan silinir.
 */
export function readHashToken(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const token = params.get('token');
  return token ? token : null;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** Sunucuda ve hidrasyonda `undefined` (henüz okunmadı), sonra belirteç ya da `null`. */
export function useHashToken(): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => readHashToken(window.location.hash),
    () => undefined,
  );
}

/** Belirteci adres çubuğundan ve geçmiş kaydından siler (sayfa yenilenmez). */
export function clearHashToken(): void {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
}
