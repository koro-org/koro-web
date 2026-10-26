import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SignedInShell } from '@/features/auth/components/signed-in-shell';
import { AppNav } from '@/features/me/components/app-nav';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir; gerçek kontrol Go'da (`getMe` 401 → giriş). Çerçeve (`SignedInShell`): üst şerit,
 * `StepUpProvider` (WEB-004), `TermsGate` (BE-118, WEB-007).
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return <SignedInShell nav={<AppNav />}>{children}</SignedInShell>;
}
