import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kabukların içerik kabı: geniş hâli site kabı `koro-kap` (WEB-107: en çok 1200 px içerik, yan boşluk 16 / 640 üstü
 * 24, üst çubuk ve altbilgiyle aynı hizada); dar hâli tek sütun form genişliği. 360 px'de taşmaz.
 */
export function PageContainer({
  children,
  narrow,
  className,
}: {
  children: ReactNode;
  /** Kimlik/e-posta sayfaları: tek sütun form genişliği. */
  narrow?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'min-w-0 py-6 sm:py-8',
        narrow ? 'mx-auto w-full max-w-lg px-4' : 'koro-kap',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Yan menülü panel düzeni (org ve yönetim panelleri): geniş ekranda solda menü sütunu, sağda içerik; dar ekranda menü
 * üstte (kendi açılır düğmesiyle, `NavDisclosure`), içerik altta.
 */
export function PanelFrame({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:items-start lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="min-w-0">{aside}</aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
