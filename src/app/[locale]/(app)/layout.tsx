import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell/page-container';
import { SiteFooter } from '@/components/shell/site-footer';
import { SignedInGates } from '@/features/auth/components/signed-in-shell';
import { SignedInSiteHeader, SiteBottomBarFor } from '@/features/auth/components/site-chrome';
import { PanelMessages } from '@/i18n/panel-messages';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir; gerçek kontrol Go'da (`getMe` 401 → giriş). Kabuk ana siteninkidir (07 §3.1, WEB-094):
 * oturumlu üst çubuk, altbilgi, mobil alt çubuk. İçerik ortak kapıların içinde (`SignedInGates`); gezinme ve çıkış
 * kapıların dışında (kabul ekranında ve istemlerde de görünür).
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return (
    <PanelMessages>
      <SignedInSiteHeader />
      <PageContainer footer area="kisisel" className="flex-1">
        <SignedInGates>{children}</SignedInGates>
      </PageContainer>
      <SiteFooter slogan={false} />
      <SiteBottomBarFor />
    </PanelMessages>
  );
}
