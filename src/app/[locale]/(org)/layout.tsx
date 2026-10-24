import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Organizasyon panelleri (kulüp, şirket, üniversite). Üyelik/rol kontrolü Go'da (authz.Can); burada yok. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
