import { useTranslations } from 'next-intl';
import { type ReactNode, useId } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

/**
 * Grafik ilkelleri (koro-design `prototipler/ortak/proto.css` §10 `koro-grafik*`; brief 04 §6). Ortak kurallar:
 * değer her zaman yazılır, renk tek başına anlam taşımaz, her grafiğin altında "Tablo olarak gör" vardır, eşik altı
 * ("10’dan az") taralı çizilir. Renkler `globals.css`'teki öneri paletinden (`--veri-*`, `--sirali-*`, WEB-107);
 * genişlik `koro-oran-N` sınıfıyla (`oran.ts`). Satır içi `style` yok (CSP).
 */

/** Eşik altı çubuğun dokusu (prototip `--esik-alti`): 135° tarama + çerçeve, en az 18 px. */
export const esikAltiDokusu =
  'min-w-[18px] bg-[repeating-linear-gradient(135deg,var(--veri-esik)_0_1.5px,transparent_1.5px_5px)] shadow-[inset_0_0_0_1px_var(--veri-esik)]';

/** Grafik kabı (`koro-grafik`): `<figure>` + başlık + grafik + not + tablo; dar kapta (≤ 560 px) satırlar ikiye kırılır. */
export function Grafik({
  baslik,
  baslikGizli = false,
  not,
  tablo,
  className,
  children,
}: {
  /** `<figcaption>`; kart içinde cümle zaten anlatıyorsa `baslikGizli` (yalnız ekran okuyucu). */
  baslik?: ReactNode;
  baslikGizli?: boolean;
  /** Grafiğin altındaki küçük not ("Çubuk boyu temsilidir."). */
  not?: ReactNode;
  tablo?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  // `<figcaption>` adı her ekran okuyucuda figüre geçmez: `aria-labelledby` ile açıkça bağlanır.
  const baslikId = useId();
  return (
    <figure
      aria-labelledby={baslik ? baslikId : undefined}
      className={cn('@container flex min-w-0 flex-col gap-3', className)}
    >
      {baslik ? (
        <figcaption
          id={baslikId}
          className={cn('text-[15px] leading-[22px] font-semibold', baslikGizli && 'sr-only')}
        >
          {baslik}
        </figcaption>
      ) : null}
      {children}
      {not ? <p className="m-0 text-xs text-muted-foreground">{not}</p> : null}
      {tablo}
    </figure>
  );
}

export type GrafikTablosuSatiri = { ad: ReactNode; degerler: readonly ReactNode[] };

/**
 * "Tablo olarak gör" (`koro-grafik__tablo`): JS'siz `<details>`; ilk sütun satır başlığı, kalanlar sayı (sağa yaslı).
 * Dar ekranda, üç ve daha çok sayı sütununda da dar kartta, `Table` satırı karta döner; hücre etiketi sütun başlığıdır.
 */
export function GrafikTablosu({
  baslik,
  sutunlar,
  satirlar,
}: {
  /** Gizli tablo başlığı (`<caption>`, yalnız ekran okuyucu). */
  baslik?: string;
  /** İlk sütun ad, kalanlar değer sütunları (`degerler` ile aynı sırada). */
  sutunlar: readonly [string, ...string[]];
  satirlar: readonly GrafikTablosuSatiri[];
}) {
  const t = useTranslations('koro.grafik');
  const [adSutunu, ...degerSutunlari] = sutunlar;
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-[13px] font-semibold text-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring group-open:mb-2 lg:min-h-8">
        {t('tabloOlarakGor')}
      </summary>
      {/* Üç ve daha çok sayı sütunu dar kartta sığmaz: görünüm kartın genişliğine bakar (WEB-206). */}
      <div
        {...(degerSutunlari.length > 2 && { 'data-tablo-kap': '', className: '@container/tablo' })}
      >
        <Table className="mb-0">
          {baslik ? <TableCaption className="sr-only">{baslik}</TableCaption> : null}
          <TableHead>
            <tr>
              <TableHeader>{adSutunu}</TableHeader>
              {degerSutunlari.map((sutun) => (
                <TableHeader key={sutun} className="text-end tablo:panel:whitespace-normal">
                  {sutun}
                </TableHeader>
              ))}
            </tr>
          </TableHead>
          <TableBody>
            {satirlar.map((satir, i) => (
              <TableRow key={i}>
                <TableRowHeader className="font-normal tablo:panel:h-10">{satir.ad}</TableRowHeader>
                {satir.degerler.map((deger, j) => (
                  <TableCell
                    key={j}
                    label={degerSutunlari[j]}
                    className="tabular-nums tablo:text-end tablo:whitespace-nowrap tablo:panel:h-10"
                  >
                    {deger}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}

/** Grafiğin yükleniyor hâli (prototip `p2-kart--iskelet` grafik sütunu): üç çizgi; kabı `aria-busy` taşır. */
export function GrafikIskelet({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-3', className)}>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-full" />
    </div>
  );
}
