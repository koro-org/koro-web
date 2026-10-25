import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SessionBar } from '@/features/auth/components/session-bar';
import { AppNav } from '@/features/me/components/app-nav';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir; gerçek kontrol Go'da (`getMe` 401 → giriş). Üst şerit yalnız gösterimdir.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return (
    <>
      <SessionBar />
      <AppNav />
      {children}
    </>
  );
}
