import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Kabukların içerik kabı: ortalı, en çok 72 rem, 16 px kenar boşluğu (360 px'de taşmaz). */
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
        'mx-auto w-full min-w-0 px-4 py-6 sm:py-8',
        narrow ? 'max-w-lg' : 'max-w-6xl',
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
