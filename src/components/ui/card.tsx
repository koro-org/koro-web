import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kart görünümü: anlamlı öğede (`<section>`, `<article>`, `<li>`) sınıf olarak; kap gerekmiyorsa `Card`. Kart
 * içindeki ilk başlığın üst boşluğu sıfırlanır.
 */
export const cardClassName =
  'rounded-lg border bg-card p-4 text-card-foreground shadow-xs sm:p-5 [&>h2:first-child]:mt-0 [&>h3:first-child]:mt-0';

/** Kart kabı (shadcn/ui `Card`, sade): bölüm, liste satırının mobil kartı, özet kutusu. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(cardClassName, className)} {...props} />;
}

/** Sayfa bölümü kartı (`<section>`; `aria-labelledby` çağırandan). Bölümler arası boşluk dahil. */
export function SectionCard({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn(cardClassName, 'mb-6', className)} {...props} />;
}
