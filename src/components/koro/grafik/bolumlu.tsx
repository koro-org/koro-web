import { useFormatter } from 'next-intl';

import { cn } from '@/lib/utils';

import { Grafik, GrafikTablosu } from './grafik';
import { oranSinifi } from './oran';

export type BolumluParca = {
  /** Durum kodu (Go'nun `KeyCount.key`'i). */
  anahtar: string;
  /** Durumun adı ("Onayını bekliyor"); göstergede, tabloda ve `aria-label`'da. */
  ad: string;
  /** Kesin sayı (Go'nun `KeyCount.count`'u). */
  deger: number;
};

/**
 * Parça renkleri, sırayla (en çok 5 parça; fazlası son rengi alır). `veri`: kategorik takım (`--veri-1…5`).
 * `teslim`: teslim durumları (prototip `p2-teslim`/`p1-teslim`; ilerleme sıralı ton, itirazlı mandalina-veri, iptal
 * taralı gri). `talep`: iletişim talepleri (prototip `p2-talep`; sıralı rampa + kalan gri).
 */
const PALETLER = {
  veri: ['bg-(--veri-1)', 'bg-(--veri-2)', 'bg-(--veri-3)', 'bg-(--veri-4)', 'bg-(--veri-5)'],
  teslim: [
    'bg-(--sirali-2)',
    'bg-(--sirali-3)',
    'bg-(--sirali-4)',
    'bg-(--veri-2)',
    'bg-[repeating-linear-gradient(135deg,var(--veri-5)_0_2px,transparent_2px_5px)] shadow-[inset_0_0_0_1px_var(--veri-5)]',
  ],
  talep: [
    'bg-(--sirali-1)',
    'bg-(--sirali-2)',
    'bg-(--sirali-3)',
    'bg-(--sirali-4)',
    'bg-(--veri-5)',
  ],
} as const;

export type BolumluPaleti = keyof typeof PALETLER;

/** Boy: `kart` içgörü kartının başında (16 px), `orta` sonuç kartında (12 px), `ince` tablo hücresinde (6 px). */
export type BolumluOlcusu = 'kart' | 'orta' | 'ince';

const OLCU = {
  kart: 'h-4 rounded-lg bg-border',
  orta: 'h-3 rounded-md bg-border',
  ince: 'h-1.5 min-w-16 rounded-[3px] bg-(--veri-iz)',
} as const;

const renk = (palet: BolumluPaleti, i: number) =>
  PALETLER[palet][Math.min(i, PALETLER[palet].length - 1)];

/** `aria-label` / gizli tablo başlığı: "Teslim durumları: Teslim bekliyor 1, Onayını bekliyor 3, …". */
function useBolumluEtiketi(etiket: string, parcalar: readonly BolumluParca[]) {
  const format = useFormatter();
  return `${etiket}: ${parcalar.map((p) => `${p.ad} ${format.number(p.deger)}`).join(', ')}`;
}

/**
 * Bölümlü çubuğun kendisi (`koro-bolumlu`): `role="img"` + bütün parçaları sayan `aria-label`. Sıfır parça çizilmez;
 * parça boyu toplamdaki pay (görsel yuvarlama). Tablo hücresinde `olcu="ince"` ile tek başına; yanında metin
 * ("1 / 2 teslim edildi") çağıranın.
 */
export function BolumluCubuk({
  etiket,
  parcalar,
  palet = 'veri',
  olcu = 'orta',
  className,
}: {
  /** Erişilebilir adın başı ("Teslim durumları", "Talepler"). */
  etiket: string;
  parcalar: readonly BolumluParca[];
  palet?: BolumluPaleti;
  olcu?: BolumluOlcusu;
  className?: string;
}) {
  const ariaLabel = useBolumluEtiketi(etiket, parcalar);
  const toplam = parcalar.reduce((sum, p) => sum + Math.max(0, p.deger), 0);
  return (
    <span
      role="img"
      aria-label={ariaLabel}
      className={cn('flex w-full gap-0.5 overflow-hidden', OLCU[olcu], className)}
    >
      {parcalar.map((p, i) =>
        p.deger > 0 ? (
          <span
            key={p.anahtar}
            className={cn(
              'h-full flex-[0_1_var(--oran)]',
              renk(palet, i),
              oranSinifi(p.deger, toplam),
            )}
          />
        ) : null,
      )}
    </span>
  );
}

/**
 * Bölümlü çubuk grafiği (brief 04 §6.2: teslim durumları, talep durumları): çubuk + gösterge (renk + ad + sayı; ≥2
 * parçada her zaman) + "Tablo olarak gör". Renk tek başına anlam taşımaz: her parçanın adı ve sayısı göstergede yazılı.
 */
export function Bolumlu({
  etiket,
  parcalar,
  palet = 'veri',
  olcu = 'kart',
  tablo,
}: {
  etiket: string;
  parcalar: readonly BolumluParca[];
  palet?: BolumluPaleti;
  olcu?: Exclude<BolumluOlcusu, 'ince'>;
  /** "Tablo olarak gör" sütun başlıkları ("Teslim durumu" / "Sayı", "Durum" / "Sayı"). */
  tablo: { ad: string; deger: string };
}) {
  const format = useFormatter();
  const baslik = useBolumluEtiketi(etiket, parcalar);
  if (parcalar.length === 0) return null;
  return (
    <Grafik
      tablo={
        <GrafikTablosu
          baslik={baslik}
          sutunlar={[tablo.ad, tablo.deger]}
          satirlar={parcalar.map((p) => ({ ad: p.ad, degerler: [format.number(p.deger)] }))}
        />
      }
    >
      <BolumluCubuk etiket={etiket} parcalar={parcalar} palet={palet} olcu={olcu} />
      <ul
        className={cn(
          'm-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[13px] leading-[18px] text-muted-foreground',
          olcu === 'kart' && 'mt-3',
        )}
      >
        {parcalar.map((p, i) => (
          <li key={p.anahtar} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', renk(palet, i))}
            />
            {p.ad}{' '}
            <strong className="font-semibold text-foreground tabular-nums">
              {format.number(p.deger)}
            </strong>
          </li>
        ))}
      </ul>
    </Grafik>
  );
}
