import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SignedInShell } from '@/features/auth/components/signed-in-shell';
import { OrgAreaNav } from '@/features/org/components/org-area-nav';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Organizasyon panelleri (kulüp, şirket, üniversite; WEB-010). Kişisel veri: noindex. Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir. Üyelik/rol kontrolü Go'da (`authz.Can`); burada yok. `SignedInShell`: `StepUpProvider`
 * ve `TermsGate` org panellerinde de çalışır.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return <SignedInShell nav={<OrgAreaNav />}>{children}</SignedInShell>;
}
