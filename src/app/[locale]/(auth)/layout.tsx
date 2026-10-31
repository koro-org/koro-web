import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell/page-container';
import { SiteHeader } from '@/components/shell/site-header';

/** Giriş/kayıt/doğrulama. Arama motoruna kapalı. Kabuk: yalnız marka + dar tek sütun (WEB-048). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <PageContainer narrow>{children}</PageContainer>
    </>
  );
}
