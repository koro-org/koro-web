import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

/** Bölüm başlığı (koro-design S1 `koro-bolum__baslik`): 24 px, 1024 px üstünde 32 px. */
export const SECTION_TITLE =
  'mt-0 mb-5 text-2xl leading-[30px] font-bold tracking-[-0.02em] lg:text-[32px] lg:leading-[38px] lg:tracking-[-0.025em]';

/** Sayfanın başındaki geri bağlantısı (S1 `koro-detay__geri`). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="mt-0 mb-3">
      <Link
        href={href}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full text-[15px] font-semibold text-foreground no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4.5" />
        {children}
      </Link>
    </p>
  );
}
