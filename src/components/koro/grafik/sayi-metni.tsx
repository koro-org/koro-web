import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import type { Sayi } from './sayi';

const esikAnahtari = (sayi: Extract<Sayi, { tur: 'esikAlti' }>) =>
  sayi.esik === 20 ? 'esikAlti20' : 'esikAlti';

/** Birim: `ogrenci` → "yaklaşık 1.250 öğrenci", "10’dan az öğrenci" (kitle sayımı, cümle içi). */
export type SayiBirimi = 'ogrenci';

const grup = (birim: SayiBirimi | undefined) => (birim === 'ogrenci' ? 'sayiOgrenci' : 'sayi');

/**
 * Gizlilik kurallı sayının metni (prototip `koro-niteleyici`, `koro-esik-alti`): "en az 1.800", "yaklaşık 3.400",
 * "10’dan az", "%50". Niteleyici ayrı `<span data-niteleyici>`'dadır; KPI ve cümlede küçük/ikincil çizilir
 * (`niteleyiciClassName`), grafik değerinde sayıyla aynı. Sayıyı değiştirmez: yalnız yerel biçim (binlik ayırıcı, yüzde).
 */
export function SayiMetni({
  sayi,
  birim,
  niteleyiciClassName,
}: {
  sayi: Sayi;
  birim?: SayiBirimi;
  niteleyiciClassName?: string;
}) {
  const t = useTranslations('koro.grafik');
  const format = useFormatter();
  const g = grup(birim);
  switch (sayi.tur) {
    case 'tam':
      return <>{t(`${g}.tam`, { count: sayi.deger })}</>;
    case 'oran':
      return <>{oranMetni(format, sayi.deger)}</>;
    case 'yaklasik':
    case 'enAz':
      return (
        <>
          {t.rich(`${g}.${sayi.tur}`, {
            count: sayi.deger,
            q: (chunks: ReactNode) => (
              <span className={niteleyiciClassName} data-niteleyici="">
                {chunks}
              </span>
            ),
          })}
        </>
      );
    case 'esikAlti':
      return <span className="whitespace-nowrap">{t(`${g}.${esikAnahtari(sayi)}`)}</span>;
    case 'veriYok':
    case 'gosterilmiyor':
      return <span className="text-muted-foreground">{t(`${g}.${sayi.tur}`)}</span>;
  }
}

/** Aynı metin düz yazı olarak (`aria-label`, gizli tablo başlığı): niteleyici etiketsiz. */
export function useSayiMetni(birim?: SayiBirimi): (sayi: Sayi) => string {
  const t = useTranslations('koro.grafik');
  const format = useFormatter();
  const g = grup(birim);
  return (sayi) => {
    switch (sayi.tur) {
      case 'tam':
        return t(`${g}.tam`, { count: sayi.deger });
      case 'oran':
        return oranMetni(format, sayi.deger);
      case 'yaklasik':
      case 'enAz':
        return t.markup(`${g}.${sayi.tur}`, { count: sayi.deger, q: (chunks) => chunks });
      case 'esikAlti':
        return t(`${g}.${esikAnahtari(sayi)}`);
      case 'veriYok':
      case 'gosterilmiyor':
        return t(`${g}.${sayi.tur}`);
    }
  };
}

/** Go'nun 0–1 oranı (üç ondalık) → yüzde; Go'nun hassasiyetinden fazlası yazılmaz (0,357 → "%35,7"). */
function oranMetni(format: ReturnType<typeof useFormatter>, deger: number): string {
  return format.number(deger, { style: 'percent', maximumFractionDigits: 1 });
}
