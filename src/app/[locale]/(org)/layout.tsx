import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Organizasyon panelleri (kulüp, şirket, üniversite; WEB-010). Kişisel veri: noindex. Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir. Üyelik/rol kontrolü Go'da (`authz.Can`); burada yok. Kabuk alt düzende (WEB-096): kurum
 * paneli `[org]/layout.tsx` → `OrgShell` (`PanelShell`), seçici sayfaları `OrgSiteFrame` (`SignedInShell`), şirket
 * kaydı `OrgPlainFrame` (yalın çubuk, D12). Hepsi `StepUpProvider`, `TermsGate` ve `BirthDateGate` içinde çizer.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return <NextIntlClientProvider>{children}</NextIntlClientProvider>;
}
