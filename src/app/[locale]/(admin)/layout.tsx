import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Yönetim paneli. "Rol kontrollü layout" yalnız menü/UX içindir (GET /api/v1/me capabilities); yetki her uçta Go'da. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
