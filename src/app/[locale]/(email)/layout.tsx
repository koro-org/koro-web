import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/**
 * E-posta bağlantılarının oturumsuz hedefleri (WEB-037: abonelikten çıkma). Belirteç yolda olduğu için arama
 * motoruna kapalı ve `Referer` göndermez: başlık `next.config.ts` (`UNSUBSCRIBE_HEADER_RULES`), belge içi politika bu
 * meta (önündeki bir vekil başlığı değiştirse de tarayıcı sayfadan çıkan isteklere `Referer` koymaz).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
