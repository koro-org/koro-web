import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

/**
 * Sayfa başındaki geri bağlantısı (koro-design S1 `koro-detay__geri`): sol ok + üst sayfanın adı ("Biletler",
 * "Profil"); 44 px dokunma alanı, altı çizgisiz, üzerine gelince çizgili.
 */
export function GeriBaglanti({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="my-3">
      <Link
        href={href}
        className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-foreground no-underline hover:underline"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4.5" />
        {children}
      </Link>
    </p>
  );
}
