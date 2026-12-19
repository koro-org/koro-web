import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { KoroIsaret, type KoroIsaretTonu } from './koro-isaret';

/**
 * Kırpma kapak (koro-design `KirpmaKapak`): işaretin büyütülmüş, çerçeveden taşan bir parçası. Afişi ya da kapağı
 * olmayan etkinlik, kulüp ve kategori kutusunun yedek görseli (07 Ç-14). Dört onaylı kadraj; DS yüzdeleri 300:380
 * çerçeve içindir, kare ve geniş çerçevede yatay kesit aynı kalır, dikey kesit DS kadrajının ortasına hizalanır
 * (değerler o hesapla üretildi; Tailwind sınıfları statik olmalı).
 *
 * Kadraj verilmezse `seed`'den (kulüp kimliği, kategori) kararlı biçimde seçilir: aynı kulüp her yerde aynı kapağı
 * alır. Etiket (DS: sol altta `gece` çip) isteğe bağlıdır; kartta düzenleyen adı, kategori kutusunda kategori adı.
 * Kart içinde süstür (`decorative`): ad zaten başlıkta okunur.
 */
export const KIRPMA_KADRAJLARI = ['orta-ses', 'sag-ses', 'genis', 'oluk'] as const;
export type KirpmaKadraji = (typeof KIRPMA_KADRAJLARI)[number];
/** `bant`: 16:9 kart bandı (S1 üniversite kartı, `koro-kirpma--bant`; WEB-112). */
export type KirpmaOrani = 'kare' | 'dikey' | 'genis' | 'bant';

const FRAMES: Record<KirpmaKadraji, { background: string; tone: KoroIsaretTonu; x: string }> = {
  'orta-ses': {
    background: 'bg-koro-beyaz',
    tone: 'sabit-renkli',
    x: 'w-[366.67%] left-[-133.33%]',
  },
  'sag-ses': {
    background: 'bg-koro-derin-mavi',
    tone: 'derin-mavi-ustu',
    x: 'w-[300%] left-[-163%]',
  },
  genis: { background: 'bg-koro-beyaz', tone: 'sabit-renkli', x: 'w-[253.33%] left-[-76.67%]' },
  oluk: { background: 'bg-koro-mor', tone: 'mor-ustu', x: 'w-[466.67%] left-[-183.33%]' },
};

const TOPS: Record<KirpmaOrani, Record<KirpmaKadraji, string>> = {
  kare: {
    'orta-ses': 'top-[-39.67%]',
    'sag-ses': 'top-[-8.67%]',
    genis: 'top-[-2.67%]',
    oluk: 'top-[-180.33%]',
  },
  dikey: {
    'orta-ses': 'top-[-20.79%]',
    'sag-ses': 'top-[3.68%]',
    genis: 'top-[8.42%]',
    oluk: 'top-[-131.84%]',
  },
  genis: {
    'orta-ses': 'top-[-144.91%]',
    'sag-ses': 'top-[-77.53%]',
    genis: 'top-[-64.48%]',
    oluk: 'top-[-450.67%]',
  },
  bant: {
    'orta-ses': 'top-[-109.4%]',
    'sag-ses': 'top-[-54.3%]',
    genis: 'top-[-43.6%]',
    oluk: 'top-[-359.5%]',
  },
};

const RATIOS: Record<KirpmaOrani, string> = {
  kare: 'aspect-square',
  dikey: 'aspect-[300/380]',
  genis: 'aspect-[413/190]',
  bant: 'aspect-video',
};

/** Dizgiden kararlı küçük özet (FNV-1a); kadraj ve amblem rengi seçimi için. */
export function seedIndex(seed: string, modulo: number): number {
  let hash = 0x811c9dc5;
  for (const char of seed) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % modulo;
}

export const kirpmaKadraji = (seed: string): KirpmaKadraji =>
  KIRPMA_KADRAJLARI[seedIndex(seed, KIRPMA_KADRAJLARI.length)]!;

export function KirpmaKapak({
  seed,
  kadraj,
  ratio = 'kare',
  label,
  decorative = false,
  fill = false,
  tonZemin = false,
  className,
  labelClassName,
}: {
  /** Kadraj seçimi için kararlı anahtar (kulüp kimliği, kategori). `kadraj` verilirse yok sayılır. */
  seed?: string;
  kadraj?: KirpmaKadraji;
  ratio?: KirpmaOrani;
  /** Sol alttaki `gece` çip (kulüp adı, kategori). */
  label?: ReactNode;
  /** Kapak yanındaki metni tekrar ediyorsa ekran okuyucudan gizlenir. */
  decorative?: boolean;
  /** Kabı doldurur (`absolute inset-0`); oranı kap verir. */
  fill?: boolean;
  /**
   * Beyaz zeminli kadrajı (`genis`, `orta-ses`) beyaz temada açık mavi zemine oturtur (S1 `koro-kirpma--zemin-ton`):
   * yalnız etkinlik kartının kare kapağında, kapak beyaz sayfada kenarsız kalmasın. Mavi ve gece temada zemin beyazdır.
   */
  tonZemin?: boolean;
  className?: string;
  /** Etiket çipine ek sınıf (ör. dar kapakta gizlemek için `hidden sm:block`). */
  labelClassName?: string;
}) {
  const frame = kadraj ?? kirpmaKadraji(seed ?? '');
  const { background, tone, x } = FRAMES[frame];
  return (
    <div
      data-slot="kirpma-kapak"
      data-kadraj={frame}
      aria-hidden={decorative || undefined}
      className={cn(
        'relative overflow-hidden',
        tonZemin && background === 'bg-koro-beyaz' ? 'bg-(--kirpma-zemin)' : background,
        fill ? 'absolute inset-0' : RATIOS[ratio],
        className,
      )}
    >
      <KoroIsaret tone={tone} className={cn('absolute max-w-none', x, TOPS[ratio][frame])} />
      {label ? (
        <span
          className={cn(
            'absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-koro-gece px-3 py-1.5 text-sm font-semibold text-koro-gece-ustu',
            labelClassName,
          )}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}
