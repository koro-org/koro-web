import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SiteAuthShell } from '@/components/shell/site-auth-shell';

/** Giriş/kayıt/doğrulama. Arama motoruna kapalı. Kabuk: ortada logo ve tek kart (07 §3.2, WEB-094). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteAuthShell>{children}</SiteAuthShell>;
}
