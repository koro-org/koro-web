import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell/page-container';
import { SiteFooter } from '@/components/shell/site-footer';
import { PublicBottomBar, PublicHeader } from '@/features/public/components/public-header';

/**
 * Public kabuk (07 §3.1, WEB-094): üst çubuk (oturuma göre menü), ortalı içerik, altbilgi, oturum açıkken mobil alt
 * çubuk. Sayfaların metadata'sı ve önbelleği kendilerinde (`'use cache'` veri katmanında); kişisel okuma yalnız üst ve
 * alt çubuğun `<Suspense>` deliklerinde.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <PageContainer footer area="genel" className="flex-1">
        {children}
      </PageContainer>
      <SiteFooter />
      <PublicBottomBar />
    </>
  );
}
