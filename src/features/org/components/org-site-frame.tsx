import type { ReactNode } from 'react';

import { SiteLogo } from '@/components/shell/site-logo';
import { LogoutLink } from '@/features/auth/components/logout-button';
import { SignedInGates, SignedInShell } from '@/features/auth/components/signed-in-shell';

import { OrgAreaNav } from './org-area-nav';

/**
 * Kurum panelinin dışındaki `(org)` sayfalarının çerçevesi (WEB-096): seçici sayfaları (`/kulup`, `/sirket`,
 * `/universite`) oturumlu site üst çubuğuyla çizilir; kurum paneli `OrgShell`'dedir.
 */
export function OrgSiteFrame({ children }: { children: ReactNode }) {
  return <SignedInShell nav={<OrgAreaNav />}>{children}</SignedInShell>;
}

/**
 * Şirket kaydının yalın çerçevesi (koro-design `basvuru.html` `p5-ust`, koro-design#3 D12): 720 px şeritte solda logo,
 * sağda "Çıkış yap"; menü, zil ve hesap menüsü yok. Oturumlu kapılar (`SignedInGates`) aynen;
 * içerik kabı burada, kapı ekranları da (koşul kabulü, doğum tarihi) aynı boşlukla çizilir.
 */
export function OrgPlainFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-180 items-center justify-between gap-4 px-5 py-2">
          <SiteLogo className="[&>svg]:h-5.5" />
          <LogoutLink />
        </div>
      </header>
      <div className="mx-auto w-full max-w-180 px-5 py-8">
        <SignedInGates>{children}</SignedInGates>
      </div>
    </>
  );
}
