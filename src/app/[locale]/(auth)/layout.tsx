import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Giriş/kayıt/doğrulama. Arama motoruna kapalı. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
