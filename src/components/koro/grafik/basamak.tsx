import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { esikAltiDokusu, Grafik, GrafikTablosu } from './grafik';
import { ESIK_ALTI_ORANI, oranSinifi } from './oran';
import { cubukDegeri, type Sayi, temsiliMi } from './sayi';
import { SayiMetni } from './sayi-metni';

export type BasamakAdimi = {
  anahtar: string;
  /** "Hedeflenen", "İzin veren", "Ulaşan". */
  ad: string;
  /** Çoğunlukla `ulasilanKitle`/`dagitimSayaci`: "en az N" ya da "10’dan az". */
  deger: Sayi;
};

/** Adım rengi (`koro-basamak__cubuk--N`): sıralı mor rampa; üçüncü ve sonrası en koyu basamak. */
const ADIM_RENGI = ['bg-(--sirali-1)', 'bg-(--sirali-2)', 'bg-(--sirali-4)'] as const;

/**
 * Basamaklı yatay çubuk (`koro-basamak`; brief 04 §6.2 "Kaçına ulaştı?"): aynı eksende 2–3 adım (hedeflenen → izin veren →
 * ulaşan), sıra numarası + ad + çubuk + "en az N". Yüzde ve oran yazılmaz; çubuk boyu en büyük adıma göre ve temsilidir.
 * Eşik altı adım taralı + "10’dan az".
 */
export function Basamak({
  baslik,
  baslikGizli,
  adimlar,
  tablo,
}: {
  baslik?: string;
  baslikGizli?: boolean;
  adimlar: readonly BasamakAdimi[];
  /** "Tablo olarak gör" sütun başlıkları ("Adım" / "Kişi"). */
  tablo: { ad: string; deger: string };
}) {
  const t = useTranslations('koro.grafik');
  if (adimlar.length === 0) return null;
  const enBuyuk = Math.max(0, ...adimlar.map((adim) => cubukDegeri(adim.deger) ?? 0));
  return (
    <Grafik
      baslik={baslik}
      baslikGizli={baslikGizli}
      not={adimlar.some((adim) => temsiliMi(adim.deger)) ? t('temsili') : undefined}
      tablo={
        <GrafikTablosu
          baslik={baslik}
          sutunlar={[tablo.ad, tablo.deger]}
          satirlar={adimlar.map((adim) => ({
            ad: adim.ad,
            degerler: [<SayiMetni key="d" sayi={adim.deger} />],
          }))}
        />
      }
    >
      <ol className="m-0 grid list-none p-0 grid-cols-[24px_minmax(80px,2fr)_minmax(64px,3fr)_auto] gap-x-3 gap-y-2 @max-[560px]:grid-cols-[24px_minmax(0,1fr)_auto]">
        {adimlar.map((adim, i) => {
          const esikAlti = adim.deger.tur === 'esikAlti';
          const oran = esikAlti
            ? ESIK_ALTI_ORANI
            : oranSinifi(cubukDegeri(adim.deger) ?? 0, enBuyuk);
          return (
            <li
              key={adim.anahtar}
              className="col-span-full grid min-h-9 grid-cols-subgrid items-center @max-[560px]:gap-y-1.5"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground"
              >
                {i + 1}
              </span>
              <span className="text-sm @max-[560px]:col-[2/-1]">{adim.ad}</span>
              <span
                aria-hidden="true"
                className="block h-4 overflow-hidden rounded bg-(--veri-iz) @max-[560px]:col-start-2 @max-[560px]:row-start-2"
              >
                <span
                  className={cn(
                    'block h-full w-(--oran) rounded',
                    esikAlti ? esikAltiDokusu : ADIM_RENGI[Math.min(i, ADIM_RENGI.length - 1)],
                    oran,
                  )}
                />
              </span>
              <span className="text-end text-sm font-semibold whitespace-nowrap tabular-nums @max-[560px]:col-start-3 @max-[560px]:row-start-2">
                <SayiMetni sayi={adim.deger} />
              </span>
            </li>
          );
        })}
      </ol>
    </Grafik>
  );
}
