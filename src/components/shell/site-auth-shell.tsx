import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';

import { PageContainer } from './page-container';
import { SiteFooter } from './site-footer';
import { SiteLogo } from './site-logo';

/**
 * Giriş, kayıt, doğrulama ve e-posta bağlantısı sayfalarının kabuğu (07 §3.2, WEB-094): ortada logo ve tek kart; yan
 * tanıtım paneli ve menü yok. Altbilgide yalnız hukuki bağlantılar (`SiteFooter variant="legal"`).
 */
export function SiteAuthShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="flex justify-center px-4 pt-8 sm:pt-12">
        <SiteLogo />
      </header>
      <PageContainer narrow className="flex-1 sm:py-6">
        <Card className="sm:p-8">{children}</Card>
      </PageContainer>
      <SiteFooter variant="legal" />
    </>
  );
}
