import { CircleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { UcSes } from '@/components/ui/uc-ses';
import { cn } from '@/lib/utils';

import { KoroSayfalar } from './koro-isaret';

/**
 * Ana sitenin boş ve hata durumu (koro-design `BosDurum` / `koro-bos`, S1 `koro-bos--hata`; WEB-107): açık mavi
 * kutuda görsel, olgu (tek kısa cümle, nokta ile biter) ve tek sonraki adım; özür, ünlem, illüstrasyon yok. Üç hâl:
 * - `start` (henüz yok): kesik çizgili üç ses (96 px). "Henüz etkinlik yok." + [Kulüpleri keşfet]
 * - `no-results` (filtre/arama boş): başsız iki sayfa. "Bu filtrelere uyan etkinlik yok." + [Filtreleri temizle]
 * - `error` (bölüm yüklenemedi, A.5 "Bölüm hatası"): 40 px hata ikonu, `role="alert"`, "Yüklenemedi." +
 *   [Tekrar dene] (`errorPages.section`; düğme çağıranın: sunucuda yeniden yükleme bağlantısı ya da istemci düğmesi).
 * Görsel süstür. Başlık `p` (sayfanın başlık düzenini bozmaz).
 * Panelin tablo içi boş durumu `components/ui` `EmptyState`.
 */
export function BosDurum({
  kind,
  title,
  description,
  action,
  className,
}: {
  kind: 'start' | 'no-results' | 'error';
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
      role={kind === 'error' ? 'alert' : undefined}
      className={cn(
        'flex flex-col items-center gap-4 rounded-koro-kart bg-muted px-7.5 py-8.5 text-center text-foreground',
        className,
      )}
    >
      {kind === 'start' ? (
        <UcSes empty className="w-24" />
      ) : kind === 'no-results' ? (
        <KoroSayfalar className="w-24" />
      ) : (
        <CircleAlertIcon aria-hidden="true" className="size-10 text-destructive" />
      )}
      <p className="m-0 text-xl font-bold tracking-[-0.015em]">{title}</p>
      {description ? (
        <p className="m-0 max-w-70 text-[15px] leading-normal text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
