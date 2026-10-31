import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell/page-container';
import { PublicHeader } from '@/features/public/components/public-header';

/**
 * Public kabuk (WEB-048): keşif gezinmesi + hesap bağlantıları, ortalı içerik. Sayfaların metadata'sı ve önbelleği
 * kendilerinde (`'use cache'` veri katmanında); düzen kişisel veri okumaz.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <PageContainer>{children}</PageContainer>
    </>
  );
}
