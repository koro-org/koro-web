import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kabukların içerik kabı: geniş hâli site kabı `koro-kap` (WEB-107: en çok 1200 px içerik, yan boşluk 16 / 640 üstü
 * 24, üst çubuk ve altbilgiyle aynı hizada); dar hâli tek sütun form genişliği. 360 px'de taşmaz.
 */
export function PageContainer({
  children,
  narrow,
  footer,
  memberArea,
  className,
}: {
  children: ReactNode;
  /** Kimlik/e-posta sayfaları: tek sütun form genişliği. */
  narrow?: boolean;
  /**
   * Altında site altbilgisi var (`SiteFooter`): alt dolgu yok, içerik–altbilgi aralığı yalnız altbilginin 64 px üst
   * boşluğu (koro-design `koro-altbilgi` `margin-top: 64px`; WEB-123: dolgu + boşluk 24–32 px fazla açıyordu).
   */
  footer?: boolean;
  /** Kişisel alan (`(app)`): JavaScript'siz okurda geç gelen parçaların yeri (`globals.css`, WEB-220). */
  memberArea?: boolean;
  className?: string;
}) {
  return (
    <div
      data-kisisel-alan={memberArea ? '' : undefined}
      className={cn(
        'min-w-0 pt-6 sm:pt-8',
        !footer && 'pb-6 sm:pb-8',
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
