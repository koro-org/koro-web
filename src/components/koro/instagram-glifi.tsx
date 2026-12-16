'use client';

// Satır içi SVG yalnız istemci modülünde (WEB-122; gerekçe `koro-isaret.tsx`, kural `src/architecture.test.ts`).
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

/**
 * Instagram glifi: yalnız kulüp sayfasının sosyal bağlantısında, "Instagram'da takip et" ile (07 §6.2, Meta marka
 * kuralları). Kartta kullanılmaz (orada düz metin `KaynakRozeti`); ikon kütüphanesinden Instagram simgesi alınmaz.
 * - Tek renk `currentColor` (renk çevreden: metin, siyah ya da beyaz), gradyan ve renkli uygulama ikonu yok.
 * - En küçük 29×29 px; boyut seçenekleri bu alt sınırın altına inmez. Çevresinde glifin yarısı kadar boşluk
 *   (`p-*`), döndürme, kırpma, oran bozma yok.
 * - Glif yolu tek yerde (`INSTAGRAM_GLYPH_PATH`). Değer, Meta'nın resmî glif geometrisinin (yuvarlak kare, mercek,
 *   vizör noktası) birebir oranlarıyla çizilmiş yer tutucusudur; Brand Resource Center paketindeki SVG gelince bu
 *   sabit onun yoluyla değiştirilir (WEB-097 notu, tasarım işi). Görünüm ve API değişmez.
 */
export const INSTAGRAM_GLYPH_PATH =
  'M7.5 1H16.5A6.5 6.5 0 0 1 23 7.5V16.5A6.5 6.5 0 0 1 16.5 23H7.5A6.5 6.5 0 0 1 1 16.5V7.5A6.5 6.5 0 0 1 7.5 1Z' +
  'M7.8 3.1H16.2A4.7 4.7 0 0 1 20.9 7.8V16.2A4.7 4.7 0 0 1 16.2 20.9H7.8A4.7 4.7 0 0 1 3.1 16.2V7.8A4.7 4.7 0 0 1 7.8 3.1Z' +
  'M12 6.55A5.45 5.45 0 1 1 12 17.45A5.45 5.45 0 1 1 12 6.55Z' +
  'M12 8.65A3.35 3.35 0 1 0 12 15.35A3.35 3.35 0 1 0 12 8.65Z' +
  'M17.85 4.85A1.4 1.4 0 1 1 17.85 7.65A1.4 1.4 0 1 1 17.85 4.85Z';

/** Glif boyutu ve yarım glif boşluğu (29 → 14,5 px). */
const SIZES = {
  md: { glyph: 'size-[29px]', space: 'p-[14.5px]' },
  lg: { glyph: 'size-9', space: 'p-[18px]' },
  xl: { glyph: 'size-12', space: 'p-6' },
} as const;

export function InstagramGlifi({
  size = 'md',
  label,
  clearSpace = true,
  className,
}: {
  size?: keyof typeof SIZES;
  /**
   * Erişilebilir ad. Yanında görünür metin ("Instagram'da takip et") varsa `null` verilir, glif süs olur. Verilmezse
   * "Instagram".
   */
  label?: string | null;
  /** Yarım glif boşluğu (varsayılan açık). Sosyal simge dizisinde öğeler arası boşluk bunu sağlıyorsa kapatılır. */
  clearSpace?: boolean;
  className?: string;
}) {
  const t = useTranslations('koro.source');
  const name = label === null ? undefined : (label ?? t('instagram'));
  const s = SIZES[size];
  return (
    <span
      data-slot="instagram-glifi"
      className={cn('inline-flex shrink-0', clearSpace && s.space, className)}
    >
      <svg
        viewBox="0 0 24 24"
        focusable="false"
        className={cn('block fill-current', s.glyph)}
        {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
      >
        <path fillRule="evenodd" d={INSTAGRAM_GLYPH_PATH} />
      </svg>
    </span>
  );
}
