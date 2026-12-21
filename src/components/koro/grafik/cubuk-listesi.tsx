import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { esikAltiDokusu, Grafik, GrafikTablosu } from './grafik';
import { ESIK_ALTI_ORANI, oranSinifi } from './oran';
import { cubukDegeri, type Sayi, temsiliMi } from './sayi';
import { SayiMetni } from './sayi-metni';

export type CubukSatiri = {
  /** Satırı ayırt eden kararlı anahtar (durum kodu, segment kimliği). */
  anahtar: string;
  /** Görünen ad; simge taşıyabilir ("Gönderilemedi" önünde hata simgesi). Tabloda da aynısı. */
  ad: ReactNode;
  deger: Sayi;
  /** Yalnız "Tablo olarak gör"deki ek sütunlar (`tablo.ek` ile aynı sırada). */
  ek?: readonly ReactNode[];
};

/**
 * Yatay çubuk listesi (`koro-cubuk-listesi`; brief 04 §6.2): tek seri, tek renk (`--veri-tek`), satır başına ad + çubuk +
 * yazılı değer. Kullanım: kitle büyüklükleri (en büyük üstte, "yaklaşık N"), gönderim durumları, sipariş durumları
 * (doğal sıra, kesin sayı). Çubuk boyu en büyük değere göre; eşik altı satır taralı + "10’dan az". Değerlerden biri
 * kesin değilse "Çubuk boyu temsilidir." notu çıkar. Sıra çağıranın (Go'nun sırası ya da doğal durum sırası).
 */
export function CubukListesi({
  baslik,
  baslikGizli,
  satirlar,
  tablo,
}: {
  baslik?: string;
  baslikGizli?: boolean;
  satirlar: readonly CubukSatiri[];
  /** "Tablo olarak gör" sütun başlıkları: ad ve değer ("Kitle" / "Tahmin", "Durum" / "Sayı"). */
  tablo: { ad: string; deger: string; ek?: readonly string[] };
}) {
  const t = useTranslations('koro.grafik');
  if (satirlar.length === 0) return null;
  const enBuyuk = Math.max(0, ...satirlar.map((satir) => cubukDegeri(satir.deger) ?? 0));
  return (
    <Grafik
      baslik={baslik}
      baslikGizli={baslikGizli}
      not={satirlar.some((satir) => temsiliMi(satir.deger)) ? t('temsili') : undefined}
      tablo={
        <GrafikTablosu
          baslik={baslik}
          sutunlar={[tablo.ad, tablo.deger, ...(tablo.ek ?? [])]}
          satirlar={satirlar.map((satir) => ({
            ad: satir.ad,
            degerler: [<SayiMetni key="d" sayi={satir.deger} />, ...(satir.ek ?? [])],
          }))}
        />
      }
    >
      <ul className="m-0 grid list-none p-0 grid-cols-[minmax(96px,2fr)_minmax(64px,3fr)_auto] gap-x-3 gap-y-2 @max-[560px]:grid-cols-[minmax(0,1fr)_auto]">
        {satirlar.map((satir) => {
          const esikAlti = satir.deger.tur === 'esikAlti';
          const oran = esikAlti
            ? ESIK_ALTI_ORANI
            : oranSinifi(cubukDegeri(satir.deger) ?? 0, enBuyuk);
          return (
            <li
              key={satir.anahtar}
              className="col-span-full grid min-h-8 grid-cols-subgrid items-center @max-[560px]:gap-y-1.5"
            >
              <span className="inline-flex items-center gap-2 text-sm @max-[560px]:col-span-full">
                {satir.ad}
              </span>
              <span
                aria-hidden="true"
                className="block h-3 overflow-hidden rounded-md bg-(--veri-iz) @max-[560px]:col-start-1 @max-[560px]:row-start-2"
              >
                <span
                  className={cn(
                    'block h-full w-(--oran) rounded-md',
                    esikAlti ? esikAltiDokusu : 'bg-(--veri-tek)',
                    oran,
                  )}
                />
              </span>
              <span className="text-end text-sm font-semibold whitespace-nowrap tabular-nums @max-[560px]:col-start-2 @max-[560px]:row-start-2">
                <SayiMetni sayi={satir.deger} />
              </span>
            </li>
          );
        })}
      </ul>
    </Grafik>
  );
}
