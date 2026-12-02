import type { ReactNode } from 'react';

import { UcSes } from '@/components/ui/uc-ses';
import { cn } from '@/lib/utils';

import { KoroSayfalar } from './koro-isaret';

/**
 * Ana sitenin boş durumu (koro-design `BosDurum`, 07 §4.10, AS §5.3): olgu (tek kısa cümle, nokta ile biter) ve tek
 * sonraki adım; özür, ünlem, illüstrasyon yok. İki hal:
 * - `start` (henüz yok): kesik çizgili üç ses. "Henüz etkinlik yok." + [Kulüpleri keşfet]
 * - `no-results` (filtre/arama boş): başsız iki sayfa. "Bu filtrelere uyan etkinlik yok." + [Filtreleri temizle]
 * Görsel süstür. Hata için kullanılmaz (`Notice`/toast). Panelin tablo içi boş durumu `components/ui` `EmptyState`.
 */
export function BosDurum({
  kind,
  title,
  description,
  action,
  className,
}: {
  kind: 'start' | 'no-results';
  title: ReactNode;
  /** Yalnız gerekirse: neden boş olduğunu ve ne yapılacağını söyler (DS). Liste sayfalarında genelde yok. */
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="bos-durum"
      data-kind={kind}
      className={cn(
        'flex flex-col items-center gap-4 rounded-koro-kart bg-muted px-6 py-8 text-center sm:px-8',
        className,
      )}
    >
      {kind === 'start' ? <UcSes empty size="sm" /> : <KoroSayfalar className="w-16" />}
      <p className="m-0 text-xl font-bold tracking-[-0.015em]">{title}</p>
      {description ? (
        <p className="m-0 max-w-[280px] text-[15px] leading-normal text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div>{action}</div> : null}
    </div>
  );
}
