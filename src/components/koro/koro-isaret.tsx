'use client';

import { cn } from '@/lib/utils';

/**
 * Koro işareti, "iki sayfa" motifi ve yatay logo (koro-design `assets/logo/koro-isaret-*.svg`,
 * `assets/motif/koro-sayfalar.svg`, `assets/logo/koro-yatay-renkli.svg`; aynı yollar). Satır içi SVG: `<img>` yalnız
 * `PublicImage`'da (mimari test) ve dosya istemek gerekmez. Renkler marka token'ı sınıflarıyla (`fill-koro-*`), satır
 * içi stil yok. Her zaman süstür (`aria-hidden`): anlamı yanındaki metin taşır.
 *
 * İstemci modülü (WEB-122): sunucu bileşeninin çizdiği `<svg>`'nin çocuklarını React Flight uzun satırda ayrı satıra
 * erteler (`$L…`); SSR o çocuğa veri gelmeden varırsa React Fizz onu SVG kipinde
 * `<svg aria-hidden="true" style="display:none">` sarmalayıcısıyla akıtır ve satır içi stil CSP'ye takılır. İstemci
 * bileşeninin çizimini Fizz tek parça üretir (çocuklar Flight'tan geçmez). Kural `src/architecture.test.ts`'te.
 */
const LEFT_PAGE =
  'M20 119.94C20 126.94 20 133.94 20 140.94C20 142.88 19.86 144.87 20.07 146.79C20.41 150.05 22.11 153.07 24.71 155.06C27.38 157.11 30.1 157.35 33.27 157.94C36.66 158.58 40.04 159.32 43.38 160.15C52.36 162.4 61.15 165.34 69.71 168.85C72.16 169.85 74.6 170.9 77.01 172C79.51 173.14 81.56 174.22 84.4 174.24C90.78 174.3 96.14 169.26 96.48 162.89C96.56 161.55 96.5 160.19 96.5 158.84C96.5 156.29 96.5 153.74 96.5 151.19C96.5 143.64 96.5 136.09 96.5 128.54C96.5 126.79 96.5 125.04 96.5 123.29C96.5 119.25 96.44 116.44 93.67 113.16C92.12 111.32 90.05 110.24 87.97 109.1C85.29 107.64 82.59 106.24 79.85 104.89C68.01 99.05 55.63 94.3 42.9 90.82C41.01 90.31 39.13 89.82 37.23 89.37C35.97 89.06 34.71 88.7 33.42 88.55C30.02 88.14 26.53 89.25 23.98 91.53C21.78 93.51 20.36 96.3 20.06 99.25C19.87 101.12 20 103.06 20 104.94C20 109.94 20 114.94 20 119.94Z';
const RIGHT_PAGE =
  'M180 119.94C180 126.94 180 133.94 180 140.94C180 142.88 180.14 144.87 179.93 146.79C179.59 150.05 177.89 153.07 175.29 155.06C172.62 157.11 169.9 157.35 166.73 157.94C163.34 158.58 159.96 159.32 156.62 160.15C147.64 162.4 138.85 165.34 130.29 168.85C127.84 169.85 125.4 170.9 122.99 172C120.49 173.14 118.44 174.22 115.6 174.24C109.22 174.3 103.86 169.26 103.52 162.89C103.44 161.55 103.5 160.19 103.5 158.84C103.5 156.29 103.5 153.74 103.5 151.19C103.5 143.64 103.5 136.09 103.5 128.54C103.5 126.79 103.5 125.04 103.5 123.29C103.5 119.25 103.56 116.44 106.33 113.16C107.88 111.32 109.95 110.24 112.03 109.1C114.71 107.64 117.41 106.24 120.15 104.89C131.99 99.05 144.37 94.3 157.1 90.82C158.99 90.31 160.87 89.82 162.77 89.37C164.03 89.06 165.29 88.7 166.58 88.55C169.98 88.14 173.47 89.25 176.02 91.53C178.22 93.51 179.64 96.3 179.94 99.25C180.13 101.12 180 103.06 180 104.94C180 109.94 180 114.94 180 119.94Z';

/**
 * Renk düzeni: `renkli` (mor parçalar `fill-koro-logo-mor`, gece temada açık mor; DS `koro-isaret-renkli[-gece]`,
 * platforms/web §6), `sabit-renkli` (beyaz kapak ve bantta her temada koyu mor, E20), `mor-ustu` (mor zeminde
 * tek renk beyaz), `derin-mavi-ustu` (derin mavi zeminde beyaz, ortadaki baş limon; DS `koro-isaret-beyaz-limon`).
 */
export type KoroIsaretTonu = 'renkli' | 'sabit-renkli' | 'mor-ustu' | 'derin-mavi-ustu';

const TONES: Record<KoroIsaretTonu, [string, string, string, string, string]> = {
  // sol sayfa, sağ sayfa, sol baş, sağ baş, orta baş
  renkli: [
    'fill-koro-logo-mor',
    'fill-koro-mandalina',
    'fill-koro-logo-mor',
    'fill-koro-mandalina',
    'fill-koro-limon',
  ],
  'sabit-renkli': [
    'fill-koro-mor',
    'fill-koro-mandalina',
    'fill-koro-mor',
    'fill-koro-mandalina',
    'fill-koro-limon',
  ],
  'mor-ustu': [
    'fill-koro-mor-ustu',
    'fill-koro-mor-ustu',
    'fill-koro-mor-ustu',
    'fill-koro-mor-ustu',
    'fill-koro-mor-ustu',
  ],
  'derin-mavi-ustu': [
    'fill-koro-derin-mavi-ustu',
    'fill-koro-derin-mavi-ustu',
    'fill-koro-derin-mavi-ustu',
    'fill-koro-derin-mavi-ustu',
    'fill-koro-limon',
  ],
};

/** İşaretin beş parçası (iki sayfa + üç baş); `KoroIsaret` ve `KoroYatayLogo` ortak. */
function IsaretParcalari({ tone }: { tone: KoroIsaretTonu }) {
  const [left, right, leftHead, rightHead, middleHead] = TONES[tone];
  return (
    <>
      <path d={LEFT_PAGE} className={left} />
      <path d={RIGHT_PAGE} className={right} />
      <circle cx="54" cy="68" r="17" className={leftHead} />
      <circle cx="146" cy="68" r="17" className={rightHead} />
      <circle cx="100" cy="80" r="19" className={middleHead} />
    </>
  );
}

export function KoroIsaret({
  tone = 'renkli',
  className,
}: {
  tone?: KoroIsaretTonu;
  className?: string;
}) {
  return (
    <svg
      viewBox="20 51 160 123.24"
      aria-hidden="true"
      focusable="false"
      className={cn('block h-auto', className)}
    >
      <IsaretParcalari tone={tone} />
    </svg>
  );
}

/** "koro" yazısı (yatay logonun sağ yanı; `currentColor`). */
const WORDMARK =
  'M226.83 161.25V62.66H245.75V117.82L272.53 90.77H297.45L264.67 121.41L297.31 161.25H274.53L252.15 133.14L245.75 139.13V161.25ZM340.48 162.58Q329.69 162.58 321.23 157.85Q312.77 153.12 307.91 144.86Q303.04 136.6 303.04 125.94Q303.04 115.29 307.91 107.03Q312.77 98.76 321.23 94.03Q329.69 89.31 340.48 89.31Q351.14 89.31 359.6 94.03Q368.06 98.76 372.86 107.03Q377.65 115.29 377.65 125.94Q377.65 136.6 372.86 144.86Q368.06 153.12 359.6 157.85Q351.14 162.58 340.48 162.58ZM340.48 146.06Q345.68 146.06 349.81 143.47Q353.94 140.87 356.27 136.27Q358.6 131.67 358.47 125.94Q358.6 120.08 356.27 115.49Q353.94 110.89 349.81 108.29Q345.68 105.69 340.48 105.69Q335.15 105.69 331.02 108.36Q326.89 111.02 324.49 115.55Q322.1 120.08 322.23 125.94Q322.1 131.67 324.49 136.27Q326.89 140.87 331.02 143.47Q335.15 146.06 340.48 146.06ZM392.04 161.25V90.77H410.3L410.7 102.23Q411.63 100.5 412.96 98.76Q416.56 94.37 421.42 91.84Q426.28 89.31 431.61 89.31Q433.88 89.31 436.01 89.7Q438.14 90.1 439.61 90.64L434.55 111.42Q433.08 110.62 430.75 110.02Q428.42 109.42 426.02 109.42Q422.82 109.42 420.09 110.56Q417.36 111.69 415.36 113.75Q413.36 115.82 412.23 118.62Q411.1 121.41 411.1 124.75V161.25ZM483.18 162.58Q472.38 162.58 463.92 157.85Q455.46 153.12 450.6 144.86Q445.74 136.6 445.74 125.94Q445.74 115.29 450.6 107.03Q455.46 98.76 463.92 94.03Q472.38 89.31 483.18 89.31Q493.84 89.31 502.3 94.03Q510.76 98.76 515.55 107.03Q520.35 115.29 520.35 125.94Q520.35 136.6 515.55 144.86Q510.76 153.12 502.3 157.85Q493.84 162.58 483.18 162.58ZM483.18 146.06Q488.37 146.06 492.5 143.47Q496.63 140.87 498.96 136.27Q501.3 131.67 501.16 125.94Q501.3 120.08 498.96 115.49Q496.63 110.89 492.5 108.29Q488.37 105.69 483.18 105.69Q477.85 105.69 473.72 108.36Q469.59 111.02 467.19 115.55Q464.79 120.08 464.92 125.94Q464.79 131.67 467.19 136.27Q469.59 140.87 473.72 143.47Q477.85 146.06 483.18 146.06Z';

/**
 * Yatay logo (DS `koro-yatay-renkli.svg`): işaret `renkli` renklerinde, yazı `currentColor` (açık zeminde gece, koyu
 * temada beyaz: `-renkli` / `-renkli-beyazyazi` eşleşmesi). Bağlantı ve adı `SiteLogo`'da.
 */
export function KoroYatayLogo({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="20 51 500.35 123.24" className={className}>
      <IsaretParcalari tone="renkli" />
      <path d={WORDMARK} className="fill-current" />
    </svg>
  );
}

/** Başsız iki sayfa (DS `koro-sayfalar.svg`): `BosDurum`'un "sonuç yok" görseli. */
export function KoroSayfalar({ className }: { className?: string }) {
  return (
    <svg
      viewBox="20 88 160 86.5"
      aria-hidden="true"
      focusable="false"
      className={cn('block h-auto', className)}
    >
      <path d={LEFT_PAGE} className="fill-koro-mor" />
      <path d={RIGHT_PAGE} className="fill-koro-mandalina" />
    </svg>
  );
}

/**
 * İşaretin tek figürünün konturu (sayfa + baş; koro-design v1.2 `koro-yonlendirme__kontur`): ana sayfanın yönlendirme
 * kartlarında süs. `sol` mor karta, `sag` gece karta. Çizgi rengi çağıranın `stroke-*` sınıfıyla; kalınlık ölçekten
 * bağımsız (`non-scaling-stroke`).
 */
export function KoroIsaretKontur({ side, className }: { side: 'sol' | 'sag'; className?: string }) {
  const left = side === 'sol';
  return (
    <svg
      viewBox={left ? '15 46 87 133' : '98 46 87 133'}
      aria-hidden="true"
      focusable="false"
      className={cn('block h-auto fill-none stroke-[1.6]', className)}
    >
      <path d={left ? LEFT_PAGE : RIGHT_PAGE} vectorEffect="non-scaling-stroke" />
      <circle cx={left ? 54 : 146} cy="68" r="17" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
