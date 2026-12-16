import { useFormatter, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { Grafik, GrafikTablosu } from './grafik';
import { oranSinifi } from './oran';

export type OlcerVerisi = {
  /** Hak türü (`FeatureUsageDTO.feature`). */
  anahtar: string;
  /** "Hedefli gönderi". */
  ad: string;
  /** Go'nun üç sayısı (`used`, `total`, `remaining`); kalan istemcide hesaplanmaz. */
  kullanilan: number;
  toplam: number;
  kalan: number;
  /** Süreli hakkın bitişi (`access_until`, ISO): "28 Şubat 2027 tarihine kadar". */
  bitis?: string;
};

/**
 * Ölçer (`koro-olcer`; brief 04 §6.2 "Ne kadar hakkım kaldı?"): ad + "kullanılan / toplam" + tek tonlu dolum + "Kalan N"
 * (süreli hakta bitiş tarihi). Dolum kullanılan / toplam (görsel yuvarlama).
 */
export function Olcer({ olcer, className }: { olcer: OlcerVerisi; className?: string }) {
  const t = useTranslations('koro.grafik.olcer');
  const format = useFormatter();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{olcer.ad}</span>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {t('deger', { used: olcer.kullanilan, total: olcer.toplam })}
        </span>
      </div>
      <span aria-hidden="true" className="block h-2 overflow-hidden rounded-[4px] bg-(--veri-iz)">
        <span
          className={cn(
            'block h-full w-(--oran) rounded-[4px] bg-(--veri-tek)',
            oranSinifi(olcer.kullanilan, olcer.toplam),
          )}
        />
      </span>
      <span className="text-xs text-muted-foreground">
        {t('kalan', { count: olcer.kalan })}
        {olcer.bitis
          ? ` · ${t('bitis', { date: format.dateTime(new Date(olcer.bitis), { dateStyle: 'long' }) })}`
          : null}
      </span>
    </div>
  );
}

/** Ölçer listesi (`koro-olcer-listesi`) + "Tablo olarak gör" (ad, kullanılan, toplam, kalan). */
export function OlcerListesi({
  baslik,
  baslikGizli,
  olcerler,
  tablo,
}: {
  baslik?: string;
  baslikGizli?: boolean;
  olcerler: readonly OlcerVerisi[];
  /** Tablonun ad sütunu ("Hak"); sayı sütunları sabit. */
  tablo: { ad: string; baslik?: string };
}) {
  const t = useTranslations('koro.grafik.olcer');
  const format = useFormatter();
  if (olcerler.length === 0) return null;
  return (
    <Grafik
      baslik={baslik}
      baslikGizli={baslikGizli}
      tablo={
        <GrafikTablosu
          baslik={tablo.baslik ?? baslik}
          sutunlar={[tablo.ad, t('kullanilan'), t('toplam'), t('kalanBaslik')]}
          satirlar={olcerler.map((o) => ({
            ad: o.ad,
            degerler: [
              format.number(o.kullanilan),
              format.number(o.toplam),
              format.number(o.kalan),
            ],
          }))}
        />
      }
    >
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {olcerler.map((o) => (
          <li key={o.anahtar}>
            <Olcer olcer={o} />
          </li>
        ))}
      </ul>
    </Grafik>
  );
}
