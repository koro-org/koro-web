import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { esikAltiDokusu, Grafik } from './grafik';
import { ESIK_ALTI_ORANI, oranSinifi } from './oran';

export type IzSatiri = {
  anahtar: string;
  ad: string;
  /** Verilirse bütün satır bu sayfaya gider; bağlantının adı satırın adıdır. */
  href?: string;
  /** Adın sağındaki değer ("52 / 80"). */
  deger: ReactNode;
  /** Değerden sonra koyu yazılan yüzde. */
  yuzde?: string;
  /** Çubuk: açık renkli iz (kayıt) ve üstündeki dolu bölüm (gelen; `null` = eşik altı, taralı). Yoksa çizilmez. */
  cubuk?: { iz: number; dolu: number | null; etiket: string };
};

/** Kayıt izi + dolu çubuk (prototip `s2-giris__iz`): ortak ölçek `max`; eşik altı dolu bölüm taralı, sabit boy. */
function Iz({
  iz,
  dolu,
  etiket,
  max,
}: {
  iz: number;
  dolu: number | null;
  etiket: string;
  max: number;
}) {
  return (
    <span role="img" aria-label={etiket} className="relative block h-3">
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-(--oran) rounded-[4px] bg-(--veri-iz) ring-1 ring-border ring-inset',
          oranSinifi(iz, max),
        )}
      />
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-(--oran) rounded-[4px]',
          dolu === null
            ? cn(ESIK_ALTI_ORANI, esikAltiDokusu)
            : cn('bg-(--veri-1)', oranSinifi(dolu, max)),
        )}
      />
    </span>
  );
}

/**
 * İz çubukları (prototip `girisGrafigi`): etkinlik başına ad, "gelen / kayıt %yüzde" ve kayıt izinin üstünde gelenler;
 * altında gösterge ve "Tablo olarak gör". Şirketin "Etkinliklere giriş" ve kulübün "Etkinliklere katılım" grafiği.
 */
export function IzGrafigi({
  baslik,
  satirlar,
  gosterge,
  tablo,
}: {
  /** Grafiğin gizli başlığı (kartın başlığı görünür). */
  baslik: string;
  satirlar: readonly IzSatiri[];
  gosterge: { dolu: string; iz: string };
  tablo: ReactNode;
}) {
  const max = Math.max(0, ...satirlar.map((satir) => satir.cubuk?.iz ?? 0));
  return (
    <Grafik baslik={baslik} baslikGizli tablo={tablo}>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {satirlar.map(({ anahtar, ad, href, deger, yuzde, cubuk }) => (
          <li key={anahtar} className={cn('flex flex-col gap-1.5', href && 'relative')}>
            <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
              {href ? (
                <Link
                  href={href}
                  className="min-w-0 truncate font-medium text-foreground no-underline after:absolute after:-inset-1 after:z-1 after:rounded-md hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-ring"
                >
                  {ad}
                </Link>
              ) : (
                <span className="min-w-0 truncate font-medium">{ad}</span>
              )}
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {deger}
                {yuzde === undefined ? null : (
                  <span className="ml-1.5 font-bold text-foreground">{yuzde}</span>
                )}
              </span>
            </div>
            {cubuk ? <Iz {...cubuk} max={max} /> : null}
          </li>
        ))}
      </ul>
      {max > 0 ? (
        <p className="m-0 flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-[3px] bg-(--veri-1)"
            />
            {gosterge.dolu}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-[3px] bg-(--veri-iz) ring-1 ring-border ring-inset"
            />
            {gosterge.iz}
          </span>
        </p>
      ) : null}
    </Grafik>
  );
}
