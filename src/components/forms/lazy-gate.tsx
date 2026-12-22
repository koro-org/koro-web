'use client';

import type { ComponentType } from 'react';

import { lazyForm } from './lazy-form';

/**
 * Kapı ekranının formu inemezse yerine çizilen hâli (WEB-214). Kapılar (koşul kabulü, doğum tarihi, kayıt bilgileri)
 * oturumlu her sayfanın kabuğundadır, ekranları nadiren çizilir; `next/dynamic` HTML'i sunucudan verir, formu çizilince
 * indirir. `React.lazy` başarısız inişi hatırlar: içerik örtülü kalır, okur hatayı ve "Tekrar dene"yi görür.
 *
 * `dynamic`'e `loading` verilmez: o `<Suspense>` sınırıyla React ekranı belgeye gizli yazar, önce "Yükleniyor" görünür
 * (JS kapalıyken hep o kalır), sonra ekran gelip altlığı iter. Sınır olmayınca ekran belgede hazırdır; sayfanın
 * hidrasyonu, formlar kabukla inerken olduğu gibi, form parçasını bekler.
 *
 * Kullanım: `dynamic(() => import('./x').then(pick).catch(lazyGateRetry('x', () => import('./x').then(pick))))`
 * (`import()` çağrının içinde yazılı kalır: Next önden yüklenecek parçayı oradan bulur.)
 */
export function lazyGateRetry<P extends object>(
  name: string,
  load: () => Promise<ComponentType<P>>,
): () => ComponentType<P> {
  return () => lazyForm<P>({ name, load, fallback: (status) => <main id="main">{status}</main> });
}
