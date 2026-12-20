import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kart görünümü: anlamlı öğede (`<section>`, `<article>`, `<li>`) sınıf olarak; kap gerekmiyorsa `Card`. Kart
 * içindeki ilk başlığın üst boşluğu sıfırlanır. koro-design: 24 px köşe (`kose-kart`), çizgiyle ayrılır; gölge
 * (`shadow-card`) yalnız beyaz zeminde öne çıkan tek kart için, sınıf olarak eklenir. Panelde 16 px köşe (07 Ç-8) ve
 * `koro-kutu` dolgusu (20/24); son öğenin alt boşluğu dolguya eklenmez (WEB-142).
 */
export const cardClassName =
  'rounded-koro-kart border bg-card p-4 text-card-foreground sm:p-6 panel:rounded-lg panel:sm:px-6 panel:sm:py-5 panel:*:last:mb-0 [&>h2:first-child]:mt-0 [&>h3:first-child]:mt-0';

/** Kart kabı (shadcn/ui `Card`, sade): bölüm, liste satırının mobil kartı, özet kutusu. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(cardClassName, className)} {...props} />;
}

/** Panelde kendi iç grupları olan bölümün dış çerçevesini globals.css kaldırır (WEB-164). */
export function SectionCard({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section data-slot="section-card" className={cn(cardClassName, 'mb-6', className)} {...props} />
  );
}
