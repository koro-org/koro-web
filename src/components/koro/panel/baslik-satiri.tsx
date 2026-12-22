import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Metin içi bağlantı (prototip `p4-geri`, "İade talebi oluştur"): mor, altı çizili. */
export const baglantiClassName =
  'inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8';

/**
 * Başlık satırının görünümü (`p1-baslik-satiri`): h1 solda, araçlar sağda; dar ekranda alta kırılır. Yükseklik
 * düğmeninki kadardır: eylemi olan ve olmayan sayfada altındaki içerik aynı yerden başlar (WEB-193). Sayfalar bunu
 * doğrudan değil `PanelBaslik` ile kullanır (sekme sayfasında bölüm başlığı ve şerit, WEB-166).
 */
export function BaslikSatiri({
  children,
  sag,
  yardim,
  cip,
  id,
  kucuk = false,
}: {
  children: ReactNode;
  sag?: ReactNode;
  /** Başlığın hemen yanındaki simge (sayfa açıklaması). */
  yardim?: ReactNode;
  /** Başlığın yanındaki çip (tür, durum); uzun başlıkta altına iner, başlığı daraltmaz (WEB-206). */
  cip?: ReactNode;
  id?: string;
  /** Bölüm boyu (18/26): üstünde kaydın kendi başlığı var. */
  kucuk?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div
        className={cn(
          'flex min-w-0 items-center gap-1',
          cip && 'flex-wrap gap-x-3 gap-y-2',
          !kucuk && 'min-h-11 lg:min-h-9',
        )}
      >
        <h1
          id={id}
          className={cn(
            'm-0 flex min-w-0 flex-wrap items-center gap-3',
            kucuk ? 'panel-baslik-2' : 'panel-baslik-1',
          )}
        >
          {children}
        </h1>
        {cip}
        {yardim}
      </div>
      {sag ? <div className="flex flex-wrap items-center gap-3">{sag}</div> : null}
    </div>
  );
}
