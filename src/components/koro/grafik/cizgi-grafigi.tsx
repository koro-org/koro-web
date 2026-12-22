import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { CizgiCizimi } from './cizgi-cizimi';
import { esikAltiDokusu, Grafik } from './grafik';
import { oranSinifi } from './oran';

export type CizgiNoktasi = { x: number; y: number };

export type CizgiSerisi = {
  anahtar: string;
  /** Göstergedeki ad. */
  ad: string;
  /** Kesintisiz parçalar (soldan sağa). Ölçülmeyen yer parçaların arasında boş kalır; sıfır çizilmez. */
  parcalar: readonly (readonly CizgiNoktasi[])[];
  /** Karşılaştırma çizgisi: gri ve kesikli. Ötekiler mor ve düz; ayrım renge kalmaz. */
  karsilastirma?: boolean;
  /** Öne çıkan nokta ve yanında yazan değeri. */
  isaret?: CizgiNoktasi & { metin: string };
};

/** Dikey eksenin üst sınırı: en büyük değerin biraz üstündeki yuvarlak sayı (etikete yer kalır). */
export function eksenTavani(enBuyuk: number): number {
  const hedef = Math.max(1, enBuyuk * 1.15);
  const kat = 10 ** Math.floor(Math.log10(hedef));
  // Ara adımlar yalnız tam sayı veriyorsa (kişi ve kayıt bölünmez).
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((n) => n * kat)
    .find((n) => n >= hedef && Number.isInteger(n))!;
}

const yuvarla = (n: number) => Math.round(n * 100) / 100;

/** Kenara yakın yazı içeri yaslanır, taşmaz. */
const yasla = (x: number, enSag: number) =>
  x / enSag < 0.12 ? '' : x / enSag > 0.88 ? '-translate-x-full' : '-translate-x-1/2';

/** Noktanın yanındaki değer. Üstteki noktanınki üstte, alttakininki altta durur; tabana yakınsa hep üstte. */
function IsaretMetni({
  nokta: { x, y, metin },
  enSag,
  tavan,
  altta,
}: {
  nokta: CizgiNoktasi & { metin: string };
  enSag: number;
  tavan: number;
  altta: boolean;
}) {
  return (
    <span className={cn('absolute inset-y-0 left-(--oran)', oranSinifi(x, enSag))}>
      <span className={cn('absolute bottom-(--oran)', oranSinifi(y, tavan))}>
        <span
          className={cn(
            'absolute rounded-sm bg-card px-0.5 text-xs whitespace-nowrap leading-4 font-semibold tabular-nums',
            altta && y / tavan > 0.2 ? 'top-2' : 'bottom-2',
            x / enSag > 0.88 ? 'right-1' : 'left-1',
          )}
        >
          {metin}
        </span>
      </span>
    </span>
  );
}

/**
 * Çizgi grafiği (WEB-202): bir seri ya da bir seri + karşılaştırması. Tek ölçek, sıfırdan başlar. Çizgiler
 * `CizgiCizimi`'nde (SVG), yazılar HTML'de ve `koro-oran-N` ile yerleşir (satır içi `style` yok, CSP). Üzerine gelince
 * açılan kutu yok: değerler cümlede, öne çıkan noktada ve "Tablo olarak gör"de okunur.
 */
export function CizgiGrafigi({
  baslik,
  etiket,
  enSag,
  seriler,
  uclar,
  dikey,
  esikAlti,
  sayi,
  not,
  tablo,
}: {
  /** Grafiğin gizli başlığı (kartın başlığı görünür). */
  baslik: string;
  /** Çizimin metin karşılığı (`role="img"` adı). */
  etiket: string;
  /** Yatay eksen `0…enSag`. */
  enSag: number;
  seriler: readonly CizgiSerisi[];
  /** Yatay eksenin iki ucu. */
  uclar: readonly [string, string];
  /** Dikey kılavuz ve üstünde yazan adı ("Bugün"). */
  dikey?: { x: number; ad: string };
  /** Sayısı gizli yerler: çizgi kesilir, tabanda taralı kutu durur. */
  esikAlti?: { ad: string; yerler: readonly number[] };
  sayi: (deger: number) => string;
  not?: ReactNode;
  tablo: ReactNode;
}) {
  const tavan = eksenTavani(
    Math.max(0, ...seriler.flatMap((seri) => seri.parcalar.flat().map((nokta) => nokta.y))),
  );
  const px = (x: number) => yuvarla((x / enSag) * 100);
  const py = (y: number) => yuvarla(100 - (y / tavan) * 100);
  const isaretler = seriler.flatMap((seri) => (seri.isaret ? [seri.isaret] : []));
  const enUst = Math.max(...isaretler.map((nokta) => nokta.y));
  const cizgiler = seriler
    .map(({ anahtar, parcalar, karsilastirma = false, isaret }) => ({
      anahtar,
      karsilastirma,
      yollar: parcalar
        .filter((parca) => parca.length > 1)
        .map((parca) => parca.map(({ x, y }, i) => `${i ? 'L' : 'M'}${px(x)} ${py(y)}`).join('')),
      // Tek başına kalan ölçüm çizgi olamaz, nokta olur; öne çıkan nokta da oysa bir kez çizilir.
      noktalar: [
        ...parcalar.filter((parca) => parca.length === 1).map((parca) => parca[0]!),
        ...(isaret ? [isaret] : []),
      ]
        .filter((nokta, i, hepsi) => hepsi.findIndex(({ x }) => x === nokta.x) === i)
        .map(({ x, y }) => ({ x: px(x), y: py(y) })),
    }))
    // Karşılaştırma altta kalır.
    .sort((a, b) => Number(b.karsilastirma) - Number(a.karsilastirma));
  const basamaklar = tavan % 2 === 0 ? [tavan, tavan / 2, 0] : [tavan, 0];
  const gizliVar = Boolean(esikAlti?.yerler.length);
  return (
    <Grafik baslik={baslik} baslikGizli not={not} tablo={tablo}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-xs leading-4 text-muted-foreground tabular-nums">
        {dikey ? (
          <div aria-hidden="true" className="relative col-start-2 mb-2 h-4">
            <span
              className={cn(
                'absolute left-(--oran) whitespace-nowrap',
                yasla(dikey.x, enSag),
                oranSinifi(dikey.x, enSag),
              )}
            >
              {dikey.ad}
            </span>
          </div>
        ) : null}
        <div
          aria-hidden="true"
          className="col-start-1 -my-2 flex flex-col justify-between text-end"
        >
          {basamaklar.map((deger) => (
            <span key={deger}>{sayi(deger)}</span>
          ))}
        </div>
        <div className="relative h-40">
          <CizgiCizimi
            etiket={etiket}
            kilavuzlar={basamaklar.map(py)}
            dikey={dikey && px(dikey.x)}
            cizgiler={cizgiler}
          />
          <div aria-hidden="true" className="text-foreground">
            {esikAlti?.yerler.map((x) => (
              <span
                key={x}
                data-esik-alti=""
                className={cn('absolute inset-y-0 left-(--oran)', oranSinifi(x, enSag))}
              >
                <span
                  className={cn(
                    'absolute bottom-0 h-3 -translate-x-1/2 rounded-t-[2px]',
                    esikAltiDokusu,
                  )}
                />
              </span>
            ))}
            {isaretler.map((nokta) => (
              <IsaretMetni
                key={`${nokta.x}-${nokta.y}-${nokta.metin}`}
                nokta={nokta}
                enSag={enSag}
                tavan={tavan}
                altta={isaretler.length > 1 && nokta.y < enUst}
              />
            ))}
          </div>
        </div>
        <div aria-hidden="true" className="col-start-2 mt-2 flex justify-between gap-3">
          <span>{uclar[0]}</span>
          <span className="text-end">{uclar[1]}</span>
        </div>
      </div>
      {seriler.length > 1 || gizliVar ? (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground">
          {seriler.length > 1
            ? seriler.map(({ anahtar, ad, karsilastirma }) => (
                <li key={anahtar} className="inline-flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'inline-block w-5 shrink-0 border-t-2',
                      karsilastirma ? 'border-dashed border-(--veri-5)' : 'border-(--veri-1)',
                    )}
                  />
                  {ad}
                </li>
              ))
            : null}
          {gizliVar ? (
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn('inline-block h-2.5 rounded-t-[2px]', esikAltiDokusu)}
              />
              {esikAlti!.ad}
            </li>
          ) : null}
        </ul>
      ) : null}
    </Grafik>
  );
}
