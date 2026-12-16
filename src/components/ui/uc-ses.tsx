'use client';

// Satır içi SVG yalnız istemci modülünde (WEB-122; gerekçe `koro-isaret.tsx`, kural `src/architecture.test.ts`).
import { cn } from '@/lib/utils';

/**
 * Üç ses (koro-design `UcSes`; WEB-093): işaretin üç başı — mor, biraz büyük ve aşağıda limon, mandalina. Sistemin
 * tek hareketi (07 Ç-11: spinner yok):
 * - `animated`: yükleniyor/yazıyor; düğme içinde küçük (`size="xs"`), sayfada bölümün altında tek satır metinle.
 * - `empty`: kesik çizgili baş, boş durum (`EmptyState kind="start"`); çizgi taşmasın diye yarıçaplar 1,5 küçük (DS).
 * Ad verilirse `role="img"` + `aria-label`; verilmezse süstür (`aria-hidden`). "Hareketi azalt" açıkken durur.
 */
const SIZES = { xs: 'w-8', sm: 'w-12', md: 'w-20', lg: 'w-30' } as const;

export function UcSes({
  animated = false,
  empty = false,
  size = 'md',
  label,
  className,
}: {
  animated?: boolean;
  empty?: boolean;
  size?: keyof typeof SIZES;
  label?: string;
  className?: string;
}) {
  const motion = animated
    ? 'origin-center animate-ses [transform-box:fill-box] motion-reduce:animate-none'
    : '';
  const shape = empty ? 'fill-none stroke-[3] [stroke-dasharray:6_5]' : '';
  return (
    <svg
      viewBox="0 0 160 50"
      data-slot="uc-ses"
      className={cn('block h-auto shrink-0 overflow-visible', SIZES[size], className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <circle
        cx="34"
        cy="17"
        r={empty ? 15.5 : 17}
        className={cn(empty ? 'stroke-koro-mor' : 'fill-koro-mor', shape, motion)}
      />
      <circle
        cx="80"
        cy="29"
        r={empty ? 17.5 : 19}
        className={cn(
          empty ? 'stroke-foreground' : 'fill-koro-limon',
          shape,
          motion,
          animated && '[animation-delay:150ms]',
        )}
      />
      <circle
        cx="126"
        cy="17"
        r={empty ? 15.5 : 17}
        className={cn(
          empty ? 'stroke-koro-mandalina' : 'fill-koro-mandalina',
          shape,
          motion,
          animated && '[animation-delay:300ms]',
        )}
      />
    </svg>
  );
}
