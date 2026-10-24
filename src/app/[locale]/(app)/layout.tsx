import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser olarak /giris'e yönlendirir; gerçek kontrol Go'da (401 → giriş). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
