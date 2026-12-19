import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SiteAuthShell } from '@/components/shell/site-auth-shell';

/**
 * Dışarıdan bağlantıyla açılan oturumsuz sayfalar (WEB-037: abonelikten çıkma; WEB-152: Instagram veri silme, kuralları
 * `instagram/proxy-rules.ts`). Abonelikten çıkmada belirteç yolda olduğu için arama
 * motoruna kapalı ve `Referer` göndermez: başlık `next.config.ts` (`UNSUBSCRIBE_HEADER_RULES`), belge içi politika bu
 * meta (önündeki bir vekil başlığı değiştirse de tarayıcı sayfadan çıkan isteklere `Referer` koymaz). Kabuk: kimlik
 * sayfalarınınki (ortada logo ve tek kart, hukuki altbilgi; WEB-094).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteAuthShell>{children}</SiteAuthShell>;
}
