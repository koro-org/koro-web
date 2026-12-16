import { cn } from '@/lib/utils';

/**
 * Koro işareti ve "iki sayfa" motifi (koro-design `assets/logo/koro-isaret-*.svg`, `assets/motif/koro-sayfalar.svg`;
 * aynı yollar). Satır içi SVG: `<img>` yalnız `PublicImage`'da (mimari test) ve dosya istemek gerekmez. Renkler marka
 * token'ı sınıflarıyla (`fill-koro-*`), satır içi stil yok. Her zaman süstür (`aria-hidden`): anlamı yanındaki metin
 * taşır.
 */
const LEFT_PAGE =
  'M20 119.94C20 126.94 20 133.94 20 140.94C20 142.88 19.86 144.87 20.07 146.79C20.41 150.05 22.11 153.07 24.71 155.06C27.38 157.11 30.1 157.35 33.27 157.94C36.66 158.58 40.04 159.32 43.38 160.15C52.36 162.4 61.15 165.34 69.71 168.85C72.16 169.85 74.6 170.9 77.01 172C79.51 173.14 81.56 174.22 84.4 174.24C90.78 174.3 96.14 169.26 96.48 162.89C96.56 161.55 96.5 160.19 96.5 158.84C96.5 156.29 96.5 153.74 96.5 151.19C96.5 143.64 96.5 136.09 96.5 128.54C96.5 126.79 96.5 125.04 96.5 123.29C96.5 119.25 96.44 116.44 93.67 113.16C92.12 111.32 90.05 110.24 87.97 109.1C85.29 107.64 82.59 106.24 79.85 104.89C68.01 99.05 55.63 94.3 42.9 90.82C41.01 90.31 39.13 89.82 37.23 89.37C35.97 89.06 34.71 88.7 33.42 88.55C30.02 88.14 26.53 89.25 23.98 91.53C21.78 93.51 20.36 96.3 20.06 99.25C19.87 101.12 20 103.06 20 104.94C20 109.94 20 114.94 20 119.94Z';
const RIGHT_PAGE =
  'M180 119.94C180 126.94 180 133.94 180 140.94C180 142.88 180.14 144.87 179.93 146.79C179.59 150.05 177.89 153.07 175.29 155.06C172.62 157.11 169.9 157.35 166.73 157.94C163.34 158.58 159.96 159.32 156.62 160.15C147.64 162.4 138.85 165.34 130.29 168.85C127.84 169.85 125.4 170.9 122.99 172C120.49 173.14 118.44 174.22 115.6 174.24C109.22 174.3 103.86 169.26 103.52 162.89C103.44 161.55 103.5 160.19 103.5 158.84C103.5 156.29 103.5 153.74 103.5 151.19C103.5 143.64 103.5 136.09 103.5 128.54C103.5 126.79 103.5 125.04 103.5 123.29C103.5 119.25 103.56 116.44 106.33 113.16C107.88 111.32 109.95 110.24 112.03 109.1C114.71 107.64 117.41 106.24 120.15 104.89C131.99 99.05 144.37 94.3 157.1 90.82C158.99 90.31 160.87 89.82 162.77 89.37C164.03 89.06 165.29 88.7 166.58 88.55C169.98 88.14 173.47 89.25 176.02 91.53C178.22 93.51 179.64 96.3 179.94 99.25C180.13 101.12 180 103.06 180 104.94C180 109.94 180 114.94 180 119.94Z';

/**
 * Renk düzeni: `logo` (logo olarak, sayfa zemininde: mor parçalar `fill-koro-logo-mor`, gece temada açık mor; DS
 * `koro-isaret-renkli[-gece]`, platforms/web §6, WEB-107), `renkli` (temadan bağımsız beyaz zeminde: kırpma kapak),
 * `mor-ustu` (mor zeminde tek renk beyaz), `derin-mavi-ustu` (derin mavi zeminde beyaz, ortadaki baş limon; DS
 * `koro-isaret-beyaz-limon`).
 */
export type KoroIsaretTonu = 'logo' | 'renkli' | 'mor-ustu' | 'derin-mavi-ustu';

const TONES: Record<KoroIsaretTonu, [string, string, string, string, string]> = {
  // sol sayfa, sağ sayfa, sol baş, sağ baş, orta baş
  renkli: [
    'fill-koro-mor',
    'fill-koro-mandalina',
    'fill-koro-mor',
    'fill-koro-mandalina',
    'fill-koro-limon',
  ],
  logo: [
    'fill-koro-logo-mor',
    'fill-koro-mandalina',
    'fill-koro-logo-mor',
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

export function KoroIsaret({
  tone = 'renkli',
  className,
}: {
  tone?: KoroIsaretTonu;
  className?: string;
}) {
  const [left, right, leftHead, rightHead, middleHead] = TONES[tone];
  return (
    <svg
      viewBox="20 51 160 123.24"
      aria-hidden="true"
      focusable="false"
      className={cn('block h-auto', className)}
    >
      <path d={LEFT_PAGE} className={left} />
      <path d={RIGHT_PAGE} className={right} />
      <circle cx="54" cy="68" r="17" className={leftHead} />
      <circle cx="146" cy="68" r="17" className={rightHead} />
      <circle cx="100" cy="80" r="19" className={middleHead} />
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
